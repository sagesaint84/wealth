"""Read-only inventory of dependent, product-scoped and event-driven automation."""
from app.services.settings import account_pre_sync_time, journal_identity, journal_schedule
from app.services.savings_contributions import SAVINGS_AUTO_CONTRIBUTION_TIME
from app.services.user_manager import get_user_by_name
from app.services.automation.execution_identity import parse_execution_key


def _key_matches(record, subject, job):
    try:
        identity = parse_execution_key(record.get("key", ""))
    except (ValueError, AttributeError):
        return False
    return identity.get("scope") == "user" and identity.get("username") == subject and identity.get("job") == job


def build_inventory(username, automation, state, now):
    # Import projection helpers lazily to keep the scheduler and its UI independent.
    from app.services.automation.status import _job_summary, _valid_times
    records = [r for r in state.get("executions", {}).values() if isinstance(r, dict)]
    close = automation.get("daily_close") or {}
    try:
        user = get_user_by_name(username) or {}
    except (OSError, ValueError):
        user = {}
    uid = user.get("id")
    subject = journal_identity(uid) if isinstance(uid, str) and uid else None
    own = [r for r in records if r.get("scope") == "user" and r.get("username") == username]
    journal_records = [r for r in records if subject and r.get("job") in ("journal_kr", "journal_us")
                       and _key_matches(r, subject, r["job"])]
    wts_records = [r for r in records if uid and r.get("job") == "toss_wts_auto_import"
                   and _key_matches(r, str(uid), "toss_wts_auto_import")]
    entries = []

    def scheduled(job, enabled, configured, times, matching, control, description):
        item = _job_summary(job=job, scope="user", enabled=enabled, configured=configured,
                            times=_valid_times(times), reason=None, records=matching, now=now)
        item.update(control=control, description=description, kind="scheduled")
        entries.append(item)

    pre = account_pre_sync_time(close)
    scheduled("account_pre_sync", bool(pre), True, [pre], own, "일일 마감",
              "일일 마감 10분 전 계좌를 동기화합니다. 마감 설정을 따릅니다.")
    journal = journal_schedule(automation, uid)
    scheduled("journal_kr", journal["enabled"], bool(subject), [journal["kr"]], journal_records,
              "매매일지 설정", "국내 수집 시각은 일일 마감 사전 동기화 시각에 연결됩니다.")
    scheduled("journal_us", journal["enabled"], bool(subject), [journal["us"]], journal_records,
              "매매일지 설정", "해외 매매일지는 설정된 시각에 계좌 연결 조건을 확인합니다.")
    scheduled("savings_auto_contribution", True, True, [SAVINGS_AUTO_CONTRIBUTION_TIME], own,
              "예·적금 상품 설정", "매일 상품별 자동납입 설정을 확인합니다. 대상 상품이 없으면 납입하지 않습니다.")

    from app.services.automation.toss_income import read_link
    link = read_link(username) if uid else {}
    linked = bool(uid and link.get("account_id") and link.get("user_id") == str(uid))
    scheduled("toss_wts_auto_import", bool(close.get("enabled")), linked, [close.get("time")],
              wts_records, "토스 WTS 계좌 연결 · 일일 마감",
              "연결된 계좌와 유효한 세션이 필요합니다. 일일 마감 시각에 수집을 시도합니다.")
    alerts = automation.get("dividend_intelligence_alerts") or {}
    entries.append({
        "job": "dividend_financial_alerts", "label": "배당 공시·금융소득 알림",
        "kind": "event", "enabled": alerts.get("enabled") is True,
        "control": "배당·금융소득 알림",
        "description": "배당 자료 갱신과 금융소득 평가 시 조건 충족 여부를 확인합니다. 고정 실행 시각은 없습니다.",
    })
    return entries
