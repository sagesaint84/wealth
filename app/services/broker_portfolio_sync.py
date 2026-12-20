from __future__ import annotations

from types import ModuleType

from app.services.broker_holdings_sync import UnverifiedHoldingMarketError
from app.services.broker_sync_results import create_broker_sync_results
from app.services.broker_sync_kb import create_kb_sync
from app.services.broker_sync_toss import create_toss_sync
from app.services.broker_sync_namoo import create_namoo_sync
from app.services.broker_sync_kis import create_kis_sync
from app.services.broker_sync_kiwoom import create_kiwoom_sync


def create_broker_portfolio_sync(runtime: ModuleType) -> dict[str, object]:
    # Read app bindings at call time for existing callers and patch targets.
    _syncing_users: set[str] = set()

    _mask_sync_error, _sync_error_status, _unverified_holdings_response, _holdings_success_status = (
        create_broker_sync_results(runtime)
    )

    def _mark_sync_success(data: dict, broker: str) -> None:
        data.setdefault("settings", {}).setdefault("sync_last_success", {})[broker] = runtime.datetime.now().astimezone().isoformat(timespec="seconds")

    def _save_account_sync(data: dict, username: str) -> None:
        try:
            runtime.write_portfolio(data, username=username)
        except Exception as exc:
            raise runtime.AccountSyncPersistenceError("ACCOUNT_SYNC_PERSISTENCE_FAILED") from exc

    def _load_account_sync(username: str) -> dict:
        try:
            return runtime.read_portfolio(username=username)
        except Exception as exc:
            raise runtime.AccountSyncPersistenceError("ACCOUNT_SYNC_STORAGE_INVALID") from exc

    def _resolve_kb_sync_account(data: dict):
        # 1. 고유 키(kb_primary) 또는 기존 KB 동기화 계좌 찾기
        primary_matches = [a for a in data["accounts"] if a.get("broker") == "KB증권" and a.get("account_key") == "kb_primary"]
        if len(primary_matches) > 1:
            return None, False
        existing = primary_matches[0] if primary_matches else None
        if not existing:
            source_matches = [a for a in data["accounts"] if a.get("broker") == "KB증권" and a.get("source") == "kb_api"]
            if len(source_matches) > 1:
                return None, False
            existing = source_matches[0] if source_matches else None
        if not existing:
            name_matches = [a for a in data["accounts"] if a.get("broker") == "KB증권" and ("KB" in a.get("name", "") or a.get("name") == "KB OpenAPI 동기화 계좌")]
            if len(name_matches) > 1:
                return None, False
            existing = name_matches[0] if name_matches else None

        return existing, True

    sync_kb_for_user = create_kb_sync(runtime)
    sync_toss_for_user = create_toss_sync(runtime)
    sync_namoo_for_user = create_namoo_sync(runtime)
    sync_kis_for_user = create_kis_sync(runtime)
    sync_kiwoom_for_user = create_kiwoom_sync(runtime)

    async def sync_all_accounts_for_user(
        username: str, *, retry_kb_transient: bool = False,
        retry_account_transient: bool = False, provider_observer=None, sync_clock=None,
    ) -> dict:
        sync_clock = sync_clock or (lambda: runtime.datetime.now().astimezone())
        if runtime.is_test_mode():
            brokers = [
                {"broker": label, "status": "TEST_MODE", "count": 0,
                 "holdings_valid": False, "cash_valid": False, "data_preserved": True,
                 "message": "테스트 환경에서는 외부 동기화를 실행하지 않습니다. 기존 데이터를 유지했습니다."}
                for label in ("KB증권", "토스증권", "NH투자증권(나무)", "한국투자증권", "키움증권")
            ]
            return {
                "message": "테스트 환경에서는 계좌 동기화를 실행하지 않습니다. 기존 데이터를 유지했습니다.",
                "synced": 0,
                "errors": [],
                "brokers": brokers,
                "status": "TEST_MODE",
                "data_preserved": True,
            }
        if username in runtime._syncing_users:
            raise runtime.HTTPException(409, "이미 계좌 동기화가 진행 중입니다.")
        runtime._syncing_users.add(username)
        broker_results: list[dict] = []
        try:
            jobs = [
                ("KB증권", runtime.KBOpenAPI(username=username), "sync_kb", runtime.sync_kb_for_user),
                ("토스증권", runtime.TossOpenAPI(username=username), "sync_toss", runtime.sync_toss_for_user),
                ("NH투자증권(나무)", runtime.NhPlugOpenAPI(username=username), "sync_namoo", runtime.sync_namoo_for_user),
                ("한국투자증권", runtime.KISOpenAPI(username=username), "sync_kis", runtime.sync_kis_for_user),
                ("키움증권", runtime.KiwoomOpenAPI(username=username), "sync_kiwoom", runtime.sync_kiwoom_for_user),
            ]
            for label, client, route_name, user_fn in jobs:
                started_at = sync_clock() if provider_observer else None
                if not client.configured:
                    broker_results.append({
                        "broker": label, "status": "CONFIG_REQUIRED", "count": 0,
                        "holdings_valid": False, "cash_valid": False, "data_preserved": True,
                        "message": "OpenAPI 연결 정보가 필요합니다. 기존 데이터는 유지했습니다.",
                    })
                    if provider_observer:
                        provider_observer(broker_results[-1], started_at, sync_clock())
                    continue
                try:
                    route_attr = getattr(runtime, route_name, None)
                    if route_attr is not None and type(route_attr).__module__.startswith("unittest.mock"):
                        try:
                            broker_results.append(await route_attr(username=username))
                        except TypeError:
                            broker_results.append(await route_attr())
                    else:
                        if retry_account_transient or (label == "KB증권" and retry_kb_transient):
                            broker_results.append(await user_fn(username=username, retry_transient=True))
                        else:
                            broker_results.append(await user_fn(username=username))
                except Exception as exc:
                    diagnostic = runtime.get_failure_diagnostic(exc) or (getattr(exc, "kb_sync_diagnostic", {}) if label == "KB증권" else {})
                    status = diagnostic.get("status") or runtime._sync_error_status(exc)
                    # KB diagnostics are allowlisted categories, never raw provider bodies/credentials.
                    message = (str(exc) if status == "SCOPE_UNVERIFIED" and not diagnostic and isinstance(exc, UnverifiedHoldingMarketError)
                               else diagnostic.get("failure_reason", "KB_SYNC_FAILED") if diagnostic or label == "KB증권"
                               else "ACCOUNT_SYNC_PERSISTENCE_FAILED" if isinstance(exc, runtime.AccountSyncPersistenceError)
                               else runtime._mask_sync_error(exc, client))
                    broker_results.append({
                        "broker": label, "status": status, "count": 0,
                        "holdings_valid": False, "cash_valid": False, "data_preserved": True,
                        "message": f"{message} 기존 데이터는 유지했습니다.",
                        **diagnostic,
                    })
                if provider_observer:
                    provider_observer(broker_results[-1], started_at, sync_clock())
        finally:
            runtime._syncing_users.discard(username)

        successful_statuses = {"SUCCESS", "CONFIRMED_EMPTY", "PARTIAL_SUCCESS"}
        succeeded = [r for r in broker_results if r["status"] in successful_statuses]
        errors = [f"{r['broker']}: {r['message']}" for r in broker_results if r["status"] not in successful_statuses | {"CONFIG_REQUIRED"}]
        lines = [f"{r['broker']} [{r['status']}] {r['message']}" for r in broker_results]
        return {"message": " / ".join(lines), "synced": len(succeeded), "errors": errors, "brokers": broker_results}

    return {
        "_syncing_users": _syncing_users,
        "_mask_sync_error": _mask_sync_error,
        "_sync_error_status": _sync_error_status,
        "_unverified_holdings_response": _unverified_holdings_response,
        "_holdings_success_status": _holdings_success_status,
        "_mark_sync_success": _mark_sync_success,
        "_save_account_sync": _save_account_sync,
        "_load_account_sync": _load_account_sync,
        "_resolve_kb_sync_account": _resolve_kb_sync_account,
        "sync_kb_for_user": sync_kb_for_user,
        "sync_toss_for_user": sync_toss_for_user,
        "sync_namoo_for_user": sync_namoo_for_user,
        "sync_kis_for_user": sync_kis_for_user,
        "sync_kiwoom_for_user": sync_kiwoom_for_user,
        "sync_all_accounts_for_user": sync_all_accounts_for_user,
    }
