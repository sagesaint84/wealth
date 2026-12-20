from __future__ import annotations

import datetime
import json
import math
import logging
from threading import RLock
from pathlib import Path
from typing import Any
import httpx
from app.services.secure_files import atomic_write_private_json
from app.services.financial_json import financial_lock
from app.services.historical_fx_lookup import legacy_fx_quote
from app.services.test_safety import assert_write_allowed
from app.services.network_policy import external_network_allowed

logger = logging.getLogger(__name__)

ROOT_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT_DIR / "data"
FX_CACHE_FILE = DATA_DIR / "historical_fx_cache.json"

_HISTORICAL_FX_MAP: dict[str, float] = {}
_LAST_FETCH_TIME: datetime.datetime | None = None
_FX_CACHE_LOCK = RLock()


def _read_fx_file() -> dict[str, float]:
    if not FX_CACHE_FILE.exists():
        return {}
    with FX_CACHE_FILE.open("r", encoding="utf-8") as stream:
        data = json.load(stream)
    if not isinstance(data, dict):
        raise ValueError("Invalid historical FX cache")
    validated = {}
    for key, value in data.items():
        if not isinstance(key, str):
            raise ValueError("Invalid historical FX date")
        day = datetime.date.fromisoformat(key)
        if day.isoformat() != key or isinstance(value, bool):
            raise ValueError("Invalid historical FX quote")
        rate = float(value)
        if not math.isfinite(rate) or rate <= 0:
            raise ValueError("Invalid historical FX amount")
        validated[key] = rate
    return validated


def load_cached_fx() -> dict[str, float]:
    global _HISTORICAL_FX_MAP
    with _FX_CACHE_LOCK:
        if _HISTORICAL_FX_MAP:
            return dict(_HISTORICAL_FX_MAP)

        DATA_DIR.mkdir(parents=True, exist_ok=True)
        if FX_CACHE_FILE.exists():
            try:
                _HISTORICAL_FX_MAP = _read_fx_file()
                return dict(_HISTORICAL_FX_MAP)
            except Exception as e:
                logger.warning(f"환율 캐시 파일 로드 실패: {e}")
        return {}


def save_cached_fx(fx_map: dict[str, float]) -> bool:
    global _HISTORICAL_FX_MAP
    assert_write_allowed(FX_CACHE_FILE)
    with _FX_CACHE_LOCK:
        try:
            with financial_lock(FX_CACHE_FILE):
                # Re-read disk within the cross-process lock before merging new quotes.
                try:
                    disk_rates = _read_fx_file()
                except (ValueError, TypeError, OverflowError):
                    # Replace malformed cache only after validating the complete replacement.
                    disk_rates = {}
                merged = {**_HISTORICAL_FX_MAP, **disk_rates, **fx_map}
                for day, value in merged.items():
                    if not isinstance(day, str) or datetime.date.fromisoformat(day).isoformat() != day:
                        raise ValueError("Invalid historical FX date")
                    if isinstance(value, bool) or not math.isfinite(float(value)) or float(value) <= 0:
                        raise ValueError("Invalid historical FX quote")
                atomic_write_private_json(FX_CACHE_FILE, merged, indent=2)
                _HISTORICAL_FX_MAP = merged
            return True
        except Exception as e:
            logger.warning(f"환율 캐시 파일 저장 실패: {e}")
            return False


def _merge_daily_chart_rates(result: dict, fx_map: dict[str, float]) -> None:
    """Merge Yahoo daily closes using the existing KST date convention."""
    timestamps = result.get("timestamp", [])
    quotes = result.get("indicators", {}).get("quote", [{}])[0].get("close", [])
    for ts, close in zip(timestamps, quotes):
        if ts and close and float(close) > 0:
            day = (datetime.datetime.fromtimestamp(ts, tz=datetime.timezone.utc) + datetime.timedelta(hours=9)).strftime("%Y-%m-%d")
            fx_map[day] = round(float(close), 2)


async def sync_historical_fx() -> dict[str, float]:
    """야후 파이낸스에서 5년치 일별 환율(KRW=X)을 비동기로 수집하여 캐싱합니다."""
    global _LAST_FETCH_TIME
    if not external_network_allowed():
        return load_cached_fx()
    url = "https://query1.finance.yahoo.com/v8/finance/chart/KRW=X?interval=1d&range=5y"
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    }

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(url, headers=headers)
            if resp.status_code == 200:
                res_data = resp.json().get("chart", {}).get("result", [{}])[0]
                fx_map: dict[str, float] = {}
                _merge_daily_chart_rates(res_data, fx_map)
                if save_cached_fx(fx_map):
                    _LAST_FETCH_TIME = datetime.datetime.now()
                    logger.info(f"과거 환율 데이터 동기화 완료: 총 {len(fx_map)}일자 캐싱됨")
                return load_cached_fx()
    except Exception as e:
        logger.error(f"과거 환율 데이터 수집 실패: {e}")

    return load_cached_fx()


def get_historical_fx_quote(target_date: str, fallback: float = 1385.0) -> tuple[float, str | None, str]:
    """
    특정 일자(YYYY-MM-DD)의 종가 환율을 반환합니다.
    휴일/주말인 경우 직전 가장 최근 영업일의 환율을 반환합니다.
    """
    fx_map = load_cached_fx()
    if not fx_map and external_network_allowed():
        try:
            url = "https://query1.finance.yahoo.com/v8/finance/chart/KRW=X?interval=1d&range=5y"
            headers = {"User-Agent": "Mozilla/5.0"}
            r = httpx.get(url, headers=headers, timeout=5.0)
            if r.status_code == 200:
                res = r.json().get("chart", {}).get("result", [{}])[0]
                fetched_rates: dict[str, float] = {}
                _merge_daily_chart_rates(res, fetched_rates)
                save_cached_fx(fetched_rates)
                fx_map = load_cached_fx()
        except Exception:
            pass

    return legacy_fx_quote(fx_map, target_date, fallback)


def get_historical_fx_rate(target_date: str, fallback: float = 1385.0) -> float:
    """Compatibility numeric lookup; callers may use the quote result for provenance."""
    return get_historical_fx_quote(target_date, fallback)[0]


def historical_fx_quotes_for_dates(target_dates) -> dict[str, tuple[float, str] | None]:
    """Resolve cached rates on or before each date without network I/O."""
    from app.services.historical_fx_lookup import quotes_on_or_before
    target_dates = tuple(target_dates)
    if not target_dates:
        return {}
    return quotes_on_or_before(load_cached_fx(), target_dates)


def lookup_historical_fx_strict(target_date: str) -> tuple[float, str] | None:
    """Return the latest cached rate on or before the date, without fallback."""
    return historical_fx_quotes_for_dates([target_date])[target_date]
