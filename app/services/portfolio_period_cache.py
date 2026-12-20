"""Resolve dashboard period-rate settings and initialize their compatibility cache."""
from __future__ import annotations
import json
import math
from pathlib import Path
from typing import Any

from app.services.financial_json import financial_lock
from app.services.secure_files import atomic_write_private_json


def valid_period_rates(value: Any) -> bool:
    return isinstance(value, dict) and all(
        isinstance(code, str) and isinstance(periods, dict) and all(
            isinstance(period, str) and isinstance(rate, (int, float))
            and not isinstance(rate, bool) and math.isfinite(rate)
            for period, rate in periods.items()
        )
        for code, periods in value.items()
    )


def resolve_period_rates(data: dict[str, Any], cache_file: Path) -> dict[str, dict[str, float]]:
    rates = data.get("settings", {}).get("period_rates", {})
    if not valid_period_rates(rates):
        rates = {}
    if not rates and cache_file.exists():
        try:
            cached = json.loads(cache_file.read_text(encoding="utf-8"))
            if valid_period_rates(cached):
                rates = cached
                data.setdefault("settings", {})["period_rates"] = rates
        except Exception:
            pass
    elif rates and not cache_file.exists():
        try:
            with financial_lock(cache_file):
                if not cache_file.exists():
                    atomic_write_private_json(cache_file, rates, indent=2)
        except Exception:
            # Period data is still available from settings when optional caching fails.
            pass
    return rates
