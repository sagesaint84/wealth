import asyncio
from datetime import date
from unittest.mock import AsyncMock, patch

from app.services.dividend_official_attachments import (
    _attach_dividend_intelligence,
    _attach_high_dividend_qualification,
    _attach_portfolio_after_tax,
)


def test_derived_views_preserve_base_on_failure():
    summary = {"holding_dividends": [{"code": "005930", "annual_payout_krw": 100}]}
    day = date(2026, 12, 28)
    with patch("app.services.portfolio_dividend_after_tax.build_portfolio_after_tax_dividend_summary", side_effect=ValueError):
        _attach_portfolio_after_tax(summary, [])
    with patch("app.services.dividend_intelligence.build_dividend_intelligence_summary", side_effect=ValueError):
        _attach_dividend_intelligence(summary, [], username="test", as_of=day)
    assert summary["portfolio_after_tax"]["calculation_status"] == "unavailable"
    assert summary["dividend_intelligence"]["unavailable"] is True
    assert summary["holding_dividends"][0]["annual_payout_krw"] == 100


def test_qualification_failure_preserves_unconfirmed_tax_status():
    summary = {"dividend_intelligence": {"instruments": []}}
    with patch("app.services.high_dividend_qualification.enrich_dividend_intelligence_with_high_dividend_qualification", new=AsyncMock(side_effect=ValueError)):
        asyncio.run(_attach_high_dividend_qualification(summary, [], username="test", api_key=None,
                                                       as_of=date(2026, 12, 28), client=None))
    status = summary["dividend_intelligence"]["high_dividend"]
    assert status["source_status"] == "source_unavailable"
    assert status["tax_special_treatment_automatically_applied"] is False
