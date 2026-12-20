import asyncio
from contextlib import nullcontext
from datetime import datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest

from app.services.fx_validation import valid_usd_krw_rate
from app.services.portfolio_price_refresh import create_portfolio_price_refresh


@pytest.mark.parametrize("value", [None, False, 0, -1, float("nan"), float("inf"), "bad"])
def test_invalid_quotes_are_not_current_rates(value):
    assert valid_usd_krw_rate(value) is None


def test_failed_refresh_preserves_existing_rate():
    data = {"settings": {"fx_rates": {"USD": 1320}, "exchange_rates": {"USD": 1320}}, "holdings": []}
    runtime = SimpleNamespace(read_portfolio=Mock(return_value=data), write_portfolio=Mock(),
                              fetch_fx_rate_usd_krw=AsyncMock(return_value=float("nan")),
                              financial_user_locks=lambda *args: nullcontext())
    _, refresh = create_portfolio_price_refresh(runtime)
    result = asyncio.run(refresh("test"))
    assert result["warnings"] == ["FX_UNAVAILABLE"]
    assert data["settings"]["fx_rates"]["USD"] == 1320
    runtime.write_portfolio.assert_not_called()


def test_successful_refresh_updates_both_rate_stores():
    data = {"settings": {"fx_rates": {"USD": 1320}, "exchange_rates": {"USD": 1320}}}
    runtime = SimpleNamespace(read_portfolio=Mock(return_value=data), write_portfolio=Mock(),
                              fetch_fx_rate_usd_krw=AsyncMock(return_value=1400),
                              financial_user_locks=lambda *args: nullcontext(), datetime=datetime)
    _, refresh = create_portfolio_price_refresh(runtime)
    assert asyncio.run(refresh("test"))["rate"] == 1400
    assert data["settings"]["fx_rates"]["USD"] == data["settings"]["exchange_rates"]["USD"] == 1400
    assert data["settings"]["fx_info"]["rate"] == 1400
    runtime.write_portfolio.assert_called_once()
from app.services import dividend_records as dividends


def test_historical_recalculation_preserves_provider_and_missing_quotes(monkeypatch):
    records = [
        {"currency": "USD", "date": "2026-01-01", "amount": 10, "amount_krw": 1234, "source": "toss"},
        {"currency": "USD", "date": "2026-01-02", "amount": 10, "amount_krw": 1250, "source": "manual"},
        {"currency": "USD", "date": "2026-01-03", "amount": 10, "amount_krw": 1250, "source": "manual"},
        {"currency": "USD", "date": "2026-01-03", "amount": 10, "amount_krw": 999,
         "source": "manual", "source_meta": {"amount_krw_semantics": "provider"}},
    ]
    writes = []
    monkeypatch.setattr(dividends, "read_dividend_records", lambda user: records)
    monkeypatch.setattr(dividends, "write_dividend_records", lambda rows, user: writes.append(rows))
    monkeypatch.setattr(dividends, "lookup_historical_fx_strict",
                        lambda date: (1300, "2026-01-02") if date == "2026-01-03" else None)
    assert dividends.recalculate_dividend_historical_fx.__wrapped__("test") == 1
    assert [r["amount_krw"] for r in records] == [1234, 1250, 13000, 999]
    assert records[2]["source_meta"]["fx_date"] == "2026-01-02"
    assert len(writes) == 1
