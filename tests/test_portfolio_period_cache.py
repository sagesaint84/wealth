import json

from app.services.portfolio_period_cache import resolve_period_rates


def test_period_cache_prefers_settings_and_preserves_existing_file(tmp_path):
    path = tmp_path / "period_rates.json"
    path.write_text(json.dumps({"A": {"1w": 5}}), encoding="utf-8")
    data = {"settings": {"period_rates": {"B": {"1w": 4}}}}

    assert resolve_period_rates(data, path) == {"B": {"1w": 4}}
    assert json.loads(path.read_text(encoding="utf-8")) == {"A": {"1w": 5}}


def test_invalid_period_cache_does_not_replace_dashboard_settings(tmp_path):
    path = tmp_path / "period_rates.json"
    path.write_text("[]", encoding="utf-8")
    data = {"settings": {}}

    assert resolve_period_rates(data, path) == {}
    assert data == {"settings": {}}


def test_period_cache_loads_valid_legacy_file(tmp_path):
    path = tmp_path / "period_rates.json"
    path.write_text(json.dumps({"A": {"1w": 5}}), encoding="utf-8")
    data = {"settings": {}}

    assert resolve_period_rates(data, path) == {"A": {"1w": 5}}
    assert data["settings"]["period_rates"] == {"A": {"1w": 5}}


def test_nested_nonfinite_period_rate_is_rejected(tmp_path):
    path = tmp_path / "period_rates.json"
    path.write_text('{"A": {"1w": NaN}}', encoding="utf-8")
    assert resolve_period_rates({"settings": {}}, path) == {}
