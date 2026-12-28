"""Attach derived dividend summaries while preserving the base forecast."""
from __future__ import annotations

from datetime import date
from typing import Any

import httpx


def _attach_portfolio_after_tax(
    summary: dict[str, Any], holdings: list[dict[str, Any]]
) -> None:
    """Attach C-5 derived data without risking the base dividend forecast."""
    try:
        from app.services.portfolio_dividend_after_tax import (
            build_portfolio_after_tax_dividend_summary,
        )

        summary["portfolio_after_tax"] = build_portfolio_after_tax_dividend_summary(
            holdings, summary
        )
    except Exception:
        summary["portfolio_after_tax"] = {
            "calculation_status": "unavailable",
            "reason": "portfolio_after_tax_calculation_failed",
            "screening_only": True,
            "legal_tax_determination": False,
            "instruments": [],
        }


def _attach_dividend_intelligence(
    summary: dict[str, Any],
    holdings: list[dict[str, Any]],
    *,
    username: str | None,
    as_of: date,
) -> None:
    """Attach Phase 10.5D derived data without changing forecast/tax contracts."""
    try:
        from app.services.dividend_intelligence import build_dividend_intelligence_summary

        summary["dividend_intelligence"] = build_dividend_intelligence_summary(
            summary,
            holdings,
            username=username,
            as_of=as_of,
            owner="모두",
        )
    except Exception:
        summary["dividend_intelligence"] = {
            "schema_version": 1,
            "as_of_date": as_of.isoformat(),
            "owner": "모두",
            "unavailable": True,
            "reason": "dividend_intelligence_calculation_failed",
            "trust": {},
            "instruments": [],
            "accuracy": {
                "status": "unavailable",
                "reason": "dividend_intelligence_calculation_failed",
            },
            "contracts": {
                "canonical_gross_total_unchanged": True,
                "residual_assigned_to_instrument": False,
                "screening_only": True,
            },
        }


async def _attach_high_dividend_qualification(
    summary: dict[str, Any],
    holdings: list[dict[str, Any]],
    *,
    username: str | None,
    api_key: str | None,
    as_of: date,
    client: httpx.AsyncClient | None,
    force_refresh: bool = False,
) -> None:
    """Attach Phase 10.5E official status without changing any tax calculation."""
    try:
        from app.services.high_dividend_qualification import (
            KIND_HIGH_DIVIDEND_URL,
            enrich_dividend_intelligence_with_high_dividend_qualification,
        )

        await enrich_dividend_intelligence_with_high_dividend_qualification(
            summary,
            holdings,
            username=username,
            api_key=api_key,
            as_of=as_of,
            client=client, force_refresh=force_refresh,
        )
    except Exception:
        intelligence = summary.get("dividend_intelligence")
        if not isinstance(intelligence, dict):
            return
        intelligence["high_dividend"] = {
            "schema_version": 1,
            "as_of_date": as_of.isoformat(),
            "source_status": "source_unavailable",
            "source": "official_valueup_disclosure",
            "source_label": "공식 기업가치 제고 계획 공시",
            "kind_reference_url": (
                KIND_HIGH_DIVIDEND_URL
                if "KIND_HIGH_DIVIDEND_URL" in locals()
                else "https://kind.krx.co.kr/valueup/dividend.do?method=valueupHighDividendMain"
            ),
            "company_self_determination": True,
            "wealth_inferred": False,
            "absence_means_unqualified": False,
            "tax_special_treatment_automatically_applied": False,
            "screening_only": True,
        }
