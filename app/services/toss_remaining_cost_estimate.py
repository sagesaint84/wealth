"""Conservative, read-only cost estimates from a remaining Toss position.

An unchanged average cost can be inferred only for the same account and
instrument with a remaining holding and no subsequent fills. Corporate
actions and transfers may invalidate the estimate.
"""
from collections import defaultdict
from decimal import Decimal

from app.services.automation.toss_realized_shadow import _decimal


def remaining_position_estimates(orders, holdings, account_id):
    positions = {}
    ambiguous = set()
    for holding in holdings:
        if (holding.get("account_id") != account_id or holding.get("source") != "toss_api"
                or holding.get("broker") not in ("토스", "토스증권")):
            continue
        currency = str(holding.get("currency") or "KRW").upper()
        key = ("us" if currency == "USD" else "kr", currency, str(holding.get("code") or "").upper())
        quantity, average = _decimal(holding.get("quantity")), _decimal(holding.get("avg_price"))
        if key in positions:
            ambiguous.add(key)
        elif quantity and average and quantity > 0 and average > 0:
            positions[key] = average
    grouped = defaultdict(list)
    for order in orders:
        key = (order.get("market"), order.get("currency"), str(order.get("code") or "").upper())
        grouped[key].append(order)

    result = {}
    for key, trades in grouped.items():
        if key in ambiguous or key not in positions:
            continue
        if any(r.get("filled_at") and r["filled_at"][:10] != r.get("order_day") for r in trades):
            continue
        days = {r.get("filled_at", "")[:10] if r.get("filled_at") else r.get("order_day") for r in trades}
        if not days or None in days:
            continue
        last = max(days)
        latest = [r for r in trades if (r.get("filled_at", "")[:10] if r.get("filled_at") else r.get("order_day")) == last]
        if any(r.get("side") != "sell" for r in latest):
            continue
        qty = gross = fees = Decimal(0)
        for trade in latest:
            q, price = _decimal(trade.get("quantity")), _decimal(trade.get("average_price"))
            if q is None or price is None or q <= 0 or price <= 0:
                break
            qty += q
            gross += (price - positions[key]) * q
            fees += (_decimal(trade.get("commission")) or Decimal(0)) + (_decimal(trade.get("tax")) or Decimal(0))
        else:
            if qty > 0:
                result[(last, *key)] = {"quantity": qty, "gross_pnl": gross, "net_pnl": gross - fees,
                                        "average_cost": positions[key], "estimated": True}
    return result
