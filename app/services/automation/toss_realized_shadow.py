"""Private shadow comparison of Toss API moving-average P/L and WTS records.

This module never creates or edits canonical realized-P/L records. It seeds a
private position baseline from the linked Toss holdings snapshot, then evaluates
later saved API fills against WTS realized rows for the same account.
"""
from __future__ import annotations

from collections import defaultdict
from datetime import date, datetime, timezone, timedelta
from decimal import Decimal, InvalidOperation
import json
import hashlib

from app.services import trade_journal_store
from app.services.financial_json import financial_lock
from app.services.secure_files import atomic_write_private_json
from app.services.user_manager import get_user_data_dir

_KST = timezone(timedelta(hours=9))
_EMPTY = {"schema_version": 1, "seeded_at": None, "account_id": None,
          "baseline_positions": {}, "positions": {}, "evaluated_through": None, "comparisons": []}


def _path(username, account_id):
    suffix = hashlib.sha256(account_id.encode("utf-8")).hexdigest()[:16]
    return get_user_data_dir(username) / f"toss_realized_shadow_{suffix}.json"


def _decimal(value):
    if value is None or isinstance(value, bool):
        return None
    try:
        result = Decimal(str(value))
    except (InvalidOperation, ValueError, TypeError):
        return None
    return result if result.is_finite() else None


def _read(username, account_id):
    path = _path(username, account_id)
    if not path.exists():
        return dict(_EMPTY)
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise ValueError("shadow storage unavailable") from exc
    if (not isinstance(value, dict) or value.get("schema_version") != 1
            or not isinstance(value.get("positions"), dict)):
        raise ValueError("shadow storage has an invalid structure")
    return value


def _seed(username, account_id, now):
    from app.services.portfolio import read_portfolio_readonly

    portfolio = read_portfolio_readonly(username)
    positions, incomplete = {}, 0
    for row in portfolio.get("holdings", []):
        if (row.get("account_id") != account_id or row.get("source") != "toss_api"
                or row.get("broker") not in ("토스증권", "토스")):
            continue
        quantity, price = _decimal(row.get("quantity")), _decimal(row.get("avg_price"))
        if quantity is None or price is None or quantity <= 0 or price <= 0:
            incomplete += 1
            continue
        market = "us" if str(row.get("currency", "")).upper() == "USD" else "kr"
        key = "|".join((account_id, market, str(row.get("currency", "KRW")).upper(), str(row.get("code", "")).upper()))
        positions[key] = {"quantity": str(quantity), "average_cost": str(price)}
    return {**_EMPTY, "seeded_at": now.isoformat(), "account_id": account_id,
            "baseline_positions": positions, "positions": dict(positions), "seed_incomplete": incomplete}


def _trade_time(row):
    value = row.get("filled_at")
    if isinstance(value, str):
        try:
            parsed = datetime.strptime(value, "%Y-%m-%d %H:%M:%S")
            return parsed.replace(tzinfo=_KST)
        except ValueError:
            pass
    try:
        return datetime.fromisoformat(f"{row['order_day']}T{row['order_time']}").replace(tzinfo=_KST)
    except (KeyError, TypeError, ValueError):
        return None


def _evaluate(doc, account_id, seeded_at):
    positions = json.loads(json.dumps(doc["baseline_positions"]))
    sales = defaultdict(lambda: {"quantity": Decimal(0), "gross_pnl": Decimal(0), "net_pnl": Decimal(0),
                                 "buy_amount": Decimal(0)})
    incomplete = 0
    # Account IDs were uniquely mapped to Toss during the verified API import;
    # the private journal intentionally does not duplicate a broker label.
    trades = [row for row in doc.get("trades", []) if row.get("account_id") == account_id]
    trades.sort(key=lambda row: (_trade_time(row) or datetime.min.replace(tzinfo=_KST), row.get("source", "")))
    for row in trades:
        stamp = _trade_time(row)
        if stamp is None or stamp <= seeded_at:
            continue
        market, currency = row.get("market"), row.get("currency")
        code = str(row.get("code", "")).upper()
        key = "|".join((account_id, market, currency, code))
        quantity, price = _decimal(row.get("quantity")), _decimal(row.get("average_price"))
        if quantity is None or price is None or quantity <= 0 or price <= 0:
            incomplete += 1
            continue
        position = positions.get(key, {"quantity": "0", "average_cost": "0"})
        held, average = _decimal(position.get("quantity")), _decimal(position.get("average_cost"))
        if held is None or average is None:
            incomplete += 1
            continue
        if row.get("side") == "buy":
            new_qty = held + quantity
            position = {"quantity": str(new_qty),
                        "average_cost": str((held * average + quantity * price) / new_qty)}
            positions[key] = position
            continue
        if row.get("side") != "sell" or held < quantity:
            incomplete += 1
            continue
        fees = (_decimal(row.get("commission")) or Decimal(0)) + (_decimal(row.get("tax")) or Decimal(0))
        gross = (price - average) * quantity
        group = sales[(row["order_day"], market, currency, code)]
        group["quantity"] += quantity
        group["buy_amount"] += average * quantity
        group["gross_pnl"] += gross
        group["net_pnl"] += gross - fees
        remaining = held - quantity
        if remaining:
            positions[key] = {"quantity": str(remaining), "average_cost": str(average)}
        else:
            positions.pop(key, None)
    return positions, sales, incomplete


