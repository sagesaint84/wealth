from __future__ import annotations

import asyncio
from typing import Any

from app.services.dividend_intelligence_evidence import _https_url, _won
from app.services.dividend_intelligence_alert_state import _read_alert_state, _write_alert_state

def _alert_opted_in(username: str) -> bool:
    try:
        from app.services.settings import get_effective_settings

        settings = get_effective_settings(username, include_automation_status=False)
    except Exception:
        return False
    automation = settings.get("automation")
    config = automation.get("dividend_intelligence_alerts") if isinstance(automation, dict) else None
    return isinstance(config, dict) and config.get("enabled") is True

def _official_alert_events(username: str, snapshot: dict[str, Any]) -> list[Any]:
    from app.services.notifications.models import NotificationEvent

    confirmed_receipts: set[str] = set()
    events: list[NotificationEvent] = []
    for bucket in snapshot.get("monthly_schedule") or []:
        if not isinstance(bucket, dict):
            continue
        for item in bucket.get("items") or []:
            if not isinstance(item, dict) or item.get("event_identity_confidence") != "official":
                continue
            identity = str(item.get("event_identity") or "").strip()
            source = str(item.get("forecast_source") or "").strip()
            if not identity or source not in {"opendart_confirmed_disclosure", "kind_etf_distribution"}:
                continue
            receipt = str(item.get("receipt_no") or item.get("source_event_id") or "").strip()
            if receipt:
                confirmed_receipts.add(receipt)
            code = str(item.get("code") or "").strip()
            name = str(item.get("name") or code).strip() or code
            payment = str(item.get("payment_date") or "").strip()
            amount = _won(item.get("payout_krw"))
            events.append(
                NotificationEvent(
                    event_key=f"dividend_intelligence:confirmed:{identity}",
                    event_type="dividend_confirmed_forecast",
                    body=(
                        f"{name} ({code}) 공식 배당/분배금 근거가 예상금액에 반영됐습니다.\n"
                        f"현재 보유수량 기준 예상: {amount:,}원"
                        + (f"\n지급예정일: {payment}" if payment else "")
                        + "\n현재 보유수량 기준 계산이며 배당 권리(entitlement) 확정 의미는 아닙니다."
                    ),
                    username=username,
                    title="Wealth 공식 배당금 반영",
                    metadata={
                        "code": code, "name": name,
                        "event_identity": identity,
                        "payment_date": payment or None,
                        "payout_krw": amount,
                        "entitlement_confirmed": False,
                    },
                )
            )

    for row in snapshot.get("holding_forecasts") or []:
        if not isinstance(row, dict):
            continue
        source = row.get("forecast_source")
        recent = source.get("recent_decision_disclosure") if isinstance(source, dict) else None
        if not isinstance(recent, dict):
            continue
        receipt = str(recent.get("receipt_no") or "").strip()
        code = str(row.get("code") or "").strip()
        if not receipt or not code or receipt in confirmed_receipts:
            continue
        name = str(row.get("name") or code).strip() or code
        events.append(
            NotificationEvent(
                event_key=f"dividend_intelligence:disclosure:{code}:{receipt}",
                event_type="dividend_official_disclosure",
                body=(
                    f"{name} ({code})의 최근 배당결정 공시가 확인됐습니다.\n"
                    "공시 존재 확인과 미래 확정금액 반영은 별개입니다. 구조 검증된 금액만 forecast에 확정 반영합니다."
                ),
                username=username,
                title="Wealth 배당 공시 확인",
                action_url=_https_url(recent.get("viewer_url")),
                action_label="공시 원문",
                metadata={"code": code, "name": name, "receipt_no": receipt, "confirmed_amount": False},
            )
        )
    return events

def _member_threshold_event(
    username: str, year: int, member: dict[str, Any]
) -> Any | None:
    """Build one alert from an existing *individual* B-1 threshold result."""
    from app.services.notifications.models import NotificationEvent

    owner = str(member.get("owner") or "").strip()
    if not owner or owner == "모두":
        return None
    projected = member.get("projected_gross_screening_income_krw")
    thresholds = member.get("thresholds")
    if projected is None or not isinstance(thresholds, dict):
        return None
    watch_state = thresholds.get("watch")
    comp_state = thresholds.get("comprehensive_tax")
    if not isinstance(comp_state, dict):
        return None

    threshold = comp_state.get("threshold_krw")
    remaining = comp_state.get("remaining_krw")
    if comp_state.get("exceeded") is True:
        state = "exceeded"
        event_type = "financial_income_threshold_exceeded"
        headline = f"{owner} 예상 금융소득이 {_won(threshold):,}원 기준을 초과했습니다."
    elif comp_state.get("at_or_above") is True:
        state = "reached"
        event_type = "financial_income_threshold_reached"
        headline = f"{owner} 예상 금융소득이 {_won(threshold):,}원 기준에 도달했습니다."
    elif isinstance(watch_state, dict) and watch_state.get("at_or_above") is True:
        state = "watch"
        event_type = "financial_income_watch_reached"
        headline = f"{owner} 예상 금융소득이 주의 기준 {_won(watch_state.get('threshold_krw')):,}원에 도달했습니다."
    else:
        return None

    return NotificationEvent(
        event_key=f"dividend_intelligence:financial_income:{username}:{year}:{owner}:{state}",
        event_type=event_type,
        body=(
            f"{headline}\n"
            f"예상 금융소득: {_won(projected):,}원\n"
            f"종합과세 screening 기준까지 남은 금액: {_won(remaining):,}원\n"
            "개인별 Wealth 자산관리 screening이며 최종 종합소득세 판단은 아닙니다."
        ),
        username=username,
        title="Wealth 금융소득 알림",
        metadata={
            "owner": owner,
            "year": year,
            "state": state,
            "projected_gross_screening_income_krw": _won(projected),
            "threshold_krw": _won(threshold),
            "display_threshold_krw": _won(watch_state.get("threshold_krw")) if state == "watch" else _won(threshold),
            "remaining_krw": _won(remaining),
            "individual_threshold_only": True,
            "screening_only": True,
        },
    )

