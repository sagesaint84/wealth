import asyncio
from datetime import date, timedelta
import json

from app.services import kind_pc_aux_cache as cache
from app.services.etf_kind_distributions import fetch_kind_etf_distribution_events
from app.services.ipo.kind_client import KindClient
from ops.install_kind_aux_snapshot import install


def save(path, items, day, **fields):
    path.write_text(json.dumps({"source": cache.SOURCE, "checked_at": day.isoformat(),
                                "items": items, **fields}), encoding="utf-8")


def test_ipo_and_company_master_use_pc_snapshots(tmp_path, monkeypatch):
    monkeypatch.setattr(cache, "directory", lambda: tmp_path)
    day = date.today()
    ipo = [{"company_name": "검증회사", "subscription_start": day.isoformat()} for _ in range(10)]
    save(tmp_path / "kind_ipo_schedule.json", ipo, day,
         from_date=(day - timedelta(days=365)).isoformat(), to_date=day.isoformat())
    corp = [{"stock_code": f"{n:06d}", "company_name": f"회사{n}"} for n in range(1000)]
    save(tmp_path / "kind_corp_master.json", corp, day)
    client = KindClient()
    monkeypatch.setattr(client, "fetch_pubofr_schedule_html", lambda *args, **kwargs: (_ for _ in ()).throw(AssertionError("network")))
    assert client.fetch_pubofr_schedule_items((day - timedelta(days=365)).isoformat(), day.isoformat()) == ipo
    assert client.fetch_listed_company_master() == corp
    assert cache.ipo_schedule("2020-01-01", "2020-12-31", day=day) is None


def test_etf_snapshot_is_code_scoped_and_expires(tmp_path, monkeypatch):
    monkeypatch.setattr(cache, "directory", lambda: tmp_path)
    day = date.today()
    event = {"short_code": "449450", "payment_date": day.isoformat(), "amount_per_unit_krw": 75}
    save(tmp_path / "kind_etf_distributions.json",
         {"449450": {"status": "ok", "checked_at": day.isoformat(), "events": [event]}}, day)
    monkeypatch.setattr(cache, "remember_etf_code", lambda code: None)
    result = asyncio.run(fetch_kind_etf_distribution_events("449450", as_of=day))
    assert result["cache_source"] == "pc_kind_snapshot" and result["events"] == [event]
    assert cache.etf_events("449451", day=day) is None
    assert cache.etf_events("449450", day=day + timedelta(days=3)) is None


def test_etf_request_queue_contains_only_codes(tmp_path, monkeypatch):
    monkeypatch.setattr(cache, "directory", lambda: tmp_path)
    cache.remember_etf_code("449450")
    cache.remember_etf_code("449450")
    cache.remember_etf_code("not-a-code")
    assert json.loads((tmp_path / "kind_etf_requested_codes.json").read_text(encoding="utf-8")) == {
        "codes": ["449450"]}


def test_installer_merges_etf_codes_and_rejects_wrong_event_code(tmp_path):
    day = date.today()
    root = tmp_path / "system"
    source = tmp_path / "incoming.json"
    name = "kind_etf_distributions.json"
    save(source, {"449450": {"status": "ok", "checked_at": day.isoformat(),
                              "events": [{"short_code": "449450"}]}}, day)
    assert install(name, source, root) == 1
    save(source, {"379800": {"status": "no_official_filing", "checked_at": day.isoformat(),
                              "events": []}}, day)
    assert install(name, source, root) == 2
    assert set(json.loads((root / name).read_text(encoding="utf-8"))["items"]) == {"449450", "379800"}
    previous = (root / name).read_bytes()
    save(source, {"449450": {"status": "ok", "checked_at": day.isoformat(),
                              "events": [{"short_code": "000000"}]}}, day)
    import pytest
    with pytest.raises(ValueError):
        install(name, source, root)
    assert (root / name).read_bytes() == previous


def test_stock_master_uses_pc_rows_when_network_disabled(monkeypatch):
    from app.services import stock_master
    monkeypatch.setattr(stock_master, "_INITIALIZED", True)
    monkeypatch.setattr(stock_master, "_NAME_TO_CODE_MAP", {})
    monkeypatch.setattr(stock_master, "_CODE_TO_NAME_MAP", {})
    monkeypatch.setattr(stock_master, "external_network_allowed", lambda: False)
    monkeypatch.setattr(stock_master, "save_stock_master_cache", lambda: None)
    monkeypatch.setattr(cache, "corp_master", lambda: [{"stock_code": "005930", "company_name": "삼성전자"}])
    asyncio.run(stock_master.sync_stock_master_online())
    assert stock_master._CODE_TO_NAME_MAP["005930"] == "삼성전자"
