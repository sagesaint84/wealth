"""Read-only period comparison. Missing opening cost never becomes zero cost."""
import asyncio
from collections import defaultdict
from datetime import datetime, time, timedelta, timezone
from decimal import Decimal, InvalidOperation
from secrets import token_bytes
from uuid import uuid4

from app.services.automation.toss_realized_shadow import _read, _evaluate
from app.services.toss_order_history import OrderReadError, read_orders
from app.services.toss_openapi import TossOpenAPIError


def _number(value):
    try:
        number = Decimal(str(value))
        return number if number.is_finite() else None
    except (InvalidOperation, ValueError):
        return None


def compare_period(orders, wts_rows, start, end, calculated=None, securities=()):
    from app.services.toss_comparison_securities import ComparisonSecurities
    catalog = ComparisonSecurities([*securities, *orders])
    labels = {}
    groups = defaultdict(lambda: {"api_qty": None, "wts_qty": None, "wts_pnl": None})
    for row in orders:
        day = row.get("filled_at", "")[:10] if row.get("filled_at") else row.get("order_day", "")
        if row.get("side") != "sell" or not start <= day <= end:
            continue
        key = (day, row["market"], row["currency"], str(row["code"]).upper())
        qty = _number(row.get("quantity"))
        if qty is not None and qty > 0:
            group = groups[key]
            group["api_qty"] = (group["api_qty"] or Decimal(0)) + qty
    for row in wts_rows:
        day, market = row.get("date", ""), str(row.get("market_type", "")).lower()
        if not start <= day <= end or market not in ("kr", "us"):
            continue
        currency = "KRW" if market == "kr" else "USD"
        code = catalog.resolve(currency, code=row.get('product_code'), symbol=row.get('symbol'), name=row.get('name'))
        labels[(currency, code)] = catalog.label(currency, code, row.get('name'))
        qty = _number(row.get("quantity"))
        pnl = _number((row.get("profit_loss") or {}).get(currency.lower()))
        if not code or qty is None or pnl is None:
            continue
        group = groups[(day, market, currency, code)]
        group["wts_qty"] = (group["wts_qty"] or Decimal(0)) + qty
        group["wts_pnl"] = (group["wts_pnl"] or Decimal(0)) + pnl
    result = []
    for key, group in sorted(groups.items()):
        day, market, currency, code = key
        aq, wq, wp = group["api_qty"], group["wts_qty"], group["wts_pnl"]
        calc = (calculated or {}).get(key)
        ap = calc["net_pnl"] if calc and calc["quantity"] == aq else None
        if aq is None:
            status = "API 자료 없음"
        elif wq is None:
            status = "WTS 자료 없음"
        elif aq != wq:
            status = "수량 차이"
        elif ap is None:
            status = "매입 원가 확인 필요"
        else:
            status = "일치" if abs(ap - wp) <= (Decimal("1") if currency == "KRW" else Decimal(".01")) else "손익 차이"
        def string(value):
            return str(value) if value is not None else None
        result.append({"date": day, "market": market, "currency": currency, "code": code,
                       "name": labels.get((currency, code)) or catalog.label(currency, code),
                       "api_quantity": string(aq), "wts_quantity": string(wq), "api_pnl": string(ap),
                       "api_buy_amount": string(calc.get("buy_amount")) if calc and calc["quantity"] == aq else None,
                       "wts_pnl": string(wp), "difference": string(ap - wp) if ap is not None and wp is not None else None,
                       "status": status})
    return result