def _dispatch_events(username: str, events: list[Any]) -> dict[str, Any]:
    from app.services.notifications.service import UserNotificationService

    state = _read_alert_state(username)
    sent_keys = list(state.get("sent_event_keys") or [])
    sent_set = set(sent_keys)
    pending = [event for event in events if event.event_key not in sent_set]
    if not pending:
        return {"status": "no_new_events", "candidate_count": len(events), "sent_count": 0}
    service = UserNotificationService(username)
    sent_count = 0
    attempted = 0
    statuses: list[str] = []
    for event in pending:
        attempted += 1
        try:
            report = service.dispatch(event)
        except Exception:
            statuses.append("failed")
            continue
        statuses.append(report.status)
        if report.notifications_sent_count > 0:
            sent_count += 1
            sent_keys.append(event.event_key)
            sent_set.add(event.event_key)
    if sent_count:
        state["sent_event_keys"] = sent_keys
        try:
            _write_alert_state(username, state)
        except Exception:
            return {
                "status": "sent_state_unavailable",
                "candidate_count": len(events),
                "attempted_count": attempted,
                "sent_count": sent_count,
            }
    if sent_count == attempted and attempted > 0:
        status = "sent"
    elif sent_count > 0:
        status = "partial"
    elif statuses and all(item == "disabled" for item in statuses):
        status = "providers_disabled"
    else:
        status = "not_sent"
    return {
        "status": status,
        "candidate_count": len(events),
        "attempted_count": attempted,
        "sent_count": sent_count,
    }

def dispatch_scheduled_dividend_intelligence_alerts(
    username: str, snapshot: dict[str, Any]
) -> dict[str, Any]:
    """Send official alerts and queue individual B-1 threshold alerts.

    The synchronous snapshot write remains non-fatal.  When called by the async
    daily-close path, the member-risk calculation is queued on that running
    event loop.  No family-total threshold is ever calculated here.
    """
    if not username or not isinstance(snapshot, dict):
        return {"status": "skipped", "reason": "invalid_input", "sent_count": 0}
    if str(snapshot.get("trigger") or "") != "scheduled":
        return {"status": "skipped", "reason": "not_scheduled", "sent_count": 0}
    if not _alert_opted_in(username):
        return {"status": "disabled", "reason": "not_opted_in", "sent_count": 0}

    result = _dispatch_events(username, _official_alert_events(username, snapshot))
    as_of = str(snapshot.get("as_of_date") or "").strip()
    if as_of:
        try:
            from app.services.dividend_intelligence_async import (
                dispatch_scheduled_family_financial_income_alerts,
            )

            loop = asyncio.get_running_loop()
            loop.create_task(
                dispatch_scheduled_family_financial_income_alerts(
                    username,
                    as_of=as_of,
                )
            )
        except (RuntimeError, ImportError):
            # Synchronous/manual callers have no running event loop; daily close does.
            pass
    return result

def dispatch_family_financial_income_alerts(
    username: str, family_risk: dict[str, Any]
) -> dict[str, Any]:
    """Send opt-in B-1 member alerts without ever thresholding the family total."""
    if not username or not isinstance(family_risk, dict):
        return {"status": "skipped", "reason": "invalid_input", "sent_count": 0}
    if not _alert_opted_in(username):
        return {"status": "disabled", "reason": "not_opted_in", "sent_count": 0}
    try:
        year = int(family_risk.get("year"))
    except (TypeError, ValueError):
        return {"status": "skipped", "reason": "year_unavailable", "sent_count": 0}
    members = family_risk.get("members")
    if not isinstance(members, list):
        return {"status": "skipped", "reason": "members_unavailable", "sent_count": 0}
    events = [
        event
        for member in members
        if isinstance(member, dict)
        for event in [_member_threshold_event(username, year, member)]
        if event is not None
    ]
    return _dispatch_events(username, events)
