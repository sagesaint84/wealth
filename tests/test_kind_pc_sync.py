import asyncio
from datetime import date, timedelta
import json

import pytest

from app.services import high_dividend_kind as kind
from ops.install_kind_high_dividend_snapshot import install


def snapshot(day, count=100):
    rows = {}
    for i in range(count):
        code = f"{i:06d}"
        rows[code] = {"status": "official_qualified", "source": "kind_high_dividend_list",
            "source_url": kind.KIND_LIST_URL + "?method=valueupHighDividendMain",
            "receipt_no": "20260319001333", "receipt_date": "2026-03-19",
            "business_year": 2025, "fiscal_month": 12}
    return {"checked_at": day.isoformat(),
            "source": kind.KIND_LIST_URL + "?method=valueupHighDividendMain", "qualifications": rows}


def test_server_snapshot_answers_positive_and_absent_codes_without_network(tmp_path, monkeypatch):
    server = tmp_path / "system" / kind.SNAPSHOT_NAME
    server.parent.mkdir()
    server.write_text(json.dumps(snapshot(date(2026, 12, 28))), encoding="utf-8")
    monkeypatch.setattr(kind, "_snapshot_paths", lambda: (server,))
    found, stats = asyncio.run(kind.fetch_kind_qualifications_with_status(
        {"000000", "999999"}, as_of=date(2026, 12, 28)))
    assert set(found) == {"000000"}
    assert stats["checked_codes"] == ["000000", "999999"]
    assert stats["failed"] == 0


def test_installer_rejects_incomplete_and_older_snapshot_without_replacing(tmp_path):
    target = tmp_path / "system" / kind.SNAPSHOT_NAME
    source = tmp_path / "incoming.json"
    current = snapshot(date.today(), 120)
    source.write_text(json.dumps(current), encoding="utf-8")
    assert install(source, target) == 120
    original = target.read_bytes()
    source.write_text(json.dumps(snapshot(date.today(), 50)), encoding="utf-8")
    with pytest.raises(ValueError):
        install(source, target)
    assert target.read_bytes() == original
    source.write_text(json.dumps(snapshot(date.today() - timedelta(days=1), 120)), encoding="utf-8")
    with pytest.raises(ValueError):
        install(source, target)
    assert target.read_bytes() == original


def test_server_snapshot_invalid_falls_back_to_bundled(tmp_path, monkeypatch):
    server, bundled = tmp_path / "server.json", tmp_path / "bundled.json"
    server.write_text("{}", encoding="utf-8")
    bundled.write_text(json.dumps(snapshot(date(2026, 12, 28))), encoding="utf-8")
    monkeypatch.setattr(kind, "_snapshot_paths", lambda: (server, bundled))
    result = kind.recent_kind_snapshot({"000000"}, as_of=date(2026, 12, 28))
    assert result["000000"]["live_lookup_failed"] is True
