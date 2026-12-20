"""Wealth Daily Close Automation Service.

Pure business service extracted from the legacy wealth-daily-close host shell.
Performs broker sync, price/FX refresh, dashboard compilation, snapshot
persistence (stock records + net-worth history for all owners), summary
generation, and user-scoped multi-channel outbound notifications.
"""

from __future__ import annotations

import json
import logging
from datetime import datetime, timedelta, timezone
from decimal import Decimal, localcontext
from typing import Any, Callable
from app.services.telegram_config import TelegramConfig, resolve_telegram_config
from app.services.telegram_management import send_telegram_message, TelegramManagementError
from app.services.notifications.models import NotificationEvent, NotificationSendResult
from app.services.notifications.service import UserNotificationService
from app.services.user_manager import get_user_by_name

from app.services.automation.account_pre_sync import read_pre_sync_for_close, as_kst

from app.services.automation.daily_close_summary import (
    _number, _first_number, _won, _journal_summary_lines, build_daily_close_summary,
)

logger = logging.getLogger(__name__)

KST = timezone(timedelta(hours=9))


def read_daily_journal_summary(username: str, user_id: str, today: str, runtime: Any) -> dict[str, Any]:
    """Read only the current user's authorized, saved orders for the KST order date."""
    from app.services import trade_journal_store as store

    context = store.scope(runtime, username)
    doc = store.read(username, user_id)
    totals = {side: {"count": 0, "amounts": {}, "unknown": set()} for side in ("buy", "sell")}
    for row in doc["trades"]:
        if row["order_day"] != today or not store.allowed(row, context):
            continue
        entry = totals[row["side"]]
        entry["count"] += 1
        currency = row["currency"]
        if row["amount"] is None:
            entry["unknown"].add(currency)
        else:
            with localcontext() as ctx:
                ctx.prec = 60 + len(str(len(doc["trades"])))
                entry["amounts"][currency] = entry["amounts"].get(currency, Decimal(0)) + Decimal(row["amount"])
    return totals


def send_daily_close_telegram(
    username: str,
    message: str,
    *,
    config: TelegramConfig | None = None,
    transport: Callable[..., Any] | None = None,
) -> dict[str, Any]:
    """Send daily close summary via user's resolved Telegram configuration.

    Non-fatal: network errors or missing configuration never raise, and
    credentials are never leaked.
    """
    cfg = config or resolve_telegram_config(username)
    if not cfg.enabled:
        return {
            "telegram_sent": False,
            "status": "disabled",
            "error": None,
        }
    if not cfg.outbound_configured:
        return {
            "telegram_sent": False,
            "status": "unconfigured",
            "error": None,
        }

    try:
        if transport is not None:
            transport(cfg, message)
        else:
            send_telegram_message(cfg, message)
        return {
            "telegram_sent": True,
            "status": "sent",
            "error": None,
        }
    except Exception:
        logger.warning("Daily close Telegram send failed for %s", username)
        return {
            "telegram_sent": False,
            "status": "failed",
            "error": "TELEGRAM_SEND_FAILED",
        }



def _compact_daily_close_kakao(message: str) -> str:
    """Build a useful <=200 character Kakao summary from the full close message."""
    lines = [line.strip() for line in message.splitlines() if line.strip()]
    selected: list[str] = []
    for line in lines:
        candidate = "\n".join([*selected, line])
        if len(candidate) <= 200:
            selected.append(line)
            continue
        break
    compact = "\n".join(selected).strip()
    if compact:
        return compact
    raw = message.strip()
    return raw if len(raw) <= 200 else raw[:199].rstrip() + "…"


class _InjectedTelegramSender:
    """Telegram sender adapter for the legacy daily-close transport test hook."""

    provider_name = "telegram"

    def __init__(
        self,
        config: TelegramConfig,
        transport: Callable[..., Any],
    ) -> None:
        self._config = config
        self._transport = transport

    def is_configured(self) -> bool:
        return bool(self._config.outbound_configured)

    def send(self, event: NotificationEvent, **_kwargs: Any) -> NotificationSendResult:
        try:
            self._transport(self._config, event.body)
            return NotificationSendResult(success=True, provider="telegram")
        except Exception:
            # Never log exception objects because custom transports may include
            # credential-bearing URLs in their error text.
            logger.warning(
                "Daily close Telegram send failed for %s",
                self._config.username,
            )
            return NotificationSendResult(
                success=False,
                provider="telegram",
                retryable=True,
                error_code="TELEGRAM_SEND_FAILED",
            )


