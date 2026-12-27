from datetime import datetime, timedelta, timezone
from unittest.mock import patch

from app.services.automation.inventory import build_inventory
from app.services.automation.execution_identity import build_execution_key
from app.services.settings import journal_identity


def test_inventory_scopes_records_and_respects_linked_schedules():
    now = datetime(2026, 9, 26, 12, 10, tzinfo=timezone(timedelta(hours=9)))
    uid = "synthetic-id"
    subject = journal_identity(uid)
    def record(job, subject, key_job=None):
        key = build_execution_key(key_job or job, "2026-09-26", "10:00", username=subject)
        return dict(key=key, job=job, scope="user", username=subject, status="SUCCESS",
                    scheduled_date="2026-09-26", scheduled_time="10:00",
                    completed_at="2026-09-26T10:00:01+09:00", details={"pnl": 3, "income": 2})
    rows = [record("journal_us", subject), record("journal_kr", subject, "journal_kr_manual"),
            record("journal_kr", journal_identity("other")), record("toss_wts_auto_import", uid),
            record("savings_auto_contribution", "alice")]
    config = {"daily_close": {"enabled": True, "time": "21:00"},
              "trade_journal": {"enabled": True, "us": "10:30", "subject": subject},
              "dividend_intelligence_alerts": {"enabled": True}}
    with patch("app.services.automation.inventory.get_user_by_name", return_value={"id": uid}), \
         patch("app.services.automation.toss_income.read_link", return_value={"account_id": "private", "user_id": uid}):
        entries = build_inventory("alice", config, {"executions": {r["key"]: r for r in rows}}, now)
    by_job = {item["job"]: item for item in entries}
    assert by_job["account_pre_sync"]["schedules"] == ["20:50"]
    assert by_job["journal_kr"]["last_execution"] is None
    assert by_job["journal_us"]["schedules"] == ["10:30"]
    assert by_job["journal_us"]["last_execution"]["status"] == "SUCCESS"
    assert by_job["toss_wts_auto_import"]["last_execution"]["details"]["pnl"] == 3
    assert by_job["savings_auto_contribution"]["schedules"] == ["00:10"]
    assert by_job["dividend_financial_alerts"]["kind"] == "event"
    assert "private" not in str(entries) and subject not in str(entries)


def test_inventory_disabled_dependencies_and_missing_user():
    now = datetime(2026, 9, 26, 12, 10, tzinfo=timezone(timedelta(hours=9)))
    with patch("app.services.automation.inventory.get_user_by_name", return_value=None):
        entries = build_inventory("missing", {"daily_close": {"enabled": False}}, {}, now)
    by_job = {item["job"]: item for item in entries}
    assert by_job["account_pre_sync"]["health"] == "disabled"
    assert by_job["journal_kr"]["health"] == "unconfigured"
    assert by_job["toss_wts_auto_import"]["next_run_at"] is None
    assert by_job["dividend_financial_alerts"]["enabled"] is False
