"""User-scoped live forecast cache. Historical accuracy snapshots remain immutable."""
from copy import deepcopy
from datetime import datetime
from math import isfinite
from zoneinfo import ZoneInfo

from app.services.financial_json import financial_lock, read_financial_json, write_financial_json
from pathlib import Path
from app.services.user_manager import USERS_DIR


def _path(username):
    if not username:
        raise ValueError("username required")
    if Path(username).name != username or username in {".", ".."}:
        raise ValueError("invalid username")
    return USERS_DIR / username / "dividend_forecast_live.json"


def _number(value):
    try:
        number = float(value)
        return number if isfinite(number) else 0.0
    except (TypeError, ValueError):
        return 0.0


def _key(row):
    return (str(row.get("code") or "").strip().upper(), str(row.get("currency") or "KRW").upper())


def load(username, section, key):
    path = _path(username)
    if not path.exists():
        return None
    # Writers atomically replace the file, so a read needs no sidecar write.
    data = read_financial_json(path)
    return deepcopy(data.get(section, {}).get(str(key)))


def save(username, section, key, value):
    path = _path(username)
    with financial_lock(path):
        data = read_financial_json(path) if path.exists() else {}
        data.setdefault(section, {})[str(key)] = deepcopy(value)
        write_financial_json(path, data)


def timestamp():
    return datetime.now(ZoneInfo("Asia/Seoul")).isoformat(timespec="seconds")


def project(cached, holdings, fx_rate):
    """Reprice saved per-share evidence using current positions and exchange rate."""
    if not cached or not isinstance(cached.get("summary"), dict):
        return None
    original = cached["summary"]
    old_rows = original.get("holding_dividends") or []
    templates, quantities = {}, {}
    for row in old_rows:
        key = _key(row)
        templates.setdefault(key, row)
        quantities[key] = quantities.get(key, 0) + max(0, _number(row.get("quantity")))
    months = {}
    for bucket in original.get("monthly_schedule") or []:
        month = int(bucket.get("month") or 0)
        if not 1 <= month <= 12:
            continue
        grouped = {}
        for item in bucket.get("items") or []:
            key = _key(item)
            entries = grouped.setdefault(key, [])
            # Each account repeats the same per-share events. Keep one account's
            # events, including separate payments within a month.
            if not entries or entries[0].get("account_id") == item.get("account_id"):
                entries.append(item)
        months[month] = grouped
    schedule = [{"month": m, "total_krw": 0.0, "items": []} for m in range(1, 13)]
    rows, pending = [], set()
    total = evaluation = 0.0
    paying = 0
    for holding in holdings:
        key = _key(holding)
        qty = max(0, _number(holding.get("quantity")))
        currency = key[1]
        multiplier = fx_rate if currency == "USD" else 1.0
        price = _number(holding.get("current_price") or holding.get("purchase_price"))
        evaluation += qty * price * multiplier
        template = templates.get(key)
        if template is None:
            pending.add(key[0])
            continue
        row = deepcopy(template)
        row.update(account_id=holding.get("account_id"), quantity=qty,
                   name=holding.get("name") or row.get("name"))
        annual_orig = qty * _number(row.get("annual_div_per_share"))
        annual = annual_orig * multiplier
        row.update(annual_payout_orig=round(annual_orig, 2), annual_payout_krw=round(annual),
                   div_yield=round(_number(row.get("annual_div_per_share")) / price * 100, 2) if price > 0 else 0)
        rows.append(row)
        total += annual
        paying += int(annual > 0)
        for bucket in schedule:
            entries = months.get(bucket["month"], {}).get(key, [])
            for entry in entries:
                basis = _number(entry.get("quantity"))
                if basis <= 0 or qty <= 0:
                    continue
                per_share = entry.get("per_share_orig")
                orig = (_number(per_share) if per_share is not None
                        else _number(entry.get("payout_orig")) / basis) * qty
                amount = orig * multiplier
                item = deepcopy(entry)
                item.update(account_id=holding.get("account_id"), quantity=qty, name=row.get("name"),
                            payout_orig=round(orig, 4), payout_krw=round(amount), div_yield=row["div_yield"])
                bucket["items"].append(item)
                bucket["total_krw"] += amount
    for bucket in schedule:
        bucket["total_krw"] = round(bucket["total_krw"])
        bucket["items"].sort(key=lambda item: item["payout_krw"], reverse=True)
    rows.sort(key=lambda row: row["annual_payout_krw"], reverse=True)
    return {
        **deepcopy(original),
        "holding_dividends": rows, "monthly_schedule": schedule,
        "total_annual_dividend_krw": round(total), "total_evaluation_krw": round(evaluation),
        "monthly_avg_dividend_krw": round(total / 12), "dividend_paying_count": paying,
        "portfolio_yield": round(total / evaluation * 100, 2) if evaluation > 0 else 0,
        "forecast_cache": {"status": "cached", "checked_at": cached.get("checked_at"),
                           "pending_codes": sorted(pending)},
    }