def _daily_close_provider_payload(
    *,
    sent: bool,
    status: str,
    retryable: bool = False,
    error: str | None = None,
) -> dict[str, Any]:
    """Compatibility payload used only by skip/fallback paths."""
    return {
        "sent": bool(sent),
        "status": status,
        "retryable": bool(retryable),
        "error": error,
    }


class _UnavailableTelegramSender:
    """Convert Telegram resolver failures into a stable configuration error."""

    provider_name = "telegram"

    def is_configured(self) -> bool:
        raise RuntimeError("telegram configuration unavailable")

    def send(self, event: NotificationEvent, **_kwargs: Any) -> NotificationSendResult:
        return NotificationSendResult(
            success=False,
            provider="telegram",
            retryable=False,
            error_code="CONFIGURATION_ERROR",
        )


def send_daily_close_notifications(
    username: str,
    message: str,
    *,
    today: str,
    telegram_transport: Callable[..., Any] | None = None,
    skip: bool = False,
) -> dict[str, Any]:
    """Dispatch daily-close summary through the common notification service."""
    providers = ("telegram", "discord", "kakao")
    if skip:
        skipped = {
            provider: _daily_close_provider_payload(
                sent=False,
                status="skipped",
            )
            for provider in providers
        }
        return {
            "telegram_sent": False,
            "status": "skipped",
            "error": None,
            "dispatch_status": "skipped",
            "notifications_sent_count": 0,
            "provider_results": skipped,
        }

    sender_overrides: dict[str, Any] = {}
    enabled_overrides: dict[str, bool] = {}
    telegram_credentials: tuple[str | None, str | int | None] | None = None

    if telegram_transport is not None:
        try:
            telegram_config = resolve_telegram_config(username)
        except Exception:
            logger.warning("Daily close Telegram configuration unavailable for user")
            sender_overrides["telegram"] = _UnavailableTelegramSender()
        else:
            sender_overrides["telegram"] = _InjectedTelegramSender(
                telegram_config,
                telegram_transport,
            )
            telegram_credentials = (
                telegram_config.bot_token,
                telegram_config.chat_id,
            )
            # Preserve the historical injected-transport contract used by tests
            # and custom callers. Production automatic delivery follows stored
            # UI switches.
            enabled_overrides["telegram"] = bool(telegram_config.enabled)

    service = UserNotificationService(
        username,
        telegram_credentials=telegram_credentials,
        telegram_resolver=resolve_telegram_config,
        sender_overrides=sender_overrides,
        enabled_overrides=enabled_overrides,
    )

    event = NotificationEvent(
        event_key=f"daily_close:{username}:{today}",
        event_type="daily_close_summary",
        body=message,
        username=username,
        title=f"Wealth 일일 마감 · {today}",
        metadata={"kakao_body": _compact_daily_close_kakao(message)},
    )
    report = service.dispatch(event)

    telegram_result = report.provider_results.get(
        "telegram",
        _daily_close_provider_payload(
            sent=False,
            status="failed",
            error="SEND_FAILED",
        ),
    )
    legacy_error: str | None
    if telegram_result["status"] != "failed":
        legacy_error = None
    elif telegram_result.get("error") == "CONFIGURATION_ERROR":
        legacy_error = "TELEGRAM_CONFIG_ERROR"
    else:
        legacy_error = "TELEGRAM_SEND_FAILED"

    return {
        "telegram_sent": telegram_result["sent"],
        # Legacy fields intentionally continue to describe the Telegram leg.
        "status": telegram_result["status"],
        "error": legacy_error,
        "dispatch_status": report.status,
        "notifications_sent_count": report.notifications_sent_count,
        "provider_results": report.provider_results,
    }


