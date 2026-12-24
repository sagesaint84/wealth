from __future__ import annotations

from datetime import date, datetime
from typing import Any

from app.services.dividend_intelligence_accuracy import _accuracy_summary
from app.services.dividend_intelligence_views import _instrument_views, _trust_summary
from app.services.dividend_intelligence_alerts import (
    dispatch_family_financial_income_alerts,
    dispatch_scheduled_dividend_intelligence_alerts,
)


def build_dividend_intelligence_summary(
    summary: dict[str, Any],
    holdings: list[dict[str, Any]],
    *,
    username: str | None = None,
    as_of: date | datetime | None = None,
    owner: str = "모두",
) -> dict[str, Any]:
    if not isinstance(summary, dict) or not isinstance(holdings, list):
        raise ValueError("DIVIDEND_INTELLIGENCE_INPUT_INVALID")
    day = as_of.date() if isinstance(as_of, datetime) else (as_of or date.today())
    owner_text = str(owner or "모두")
    return {
        "schema_version": 1,
        "as_of_date": day.isoformat(),
        "owner": owner_text,
        "trust": _trust_summary(summary),
        "instruments": _instrument_views(summary, holdings),
        "accuracy": _accuracy_summary(username, as_of=day, owner=owner_text),
        "contracts": {
            "canonical_gross_total_unchanged": True,
            "account_attribution_basis": "current_holding_quantity",
            "account_entitlement_confirmed": False,
            "residual_assigned_to_instrument": False,
            "after_known_tax_scope": "existing_verified_investment_tax_screening",
            "screening_only": True,
        },
    }


__all__ = [
    "build_dividend_intelligence_summary",
    "dispatch_family_financial_income_alerts",
    "dispatch_scheduled_dividend_intelligence_alerts",
]
