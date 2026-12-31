"""Holding valuation and dashboard price observation projection."""

from copy import deepcopy
from typing import Any, Callable


def build_dashboard_holdings(
    data: dict[str, Any], accounts: dict[str, dict[str, Any]], fx_rates: dict[str, float],
    period_rates_data: dict[str, dict[str, float]], to_number: Callable[..., float],
) -> tuple[list[dict[str, Any]], float, float]:
    price_session_obs: dict[str, dict] = data.get("settings", {}).get("price_session_obs", {})

    enriched: list[dict[str, Any]] = []
    total_stock_value = total_stock_cost = 0.0
    for holding in data["holdings"]:
        item = deepcopy(holding)
        rate = fx_rates.get(item["currency"], 1.0 if item["currency"] == "KRW" else 0.0)
        item["fx_rate"] = rate
        item["market_value_krw"] = item["quantity"] * item["current_price"] * rate
        purchase_amount = item.get("purchase_amount")
        item["cost_value_krw"] = (purchase_amount if isinstance(purchase_amount, (int, float))
                                  and purchase_amount >= 0 else item["quantity"] * item["avg_price"]) * rate
        item["profit_krw"] = item["market_value_krw"] - item["cost_value_krw"]
        item["return_rate"] = item["profit_krw"] / item["cost_value_krw"] * 100 if item["cost_value_krw"] else 0
        code_sym = str(item.get("code", "")).strip().upper()
        name_sym = str(item.get("name", "")).strip().upper()
        daily_map = data.get("settings", {}).get("daily_price_changes", {})
        p_info = period_rates_data.get(code_sym) or period_rates_data.get(name_sym) or {}
        obs = price_session_obs.get(code_sym) or price_session_obs.get(name_sym)

        # 1. Dashboard 1D display rate:
        # Latest available dashboard-compatible rate (from daily_price_changes or period_rates or holding fallback).
        # It must NOT become stale just because price_session_obs preserved an older paired observation.
        day_rate = daily_map.get(code_sym)
        if day_rate is None:
            day_rate = daily_map.get(name_sym)
        if day_rate is None and isinstance(obs, dict) and obs.get("rate") is not None:
            day_rate = obs.get("rate")
        if day_rate is None and p_info.get("1D") is not None:
            day_rate = p_info.get("1D")
        if day_rate is None and item.get("day_change_rate") is not None:
            day_rate = item.get("day_change_rate")

        final_day_rate = to_number(day_rate, 0.0)
        item["day_change_rate"] = final_day_rate

        # 2. Persisted Stock-Record paired observation:
        # Strictly from trustworthy paired price_session_obs.
        if isinstance(obs, dict) and obs.get("as_of") is not None:
            item["record_day_change_rate"] = obs.get("rate")
            item["record_day_change_as_of"] = obs.get("as_of")
            item["day_change_as_of"] = obs.get("as_of")
        else:
            item["record_day_change_rate"] = None
            item["record_day_change_as_of"] = item.get("day_change_as_of")
            item["day_change_as_of"] = item.get("day_change_as_of")
        item["period_changes"] = {
            "1D": final_day_rate,
            "1W": to_number(p_info.get("1W"), final_day_rate),
            "1M": to_number(p_info.get("1M"), final_day_rate),
            "YTD": to_number(p_info.get("YTD"), final_day_rate),
            "1Y": to_number(p_info.get("1Y"), final_day_rate),
            "TOTAL": item["return_rate"],
        }
        # The heatmap may still show valuation area when a rate was never observed.
        # Keep the existing dashboard numeric contract for other consumers.
        item["heatmap_rate_available"] = {
            "1D": day_rate is not None,
            **{period: p_info.get(period) is not None for period in ("1W", "1M", "YTD", "1Y")},
            "TOTAL": bool(item["cost_value_krw"]),
        }
        enriched.append(item)
        total_stock_value += item["market_value_krw"]
        total_stock_cost += item["cost_value_krw"]
        account = accounts.get(item["account_id"])
        if account:
            account["stock_value_krw"] += item["market_value_krw"]
            account["market_value_krw"] += item["market_value_krw"]
            account["cost_value_krw"] += item["cost_value_krw"]
            account["profit_krw"] += item["profit_krw"]
            account["holding_count"] += 1

    enriched.sort(key=lambda h: h["market_value_krw"], reverse=True)

    return enriched, total_stock_value, total_stock_cost
