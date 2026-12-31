from __future__ import annotations

from typing import Literal

from types import ModuleType

from fastapi import APIRouter, Request


def create_broker_sync_routers(runtime: ModuleType) -> tuple[APIRouter, APIRouter]:
    broker_router = APIRouter()
    all_accounts_router = APIRouter()

    async def attach_collection(result, username, provider=None):
        from datetime import datetime
        from zoneinfo import ZoneInfo
        from app.services.automation.mapped_realized import refresh_mapped_realized
        from app.services.automation.financial_collection import summarize_collection

        income = await refresh_mapped_realized(
            username, datetime.now(ZoneInfo("Asia/Seoul")).date(), provider=provider)
        result["mapped_realized"] = income
        summary = summarize_collection(income.get("providers", {}))
        pnl, dividends = summary["pnl"], summary["income"]
        toss = income.get("providers", {}).get("toss", {})
        reason = toss.get("reason")
        labels = {
            "LINK_REQUIRED": "토스 WTS 기본계좌 자동 저장 연결 필요",
            "SESSION_RECONFIRM": "토스 WTS 실행 환경 또는 권한 확인 필요",
            "ACCOUNT_UNAVAILABLE": "토스 WTS 연결 계좌 확인 필요",
            "DATE_DEFERRED": "오늘 자료는 제공처 날짜 제한으로 다음 갱신에서 재조회",
            "READ_OR_IMPORT_FAILED": "토스 WTS 조회 또는 저장 실패 · 다시 확인 필요",
            "REVIEW_REQUIRED": "토스 WTS 중복 또는 귀속 확인 필요",
        }
        if pnl or dividends or reason or income.get("status") in ("partial", "failed"):
            detail = f"실현손익 신규 {pnl}건 · 배당·이자 신규 {dividends}건"
            if reason in labels:
                detail += " · " + labels[reason]
            elif income.get("status") in ("partial", "failed"):
                detail += " · 일부 확인 필요"
            result["message"] = (result.get("message") or "계좌 동기화 완료") + " · " + detail
        return result

    async def sync_broker(request, sync_for_user, provider=None) -> dict:
        # Keep the legacy default for direct Python calls without a request.
        username = runtime.get_current_username(request) if request else "sagesaint"
        result = await sync_for_user(username=username)
        return await attach_collection(result, username, provider) if provider == "toss" else result

    @broker_router.post("/api/sync/kb")
    async def sync_kb(request: Request = None) -> dict:
        return await sync_broker(request, runtime.sync_kb_for_user, "kb")

    @broker_router.post("/api/toss/order-history")
    async def toss_order_history(request: Request):
        from datetime import date
        from fastapi.responses import JSONResponse
        from app.services.toss_order_history import OrderReadError
        from app.services.trade_journal_import import fetch_selection
        from app.services.toss_wts_income_feed import validate_income_feed_request

        username = runtime.get_current_username(request)
        headers = {"Cache-Control": "no-store"}
        try:
            body = await request.json()
            if not isinstance(body, dict) or set(body) != {"from_date", "to_date", "market"}:
                raise ValueError
            first, last = validate_income_feed_request(body["from_date"], body["to_date"])
            start, end = date.fromisoformat(first), date.fromisoformat(last)
            if (end - start).days >= 200 or body["market"] not in ("all", "kr", "us"):
                raise ValueError
        except ValueError:
            return JSONResponse({"code": "INVALID_REQUEST"}, status_code=400, headers=headers)
        try:
            client = runtime.TossOpenAPI(username=username)
            if not client.configured:
                return JSONResponse({"code": "OPENAPI_REQUIRED"}, status_code=409, headers=headers)
            result = await fetch_selection(runtime, request, client, start, end, body)
        except OrderReadError as exc:
            status = {"ACCOUNT_SCOPE_CHANGED": 409, "ORDER_AUTH_CHANGED": 409,
                      "ORDER_ACCESS_DENIED": 403, "ORDER_RATE_LIMITED": 429}.get(exc.code, 502)
            return JSONResponse({"code": exc.code}, status_code=status, headers=headers)
        except Exception:
            # Never forward provider payloads, account keys or cursor-bearing URLs.
            return JSONResponse({"code": "ORDER_READ_FAILED"}, status_code=502, headers=headers)
        return JSONResponse(result, headers=headers)

    @broker_router.post("/api/sync/toss")
    async def sync_toss(request: Request = None) -> dict:
        return await sync_broker(request, runtime.sync_toss_for_user, "toss")

    @broker_router.post("/api/sync/namoo")
    async def sync_namoo(request: Request = None) -> dict:
        return await sync_broker(request, runtime.sync_namoo_for_user, "nh")

    @broker_router.post("/api/sync/kis")
    async def sync_kis(request: Request = None) -> dict:
        return await sync_broker(request, runtime.sync_kis_for_user, "kis")

    @broker_router.post("/api/sync/kiwoom")
    async def sync_kiwoom(request: Request = None) -> dict:
        return await sync_broker(request, runtime.sync_kiwoom_for_user, "kiwoom")

    @broker_router.post("/api/realized-auto-collect")
    async def collect_realized_on_view(request: Request) -> dict:
        from datetime import datetime
        from zoneinfo import ZoneInfo
        from app.routers.trade_journal import journal_origin
        from app.services.automation.mapped_realized import refresh_mapped_realized
        from app.services.automation.financial_collection import summarize_collection
        from app.services.update_permissions import active_account

        username = runtime.get_current_username(request)
        user = runtime._get_authenticated_user(request)
        if not active_account(user) or not user.get("id") or not journal_origin(runtime, request):
            raise runtime.HTTPException(403, "로그인 상태와 요청 출처를 확인하세요.")
        result = await refresh_mapped_realized(
            username, datetime.now(ZoneInfo("Asia/Seoul")).date(), pnl=True, income=False)
        return summarize_collection(result.get("providers", {}))

    @all_accounts_router.post("/api/sync/startup")
    async def sync_startup(request: Request, phase: Literal["all", "accounts", "income"] = "all") -> dict:
        from datetime import datetime
        from zoneinfo import ZoneInfo
        from app.services import settings
        from app.services.automation.dispatcher import sync_journal_now
        from app.services.automation.mapped_realized import refresh_mapped_realized
        from app.services.update_permissions import active_account

        username = runtime.get_current_username(request)
        uid = request.state.user_id

        def current():
            user = runtime._get_authenticated_user(request)
            return active_account(user) and user.get("id") == uid and user.get("username") == username

        from app.routers.trade_journal import journal_origin
        if not current() or not journal_origin(runtime, request):
            raise runtime.HTTPException(403, "로그인 상태와 요청 출처를 확인하세요.")
        automation = settings.get_effective_settings(username, include_automation_status=False)["automation"]
        selected = automation["startup_refresh"]
        incomplete = []
        toss_ready = True
        if phase != "income" and selected["holdings"]:
            try:
                result = await runtime.sync_all_accounts_for_user(username=username)
            except Exception:
                result = {"synced": 0, "errors": [], "brokers": []}
            brokers = result["brokers"]
            if not result["synced"] or result["errors"] or any(b["status"] == "PARTIAL_SUCCESS" for b in brokers):
                incomplete.append("보유종목·잔고")
            toss_ready = any(b["broker"] == "토스증권" and b["status"] in ("SUCCESS", "CONFIRMED_EMPTY")
                             and b.get("holdings_valid") is True and b.get("cash_valid") is True
                             and b.get("data_preserved") is False and not b.get("failure_reason") for b in brokers)
        if phase != "income" and selected["trades"] and current():
            if toss_ready and settings.journal_schedule(automation, uid)["enabled"]:
                try:
                    run = await sync_journal_now({"username": username, "id": uid}, current,
                                                 request.is_disconnected, collect_financial=False)
                except Exception:
                    run = {"jobs": []}
                if len(run["jobs"]) != 2 or any(job["status"] != "success" for job in run["jobs"]):
                    incomplete.append("매매내역")
            else:
                incomplete.append("매매내역")
        if phase != "accounts" and (selected["realized"] or selected["income"]) and current():
            try:
                collected = await refresh_mapped_realized(
                    username, datetime.now(ZoneInfo("Asia/Seoul")).date(),
                    pnl=selected["realized"], income=selected["income"])
            except Exception:
                collected = {"status": "failed"}
            providers = collected.get("providers", {})
            if selected["realized"] and (collected["status"] != "success" or
                                         not any(v.get("status") == "success" for v in providers.values())):
                incomplete.append("실현손익")
            if selected["income"] and providers.get("toss", {}).get("status") != "success":
                incomplete.append("배당·이자")
        if not current():
            raise runtime.HTTPException(403, "로그인 상태를 확인하세요.")
        return {"incomplete": incomplete, "holdings_ready": "보유종목·잔고" not in incomplete}

    @all_accounts_router.post("/api/sync/all")
    async def sync_all_accounts(request: Request) -> dict:
        username = runtime.get_current_username(request)
        result = await runtime.sync_all_accounts_for_user(username=username)
        return await attach_collection(result, username)

    return broker_router, all_accounts_router


def create_broker_status_router(runtime: ModuleType) -> APIRouter:
    router = APIRouter()

    @router.get("/api/status")
    async def status() -> dict:
        return {
            "kb_configured": runtime.KBOpenAPI().configured,
            "toss_configured": runtime.TossOpenAPI().configured,
            "namoo_configured": runtime.NhPlugOpenAPI().configured,
            "storage": "local",
        }

    return router
