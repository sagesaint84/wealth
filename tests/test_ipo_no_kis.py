"""Public IPO refresh uses Npay without broker credentials or KIS requests."""
from __future__ import annotations

import ast
import json
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest

from app.services.ipo import refresh_adapter
from app.services.ipo.source_discovery import _unique_name_match
from app.services.ipo.store import read_market_store


GENERAL = {
    "company_name": "합성테크", "stock_code": "123456", "listing_track": "general",
    "market": "KOSDAQ", "subscription_start": "2026-10-05",
    "subscription_end": "2026-10-06", "expected_listing_date": "2026-10-15",
    "final_offer_price": 24000,
}


@pytest.fixture
def public_sources(tmp_path):
    market_file = tmp_path / "market.json"
    market_file.write_text(json.dumps({"schema_version": 1, "ipos": []}), encoding="utf-8")
    npay = MagicMock()
    npay.fetch_upcoming_ipos.return_value = [dict(GENERAL)]
    with patch("app.services.ipo.store.get_market_file", return_value=market_file), \
         patch("app.services.ipo.store.get_ipo_data_dir", return_value=tmp_path), \
         patch("app.services.ipo.source_discovery.NpayIpoClient", return_value=npay):
        yield market_file, npay


@pytest.mark.parametrize("refresh", [refresh_adapter.refresh_ipo_market,
                                      refresh_adapter.refresh_ipo_market_enriched])
def test_public_refresh_uses_npay_without_kis(public_sources, refresh):
    _, npay = public_sources
    with patch("app.services.kis_openapi.KISOpenAPI") as kis, \
         patch("app.services.user_openapi.get_user_openapi_config") as credentials, \
         patch("app.services.ipo.source_discovery.KindClient") as kind:
        result = refresh(username="fixture", target_date_str="2026-10-04")
    assert result["mode"] == "npay_only"
    npay.fetch_upcoming_ipos.assert_called_once_with(target_date_str="2026-10-04")
    kind.assert_not_called()
    kis.assert_not_called()
    credentials.assert_not_called()
    assert read_market_store()["ipos"]


def test_failed_npay_preserves_existing_ipo(public_sources):
    path, npay = public_sources
    existing = dict(GENERAL, ipo_id="retained", sources={"kis": {"schedule_source": "historical"}})
    path.write_text(json.dumps({"schema_version": 1, "ipos": [existing]}), encoding="utf-8")
    npay.fetch_upcoming_ipos.side_effect = RuntimeError("synthetic failure")
    with patch("app.services.kis_openapi.KISOpenAPI") as kis:
        result = refresh_adapter.refresh_ipo_market(username="fixture", target_date_str="2026-10-04")
    assert result["status"] == "preserved"
    assert result["sources"]["npay"].startswith("source_error")
    assert read_market_store()["ipos"][0]["sources"]["kis"] == existing["sources"]["kis"]
    kis.assert_not_called()


@pytest.mark.parametrize("change", [
    {"subscription_end": "2026-10-07"}, {"final_offer_price": 3000},
    {"company_name": "KB스팩35호"}, {"stock_code": "654321"},
])
def test_spac_alias_does_not_merge_another_offering(change):
    old = dict(GENERAL, company_name="케이비제34호기업인수목적", listing_track="spac", final_offer_price=2000)
    incoming = dict(old, company_name="KB스팩34호")
    incoming.update(change)
    assert _unique_name_match(incoming, [old]) is None


def test_no_ipo_kis_network_references_or_obsolete_client_methods():
    root = Path(__file__).resolve().parents[1]
    banned = ("KISOpenAPI", "fetch_ipo_subscription_schedule", "fetch_listing_schedule",
              "KIS_IPO_PUB_OFFER_PATH", "KIS_LIST_INFO_PATH")
    for path in (root / "app/services/ipo").rglob("*.py"):
        source = path.read_text(encoding="utf-8")
        assert not any(word in source for word in banned), path.name
    current = (root / "app/services/kis_openapi.py").read_text(encoding="utf-8")
    removed = {"_validate_ksdinfo_body", "_fetch_ksdinfo_pages", "fetch_ipo_subscription_schedule",
               "fetch_listing_schedule", "fetch_multiple_domestic_stock_info", "fetch_domestic_stock_info"}
    klass = next(node for node in ast.parse(current).body
                 if isinstance(node, ast.ClassDef) and node.name == "KISOpenAPI")
    assert not removed.intersection(node.name for node in klass.body
                                    if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)))
