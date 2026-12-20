"""Wealth IPO Orchestrator Service.

Coordinates:
1. source availability check (KIND, DART, KRX)
2. routine KIND schedule discovery
3. DART structured/filing information
4. DART parsed features
5. Post-listing KRX actual data
6. reconcile with market store
7. canonical feature calculation
8. score calculation
9. untouched application freeze (only for closed subscriptions)
10. schedule / score change detection
11. notification candidates
12. atomic market save
13. Telegram notification dispatch (dry-run supported)
"""

from __future__ import annotations

from datetime import datetime, timezone, timedelta
import copy
from contextlib import contextmanager
import logging
import os
import re
import threading
from typing import Any

KST = timezone(timedelta(hours=9))

from app.services.ipo.applications import (
    freeze_untouched_ipo_application,
    get_user_applications,
)
from app.services.ipo.dart_client import (
    DartAuthError,
    DartClient,
    DartClientError,
    DartRateLimitError,
    extract_document_text_from_zip,
    select_point_in_time_filing,
)
from app.services.ipo.dart_parser import DartSemanticParser
from app.services.ipo.kind_client import KindClient
from app.services.ipo.identity import is_spac_ipo, normalize_company_name
from app.services.ipo.krx_client import KrxClient, KrxClientError, KrxParserError
from app.services.ipo.naver_client import NaverIpoClient, NaverIpoClientError
from app.services.network_policy import ExternalNetworkDisabled
from app.services.ipo.normalize import normalize_equity_registration_response
from app.services.ipo.notifier import IpoTelegramNotifier
from app.services.ipo.score import calculate_wealth_ipo_score
from app.services.ipo.store import (
    read_market_store,
    merge_ipo_record,
    write_market_store,
)

logger = logging.getLogger(__name__)
_REFRESH_THREAD_LOCK = threading.Lock()


class IpoRefreshAlreadyRunning(RuntimeError):
    pass


def _clear_spac_offer_bands(ipos: list[dict[str, Any]]) -> int:
    """Remove stale general-IPO offer-band data from SPAC market records.

    The operation is idempotent and only touches the canonical offer-band
    fields and their provenance. Other DART enrichment remains available.
    """
    cleaned = 0
    for ipo in ipos:
        if not is_spac_ipo(ipo):
            continue
        changed = False
        for field in ("offer_band_low", "offer_band_high"):
            if field in ipo:
                ipo.pop(field, None)
                changed = True
        sources = ipo.get("sources")
        if isinstance(sources, dict):
            for field in ("offer_band_low", "offer_band_high"):
                if field in sources:
                    sources.pop(field, None)
                    changed = True
        cleaned += int(changed)
    return cleaned


