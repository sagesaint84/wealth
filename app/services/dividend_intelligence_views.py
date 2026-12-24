from __future__ import annotations

from copy import deepcopy
from typing import Any

from app.services.dividend_intelligence_evidence import (
    _number, _won, _pct, _instrument_key, _best_evidence, _group_rows, _source_evidence,
)

def _account_label(row: dict[str, Any], index: int) -> str:
    broker = str(
        row.get("broker")
        or row.get("broker_name")
        or row.get("securities_company")
        or ""
    ).strip()
    account = str(
        row.get("account_name")
        or row.get("account_label")
        or row.get("account_id")
        or row.get("account")
        or ""
    ).strip()
    owner = str(row.get("owner") or "").strip()
    parts = [item for item in (broker, account) if item]
    if not parts and owner:
        parts = [owner]
    return " · ".join(parts) if parts else f"계좌 행 {index + 1}"

def _allocate_accounts(
    instrument: dict[str, Any], holdings: list[dict[str, Any]]
) -> tuple[str, list[dict[str, Any]]]:
    rows = [row for row in holdings if _number(row.get("quantity")) > 0]
    total_quantity = sum(_number(row.get("quantity")) for row in rows)
    if not rows or total_quantity <= 0:
        return "unavailable", []

    gross_total = _won(instrument.get("gross_annual_dividend_krw"))
    calculated = instrument.get("calculation_status") == "calculated"
    tax_total = _won(instrument.get("known_tax_krw")) if calculated else None
    cash_total = _won(instrument.get("after_known_tax_cash_krw")) if calculated else None
    assigned_gross = assigned_tax = assigned_cash = 0
    result: list[dict[str, Any]] = []

    for index, row in enumerate(rows):
        quantity = _number(row.get("quantity"))
        ratio = quantity / total_quantity
        last = index == len(rows) - 1
        if last:
            gross = gross_total - assigned_gross
            tax = tax_total - assigned_tax if tax_total is not None else None
            cash = cash_total - assigned_cash if cash_total is not None else None
        else:
            gross = _won(gross_total * ratio)
            tax = _won(tax_total * ratio) if tax_total is not None else None
            cash = _won(cash_total * ratio) if cash_total is not None else None
            assigned_gross += gross
            assigned_tax += tax or 0
            assigned_cash += cash or 0
        market = _won(row.get("market_value_krw"))
        cost = _won(row.get("cost_value_krw"))
        result.append(
            {
                "account_label": _account_label(row, index),
                "account_id": str(row.get("account_id") or "").strip() or None,
                "owner": str(row.get("owner") or "").strip() or None,
                "quantity": quantity,
                "quantity_share_pct": round(ratio * 100.0, 4),
                "market_value_krw": market,
                "cost_value_krw": cost,
                "gross_annual_dividend_krw": gross,
                "known_tax_krw": tax,
                "after_known_tax_cash_krw": cash,
                "gross_yield_market_pct": _pct(gross, market),
                "after_known_tax_yield_market_pct": _pct(cash, market) if cash is not None else None,
                "gross_yield_cost_pct": _pct(gross, cost),
                "after_known_tax_yield_cost_pct": _pct(cash, cost) if cash is not None else None,
                "attribution_basis": "current_holding_quantity",
                "entitlement_confirmed": False,
            }
        )
    return "estimated_current_holding_allocation", result

def _instrument_views(
    summary: dict[str, Any], holdings: list[dict[str, Any]]
) -> list[dict[str, Any]]:
    after_tax = summary.get("portfolio_after_tax")
    instruments = after_tax.get("instruments") if isinstance(after_tax, dict) else None
    if not isinstance(instruments, list):
        return []
    forecast_map = _group_rows(summary.get("holding_dividends"))
    holding_map = _group_rows(holdings)
    canonical_gross = _number(after_tax.get("gross_annual_dividend_krw"))
    calculable_cash = _number(after_tax.get("calculable_after_known_tax_cash_krw"))
    result: list[dict[str, Any]] = []
    for raw in instruments:
        if not isinstance(raw, dict):
            continue
        row = deepcopy(raw)
        key = _instrument_key(row.get("code"), row.get("currency"))
        gross = _number(row.get("gross_annual_dividend_krw"))
        cash = (
            _number(row.get("after_known_tax_cash_krw"))
            if row.get("calculation_status") == "calculated"
            else None
        )
        status, accounts = _allocate_accounts(row, holding_map.get(key, []) if key else [])
        row["gross_portfolio_contribution_pct"] = _pct(gross, canonical_gross)
        row["calculable_after_known_tax_contribution_pct"] = (
            _pct(cash, calculable_cash) if cash is not None else None
        )
        row["forecast_evidence"] = _best_evidence(
            forecast_map.get(key, []) if key else []
        )
        row["account_attribution_status"] = status
        row["account_attribution_basis"] = "current_holding_quantity" if accounts else None
        row["account_entitlement_confirmed"] = False if accounts else None
        row["accounts"] = accounts
        result.append(row)
    return result

def _trust_summary(summary: dict[str, Any]) -> dict[str, Any]:
    rows = summary.get("holding_dividends")
    rows = rows if isinstance(rows, list) else []
    counts: dict[str, int] = {}
    for row in rows:
        if isinstance(row, dict):
            level = _source_evidence(row)["level"]
            counts[level] = counts.get(level, 0) + 1
    after_tax = summary.get("portfolio_after_tax")
    residual = _won(after_tax.get("unattributed_annual_dividend_krw")) if isinstance(after_tax, dict) else 0
    official_levels = (
        "official_confirmed_applied",
        "official_confirmed_evidence",
        "official_evidence",
        "official_history_estimate",
    )
    estimated_levels = ("history_estimate", "market_estimate", "heuristic", "unknown")
    return {
        "instrument_count": sum(counts.values()),
        "level_counts": counts,
        "official_confirmed_applied_count": counts.get("official_confirmed_applied", 0),
        "official_evidence_count": sum(counts.get(level, 0) for level in official_levels),
        "estimated_or_heuristic_count": sum(counts.get(level, 0) for level in estimated_levels),
        "unattributed_residual_krw": residual,
        "residual_assigned_to_instrument": False,
    }
