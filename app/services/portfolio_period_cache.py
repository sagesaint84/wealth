"""Resolve dashboard period-rate settings and initialize their compatibility cache."""
from __future__ import annotations
import json
from pathlib import Path
from typing import Any

from app.services.financial_json import financial_lock
from app.services.secure_files import atomic_write_private_json


def resolve_period_rates(data: dict[str, Any], cache_file: Path) -> dict[str, dict[str, float]]:
    rates = data.get("settings", {}).get("period_rates", {})
    if not isinstance(rates, dict):
        rates = {}
    if not rates and cache_file.exists():
        try:
            cached = json.loads(cache_file.read_text(encoding="utf-8"))
            if isinstance(cached, dict):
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
