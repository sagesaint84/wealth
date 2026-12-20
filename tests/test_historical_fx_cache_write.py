from contextlib import nullcontext
from unittest.mock import patch

from app.services import historical_fx


def test_failed_fx_cache_write_keeps_prior_memory():
    previous = {"2026-01-01": 1400.0}
    with (
        patch.object(historical_fx, "_HISTORICAL_FX_MAP", previous.copy()),
        patch.object(historical_fx, "assert_write_allowed"),
        patch.object(historical_fx, "financial_lock", side_effect=lambda _: nullcontext()),
        patch.object(historical_fx, "_read_fx_file", return_value={}),
        patch.object(historical_fx, "atomic_write_private_json", side_effect=OSError("write failed")),
    ):
        assert historical_fx.save_cached_fx({"2026-01-02": 1410.0}) is False
        assert historical_fx.load_cached_fx() == previous


def test_fx_cache_write_merges_new_rates_and_returns_independent_snapshot():
    previous = {"2026-01-01": 1400.0}
    with (
        patch.object(historical_fx, "_HISTORICAL_FX_MAP", previous.copy()),
        patch.object(historical_fx, "assert_write_allowed"),
        patch.object(historical_fx, "financial_lock", side_effect=lambda _: nullcontext()),
        patch.object(historical_fx, "_read_fx_file", return_value={}),
        patch.object(historical_fx, "atomic_write_private_json") as writer,
    ):
        assert historical_fx.save_cached_fx({"2026-01-02": 1410.0}) is True
        expected = {**previous, "2026-01-02": 1410.0}
        writer.assert_called_once_with(historical_fx.FX_CACHE_FILE, expected, indent=2)
        snapshot = historical_fx.load_cached_fx()
        snapshot.clear()
        assert historical_fx.load_cached_fx() == expected

def test_fx_cache_merge_preserves_rates_written_by_another_worker():
    with (
        patch.object(historical_fx, "_HISTORICAL_FX_MAP", {"2026-01-01": 1400.0}),
        patch.object(historical_fx, "assert_write_allowed"),
        patch.object(historical_fx, "financial_lock", side_effect=lambda _: nullcontext()),
        patch.object(historical_fx, "_read_fx_file", return_value={"2026-01-02": 1410.0}),
        patch.object(historical_fx, "atomic_write_private_json") as writer,
    ):
        assert historical_fx.save_cached_fx({"2026-01-03": 1420.0})
        assert writer.call_args.args[1] == {"2026-01-01": 1400.0, "2026-01-02": 1410.0, "2026-01-03": 1420.0}


def test_legacy_fx_quote_provenance_preserves_legacy_amounts():
    from app.services.historical_fx_lookup import legacy_fx_quote
    rates = {"2026-01-05": 1300.0, "2026-01-07": 1310.0}
    assert legacy_fx_quote(rates, "2026-01-06", 1385.0) == (1300.0, "2026-01-05", "historical_fx_cache")
    assert legacy_fx_quote(rates, "2026-01-04", 1385.0) == (1300.0, "2026-01-05", "future_fallback")
    assert legacy_fx_quote({}, "2026-01-06", 1385.0) == (1385.0, None, "default_fallback")


def test_fx_cache_rejects_invalid_quote_on_disk(tmp_path):
    import pytest
    path = tmp_path / "historical_fx_cache.json"
    with patch.object(historical_fx, "FX_CACHE_FILE", path):
        for text in ('[]', '{"2026-01-01": NaN}', '{"2026-01-01": -1}', '{"invalid": 1400}'):
            path.write_text(text, encoding="utf-8")
            with pytest.raises((ValueError, TypeError)):
                historical_fx._read_fx_file()


def test_valid_collection_recovers_corrupt_cache(tmp_path):
    path = tmp_path / "historical_fx_cache.json"
    path.write_text("invalid", encoding="utf-8")
    with patch.object(historical_fx, "FX_CACHE_FILE", path), patch.object(historical_fx, "_HISTORICAL_FX_MAP", {"2026-01-01": 1400.0}):
        assert historical_fx.save_cached_fx({"2026-01-02": 1410.0})
        assert historical_fx._read_fx_file() == {"2026-01-01": 1400.0, "2026-01-02": 1410.0}


def test_invalid_collection_preserves_corrupt_file_and_memory(tmp_path):
    path = tmp_path / "historical_fx_cache.json"
    path.write_text("invalid", encoding="utf-8")
    with patch.object(historical_fx, "FX_CACHE_FILE", path), patch.object(historical_fx, "_HISTORICAL_FX_MAP", {"2026-01-01": 1400.0}):
        assert not historical_fx.save_cached_fx({"2026-01-02": float("nan")})
        assert path.read_text(encoding="utf-8") == "invalid"
        assert historical_fx._HISTORICAL_FX_MAP == {"2026-01-01": 1400.0}
