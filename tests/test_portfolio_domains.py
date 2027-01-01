from app.services.financial_json import read_financial_json, write_financial_json, financial_lock
from app.services.portfolio_domains import MARKER
import json
import pytest


def test_legacy_portfolio_migrates_on_write_and_roundtrips(tmp_path):
    path = tmp_path / "portfolio.json"
    original = {"accounts": [], "holdings": [], "bank_accounts": [{"id": "b"}],
                "settings": {"ipo": {"applications": {"x": {"value": 3}}},
                             "wealth_planning": {"history": [{"value": 5}]}}}
    path.write_text(json.dumps(original), encoding="utf-8")
    assert read_financial_json(path) == original
    write_financial_json(path, original)
    raw = json.loads(path.read_text(encoding="utf-8"))
    assert MARKER in raw and "bank_accounts" not in raw
    assert "ipo" not in raw["settings"]
    assert read_financial_json(path) == original
    changed = read_financial_json(path)
    changed["settings"]["ipo"]["applications"]["x"]["value"] = 9
    write_financial_json(path, changed)
    assert read_financial_json(path) == changed


def test_missing_domain_fails_closed(tmp_path):
    path = tmp_path / "portfolio.json"
    write_financial_json(path, {"settings": {"ipo": {"applications": {}}}})
    next((tmp_path / ".portfolio-domains").glob("*.json")).unlink()
    with pytest.raises(Exception, match="PORTFOLIO_DOMAIN_UNREADABLE"):
        read_financial_json(path)
    with pytest.raises(Exception, match="PORTFOLIO_DOMAIN_UNREADABLE"):
        write_financial_json(path, {"settings": {}})
