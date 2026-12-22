"""Failure and concurrency evidence using only disposable synthetic storage."""
from __future__ import annotations

import asyncio
import json
import multiprocessing
import os
import threading
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock

import pytest

from app.services import asset_records, dividend_records, ledger, pnl_records, portfolio, savings
from app.services import financial_json as storage
from app.services import secure_files
from regression_support import empty_portfolio, import_main_without_loading_real_env


@pytest.fixture
def users(tmp_path, monkeypatch):
    def directory(username=None):
        path = tmp_path / (username or "default")
        path.mkdir(parents=True, exist_ok=True)
        return path
    monkeypatch.setattr("app.services.user_manager.get_user_data_dir", directory)
    monkeypatch.setattr(ledger, "get_user_data_dir", directory)
    return directory


@pytest.mark.parametrize("failure", ["serialize", "temp_write", "flush", "fsync", "replace"])
def test_failure_preserves_previous_bytes_and_cleans_unique_temp(tmp_path, monkeypatch, failure):
    target = tmp_path / "portfolio.json"
    old = b'{"accounts": [], "holdings": [], "settings": {}, "marker": "previous"}'
    target.write_bytes(old)
    value = empty_portfolio(marker="next")
    if failure == "serialize":
        value["unserializable"] = object()
    elif failure == "temp_write":
        def fail_write(value, stream, **kwargs):
            stream.write('{"partial":')
            raise OSError("synthetic temp write failure")
        monkeypatch.setattr(secure_files.json, "dump", fail_write)
    elif failure == "flush":
        original = secure_files.os.fdopen
        class FailingFlush:
            def __init__(self, stream): self.stream = stream
            def __enter__(self): return self
            def __exit__(self, *args): return self.stream.__exit__(*args)
            def write(self, value): return self.stream.write(value)
            def flush(self): raise OSError("synthetic flush failure")
            def fileno(self): return self.stream.fileno()
        monkeypatch.setattr(secure_files.os, "fdopen", lambda *a, **k: FailingFlush(original(*a, **k)))
    else:
        def fail(*args): raise OSError("synthetic failure")
        monkeypatch.setattr(secure_files.os, failure if failure == "fsync" else "replace", fail)
    with pytest.raises((TypeError, OSError)):
        storage.write_financial_json(target, value)
    assert target.read_bytes() == old
    assert json.loads(target.read_bytes())["marker"] == "previous"
    assert list(tmp_path.glob("*.tmp")) == []


def test_temp_creation_failure_preserves_previous_bytes(tmp_path, monkeypatch):
    target = tmp_path / "portfolio.json"
    storage.write_financial_json(target, empty_portfolio())
    before = target.read_bytes()
    def fail(**kwargs): raise OSError("synthetic temp creation failure")
    monkeypatch.setattr(secure_files.tempfile, "mkstemp", fail)
    with pytest.raises(OSError): storage.write_financial_json(target, empty_portfolio(marker="new"))
    assert target.read_bytes() == before
    assert list(tmp_path.glob("*.tmp")) == []


def test_stream_owned_descriptor_is_not_closed_twice_on_failure(tmp_path, monkeypatch):
    close = MagicMock(wraps=os.close)
    monkeypatch.setattr(secure_files.os, "close", close)
    with pytest.raises(TypeError):
        secure_files.atomic_write_private_json(tmp_path / "portfolio.json", {"bad": object()})
    # The file context already closed the descriptor. A later os.close(fd)
    # could close an unrelated descriptor that another thread has reused.
    close.assert_not_called()
    assert list(tmp_path.glob("*.tmp")) == []


def test_fdopen_failure_closes_still_unowned_descriptor(tmp_path, monkeypatch):
    close = MagicMock(wraps=os.close)
    monkeypatch.setattr(secure_files.os, "close", close)
    def fail(*args, **kwargs): raise OSError("synthetic fdopen failure")
    monkeypatch.setattr(secure_files.os, "fdopen", fail)
    with pytest.raises(OSError):
        secure_files.atomic_write_private_json(tmp_path / "portfolio.json", {})
    close.assert_called_once()
    assert list(tmp_path.glob("*.tmp")) == []


FAMILIES = [
    ("portfolio.json", lambda: portfolio.read_portfolio("alice"),
     lambda: portfolio.write_portfolio(empty_portfolio(), "alice")),
    ("asset_records.json", lambda: asset_records.read_asset_records("alice"),
     lambda: asset_records.write_asset_records({"records": []}, "alice")),
    ("ledger.json", lambda: ledger.read_ledger("alice"),
     lambda: ledger.write_ledger(ledger.default_ledger_data(), "alice")),
    ("dividend_records.json", lambda: dividend_records.read_dividend_records("alice"),
     lambda: dividend_records.write_dividend_records([], "alice")),
    ("realized_pnl_records.json", lambda: pnl_records.read_pnl_records("alice"),
     lambda: pnl_records.write_pnl_records([], "alice")),
]


@pytest.mark.parametrize("filename,reader,writer", FAMILIES)
@pytest.mark.parametrize("broken", [b'{"truncated":', b"null", b'{"records":"invalid", "accounts":"invalid", "transactions":"invalid"}'])
def test_corrupt_authoritative_never_bootstraps_or_overwrites(users, filename, reader, writer, broken):
    target = users("alice") / filename
    target.write_bytes(broken)
    with pytest.raises(RuntimeError): reader()
    with pytest.raises(RuntimeError): writer()
    assert target.read_bytes() == broken
    assert list(target.parent.glob("*.tmp")) == []


@pytest.mark.parametrize("filename,reader,writer", FAMILIES)
def test_missing_bootstrap_remains_supported(users, filename, reader, writer):
    assert not (users("alice") / filename).exists()
    reader()
    assert (users("alice") / filename).exists()
    writer()
    assert json.loads((users("alice") / filename).read_text(encoding="utf-8"))


def test_new_user_legacy_empty_templates_still_load(users):
    from app.services.user_manager import init_empty_portfolio
    init_empty_portfolio(users("new"))
    assert portfolio.read_portfolio("new")["accounts"] == []
    assert asset_records.read_asset_records("new")["records"] == []
    assert dividend_records.read_dividend_records("new") == []
    assert pnl_records.read_pnl_records("new") == []


def test_readonly_existing_documents_do_not_create_lock_files(users):
    directory = users("alice")
    for filename, value in (
        ("portfolio.json", empty_portfolio()),
        ("asset_records.json", {"records": []}),
        ("ledger.json", ledger.default_ledger_data()),
        ("dividend_records.json", {"records": []}),
        ("realized_pnl_records.json", {"records": []}),
    ):
        (directory / filename).write_text(json.dumps(value), encoding="utf-8")
    before = {p.name: p.read_bytes() for p in directory.iterdir()}
    for _, reader, _ in FAMILIES: reader()
    assert {p.name: p.read_bytes() for p in directory.iterdir()} == before
    assert list(directory.glob("*.lock")) == []