@contextmanager
def _refresh_file_lock():
    """Non-blocking advisory lock shared by API and host-process refreshes."""
    if not _REFRESH_THREAD_LOCK.acquire(blocking=False):
        raise IpoRefreshAlreadyRunning("IPO_REFRESH_ALREADY_RUNNING")
    from app.services.ipo.store import get_ipo_data_dir
    path = get_ipo_data_dir() / "market.refresh.lock"
    handle = None
    try:
        handle = open(path, "a+b")
        try:
            if os.name == "nt":
                import msvcrt
                handle.seek(0)
                if handle.tell() == 0:
                    handle.write(b"0")
                    handle.flush()
                handle.seek(0)
                msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(handle.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError as exc:
            raise IpoRefreshAlreadyRunning("IPO_REFRESH_ALREADY_RUNNING") from exc
        yield
    finally:
        try:
            if os.name == "nt":
                import msvcrt
                handle.seek(0); msvcrt.locking(handle.fileno(), msvcrt.LK_UNLCK, 1)
            else:
                import fcntl
                fcntl.flock(handle.fileno(), fcntl.LOCK_UN)
        except OSError:
            pass
        if handle is not None:
            handle.close()
        _REFRESH_THREAD_LOCK.release()


def _schedule_window(target_date_str: str) -> tuple[str, str]:
    """Return the current-month + next-month schedule window."""
    target = datetime.strptime(target_date_str, "%Y-%m-%d").date()
    start = target.replace(day=1)
    if start.month == 12:
        month_after_next = start.replace(year=start.year + 1, month=2, day=1)
    elif start.month == 11:
        month_after_next = start.replace(year=start.year + 1, month=1, day=1)
    else:
        month_after_next = start.replace(month=start.month + 2, day=1)
    end = month_after_next - timedelta(days=1)
    return start.isoformat(), end.isoformat()


def _kind_filing_window(target_date_str: str) -> tuple[str, str]:
    """KIND pubofrprogcom filters by filing date, not subscription/listing date."""
    target = datetime.strptime(target_date_str, "%Y-%m-%d").date()
    return (target - timedelta(days=365)).isoformat(), target.isoformat()


def _kind_item_relevant_to_schedule(item: dict[str, Any], from_date: str, to_date: str) -> bool:
    for key in (
        "demand_forecast_start", "demand_forecast_end",
        "subscription_start", "subscription_end", "payment_date",
        "refund_date", "expected_listing_date",
    ):
        value = str(item.get(key) or "")[:10]
        if value and from_date <= value <= to_date:
            return True
    return False


def _resolve_missing_dart_corp_codes(
    ipos: list[dict[str, Any]], corp_master: list[dict[str, Any]],
) -> int:
    """Resolve only unambiguous official DART identities without changing IPO identity.

    Stock-code equality is authoritative.  Name matching is intentionally a
    last resort and may only select exactly one normalized company name.
    """
    by_stock: dict[str, list[dict[str, Any]]] = {}
    by_name: dict[str, list[dict[str, Any]]] = {}
    for entry in corp_master:
        corp_code = str(entry.get("corp_code") or "").strip()
        corp_name = str(entry.get("corp_name") or entry.get("company_name") or "").strip()
        stock_code = str(entry.get("stock_code") or "").strip()
        if not corp_code or not corp_name:
            continue
        if stock_code:
            by_stock.setdefault(stock_code, []).append(entry)
        normalized_name = normalize_company_name(corp_name)
        if normalized_name:
            by_name.setdefault(normalized_name, []).append(entry)

    resolved = 0
    observed_at = datetime.now(KST).isoformat()
    for ipo in ipos:
        if str(ipo.get("corp_code") or "").strip():
            continue
        stock_code = str(ipo.get("stock_code") or "").strip()
        matches = by_stock.get(stock_code, []) if stock_code else []
        if len(matches) == 1:
            match_type = "stock_code"
        elif len(matches) > 1:
            # An ambiguous stock-code master record is never recoverable by
            # the weaker name match.
            continue
        else:
            normalized_name = normalize_company_name(str(ipo.get("company_name") or ""))
            matches = by_name.get(normalized_name, []) if normalized_name else []
            match_type = "company_name_fallback"
        if len(matches) != 1:
            continue
        corp_code = str(matches[0].get("corp_code") or "").strip()
        if not corp_code:
            continue
        ipo["corp_code"] = corp_code
        sources = ipo.setdefault("sources", {})
        sources["dart_corp_code"] = {
            "source": "corpCode.xml",
            "match_type": match_type,
            "observed_at": observed_at,
        }
        resolved += 1
    return resolved


def _dart_error_code(exc: Exception) -> str:
    if isinstance(exc, DartAuthError):
        return "AUTH_ERROR"
    if isinstance(exc, DartRateLimitError):
        return "RATE_LIMIT"
    return "NETWORK_ERROR"


def run_ipo_daily_pipeline(
    kind_client: KindClient | None = None,
    krx_client: KrxClient | None = None,
    dart_client: DartClient | None = None,
    notifier: IpoTelegramNotifier | None = None,
    target_date_str: str | None = None,
    dry_run: bool = False,
    username: str | None = None,
    naver_client: NaverIpoClient | None = None,
    market_only: bool = False,
    user_side_effects: bool = True,
    kind_schedule_snapshot: dict[str, Any] | None = None,
) -> dict[str, Any]:
    with _refresh_file_lock():
        return _run_ipo_daily_pipeline(
            kind_client=kind_client, krx_client=krx_client, dart_client=dart_client,
            notifier=notifier, target_date_str=target_date_str, dry_run=dry_run,
            username=username, naver_client=naver_client,
            market_only=market_only, user_side_effects=user_side_effects,
            kind_schedule_snapshot=kind_schedule_snapshot,
        )


def _run_ipo_daily_pipeline(
    kind_client: KindClient | None = None, krx_client: KrxClient | None = None,
    dart_client: DartClient | None = None, notifier: IpoTelegramNotifier | None = None,
    target_date_str: str | None = None, dry_run: bool = False, username: str | None = None,
    naver_client: NaverIpoClient | None = None,
    market_only: bool = False, user_side_effects: bool = True,
    kind_schedule_snapshot: dict[str, Any] | None = None,
) -> dict[str, Any]:
    from app.services.ipo.daily_pipeline import _run_ipo_daily_pipeline as operation
    return operation(kind_client, krx_client, dart_client, notifier, target_date_str, dry_run, username, naver_client, market_only, user_side_effects, kind_schedule_snapshot)


def refresh_ipo_market(*, username: str | None = None, target_date_str: str | None = None,
                       kind_schedule_snapshot: dict[str, Any] | None = None) -> dict[str, Any]:
    """Refresh only shared IPO market data; never notify or mutate applications."""
    return run_ipo_daily_pipeline(
        username=username,
        target_date_str=target_date_str,
        market_only=True,
        kind_schedule_snapshot=kind_schedule_snapshot,
    )


def refresh_ipo_market_enriched(
    *, username: str | None = None, target_date_str: str | None = None,
    kind_schedule_snapshot: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Refresh and score the shared market store without user-domain effects.

    ``username`` is only a credential-resolution context for shared sources.
    This mode never reads or mutates IPO applications and never sends event
    notifications.
    """
    return run_ipo_daily_pipeline(
        username=username,
        target_date_str=target_date_str,
        market_only=False,
        user_side_effects=False,
        kind_schedule_snapshot=kind_schedule_snapshot,
    )