async def fetch_period(runtime, username, account_id, start, end, adapter):
    """Read API fills and WTS daily results without importing or saving them."""
    client = runtime.TossOpenAPI(username=username)
    if not client.configured:
        return {"status": "api_required", "comparisons": []}
    baseline = _read(username, account_id)
    seeded = None
    try:
        seeded = datetime.fromisoformat(baseline["seeded_at"])
        if seeded.tzinfo is None or seeded.date() >= start or (end - seeded.date()).days >= 200:
            seeded = None
    except (KeyError, TypeError, ValueError):
        pass
    # Without an opening snapshot, use a bounded execution history for a
    # clearly labeled estimate only. A missing opening position remains possible.
    first = seeded.date() if seeded else min(start, end - timedelta(days=180))
    sources = {}
    data = await read_orders(client, first, end, "all", secret=token_bytes(32), nonce=uuid4().hex, sources=sources)
    if account_id not in {identity[0] for identity in sources.values()}:
        # An empty order range can still be a valid mapped account.
        from app.services.toss_order_history import brokerage_accounts, _mapped_accounts
        accounts = await brokerage_accounts(client)
        identities = {}
        _mapped_accounts(username, accounts, identities, secret=token_bytes(32))
        if account_id not in {identity[0] for identity in identities.values()}:
            return {"status": "account_mapping_required", "comparisons": []}
    orders = [row for row in data["rows"] if sources.get(row["selection_key"], (None,))[0] == account_id]
    calculated = {}
    basis = "unavailable"
    if seeded and not baseline.get("seed_incomplete") and not data.get("partial") and all(
            not row.get("filled_at") or row["filled_at"][:10] == row["order_day"] for row in orders):
        by_security = defaultdict(list)
        for row in orders:
            by_security[(row["market"], row["currency"], row["code"])].append({**row, "account_id": account_id})
        for trades in by_security.values():
            _, sales, incomplete = _evaluate({"baseline_positions": baseline["baseline_positions"], "trades": trades},
                                              account_id, seeded)
            if not incomplete:
                calculated.update(sales)
        if calculated:
            basis = "opening_snapshot"
    elif not seeded and not data.get("partial"):
        by_security = defaultdict(list)
        for row in orders:
            by_security[(row["market"], row["currency"], row["code"])].append({**row, "account_id": account_id})
        midnight = datetime.combine(first, time.min, timezone(timedelta(hours=9))) - timedelta(seconds=1)
        for trades in by_security.values():
            if any(row.get("filled_at") and row["filled_at"][:10] != row["order_day"] for row in trades):
                continue
            _, sales, incomplete = _evaluate({"baseline_positions": {}, "trades": trades}, account_id, midnight)
            if not incomplete:
                calculated.update(sales)
        if calculated:
            basis = "history_estimate"
    # A remaining position can supply a clearly marked estimate for the last
    # sell day only. Check all later fills through today before using it.
    estimated_keys = set()
    try:
        if not data.get("partial"):
            from app.services.toss_remaining_cost_estimate import remaining_position_estimates
            today = datetime.now(timezone(timedelta(hours=9))).date()
            all_orders = list(orders)
            complete = True
            if end < today:
                later_sources = {}
                later = await read_orders(client, end + timedelta(days=1), today, "all",
                                          secret=token_bytes(32), nonce=uuid4().hex, sources=later_sources)
                complete = not later.get("partial")
                all_orders.extend(row for row in later["rows"]
                                  if later_sources.get(row["selection_key"], (None,))[0] == account_id)
            if complete and orders:
                # Read the current provider position without syncing or writing
                # Wealth holdings. The sequence comes from the verified mapping.
                sequences = {identity[2] for identity in sources.values()
                             if len(identity) > 2 and identity[0] == account_id}
                holdings = []
                if len(sequences) == 1:
                    seq = next(iter(sequences))
                    raw = await _read(client, "/api/v1/holdings", account_seq=seq)
                    if isinstance(raw, list):
                        raw = {"items": raw}
                    client._require_complete_collection(raw, "보유종목")
                    for item in raw.get("items", []):
                        if isinstance(item, dict):
                            holdings.append({"account_id": account_id, "source": "toss_api",
                                "broker": "토스증권", "code": item.get("symbol"),
                                "currency": item.get("currency"), "quantity": item.get("quantity"),
                                "avg_price": item.get("averagePurchasePrice")})
                for key, estimate in remaining_position_estimates(all_orders, holdings, account_id).items():
                    if key not in calculated and start.isoformat() <= key[0] <= end.isoformat():
                        estimate["buy_amount"] = estimate["average_cost"] * estimate["quantity"]
                        calculated[key] = estimate
                        estimated_keys.add(key)
                if estimated_keys and basis == "unavailable":
                    basis = "remaining_position_estimate"
    except (OrderReadError, TossOpenAPIError, ValueError, TypeError):
        cost_warning = "remaining_position_lookup_failed"
    else:
        cost_warning = None
    from app.services.toss_wts_adapter import TossWtsAdapterError
    wts = []
    wts_status = "unavailable" if adapter is None else "ok"
    if adapter is not None:
        try:
            for currency in ("KRW", "USD"):
                raw = await asyncio.to_thread(adapter.get_profit_daily, start.isoformat(), end.isoformat(), currency)
                if raw.get("date_range_adjusted"):
                    wts_status = "range_adjusted"
                    wts = []
                    break
                market = "kr" if currency == "KRW" else "us"
                wts.extend(row for row in raw["stocks"] if str(row.get("market_type")).lower() == market)
        except TossWtsAdapterError:
            wts, wts_status = [], "unavailable"
    securities = runtime.get_dashboard(username=username).get('holdings', [])
    comparisons = compare_period(orders, wts, start.isoformat(), end.isoformat(), calculated, securities)
    if basis == "history_estimate":
        for row in comparisons:
            if row["api_pnl"] is not None:
                row["status"] = "추정 · " + row["status"]
    for row in comparisons:
        key = (row["date"], row["market"], row["currency"], row["code"])
        if key in estimated_keys and row["api_pnl"] is not None:
            row["status"] = "잔고 원가 추정 · " + row["status"]
        if wts_status != "ok":
            row["status"] = ("API 원가 추정" if row["api_pnl"] is not None and
                             (key in estimated_keys or basis == "history_estimate")
                             else "API 계산" if row["api_pnl"] is not None
                             else "매입 원가 확인 필요")
    return {"status": "partial" if data.get("partial") else "ok",
            "comparisons": comparisons, "cost_basis": basis,
            "wts_status": wts_status, "cost_warning": cost_warning,
            "issues": data.get("issues", []), "cost_available": bool(calculated),
            "wts_scope_verified": False}
