from unittest.mock import patch

from app.services import historical_fx


def test_failed_fx_cache_write_keeps_prior_memory():
    previous = {"2026-01-01": 1400.0}
    with (
        patch.object(historical_fx, "_HISTORICAL_FX_MAP", previous.copy()),
        patch.object(historical_fx, "assert_write_allowed"),
        patch.object(historical_fx, "atomic_write_private_json", side_effect=OSError("write failed")),
    ):
        assert historical_fx.save_cached_fx({"2026-01-02": 1410.0}) is False
        assert historical_fx.load_cached_fx() == previous


def test_fx_cache_write_merges_new_rates_and_returns_independent_snapshot():
    previous = {"2026-01-01": 1400.0}
    with (
        patch.object(historical_fx, "_HISTORICAL_FX_MAP", previous.copy()),
        patch.object(historical_fx, "assert_write_allowed"),
        patch.object(historical_fx, "atomic_write_private_json") as writer,
    ):
        assert historical_fx.save_cached_fx({"2026-01-02": 1410.0}) is True
        expected = {**previous, "2026-01-02": 1410.0}
        writer.assert_called_once_with(historical_fx.FX_CACHE_FILE, expected, indent=2)
        snapshot = historical_fx.load_cached_fx()
        snapshot.clear()
        assert historical_fx.load_cached_fx() == expected
