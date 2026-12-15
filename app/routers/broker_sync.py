from __future__ import annotations

from types import ModuleType

from fastapi import APIRouter, Request


def create_broker_sync_routers(runtime: ModuleType) -> tuple[APIRouter, APIRouter]:
    broker_router = APIRouter()
    all_accounts_router = APIRouter()

    async def sync_broker(request, sync_for_user) -> dict:
        # Keep the legacy default for direct Python calls without a request.
        username = runtime.get_current_username(request) if request else "sagesaint"
        return await sync_for_user(username=username)

    @broker_router.post("/api/sync/kb")
    async def sync_kb(request: Request = None) -> dict:
        return await sync_broker(request, runtime.sync_kb_for_user)

    @broker_router.post("/api/toss/order-history")
    async def toss_order_history(request: Request):
        from datetime import date
        from fastapi.responses import JSONResponse
        from app.services.toss_openapi import TossOpenAPIError
        from app.services.toss_order_history import AccountScopeError, read_orders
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
            result = await read_orders(client, start, end, body["market"])
        except AccountScopeError:
            return JSONResponse({"code": "ACCOUNT_SCOPE_CHANGED"}, status_code=409, headers=headers)
        except TossOpenAPIError as exc:
            if getattr(exc, "status_code", None) in (401, 403):
                return JSONResponse({"code": "ORDER_ACCESS_DENIED"}, status_code=403, headers=headers)
            return JSONResponse({"code": "ORDER_READ_FAILED"}, status_code=502, headers=headers)
        except Exception:
            # Never forward provider payloads, account keys or cursor-bearing URLs.
            return JSONResponse({"code": "ORDER_READ_FAILED"}, status_code=502, headers=headers)
        return JSONResponse(result, headers=headers)

    @broker_router.post("/api/sync/toss")
    async def sync_toss(request: Request = None) -> dict:
        return await sync_broker(request, runtime.sync_toss_for_user)

    @broker_router.post("/api/sync/namoo")
    async def sync_namoo(request: Request = None) -> dict:
        return await sync_broker(request, runtime.sync_namoo_for_user)

    @broker_router.post("/api/sync/kis")
    async def sync_kis(request: Request = None) -> dict:
        return await sync_broker(request, runtime.sync_kis_for_user)

    @broker_router.post("/api/sync/kiwoom")
    async def sync_kiwoom(request: Request = None) -> dict:
        return await sync_broker(request, runtime.sync_kiwoom_for_user)

    @all_accounts_router.post("/api/sync/all")
    async def sync_all_accounts(request: Request) -> dict:
        username = runtime.get_current_username(request)
        return await runtime.sync_all_accounts_for_user(username=username)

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