def refresh_shadow(username, account_id, *, now=None):
    """Seed once, then compare API-derived sells with existing Toss WTS rows."""
    if not isinstance(account_id, str) or not account_id:
        return {"status": "skipped"}
    now = now or datetime.now(_KST)
    path = _path(username, account_id)
    # Shadow reports use a per-account dynamic filename, so they are not part
    # of the canonical financial_user_locks filename registry. Lock the exact
    # private file path directly for cross-process read/modify/write safety.
    with financial_lock(path):
        state = _read(username, account_id)
        if not state.get("seeded_at"):
            state = _seed(username, account_id, now)
            state["evaluated_through"] = now.isoformat()
            atomic_write_private_json(path, state)
            return {"status": "seeded", "positions": len(state["positions"]),
                    "seed_incomplete": state.get("seed_incomplete", 0), "compared": 0}

        seeded_at = datetime.fromisoformat(state["seeded_at"])
        journal = trade_journal_store.read(username, _current_user_id(username))
        positions, sales, incomplete = _evaluate(journal, account_id, seeded_at)
        from app.services.pnl_records import read_pnl_records_readonly
        actual = defaultdict(lambda: {"quantity": Decimal(0), "pnl": Decimal(0)})
        for record in read_pnl_records_readonly(username):
            if (record.get("source") != "toss_wts" or record.get("destination_account_id") != account_id
                    or not isinstance(record.get("source_meta"), dict)):
                continue
            meta = record["source_meta"]
            try:
                record_day = date.fromisoformat(record.get("date", ""))
            except (TypeError, ValueError):
                continue
            # The baseline is timestamped, while imported WTS rows are daily.
            # Exclude its entire day because intra-day order is not available here.
            if record_day <= seeded_at.date():
                continue
            market, currency = meta.get("market_type"), record.get("currency")
            code = str(record.get("code", "")).upper()
            key = (record_day.isoformat(), market, currency, code)
            quantity, pnl = _decimal(meta.get("quantity")), _decimal(record.get("pnl"))
            if quantity is not None and pnl is not None:
                actual[key]["quantity"] += quantity
                actual[key]["pnl"] += pnl

        comparisons = []
        for key, calculated in sorted(sales.items()):
            day, market, currency, code = key
            observed = actual.get((day, market, currency, code))
            status = "missing_wts"
            row = {"date": day, "market": market, "currency": currency, "code": code,
                   "quantity": str(calculated["quantity"]), "calculated_gross": str(calculated["gross_pnl"]),
                   "calculated_after_sell_costs": str(calculated["net_pnl"])}
            if observed:
                row["wts_quantity"] = str(observed["quantity"])
                row["wts_pnl"] = str(observed["pnl"])
                if observed["quantity"] != calculated["quantity"]:
                    status = "quantity_mismatch"
                else:
                    tolerance = Decimal("1") if currency == "KRW" else Decimal("0.01")
                    gross_diff = calculated["gross_pnl"] - observed["pnl"]
                    net_diff = calculated["net_pnl"] - observed["pnl"]
                    row["difference_gross"] = str(gross_diff)
                    row["difference_after_sell_costs"] = str(net_diff)
                    if abs(net_diff) <= tolerance:
                        status, row["match_basis"], row["difference"] = "matched", "after_sell_costs", str(net_diff)
                    elif abs(gross_diff) <= tolerance:
                        status, row["match_basis"], row["difference"] = "matched", "before_sell_costs", str(gross_diff)
                    else:
                        status, row["difference"] = "different", str(net_diff)
            row["status"] = status
            comparisons.append(row)
        for key, observed in sorted(actual.items()):
            if key in sales:
                continue
            day, market, currency, code = key
            comparisons.append({"date": day, "market": market, "currency": currency, "code": code,
                                "wts_quantity": str(observed["quantity"]), "wts_pnl": str(observed["pnl"]),
                                "status": "missing_api"})
        comparisons.sort(key=lambda row: (row["date"], row["market"], row["code"]))
        state.update(positions=positions, evaluated_through=now.isoformat(), comparisons=comparisons,
                     incomplete_api_rows=incomplete)
        atomic_write_private_json(path, state)
        return {"status": "success", "compared": len(comparisons),
                "different": sum(row["status"] == "different" for row in comparisons),
                "incomplete": incomplete, "missing_wts": sum(row["status"] == "missing_wts" for row in comparisons)}


def read_shadow(username, account_id):
    """Return a sanitized read-only report; omit position baseline and account ID."""
    if not isinstance(account_id, str) or not account_id:
        return {"status": "not_linked", "comparisons": []}
    path = _path(username, account_id)
    with financial_lock(path):
        state = _read(username, account_id)
    if not state.get("seeded_at"):
        return {"status": "not_seeded", "comparisons": []}
    rows = state.get("comparisons") if isinstance(state.get("comparisons"), list) else []
    return {"status": "ready" if state.get("evaluated_through") else "seeded",
            "seeded_at": state.get("seeded_at"),
            "evaluated_through": state.get("evaluated_through"),
            "seed_incomplete": int(state.get("seed_incomplete", 0)),
            "incomplete_api_rows": int(state.get("incomplete_api_rows", 0)),
            "compared": len(rows),
            "different": sum(row.get("status") == "different" for row in rows),
            "comparisons": rows[-500:]}


def _current_user_id(username):
    from app.services.user_manager import get_user_by_name
    user = get_user_by_name(username)
    if not user or not user.get("id"):
        raise ValueError("active user unavailable")
    return user["id"]
