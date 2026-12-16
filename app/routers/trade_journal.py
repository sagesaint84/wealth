"""Authenticated journal endpoints. Never return provider exceptions or raw identities."""
import json

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from app.services import trade_journal_store as store, trade_journal_import as imports
from app.services.financial_json import FinancialStorageError
from app.services.toss_order_history import OrderReadError
from app.services.system_settings import get_effective_system_settings

_HEADERS = {"Cache-Control": "no-store"}


def response(body, status=200):
    return JSONResponse(body, status_code=status, headers=_HEADERS)


async def body_of(request):
    store.check(request.headers.get("content-type", "").split(";")[0].strip() == "application/json")
    raw = bytearray()
    async for chunk in request.stream():
        store.check(len(raw) + len(chunk) <= 32768, "TOO_LARGE", 413)
        raw.extend(chunk)
    payload = json.loads(raw)
    store.check(isinstance(payload, dict))
    return payload


def journal_origin(runtime, request):
    if get_effective_system_settings().get("public_base_url"):
        return runtime._validate_same_origin_request(request)
    # No configured origin: accept only a same-origin browser fetch with an
    # exact origin match. All writes additionally need a signed session ticket.
    return (request.headers.get("sec-fetch-site") == "same-origin"
            and request.headers.get("origin") == f"{request.url.scheme}://{request.url.netloc}")


def create_journal_router(runtime):
    router = APIRouter(prefix="/api/trade-journal")

    async def dispatch(request, collection, key=None):
        user = runtime.get_current_username(request)
        try:
            store.path_for(user)
            if request.method == "GET":
                context = store.scope(runtime, user)
                doc = store.read(user, request.state.user_id)
                owners, accounts, _ = context
                rows = [store.public(r, context) for r in doc[collection] if store.allowed(r, context)]
                return response({"revision": doc["revision"], "items": rows, "owners": owners,
                                 "accounts": list(accounts.values()),
                                 "editor": imports.sign(runtime, request, "edit", doc["revision"])})
            store.check(journal_origin(runtime, request), "ORIGIN_DENIED", 403)
            payload = await body_of(request)
            if collection in ("preview", "confirm"):
                return response(await imports.process(runtime, request, payload, collection == "confirm"))
            if key is not None:
                store.check(len(key) == 32)
            expected = imports.verify(runtime, request, "edit", payload.pop("editor", None))
            store.check(payload.get("journal_revision") == expected, "CONFLICT", 409)
            return response(store.edit(runtime, request, collection, key, payload))
        except store.JournalError as exc:
            return response({"code": exc.code}, exc.status)
        except OrderReadError as exc:
            status = {"ACCOUNT_SCOPE_CHANGED": 409, "ORDER_AUTH_CHANGED": 409,
                      "ORDER_ACCESS_DENIED": 403, "ORDER_RATE_LIMITED": 429}.get(exc.code, 502)
            return response({"code": exc.code}, status)
        except (ValueError, TypeError, RecursionError):
            return response({"code": "INVALID_INPUT"}, 400)
        except (FinancialStorageError, OSError):
            return response({"code": "STORAGE_UNAVAILABLE"}, 503)
        except Exception:
            return response({"code": "JOURNAL_UNAVAILABLE"}, 503)

    @router.get("/plans")
    async def journal_plans(request: Request):
        return await dispatch(request, "plans")

    @router.post("/plans")
    async def journal_create_plan(request: Request):
        return await dispatch(request, "plans")

    @router.patch("/plans/{key}")
    async def journal_edit_plan(request: Request, key: str):
        return await dispatch(request, "plans", key)

    @router.get("/records")
    async def journal_records(request: Request):
        return await dispatch(request, "trades")

    @router.patch("/records/{key}")
    async def journal_edit_record(request: Request, key: str):
        return await dispatch(request, "trades", key)

    @router.post("/import/preview")
    async def journal_preview(request: Request):
        return await dispatch(request, "preview")

    @router.post("/import/confirm")
    async def journal_confirm(request: Request):
        return await dispatch(request, "confirm")

    return router