def test_path_aliases_and_recursive_writes_share_one_domain(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    path = tmp_path / "portfolio.json"
    relative = Path("child") / ".." / "portfolio.json"
    assert storage.canonical_path(relative) == storage.canonical_path(path)
    if os.name == "nt":
        assert storage.canonical_path(Path(str(path).upper())) == storage.canonical_path(path)
    with storage.financial_lock(relative):
        storage.write_financial_json(path, empty_portfolio())
        with storage.financial_lock(path):
            storage.write_financial_json(relative, empty_portfolio(marker="nested"))
    assert storage.read_financial_json(path)["marker"] == "nested"
    assert len(list(tmp_path.glob("*.lock"))) == 1


def _contended_services(monkeypatch, read_module, read_name, first, second):
    """Pause the first actual canonical read, prove the other attempts its lock."""
    entered, release, attempted = threading.Event(), threading.Event(), threading.Event()
    original_read = getattr(read_module, read_name)
    original_lock = storage.financial_lock
    reads = []
    def read(*args, **kwargs):
        value = original_read(*args, **kwargs)
        reads.append(threading.current_thread().name)
        if len(reads) == 1:
            entered.set()
            assert release.wait(5)
        return value
    @contextmanager
    def observed_lock(path, **kwargs):
        if threading.current_thread().name == "second-financial-writer": attempted.set()
        with original_lock(path, **kwargs): yield
    monkeypatch.setattr(read_module, read_name, read)
    monkeypatch.setattr(storage, "financial_lock", observed_lock)
    errors = []
    def run(operation):
        try: operation()
        except Exception as exc: errors.append(exc)
    a = threading.Thread(target=run, args=(first,), name="first-financial-writer")
    b = threading.Thread(target=run, args=(second,), name="second-financial-writer")
    a.start()
    try:
        assert entered.wait(5)
        b.start()
        assert attempted.wait(5)
        assert len(reads) == 1  # second cannot read the old state
    finally:
        release.set()
        a.join(5)
        if b.ident is not None: b.join(5)
    assert not a.is_alive() and not b.is_alive()
    assert errors == []
    assert len(reads) == 2


def test_same_portfolio_rmw_preserve_two_updates(users, monkeypatch):
    portfolio.write_portfolio(empty_portfolio(accounts=[{"id": "account", "name": "synthetic"}]), "alice")
    _contended_services(monkeypatch, savings, "read_portfolio",
        lambda: savings.save_bank_account({"name": "bank", "balance": 10}, "alice"),
        lambda: savings.save_bank_account({"name": "second bank", "balance": 20}, "alice"))
    data = portfolio.read_portfolio("alice")
    assert len(data["bank_accounts"]) == 2
    assert sum(x["balance"] for x in data["bank_accounts"]) == 30


def test_different_modules_same_canonical_path_preserve_both_updates(users, monkeypatch):
    portfolio.write_portfolio(empty_portfolio(accounts=[{"id": "account"}]), "alice")
    entered, release, attempted = threading.Event(), threading.Event(), threading.Event()
    original = portfolio.read_portfolio
    original_lock = storage.financial_lock
    reads = []
    def read(*args, **kwargs):
        value = original(*args, **kwargs)
        reads.append(threading.current_thread().name)
        if threading.current_thread().name == "bank":
            entered.set()
            assert release.wait(5)
        return value
    @contextmanager
    def observed(path, **kwargs):
        if threading.current_thread().name == "family": attempted.set()
        with original_lock(path, **kwargs): yield
    monkeypatch.setattr(savings, "read_portfolio", read)
    monkeypatch.setattr(portfolio, "read_portfolio", read)
    monkeypatch.setattr(storage, "financial_lock", observed)
    with ThreadPoolExecutor(2) as pool:
        first = pool.submit(lambda: (setattr(threading.current_thread(), "name", "bank"),
                                    savings.save_bank_account({"name": "bank", "balance": 10}, "alice")))
        assert entered.wait(5)
        second = pool.submit(lambda: (setattr(threading.current_thread(), "name", "family"),
                                     portfolio.migrate_add_family_group("alice")))
        try:
            assert attempted.wait(5)
            assert reads == ["bank"]
        finally: release.set()
        first.result(timeout=5); second.result(timeout=5)
    data = original("alice")
    assert data["accounts"][0]["family_group"] == "All"
    assert len(data["bank_accounts"]) == 1


@pytest.mark.parametrize("family", ["stock", "ledger", "dividend", "pnl"])
def test_record_rmw_preserves_two_appends(users, monkeypatch, family):
    if family == "stock":
        mod, name = asset_records, "read_asset_records"
        make = lambda label: asset_records.upsert_asset_record({"date": "2026-10-09", "memo": label}, username="alice")
        final = lambda: asset_records.read_asset_records("alice")["records"]
    elif family == "ledger":
        mod, name = ledger, "read_ledger"
        make = lambda label: ledger.add_transaction({"date": "2026-10-09", "type": "income", "amount": 10, "memo": label}, "alice")
        final = lambda: ledger.read_ledger("alice")["transactions"]
    else:
        mod = dividend_records if family == "dividend" else pnl_records
        name = "read_dividend_records" if family == "dividend" else "read_pnl_records"
        create = mod.create_dividend_record if family == "dividend" else mod.create_pnl_record
        make = lambda label: create({"date": "2026-10-09", "code": "SYNTH", "name": "synthetic", "memo": label}, "alice")
        final = lambda: getattr(mod, name)("alice")
        monkeypatch.setattr(mod, "resolve_stock_info", lambda code, name, currency: (code, name, currency))
    _contended_services(monkeypatch, mod, name, lambda: make("A"), lambda: make("B"))
    assert {x["memo"] for x in final()} == {"A", "B"}


def test_different_user_and_file_do_not_wait_for_held_portfolio(users):
    completed = threading.Event()
    with storage.financial_lock(users("alice") / "portfolio.json"):
        def isolated_writes():
            portfolio.write_portfolio(empty_portfolio(), "bob")
            asset_records.upsert_asset_record({"date": "2026-10-09"}, username="alice")
            completed.set()
        worker = threading.Thread(target=isolated_writes)
        worker.start()
        assert completed.wait(5)
    worker.join(5)
    assert not worker.is_alive()


def _process_append(path, label, attempted, entered=None, release=None):
    # Child processes receive only a synthetic absolute target; no user settings.
    attempted.set()
    with storage.financial_lock(Path(path)):
        data = storage.read_financial_json(Path(path))
        if entered is not None:
            entered.set()
            assert release.wait(10)
        data["updates"].append(label)
        storage.write_financial_json(Path(path), data)


def test_cross_process_rmw_preserves_two_updates(tmp_path):
    target = tmp_path / "portfolio.json"
    storage.write_financial_json(target, empty_portfolio(updates=[]))
    ctx = multiprocessing.get_context("spawn")
    entered, release = ctx.Event(), ctx.Event()
    attempted_a, attempted_b = ctx.Event(), ctx.Event()
    a = ctx.Process(target=_process_append, args=(str(target), "A", attempted_a, entered, release))
    b = ctx.Process(target=_process_append, args=(str(target), "B", attempted_b))
    a.start()
    try:
        assert entered.wait(10)
        b.start()
        assert attempted_b.wait(10)
        assert storage.read_financial_json(target)["updates"] == []
    finally:
        release.set()
        a.join(10)
        if b.pid is not None: b.join(10)
    assert a.exitcode == b.exitcode == 0
    assert storage.read_financial_json(target)["updates"] == ["A", "B"]
    assert list(tmp_path.glob("*.tmp")) == []


def test_temp_names_unique_same_parent_and_reader_sees_only_complete_files(tmp_path, monkeypatch):
    target = tmp_path / "portfolio.json"
    storage.write_financial_json(target, empty_portfolio(marker="old"))
    barrier = threading.Barrier(3)
    finish = threading.Event()
    temp_names = []
    real_dump, real_mkstemp = secure_files.json.dump, secure_files.tempfile.mkstemp
    def mkstemp(**kwargs):
        assert Path(kwargs["dir"]) == target.parent
        result = real_mkstemp(**kwargs)
        temp_names.append(Path(result[1]))
        return result
    def dump(value, stream, **kwargs):
        real_dump(value, stream, **kwargs)
        stream.flush()
        barrier.wait(timeout=5)
        assert finish.wait(5)
    monkeypatch.setattr(secure_files.tempfile, "mkstemp", mkstemp)
    monkeypatch.setattr(secure_files.json, "dump", dump)
    with ThreadPoolExecutor(2) as pool:
        futures = [pool.submit(secure_files.atomic_write_private_json, target, empty_portfolio(marker=x)) for x in ("A", "B")]
        try:
            barrier.wait(timeout=5)
            assert len(set(temp_names)) == 2
            assert all(p.parent == target.parent for p in temp_names)
            for _ in range(20): assert storage.read_financial_json(target)["marker"] == "old"
        finally: finish.set()
        for future in futures: future.result(timeout=5)
    assert storage.read_financial_json(target)["marker"] in ("A", "B")
    assert list(tmp_path.glob("*.tmp")) == []
    if os.name == "posix": assert target.stat().st_mode & 0o777 == 0o600


def test_exception_releases_lock_and_sorted_multi_file_nesting(tmp_path):
    paths = [tmp_path / "portfolio.json", tmp_path / "ledger.json"]
    with pytest.raises(ValueError):
        with storage.financial_locks(paths):
            with storage.financial_locks(reversed(paths)):
                raise ValueError("synthetic mutation failure")
    with storage.financial_locks(reversed(paths)):
        storage.write_financial_json(paths[0], empty_portfolio())


def test_price_fetch_reloads_latest_canonical_before_commit(users, monkeypatch):
    main = import_main_without_loading_real_env()
    data = empty_portfolio(holdings=[{"id": "holding", "code": "SYNTH", "quantity": 1, "current_price": 10}])
    portfolio.write_portfolio(data, "alice")
    async def prices(holdings):
        # Simulate another financial writer while the external read suspends.
        savings.save_bank_account({"name": "concurrent bank", "balance": 50}, "alice")
        return {"prices": {"holding": 20}, "fx_rate": 1400}
    monkeypatch.setattr(main, "is_test_mode", lambda: False)
    monkeypatch.setattr(main, "refresh_all_holdings_prices", prices)
    asyncio.run(main.refresh_prices_for_user("alice"))
    saved = portfolio.read_portfolio("alice")
    assert saved["holdings"][0]["current_price"] == 20
    assert saved["bank_accounts"][0]["balance"] == 50


@pytest.mark.parametrize("provider", ["kb", "toss", "nh", "kis", "kiwoom"])
def test_account_fetch_commits_against_latest_canonical(users, monkeypatch, provider):
    from app.services.broker_holdings_sync import BrokerHoldingsResult, ProviderHoldingScope, ALL_MARKETS
    main = import_main_without_loading_real_env()
    specs = {
        "kb": ("KBOpenAPI", "sync_kb_for_user", "kb_primary", []),
        "toss": ("TossOpenAPI", "sync_toss_for_user", "7", [{"accountSeq": 7, "accountNo": "0000000007"}]),
        "nh": ("NhPlugOpenAPI", "sync_namoo_for_user", "00000000001", [{"acct_no": "00000000001", "acct_type": "01"}]),
        "kis": ("KISOpenAPI", "sync_kis_for_user", "1234567801", [{"account_number": "1234567801", "account_name": "KIS"}]),
        "kiwoom": ("KiwoomOpenAPI", "sync_kiwoom_for_user", "1234567890", [{"account_number": "1234567890", "account_name": "Kiwoom"}]),
    }
    cls, function, key, accounts = specs[provider]
    client = MagicMock(configured=True, last_accounts=accounts, account_cash={key: {"KRW": 0}})
    client._parse_account_no.return_value = ("12345678", "01")
    client._account_name.return_value = "Synthetic NH"
    records = BrokerHoldingsResult.authoritative_result([], [ProviderHoldingScope(key, ALL_MARKETS)], cash_valid=True)
    portfolio.write_portfolio(empty_portfolio(), "alice")
    def concurrent_update():
        savings.save_bank_account({"account_name": "concurrent bank", "balance": 50}, "alice")
    async def holdings():
        if provider not in ("kb", "toss"): concurrent_update()
        return records
    async def quotes(holdings):
        concurrent_update()
        return {}, []
    async def cash(seq):
        concurrent_update()
        return {"KRW": 0}
    client.sync_holdings = AsyncMock(side_effect=holdings)
    client.refresh_prices = AsyncMock(side_effect=quotes)
    client.get_buying_power = AsyncMock(side_effect=cash)
    monkeypatch.setattr(main, cls, lambda **kwargs: client)
    result = asyncio.run(getattr(main, function)("alice"))
    assert result["status"] == "CONFIRMED_EMPTY"
    saved = portfolio.read_portfolio("alice")
    assert saved["bank_accounts"][0]["balance"] == 50
    assert len(saved["accounts"]) == 1
    assert saved["holdings"] == []


def test_async_critical_sections_contain_no_await():
    import ast
    app_dir = Path(__file__).resolve().parents[1] / "app"
    boundaries = []
    for path in app_dir.rglob("*.py"):
        root = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
        for node in ast.walk(root):
            if isinstance(node, ast.With) and any(any(name in ast.unparse(item.context_expr) for name in ("financial_locks", "financial_user_locks")) for item in node.items):
                boundaries.append(node)
                assert not any(isinstance(child, ast.Await) for child in ast.walk(node)), str(path)
    assert len(boundaries) >= 25

# Journal integration: exercise real pagination, verification and atomic storage.
@pytest.fixture
def journal_case(tmp_path, monkeypatch):
    from datetime import date
    from types import SimpleNamespace
    from uuid import uuid4
    from app.services import trade_journal_import as imp, trade_journal_store as store, settings, user_manager

    user, uid = "journal_fixture", str(uuid4())
    directory = tmp_path / user
    directory.mkdir()
    monkeypatch.setattr(user_manager, "USERS_DIR", tmp_path)
    monkeypatch.setattr(user_manager, "get_user_data_dir", lambda username: directory)
    monkeypatch.setattr(settings, "get_user_data_dir", lambda username: directory)
    day = date(2026, 12, 16)
    account = dict(id="acct", owner="family", broker="토스증권", source="toss_api",
                   account_key="7", account_no="0007")
    def portfolio_write(accounts):
        storage.write_financial_json(directory / "portfolio.json", empty_portfolio(accounts=accounts))
    portfolio_write([account])
    def order(i):
        stamp = f"2026-12-16T09:{i//60:02}:{i%60:02}+09:00"
        return dict(orderId=f"order-{i}", symbol="005930", currency="KRW", side="BUY",
                    status="FILLED", orderedAt=stamp, canceledAt=None,
                    execution=dict(filledQuantity="1", averageFilledPrice="100",
                                   filledAmount="100", commission="0", tax="0",
                                   filledAt=stamp, settlementDate="2026-12-18"))
    class Client:
        username = user
        configured = True
        accounts = [dict(accountSeq=7, accountNo="0000000007", accountType="BROKERAGE")]
        orders = [order(i) for i in range(61)]
        pages = 0
        fail = None
        hook = None
        def credentials_current(self):
            return True
        async def _get(self, path, **kwargs):
            if path == "/api/v1/accounts":
                return self.accounts
            if path == "/api/v1/orders":
                params = kwargs["params"]
                if params["status"] == "OPEN":
                    return dict(orders=[], hasNext=False, nextCursor=None)
                self.pages += 1
                offset = int(params.get("cursor", 0))
                matching = [o for o in self.orders if params["from"] <= o["orderedAt"][:10] <= params["to"]]
                rows = matching[offset:offset+5]
                more = offset+5 < len(matching)
                return dict(orders=rows, hasNext=more, nextCursor=str(offset+5) if more else None)
            key = path.rsplit("/", 1)[-1]
            if self.hook:
                hook, self.hook = self.hook, None
                hook()
            if key == self.fail:
                raise imp.OrderReadError("ORDER_RATE_LIMITED")
            return next(o for o in self.orders if o["orderId"] == key)
    client = Client()
    monkeypatch.setattr(imp, "metadata", lambda *args: ("Synthetic", ""))
    runtime = SimpleNamespace(TossOpenAPI=lambda **kw: client, get_family_members=lambda data: ["family"],
                              get_current_username=lambda request: user,
                              _get_authenticated_user=lambda request: dict(id=uid, username=user))
    request = SimpleNamespace(state=SimpleNamespace(user_id=uid))
    def read():
        return store.read(user, uid)
    def run(authorize=lambda: None):
        counts = dict(new=0, update=0, saved=0, excluded=0, review=0)
        asyncio.run(imp.collect_orders(runtime, user, uid, day, day, "kr", authorize, counts))
        return counts
    def remove(collection, row):
        return store.remove(runtime, request, collection, dict(ids=[row["id"]], journal_revision=read()["revision"]))
    def mutate(fn):
        return store.mutate(runtime, request, read()["revision"], fn)
    return SimpleNamespace(imp=imp, store=store, client=client, run=run, read=read, remove=remove,
                           mutate=mutate, runtime=runtime, request=request, uid=uid, day=day,
                           account=account, portfolio_write=portfolio_write)


def test_journal_large_pagination_and_storage(journal_case):
    c = journal_case
    assert c.run()["new"] == 61
    assert c.client.pages == 13
    doc = c.read()
    assert len({r["source"] for r in doc["trades"]}) == len(doc["trades"]) == 61
    assert doc["sync_progress"]["kr"]["through"] == c.day.isoformat()
    assert c.run()["saved"] == 61


def test_journal_checkpoint_resume(journal_case):
    c = journal_case
    c.client.fail = "order-50"
    with pytest.raises(c.imp.OrderReadError):
        c.run()
    doc = c.read()
    assert len(doc["trades"]) == 50
    assert doc["sync_progress"]["kr"]["through"] is None
    c.client.fail = None
    assert c.run()["new"] == 11
    assert len(c.read()["trades"]) == 61
    assert c.read()["sync_progress"]["kr"]["through"] == c.day.isoformat()


def test_journal_delete_interleaved_with_import(journal_case):
    c = journal_case
    orders = c.client.orders
    c.client.orders = orders[:3]
    c.run()
    first, second, retained = c.read()["trades"]
    plan_id = c.store.edit(c.runtime, c.request, "plans", None, dict(
        journal_revision=c.read()["revision"], revision=0, owner="family", account_id="acct",
        market="kr", currency="KRW", code="005930", name="Synthetic", sector="",
        memo="plan", method="general", target_price="120", stop_loss_price="90",
        reason="synthetic", status="보유"))["ids"][0]
    c.store.edit(c.runtime, c.request, "trades", retained["id"], dict(
        journal_revision=c.read()["revision"], revision=retained["revision"], memo="retain",
        method="recurring", plan_id=plan_id))
    retained = next(r for r in c.read()["trades"] if r["id"] == retained["id"])
    c.store.edit(c.runtime, c.request, "trades", second["id"], dict(
        journal_revision=c.read()["revision"], revision=second["revision"], memo="preserve",
        method="recurring", plan_id=None))
    c.remove("trades", first)
    assert c.run()["excluded"] == 1
    c.client.orders = orders[:4]
    c.client.hook = lambda: c.remove("trades", c.read()["trades"][0])
    with pytest.raises(c.store.JournalError, match="CONFLICT"):
        c.run()
    assert c.read()["trades"] == [retained]
    assert c.run()["new"] == 1
    assert len(c.read()["excluded_orders"]) == 2
    c.remove("excluded_orders", c.read()["excluded_orders"][0])
    assert c.run()["new"] == 1
    assert len(c.read()["trades"]) == 3
    assert retained in c.read()["trades"]
    assert c.read()["plans"][0]["id"] == plan_id
    assert not c.read()["sync_replay"]["kr"]


def test_journal_account_scope_roundtrip(journal_case):
    c = journal_case
    c.client.orders = []
    c.run()
    original = c.read()["sync_progress"]["kr"]
    c.portfolio_write([dict(c.account, account_key="8", account_no="0008")])
    c.client.accounts = [dict(accountSeq=8, accountNo="0000000008", accountType="BROKERAGE")]
    with pytest.raises(c.store.JournalError, match="ACCOUNT_SCOPE_CHANGED"):
        c.run()
    from types import SimpleNamespace
    from itsdangerous import URLSafeTimedSerializer
    from app.routers import trade_journal as routes
    from unittest.mock import patch
    c.runtime.COOKIE_NAME = "synthetic"
    c.runtime._serializer = URLSafeTimedSerializer("test-only")
    c.runtime.SESSION_MAX_AGE = 3600
    endpoint = next(r.endpoint for r in routes.create_journal_router(c.runtime).routes
                    if r.path == "/api/trade-journal/sync" and "PATCH" in r.methods)
    async def disconnected():
        return False
    def rebind(revision=None):
        request = SimpleNamespace(state=c.request.state, method="PATCH",
                                  cookies={"synthetic": "fixture"},
                                  headers={"content-type": "application/json", "sec-fetch-site": "same-origin",
                                           "origin": "http://localhost"},
                                  url=SimpleNamespace(scheme="http", netloc="localhost"),
                                  is_disconnected=disconnected)
        async def stream():
            yield json.dumps(dict(action="rebind_scope", editor=c.imp.sign(
                c.runtime, request, "edit", c.read()["revision"] if revision is None else revision))).encode()
        request.stream = stream
        with patch.object(routes, "get_effective_system_settings", return_value={}):
            return asyncio.run(endpoint(request))
    assert rebind(c.read()["revision"] - 1).status_code == 409
    from app.services import settings
    settings.save_journal_schedule("journal_fixture", c.uid, {"enabled": True, "us": "10:00"})
    assert rebind().status_code == 409
    settings.save_journal_schedule("journal_fixture", c.uid, {"enabled": False, "us": "10:00"})
    with patch.object(c.runtime, "_get_authenticated_user", return_value=None):
        assert rebind().status_code == 403
    assert rebind().status_code == 200
    assert c.read()["sync_progress"]["kr"]["through"] is None
    c.portfolio_write([c.account])
    c.client.accounts = [dict(accountSeq=7, accountNo="0000000007", accountType="BROKERAGE")]
    assert rebind().status_code == 200
    assert c.read()["sync_progress"]["kr"] == original
    with pytest.raises(c.store.JournalError, match="DENIED"):
        c.run(lambda: c.store.check(False, "DENIED", 403))
    # A duplicate mapping is ambiguous even if the provider account exists.
    c.portfolio_write([c.account, dict(c.account, id="duplicate")])
    with pytest.raises(c.store.JournalError, match="ACCOUNT_SCOPE_CHANGED"):
        c.run()


def test_journal_review_order_does_not_block_verified_orders(journal_case):
    c = journal_case
    c.client.orders[1]["orderedAt"] = c.client.orders[0]["orderedAt"]
    with pytest.raises(c.store.JournalError, match="IDENTITY_HOLD"):
        c.run()
    assert len(c.read()["trades"]) == 59
    assert c.read()["sync_progress"]["kr"]["through"] is None
    c.client.orders[1]["orderedAt"] = "2026-12-16T09:00:01+09:00"
    assert c.run()["new"] == 2
    assert len(c.read()["trades"]) == 61


def test_journal_detail_mismatch_preserves_other_verified_orders(journal_case, monkeypatch):
    c = journal_case
    original = c.client._get
    async def detail(path, **kwargs):
        result = await original(path, **kwargs)
        if path.endswith("/order-0"):
            result = dict(result, execution=dict(result["execution"], filledAmount="120"))
        return result
    monkeypatch.setattr(c.client, "_get", detail)
    with pytest.raises(c.store.JournalError, match="IDENTITY_HOLD"):
        c.run()
    assert len(c.read()["trades"]) == 60
    assert c.read()["sync_progress"]["kr"]["through"] is None
    monkeypatch.setattr(c.client, "_get", original)
    assert c.run()["new"] == 1
    assert len(c.read()["trades"]) == 61


@pytest.fixture
def journal_value_case(journal_case, monkeypatch):
    from copy import deepcopy
    from itsdangerous import URLSafeTimedSerializer
    c = journal_case
    c.runtime.SECRET_KEY = "synthetic-value-review-secret"
    c.runtime.COOKIE_NAME = "synthetic"
    c.runtime.SESSION_MAX_AGE = 3600
    c.runtime._serializer = URLSafeTimedSerializer(c.runtime.SECRET_KEY)
    c.request.cookies = {"synthetic": "fixture"}
    async def disconnected():
        return False
    c.request.is_disconnected = disconnected
    c.client.orders = c.client.orders[:3]
    details = {o["orderId"]: deepcopy(o) for o in c.client.orders}
    details["order-0"]["execution"].update(averageFilledPrice="98.999999", filledAmount="98.999999")
    details["order-1"]["execution"].update(averageFilledPrice="102.01", filledAmount="102.01")
    original = c.client._get
    async def get(path, **kwargs):
        result = await original(path, **kwargs)
        if path.startswith("/api/v1/orders/"):
            return deepcopy(details[path.rsplit("/", 1)[-1]])
        return result
    monkeypatch.setattr(c.client, "_get", get)
    c.details = details
    c.review = lambda: asyncio.run(c.imp.review_orders(
        c.runtime, "journal_fixture", c.uid, c.day, c.day, "kr", lambda: None, request=c.request))
    c.confirm = lambda tickets: asyncio.run(c.imp.confirm_execution_values(
        c.runtime, c.request, {"tickets": tickets}))
    return c


def test_journal_value_confirmation_preserves_unselected_and_resync(journal_value_case):
    c = journal_value_case
    with pytest.raises(c.store.JournalError, match="IDENTITY_HOLD"):
        c.run()
    assert len(c.read()["trades"]) == 1
    revision = c.read()["revision"]
    review = c.review()
    assert c.read()["revision"] == revision and not review["persisted"]
    first, second = review["items"]
    assert first["execution_values"]["amount"] == {
        "list": "100", "detail": "98.999999", "difference": "-1.000001"}
    assert "order-0" not in json.dumps(first) and "0000000007" not in json.dumps(first)
    saved = c.confirm([first["value_ticket"]])
    assert saved["persisted"] and len(saved["ids"]) == 1
    row = next(r for r in c.read()["trades"] if r["id"] == saved["ids"][0])
    assert row["amount"] == row["average_price"] == "98.999999"
    assert len(c.read()["trades"]) == 2
    with pytest.raises(c.store.JournalError, match="CONFLICT"):
        c.confirm([second["value_ticket"]])
    with pytest.raises(c.store.JournalError, match="IDENTITY_HOLD"):
        c.run()
    assert len(c.read()["trades"]) == 2
    remaining = c.review()["items"]
    assert len(remaining) == 1
    c.confirm([remaining[0]["value_ticket"]])
    assert c.run()["saved"] == 3
    assert len(c.read()["trades"]) == 3
    assert c.read()["sync_progress"]["kr"]["through"] == c.day.isoformat()
    c.remove("trades", row)
    assert c.run()["excluded"] == 1
    assert len(c.read()["trades"]) == 2


@pytest.mark.parametrize("change", ["detail_value", "quantity", "list_value", "account", "session", "tamper", "exclude"])
def test_journal_value_confirmation_rejects_changed_source(journal_value_case, change):
    c = journal_value_case
    # The review itself is read-only even before the first automatic run.
    review = c.review()
    first = next(r for r in review["items"] if r.get("value_ticket"))
    ticket = first["value_ticket"]
    if change == "detail_value":
        c.details["order-0"]["execution"]["filledAmount"] = "99.999998"
    elif change == "quantity":
        c.details["order-0"]["execution"]["filledQuantity"] = "2"
    elif change == "list_value":
        c.client.orders[0]["execution"]["filledAmount"] = "101"
    elif change == "account":
        c.portfolio_write([dict(c.account, account_no="0008")])
        c.client.accounts[0]["accountNo"] = "0000000008"
    elif change == "session":
        c.request.cookies["synthetic"] = "different"
    elif change == "tamper":
        ticket = "x" + ticket
    else:
        # Import normally, then delete before attempting the stale review.
        c.details["order-0"] = c.client.orders[0]
        with pytest.raises(c.store.JournalError, match="IDENTITY_HOLD"):
            c.run()
        row = next(r for r in c.read()["trades"] if r["order_time"] == "09:00:00")
        c.remove("trades", row)
    before = c.read()
    with pytest.raises(c.store.JournalError):
        c.confirm([ticket])
    assert c.read() == before


@pytest.mark.parametrize("field,value", [
    ("filledQuantity", "2"), ("commission", None), ("tax", None),
    ("filledAt", "2026-12-16T10:00:00+09:00"), ("settlementDate", "2026-12-19"),
    ("averageFilledPrice", None), ("averageFilledPrice", "-1")
])
def test_journal_value_review_cannot_approve_other_fields(journal_value_case, field, value):
    c = journal_value_case
    c.details["order-0"]["execution"][field] = value
    rows = c.review()["items"]
    assert not rows[0].get("value_ticket")
    assert rows[1]["value_ticket"]
    assert not c.read()["trades"]


def test_journal_value_batch_is_atomic_and_stored_values_are_immutable(journal_value_case):
    c = journal_value_case
    tickets = [r["value_ticket"] for r in c.review()["items"] if r.get("value_ticket")]
    assert len(tickets) == 2
    c.details["order-1"]["execution"]["filledAmount"] = "100.02"
    with pytest.raises(c.store.JournalError, match="ORDER_DETAIL_CHANGED"):
        c.confirm(tickets)
    assert not c.read()["trades"]
    tickets = [r["value_ticket"] for r in c.review()["items"] if r.get("value_ticket")]
    assert len(c.confirm(tickets)["ids"]) == 2
    original = c.read()["trades"]
    c.details["order-0"]["execution"]["filledAmount"] = "99.9"
    with pytest.raises(c.store.JournalError, match="IDENTITY_HOLD"):
        c.run()
    assert all(row in c.read()["trades"] for row in original)


@pytest.mark.parametrize("field", ["commission", "tax"])
def test_journal_explicit_fee_review(journal_value_case, field):
    c = journal_value_case
    c.details["order-0"]["execution"][field] = "1"
    row = c.review()["items"][0]
    assert row["execution_values"][field]["detail"] == "1"
    assert not c.read()["trades"]
    assert c.confirm([row["value_ticket"]])["persisted"]
    assert c.read()["trades"][0][field] == "1"
    assert len(c.review()["items"]) == 2
    assert len(c.read()["trades"]) == 1


def test_journal_partial_fill_value_mismatch_remains_held(journal_value_case):
    c = journal_value_case
    c.client.orders[0]["status"] = c.details["order-0"]["status"] = "PARTIAL_FILLED"
    rows = c.review()["items"]
    assert not rows[0].get("value_ticket")
    assert rows[0]["execution_values"]["amount"]["detail"] == "98.999999"
    assert not c.read()["trades"]


def test_journal_value_confirm_route_rejects_browser_values(journal_value_case):
    from types import SimpleNamespace
    from app.routers import trade_journal as routes
    from unittest.mock import patch

    c = journal_value_case
    tickets = [r["value_ticket"] for r in c.review()["items"] if r.get("value_ticket")]
    endpoint = next(r.endpoint for r in routes.create_journal_router(c.runtime).routes
                    if r.path == "/api/trade-journal/review/confirm")
    req = c.request
    req.method = "POST"
    req.headers = {"content-type": "application/json", "sec-fetch-site": "same-origin", "origin": "http://localhost"}
    req.url = SimpleNamespace(scheme="http", netloc="localhost")

    def send(payload):
        async def stream():
            yield json.dumps(payload).encode()
        req.stream = stream
        with patch.object(routes, "get_effective_system_settings", return_value={}):
            return asyncio.run(endpoint(req))
    assert send({"tickets": tickets, "amount": "1"}).status_code == 400
    assert not c.read()["trades"]
    req.headers["origin"] = "http://invalid"
    assert send({"tickets": tickets}).status_code == 403
    req.headers["origin"] = "http://localhost"
    result = send({"tickets": tickets})
    assert result.status_code == 200 and json.loads(result.body)["persisted"]
    assert len(c.read()["trades"]) == 2


@pytest.mark.parametrize("currency,listed,detail,expected", [
    ("KRW", "756", "755.7", True),
    ("KRW", "755.7", "756", True),
    ("KRW", "755", "755.7", True),
    ("KRW", "755", "756", False),
    ("USD", "399.999981", "400.000000", True),
    ("USD", "599.999993", "600", True),
    ("USD", "22.123456", "22.123457", True),
    ("USD", "22.123456", "22.123458", True),
    ("USD", "399.999981", "400.000012", True),
    ("USD", "22.12499", "22.12501", False),
    ("USD", "22.123456", "22.12", True),
    ("USD", "22.123456", "22.13", False),
    ("USD", "22.01", "22.02", False),
    ("USD", "22.900", "23", False),
    ("USD", "22.000", "22", True),
])
def test_journal_precision_equivalence(currency, listed, detail, expected):
    from app.services.trade_journal_import import _precision_equivalent
    assert _precision_equivalent(listed, detail, currency) is expected


def test_journal_provider_fee_rounding_with_fractional_execution_values():
    from app.services.trade_journal_import import _precision_values_match

    listed = dict(average_price="72.515", amount="1812.875", commission="1.26", tax=None)
    detail = dict(average_price="72.51", amount="1812.87", commission="1.3", tax=None)
    assert _precision_values_match(listed, detail, "USD")
    assert _precision_values_match(detail, listed, "USD")
    assert _precision_values_match(listed, dict(detail, commission="1.4"), "USD")
    assert not _precision_values_match(listed, dict(detail, amount="1813.87"), "USD")
    assert _precision_values_match(listed, dict(detail, tax="0"), "USD")


@pytest.mark.parametrize("fee,detail_fee", [
    ("2.93", "3.01"), ("2.21", "2.28"), ("1.48", "1.53"),
    ("2.93", "30"), ("0", "0.08"), ("1", None), (None, "1"),
])
def test_journal_ignores_commission_difference(fee, detail_fee):
    from app.services.trade_journal_import import _precision_values_match
    listed = dict(average_price="83.7698", amount="4188.49", commission=fee, tax=None)
    detail = dict(average_price="83.76", amount="4188.49", commission=detail_fee, tax=None)
    assert _precision_values_match(listed, detail, "USD")
    assert _precision_values_match(detail, listed, "USD")
    assert _precision_values_match(listed, detail, "KRW")
    assert not _precision_values_match(listed, dict(detail, amount="4190"), "USD")
    assert _precision_values_match(listed, dict(detail, tax="0"), "USD")


@pytest.mark.parametrize("tax,detail_tax", [("0.15", "0.14"), ("0", "100"), ("1", None), (None, "1")])
def test_journal_ignores_tax_difference_and_resyncs(journal_value_case, tax, detail_tax):
    c = journal_value_case
    c.client.orders = c.client.orders[:1]
    listed = c.client.orders[0]
    listed.update(symbol="TEST", currency="USD")
    listed["execution"].update(averageFilledPrice="120.845", filledAmount="7250.7",
                               filledQuantity="60", commission="5.07", tax=tax)
    c.details["order-0"] = dict(listed, execution=dict(
        listed["execution"], averageFilledPrice="120.84", commission="4.92", tax=detail_tax))
    def run():
        counts = dict(new=0, update=0, saved=0, excluded=0, review=0)
        asyncio.run(c.imp.collect_orders(c.runtime, "journal_fixture", c.uid, c.day, c.day,
                                         "us", lambda: None, counts))
        return counts
    assert run()["new"] == 1
    row = c.read()["trades"][0]
    assert row["tax"] == (detail_tax if detail_tax is not None else tax)
    listed["execution"]["tax"] = "100"
    c.details["order-0"]["execution"]["tax"] = "200"
    assert run()["saved"] == 1 and c.read()["trades"] == [row]


@pytest.mark.parametrize("price,detail_price,amount,detail_amount,quantity,fee,detail_fee", [
    ("83.7698", "83.76", "4188.49", "4188.49", "50", "2.93", "3.01"),
    ("63.3486", "63.34", "3167.43", "3167.43", "50", "2.21", "2.28"),
    ("212.8258", "212.82", "2128.258", "2128.25", "10", "1.48", "1.53"),
    ("283.1601", "283.16", "2831.601", "2831.6", "10", "1.98", "2.04"),
    ("83.7698", "83.76", "4188.49", "4188.49", "50", "2.93", None),
    ("83.7698", "83.76", "4188.49", "4188.49", "50", None, "30"),
])
def test_journal_ignored_commission_sync_and_resync(
        journal_value_case, price, detail_price, amount, detail_amount, quantity, fee, detail_fee):
    c = journal_value_case
    c.client.orders = c.client.orders[:1]
    listed = c.client.orders[0]
    listed.update(symbol="TEST", currency="USD")
    listed["execution"].update(averageFilledPrice=price, filledAmount=amount,
                               filledQuantity=quantity, commission=fee, tax=None)
    c.details["order-0"] = dict(listed, execution=dict(
        listed["execution"], averageFilledPrice=detail_price, filledAmount=detail_amount, commission=detail_fee))
    def run():
        counts = dict(new=0, update=0, saved=0, excluded=0, review=0)
        asyncio.run(c.imp.collect_orders(c.runtime, "journal_fixture", c.uid, c.day, c.day,
                                         "us", lambda: None, counts))
        return counts
    assert run()["new"] == 1
    row = c.read()["trades"][0]
    assert (row["average_price"], row["amount"], row["commission"]) == (
        detail_price, detail_amount, detail_fee if detail_fee is not None else fee)
    assert run()["saved"] == 1 and c.read()["trades"] == [row]
    listed["execution"]["commission"] = "100"
    c.details["order-0"]["execution"]["commission"] = "200"
    assert run()["saved"] == 1 and c.read()["trades"] == [row]


def test_journal_auto_precision_fee_manual_and_sync(journal_value_case):
    c = journal_value_case
    c.client.orders = c.client.orders[:1]
    listed = c.client.orders[0]
    listed.update(symbol="QLD", currency="USD")
    listed["execution"].update(averageFilledPrice="72.515", filledAmount="1812.875",
                               filledQuantity="25", commission="1.26", tax=None)
    c.details["order-0"] = dict(listed, execution=dict(
        listed["execution"], averageFilledPrice="72.51", filledAmount="1812.87", commission="1.3"))
    query = dict(from_date=c.day.isoformat(), to_date=c.day.isoformat(), market="us")
    selection = asyncio.run(c.imp.fetch_selection(c.runtime, c.request, c.client, c.day, c.day, query))
    payload = dict(selection_ticket=selection["selection_ticket"], keys=[selection["rows"][0]["selection_key"]])
    preview = asyncio.run(c.imp.process(c.runtime, c.request, payload, False))
    assert preview["ticket"] and preview["items"][0]["detail_matched"]
    saved = asyncio.run(c.imp.process(c.runtime, c.request, dict(ticket=preview["ticket"]), True))
    assert saved["persisted"]
    row = c.read()["trades"][0]
    assert (row["average_price"], row["amount"], row["commission"]) == ("72.51", "1812.87", "1.3")
    counts = dict(new=0, update=0, saved=0, excluded=0, review=0)
    asyncio.run(c.imp.collect_orders(c.runtime, "journal_fixture", c.uid, c.day, c.day, "us", lambda: None, counts))
    assert counts["saved"] == 1 and c.read()["trades"] == [row]


@pytest.mark.parametrize("market,currency,code,list_price,detail_price,list_amount,detail_amount", [
    ("kr", "KRW", "005930", "756", "755.7", "7557", "7557"),
    ("us", "USD", "QNDX", "22.12499", "22.12501", "399.99499", "399.99501"),
    ("us", "USD", "QNDX", "22.123456", "22.123457", "399.999981", "400.000012"),
])
def test_journal_auto_precision_saves_exact_detail_and_resyncs(
        journal_value_case, market, currency, code, list_price, detail_price, list_amount, detail_amount):
    c = journal_value_case
    c.client.orders = c.client.orders[:1]
    listed = c.client.orders[0]
    listed.update(symbol=code, currency=currency)
    listed["execution"].update(averageFilledPrice=list_price, filledAmount=list_amount)
    c.details["order-0"] = dict(listed, execution=dict(listed["execution"],
                                      averageFilledPrice=detail_price, filledAmount=detail_amount))

    review = asyncio.run(c.imp.review_orders(c.runtime, "journal_fixture", c.uid, c.day, c.day,
                                              market, lambda: None, request=c.request))
    assert review["items"][0]["reasons"] == ["READY_TO_SYNC"]
    assert not review["items"][0].get("value_ticket")
    assert not c.read()["trades"]
    def run():
        counts = dict(new=0, update=0, saved=0, excluded=0, review=0)
        asyncio.run(c.imp.collect_orders(c.runtime, "journal_fixture", c.uid, c.day, c.day,
                                         market, lambda: None, counts))
        return counts
    assert run()["new"] == 1
    row = c.read()["trades"][0]
    assert row["average_price"] == detail_price and row["amount"] == detail_amount
    assert run()["saved"] == 1
    assert c.read()["trades"] == [row]
    assert c.read()["sync_progress"][market]["through"] == c.day.isoformat()
    c.remove("trades", row)
    assert run()["excluded"] == 1 and not c.read()["trades"]


@pytest.mark.parametrize("change", ["amount", "price", "quantity", "status", "time", "settlement"])
def test_journal_auto_precision_retains_real_mismatch_and_valid_orders(journal_value_case, change):
    c = journal_value_case
    detail = c.details["order-0"]
    detail["execution"].update(averageFilledPrice="99.999999", filledAmount="99.999999")
    c.details["order-1"]["execution"].update(averageFilledPrice="100.000001", filledAmount="100.000001")
    if change == "amount":
        detail["execution"]["filledAmount"] = "101"
    elif change == "price":
        detail["execution"]["averageFilledPrice"] = "101"
    elif change == "quantity":
        detail["execution"]["filledQuantity"] = "2"
    elif change in ("commission", "tax"):
        detail["execution"][change] = "1"
    elif change == "status":
        detail["status"] = "PARTIAL_FILLED"
    elif change == "time":
        detail["execution"]["filledAt"] = "2026-12-16T10:00:00+09:00"
    else:
        detail["execution"]["settlementDate"] = "2026-12-19"
    with pytest.raises(c.store.JournalError, match="IDENTITY_HOLD"):
        c.run()
    trades = c.read()["trades"]
    assert len(trades) == 2 and all(r["order_time"] != "09:00:00" for r in trades)
    assert any(r["amount"] == "100.000001" for r in trades)
    assert c.read()["sync_progress"]["kr"]["through"] is None


def test_journal_auto_precision_preserves_partial_fill_update_contract(journal_value_case):
    c = journal_value_case
    c.client.orders = c.client.orders[:1]
    listed = c.client.orders[0]
    listed["status"] = "PARTIAL_FILLED"
    c.details["order-0"] = dict(listed, execution=dict(listed["execution"]))
    assert c.run()["new"] == 1
    row = c.read()["trades"][0]
    c.store.edit(c.runtime, c.request, "trades", row["id"], dict(
        journal_revision=c.read()["revision"], revision=row["revision"], memo="preserve",
        method="recurring", plan_id=None))
    listed["status"] = "FILLED"
    listed["execution"].update(filledQuantity="2", filledAmount="200")
    c.details["order-0"] = dict(listed, execution=dict(listed["execution"], filledAmount="199.999999"))
    assert c.run()["update"] == 1
    updated = c.read()["trades"][0]
    assert updated["id"] == row["id"] and updated["quantity"] == "2"
    assert updated["amount"] == "199.999999" and updated["memo"] == "preserve" and updated["method"] == "recurring"
    assert c.run()["saved"] == 1 and c.read()["trades"] == [updated]


def test_journal_auto_precision_partial_fill_resync(journal_value_case):
    c = journal_value_case
    c.client.orders = c.client.orders[:1]
    listed = c.client.orders[0]
    listed["status"] = "PARTIAL_FILLED"
    c.details["order-0"] = dict(listed, execution=dict(listed["execution"], filledAmount="99.999999"))
    assert c.run()["new"] == 1
    saved = c.read()["trades"][0]
    assert saved["status_label"] == "일부 체결" and saved["amount"] == "99.999999"
    assert c.run()["saved"] == 1 and c.read()["trades"] == [saved]
    listed["execution"].update(filledQuantity="2", filledAmount="200")
    c.details["order-0"] = dict(listed, execution=dict(listed["execution"], filledAmount="199.999999"))
    assert c.run()["update"] == 1
    updated = c.read()["trades"][0]
    assert updated["id"] == saved["id"] and updated["amount"] == "199.999999"
    assert updated["quantity"] == "2" and updated["status_label"] == "일부 체결"
    assert c.run()["saved"] == 1 and c.read()["trades"] == [updated]


def test_journal_manual_selected_dates_before_automatic_floor(journal_case):
    from datetime import date
    from copy import deepcopy
    c = journal_case
    all_orders = c.client.orders
    c.client.orders = all_orders[:2]
    c.client.orders[1]["status"] = "PARTIAL_FILLED"
    assert c.run()["new"] == 2
    progress = deepcopy(c.read()["sync_progress"])
    prior = deepcopy(c.read()["trades"])
    for i, day in [(2, "2026-12-10"), (3, "2026-12-11"), (4, "2026-12-12"), (5, "2026-12-18")]:
        row = all_orders[i]
        row["orderedAt"] = row["orderedAt"].replace("2026-12-16", day)
        row["execution"]["filledAt"] = row["orderedAt"]
        c.client.orders.append(row)

    def manual(first, last):
        counts = dict(new=0, update=0, saved=0, excluded=0, review=0)
        asyncio.run(c.imp.collect_orders(c.runtime, "journal_fixture", c.uid, date.fromisoformat(first),
                                         date.fromisoformat(last), "kr", lambda: None, counts, explicit_window=True))
        return counts
    assert manual("2026-12-11", "2026-12-11")["new"] == 1
    assert manual("2026-12-11", "2026-12-11")["saved"] == 1
    assert manual("2026-12-11", "2026-12-18") == dict(new=2, update=0, saved=3, excluded=0, review=0)
    assert c.read()["sync_progress"] == progress
    assert all(r in c.read()["trades"] for r in prior)
    assert {r["order_day"] for r in c.read()["trades"]} == {"2026-12-11", "2026-12-12", "2026-12-16", "2026-12-18"}
    assert len({r["source"] for r in c.read()["trades"]}) == len(c.read()["trades"]) == 5
    old = next(r for r in c.read()["trades"] if r["order_day"] == "2026-12-11")
    c.remove("trades", old)
    assert manual("2026-12-11", "2026-12-11")["excluded"] == 1


def test_journal_manual_range_checkpoints_preserve_auto_progress(journal_case):
    from datetime import date
    c = journal_case
    for row in c.client.orders:
        row["orderedAt"] = row["orderedAt"].replace("2026-12-16", "2026-12-11")
        row["execution"]["filledAt"] = row["orderedAt"]
    day = date(2026, 12, 11)
    counts = dict(new=0, update=0, saved=0, excluded=0, review=0)
    c.client.fail = "order-50"
    with pytest.raises(c.imp.OrderReadError, match="ORDER_RATE_LIMITED"):
        asyncio.run(c.imp.collect_orders(c.runtime, "journal_fixture", c.uid, day, day,
                                         "kr", lambda: None, counts, explicit_window=True))
    assert len(c.read()["trades"]) == 50 and not c.read().get("sync_progress")
    c.client.fail = None
    counts = dict(new=0, update=0, saved=0, excluded=0, review=0)
    asyncio.run(c.imp.collect_orders(c.runtime, "journal_fixture", c.uid, day, day,
                                     "kr", lambda: None, counts, explicit_window=True))
    assert counts["new"] == 11 and counts["saved"] == 50
    assert len(c.read()["trades"]) == 61 and not c.read().get("sync_progress")


def test_journal_historical_review_uses_exact_requested_scope(journal_value_case):
    from datetime import date
    c = journal_value_case
    for row in c.client.orders:
        row["orderedAt"] = row["orderedAt"].replace("2026-12-16", "2026-12-11")
        row["execution"]["filledAt"] = row["orderedAt"]
    for row in c.details.values():
        row["orderedAt"] = row["orderedAt"].replace("2026-12-16", "2026-12-11")
        row["execution"]["filledAt"] = row["orderedAt"]
    c.run()  # Initialize regular 12/16 progress; historical orders were not queried.
    before = c.read()
    day = date(2026, 12, 11)
    review = asyncio.run(c.imp.review_orders(c.runtime, "journal_fixture", c.uid, day, day,
                          "kr", lambda: None, request=c.request, explicit_window=True))
    assert review["from_date"] == review["to_date"] == day.isoformat()
    assert len(review["items"]) == 3 and c.read() == before
    ticket = next(row["value_ticket"] for row in review["items"] if row.get("value_ticket"))
    assert c.confirm([ticket])["persisted"]
    assert c.read()["trades"][0]["order_day"] == day.isoformat()
    assert c.read()["sync_progress"] == before["sync_progress"]


@pytest.mark.parametrize("payload", [
    {"from_date": "2026-12-11"},
    {"from_date": "2026-12-18", "to_date": "2026-12-11"},
    {"from_date": "2026-12-11", "to_date": "2026-12-19"},
    {"from_date": "20261211", "to_date": "2026-12-18"},
    {"from_date": 12, "to_date": "2026-12-18"},
    {"from_date": "2026-12-11", "to_date": "2026-12-18", "account_id": "untrusted"},
])
def test_journal_rejects_invalid_selected_windows(payload):
    from datetime import date
    from app.services.automation import journal
    with pytest.raises(journal.store.JournalError, match="INVALID_REQUEST"):
        journal.requested_window(payload, date(2026, 12, 18))


def test_journal_manual_range_claims_and_status_are_separate(tmp_path, monkeypatch):
    from datetime import datetime, timedelta
    from app.services.automation import journal, execution_state as state
    from app.services import settings
    from uuid import uuid4
    uid = str(uuid4())
    user = {"username": "fixture", "id": uid}
    now = datetime(2026, 12, 18, 20, 50, tzinfo=state.KST)
    config = settings.journal_schedule(settings.default_settings()["automation"], uid)
    requested = {"from_date": "2026-12-11", "to_date": "2026-12-18"}
    manual = list(journal.jobs(user, config, now, immediate=True, requested_range=requested))
    regular = list(journal.jobs(user, config, now, immediate=True))
    path = tmp_path / "state.json"
    monkeypatch.setattr(journal, "load_execution_state", lambda: state.load_execution_state(path))
    monkeypatch.setattr(journal, "schedule", lambda *_: config)
    descriptor = lambda job: dict(job, username=job["subject"])
    key = regular[0]["execution_key"]
    assert state.claim_execution(key, descriptor(regular[0]), now=now, state_path=path)["claimed"]
    state.record_execution_success(key, now=now, state_path=path)
    later = now + timedelta(minutes=1)
    manual = list(journal.jobs(user, config, later, immediate=True, requested_range=requested))
    assert len(manual) == 2 and all(j["journal_range"] == requested for j in manual)
    key = manual[0]["execution_key"]
    assert state.claim_execution(key, descriptor(manual[0]), now=later, state_path=path)["claimed"]
    assert not state.claim_execution(manual[1]["execution_key"], descriptor(manual[1]),
                                     now=later, state_path=path)["claimed"]
    state.record_execution_failure(key, now=later, error_code="JOURNAL_WINDOW_CLOSED",
                                  journal_counts={"review": 1}, state_path=path)
    result = journal.status("fixture", uid)
    assert result["markets"]["kr"]["status"] == "SUCCESS"
    assert result["manual_markets"]["kr"]["range"] == requested
    assert result["manual_markets"]["kr"]["counts"] == {"review": 1}
    assert journal._query_window(manual[0], now.date()) == (datetime.fromisoformat("2026-12-11").date(), True)
    assert journal._query_window(regular[0], now.date()) == (datetime.fromisoformat("2026-12-12").date(), False)


def test_journal_sync_route_passes_selected_period(journal_value_case, monkeypatch):
    from app.routers import trade_journal as routes
    from app.services.automation import journal, dispatcher
    from unittest.mock import patch
    c = journal_value_case
    req = c.request
    req.method = "POST"
    req.headers = {"content-type": "application/json", "sec-fetch-site": "same-origin", "origin": "http://localhost"}
    from types import SimpleNamespace
    req.url = SimpleNamespace(scheme="http", netloc="localhost")
    requested = {"from_date": "2026-12-11", "to_date": "2026-12-18"}
    called = []
    async def dispatch(user, same_scope, disconnected, *, requested_range=None):
        assert same_scope()
        called.append(requested_range)
        return {"jobs": [{"job": key, "status": "success",
                          "details": {"new": 1, "saved": 2}} for key in journal.MARKETS]}
    monkeypatch.setattr(dispatcher, "sync_journal_now", dispatch)
    monkeypatch.setattr(journal, "status", lambda *_: {"schedule": {}, "markets": {}, "manual_markets": {}})
    endpoint = next(r.endpoint for r in routes.create_journal_router(c.runtime).routes
                    if r.path == "/api/trade-journal/sync" and "POST" in r.methods)
    def send(payload):
        async def stream():
            yield json.dumps({"editor": c.imp.sign(c.runtime, req, "edit", c.read()["revision"]), **payload}).encode()
        req.stream = stream
        with patch.object(routes, "get_effective_system_settings", return_value={}):
            return asyncio.run(endpoint(req))
    result = send(requested)
    assert result.status_code == 200 and called == [requested]
    data = json.loads(result.body)
    assert data["requested_range"] == requested and data["sync_result"]["kr"]["counts"] == {"new": 1, "saved": 2}
    assert send({}).status_code == 200 and called[-1] is None
    assert send({"from_date": "2026-12-11"}).status_code == 400


def test_journal_execute_passes_selected_period_to_provider(journal_case, monkeypatch):
    from datetime import datetime
    from app.services.automation import journal
    from app.services import settings
    import app

    c = journal_case
    c.client.orders = c.client.orders[:1]
    row = c.client.orders[0]
    row["orderedAt"] = row["orderedAt"].replace("2026-12-16", "2026-12-11")
    row["execution"]["filledAt"] = row["orderedAt"]
    user = {"username": "journal_fixture", "id": c.uid}
    config = settings.journal_schedule(settings.default_settings()["automation"], c.uid)
    now = datetime.now(journal.KST)
    requested = {"from_date": "2026-12-11", "to_date": "2026-12-11"}
    job = list(journal.jobs(user, config, now, immediate=True, requested_range=requested))[0]
    async def connected():
        return False
    job["_disconnected"] = connected
    # Only this in-memory synthetic runtime is used, never the product app.
    c.runtime.is_test_mode = lambda: False
    monkeypatch.setattr(app, "main", c.runtime, raising=False)
    monkeypatch.setattr(journal, "get_user_by_name", lambda _: user)
    monkeypatch.setattr(journal, "schedule", lambda *_: config)
    monkeypatch.setattr(journal, "load_execution_state", lambda: {"executions": {}})
    result = asyncio.run(journal.execute(job, now, session_check=lambda: True))
    assert result["status"] == "success" and result["details"]["new"] == 1
    assert c.read()["trades"][0]["order_day"] == "2026-12-11"
    assert not c.read().get("sync_progress")


def test_journal_selected_period_cannot_bypass_changed_account_scope(journal_case):
    from datetime import date
    c = journal_case
    c.client.orders = []
    c.run()
    before = c.read()
    c.portfolio_write([dict(c.account, account_key="8", account_no="0008")])
    c.client.accounts = [dict(accountSeq=8, accountNo="0000000008", accountType="BROKERAGE")]
    with pytest.raises(c.store.JournalError, match="ACCOUNT_SCOPE_CHANGED"):
        asyncio.run(c.imp.collect_orders(c.runtime, "journal_fixture", c.uid,
                                         date(2026, 12, 11), date(2026, 12, 18), "kr", lambda: None,
                                         dict(new=0, update=0, saved=0, excluded=0, review=0), explicit_window=True))
    assert c.read() == before


def test_journal_manual_retry_and_reservation_are_independent(tmp_path):
    from datetime import datetime
    from app.services import settings
    from app.services.automation import journal, execution_state as state
    from uuid import uuid4
    uid = str(uuid4())
    user = {"username": "fixture", "id": uid}
    now = datetime(2026, 12, 18, 20, 50, tzinfo=state.KST)
    config = settings.journal_schedule(settings.default_settings()["automation"], uid)
    assert config["enabled"] is True
    from app.services import toss_openapi
    from unittest.mock import patch
    with patch.object(toss_openapi, "TossOpenAPI", return_value=MagicMock(configured=True)):
        default_jobs = list(journal.jobs(user, config, now))
        assert len(default_jobs) == 1 and default_jobs[0]["pre_sync_key"]
        automation = settings.default_settings()["automation"]
        automation["daily_close"]["enabled"] = False
        independent = settings.journal_schedule(automation, uid)
        assert independent["kr"] == "20:50" and independent["pre_sync"] is False
        jobs = list(journal.jobs(user, independent, now))
        assert len(jobs) == 1 and jobs[0]["pre_sync_key"] is None
    manual = list(journal.jobs(user, dict(config, enabled=False), now, immediate=True))
    assert len(manual) == 2
    key = manual[0]["execution_key"]
    desc = dict(manual[0], username=manual[0]["subject"])
    scheduled = dict(desc, immediate=False)
    scheduled_key = state.build_execution_key(job="journal_kr", scope="user",
        username=desc["username"], target_date=now.date().isoformat(), time_str="20:50")
    path = tmp_path / "state.json"
    assert state.claim_execution(key, desc, now=now, state_path=path)["claimed"]
    assert not state.claim_execution(scheduled_key, scheduled, now=now, state_path=path)["claimed"]
    state.record_execution_failure(key, now=now, error_code="IDENTITY_HOLD", state_path=path)
    assert state.claim_execution(key, desc, now=now, state_path=path)["claimed"]
    state.record_execution_success(key, now=now, state_path=path)
    assert state.claim_execution(key, desc, now=now, state_path=path)["claimed"]
    assert state.sanitize_error_code("ORDER_DETAIL_CHANGED") == "ORDER_DETAIL_CHANGED"