async def run_daily_close_for_user(
    username: str,
    *,
    now: datetime | None = None,
    telegram_transport: Callable[..., Any] | None = None,
    skip_telegram: bool = False,
) -> dict[str, Any]:
    """Execute end-to-end Wealth daily close processing for a specific user.

    Steps:
    1. account_sync: read persisted pre-sync metadata; never call account APIs
    2. price_refresh: refresh market prices and USD/KRW FX rates
    3. dashboard: compile full portfolio and asset dashboard
    4. dividend_forecast_snapshot: freeze the current enriched dividend forecast
    5. snapshot: persist stock records and net-worth snapshots for all owners
    6. summary: generate formatted human-readable summary
    7. notification: dispatch to enabled Telegram / Discord / Kakao providers

    Returns machine-readable result dictionary with status and metrics.
    """
    safe_user = (username or "").strip()
    if not safe_user:
        raise ValueError("username is required")

    user = get_user_by_name(safe_user)
    if not user:
        raise ValueError(f"사용자를 찾을 수 없습니다: {safe_user}")

    if now is not None:
        current_dt = as_kst(now)
    else:
        current_dt = datetime.now(KST)
    today = current_dt.date().isoformat()

    steps: dict[str, Any] = {}

    # 1. Consume completed account pre-sync metadata without provider fallback.
    sync_result = read_pre_sync_for_close(safe_user, now=current_dt)
    steps["account_sync"] = {
        "status": "degraded" if sync_result["degraded"] else "success",
        "source": "account_pre_sync", "result": sync_result,
    }

    # 2. price_refresh
    from app.main import refresh_prices_for_user
    try:
        price_result = await refresh_prices_for_user(safe_user)
        steps["price_refresh"] = {"status": "success", "result": price_result}
    except Exception as exc:
        logger.exception("Daily close price refresh failed for %s", safe_user)
        steps["price_refresh"] = {"status": "failed", "error": str(exc)}
        return {
            "ok": False,
            "status": "failed",
            "failed_step": "price_refresh",
            "username": safe_user,
            "date": today,
            "steps": steps,
            "error": f"price_refresh failed: {str(exc)}",
            "telegram_sent": False,
            "notification_status": "skipped",
        }

    # 3. dashboard
    from app.main import get_full_dashboard_for_user
    try:
        data = get_full_dashboard_for_user(username=safe_user, record_snapshots=False)
        steps["dashboard"] = {"status": "success"}
    except Exception as exc:
        logger.exception("Daily close dashboard compilation failed for %s", safe_user)
        steps["dashboard"] = {"status": "failed", "error": str(exc)}
        return {
            "ok": False,
            "status": "failed",
            "failed_step": "dashboard",
            "username": safe_user,
            "date": today,
            "steps": steps,
            "error": f"dashboard compilation failed: {str(exc)}",
            "telegram_sent": False,
            "notification_status": "skipped",
        }

    # 4. dividend forecast snapshot (independent and non-fatal)
    try:
        from app.services.dividend_forecast_snapshots import (
            build_dividend_forecast_snapshot,
            upsert_dividend_forecast_snapshot,
        )
        from app.services.web_finance import get_web_dividend_summary

        holdings = data.get("holdings") or []
        fx_rate = _number((data.get("fx_rates") or {}).get("USD"))
        if fx_rate <= 0:
            fx_rate = _number(price_result.get("fx_rate"))
        forecast = await get_web_dividend_summary(
            holdings,
            fx_rate=fx_rate,
            username=safe_user,
        )
        if not isinstance(forecast, dict) or forecast.get("unavailable") is True:
            steps["dividend_forecast_snapshot"] = {
                "status": "unavailable",
                "reason": "FORECAST_UNAVAILABLE",
            }
        else:
            forecast_snapshot = build_dividend_forecast_snapshot(
                forecast,
                holdings,
                as_of_date=today,
                owner="모두",
                source="daily_close",
                trigger="scheduled",
                capture_fx_rate_usd_krw=fx_rate if fx_rate > 0 else None,
            )
            saved_forecast_snapshot = upsert_dividend_forecast_snapshot(
                forecast_snapshot,
                username=safe_user,
            )
            steps["dividend_forecast_snapshot"] = {
                "status": "success",
                "snapshot_id": saved_forecast_snapshot.get("id"),
                "as_of_date": saved_forecast_snapshot.get("as_of_date"),
            }
    except Exception:
        logger.warning("Daily close dividend forecast snapshot failed for %s", safe_user)
        steps["dividend_forecast_snapshot"] = {
            "status": "failed",
            "error": "DIVIDEND_FORECAST_SNAPSHOT_FAILED",
        }

    # 5. stock/net-worth snapshot
    from app.main import auto_save_all_owner_snapshots, save_all_owner_net_worth_snapshots
    from app.services.asset_records import list_asset_records
    try:
        previous_stock_record = max(
            (
                record for record in list_asset_records(username=safe_user)
                if (record.get("owner") or "모두") == "모두"
                and str(record.get("date") or "") < today
            ),
            key=lambda record: (str(record.get("date") or ""), str(record.get("created_at") or "")),
            default=None,
        )
    except Exception:
        previous_stock_record = None
    try:
        stock_records = auto_save_all_owner_snapshots(
            data,
            username=safe_user,
            source="scheduled",
            memo="21시 자동 기록",
            as_of=current_dt,
        )
        planning_after, net_snapshots = save_all_owner_net_worth_snapshots(
            data,
            safe_user,
            source="scheduled",
            as_of=current_dt,
        )
        steps["snapshot"] = {
            "status": "success",
            "stock_record_count": len(stock_records),
            "net_record_count": len(net_snapshots),
        }
    except Exception as exc:
        logger.exception("Daily close snapshot persistence failed for %s", safe_user)
        steps["snapshot"] = {"status": "failed", "error": str(exc)}
        return {
            "ok": False,
            "status": "failed",
            "failed_step": "snapshot",
            "username": safe_user,
            "date": today,
            "steps": steps,
            "error": f"snapshot persistence failed: {str(exc)}",
            "telegram_sent": False,
            "notification_status": "skipped",
        }

    # 5. summary — journal read failures must not block the close.
    journal_summary = None
    try:
        from app import main as runtime
        journal_summary = read_daily_journal_summary(safe_user, user.get("id"), today, runtime)
        steps["trade_journal"] = {"status": "success"}
    except Exception:
        logger.warning("Daily close journal summary unavailable")
        steps["trade_journal"] = {"status": "unavailable"}
    summary_message, metrics = build_daily_close_summary(
        data=data,
        sync_result=sync_result,
        price_result=price_result,
        stock_records=stock_records,
        net_snapshots=net_snapshots,
        today=today,
        previous_stock_record=previous_stock_record,
        journal_summary=journal_summary if journal_summary is not None else {"unavailable": True},
    )
    steps["summary"] = {"status": "success"}

    # 6. notification
    # skip_telegram is retained as the legacy public escape hatch; in the
    # multi-channel implementation it skips all outbound notifications so
    # existing no-notify test/maintenance calls remain side-effect free.
    try:
        notification_result = send_daily_close_notifications(
            safe_user,
            summary_message,
            today=today,
            telegram_transport=telegram_transport,
            skip=skip_telegram,
        )
    except Exception:
        # Notification plumbing is deliberately non-fatal to the completed
        # financial snapshot. Never log exception text because a provider may
        # embed credentials in it.
        logger.warning("Daily close notification dispatch failed for %s", safe_user)
        failed_providers = {
            provider: _daily_close_provider_payload(
                sent=False,
                status="failed",
                error="SEND_FAILED",
            )
            for provider in ("telegram", "discord", "kakao")
        }
        notification_result = {
            "telegram_sent": False,
            "status": "failed",
            "error": "TELEGRAM_SEND_FAILED",
            "dispatch_status": "failed",
            "notifications_sent_count": 0,
            "provider_results": failed_providers,
        }
    steps["notification"] = notification_result

    return {
        "ok": True,
        "status": "degraded" if sync_result["degraded"] else "success",
        "username": safe_user,
        "date": today,
        "steps": steps,
        "net_worth": metrics["net_worth"],
        "total_assets": metrics["total_assets"],
        "total_debt": metrics["total_debt"],
        "stock_record_saved": metrics["stock_record_saved"],
        "net_record_saved": metrics["net_record_saved"],
        "stock_record_count": metrics["stock_record_count"],
        "net_record_count": metrics["net_record_count"],
        "sync_warning_count": metrics["sync_warning_count"],
        "summary": summary_message,
        "message": summary_message,
        "telegram_sent": notification_result["telegram_sent"],
        "notification_status": notification_result["status"],
        "notification_error": notification_result.get("error"),
        "notification_dispatch_status": notification_result["dispatch_status"],
        "notifications_sent_count": notification_result["notifications_sent_count"],
        "notification_provider_results": notification_result["provider_results"],
    }


async def run_daily_close(
    username: str,
    *,
    now: datetime | None = None,
    telegram_transport: Callable[..., Any] | None = None,
    skip_telegram: bool = False,
) -> dict[str, Any]:
    """Public entry point alias for run_daily_close_for_user."""
    return await run_daily_close_for_user(
        username=username,
        now=now,
        telegram_transport=telegram_transport,
        skip_telegram=skip_telegram,
    )
