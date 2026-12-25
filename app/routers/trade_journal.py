"""Authenticated journal endpoints. Never return provider exceptions or raw identities."""
import json
import logging
import secrets
from datetime import date, datetime, timedelta

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from app.services import trade_journal_store as store, trade_journal_import as imports
from app.services.financial_json import FinancialStorageError, journal_recovery_read_only
from app.services.toss_order_history import OrderReadError
from app.services.system_settings import get_effective_system_settings

_HEADERS = {"Cache-Control": "no-store"}
_LOGGER = logging.getLogger(__name__)


def filter_trade_dates(rows, start, end):
    if start is None and end is None:
        return rows
    try:
        first, last = date.fromisoformat(start or ""), date.fromisoformat(end or "")
    except ValueError:
        raise store.JournalError("INVALID_INPUT")
    store.check(first.isoformat() == start and last.isoformat() == end and first <= last)
    return [row for row in rows if start <= str(row.get("order_day", "")) <= end]


def response(body, status=200):
    return JSONResponse(body, status_code=status, headers=_HEADERS)


async def body_of(request, limit=32768):
    store.check(request.headers.get("content-type", "").split(";")[0].strip() == "application/json")
    raw = bytearray()
    async for chunk in request.stream():
        store.check(len(raw) + len(chunk) <= limit, "TOO_LARGE", 413)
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
                owners, accounts, portfolio = context
                source = doc.get(collection, [])
                if collection == "trades":
                    source = filter_trade_dates(source, request.query_params.get("from_date"),
                                                request.query_params.get("to_date"))
                rows = [store.public(r, context) for r in source if store.allowed(r, context)]
                if collection in ("trades", "plans"):
                    from app.services.portfolio import stock_sector_index
                    history = (r for kind in ("trades", "plans") for r in doc.get(kind, []) if store.allowed(r, context))
                    sectors = stock_sector_index(portfolio.get("holdings", []), history)
                    for row in rows:
                        row["sector"] = imports.display_sector(portfolio, row, sectors)
                if collection == "trades":
                    from app.services.historical_fx import historical_fx_quotes_for_dates
                    quotes = historical_fx_quotes_for_dates({row["order_day"] for row in rows
                                                              if row.get("currency") == "USD"})
                    for row in rows:
                        if row.get("currency") != "USD":
                            continue
                        day = row.get("order_day")
                        quote = quotes.get(day)
                        # Display-only metadata. Journal records and their storage schema stay unchanged.
                        row["display_fx_rate"] = quote[0] if quote else None
                        row["display_fx_date"] = quote[1] if quote else None
                        row["display_fx_source"] = "YAHOO" if quote else None
                return response({"revision": doc["revision"], "items": rows, "owners": owners,
                                 "accounts": list(accounts.values()),
                                 "editor": imports.sign(runtime, request, "edit", doc["revision"])})
            store.check(not journal_recovery_read_only(), "JOURNAL_RECOVERY_READ_ONLY", 409)
            store.check(journal_origin(runtime, request), "ORIGIN_DENIED", 403)
            # Bound untrusted bytes, not the number of financial records.
            limit = 32768
            if collection == "batch-delete":
                # A compact JSON UUID plus delimiters takes 35 bytes. Allow
                # the entire current journal in one atomic signed operation.
                limit += 40 * len(store.read(user, request.state.user_id)["trades"])
            elif collection in ("preview", "confirm", "value-confirm"):
                limit = imports.IMPORT_REQUEST_BYTES if collection == "preview" else imports.CONFIRM_REQUEST_BYTES
            payload = await body_of(request, limit)
            if collection in ("preview", "confirm"):
                return response(await imports.process(runtime, request, payload, collection == "confirm"))
            if collection == "value-confirm":
                return response(await imports.confirm_execution_values(runtime, request, payload))
            if key is not None:
                store.check(len(key) == 32)
            expected = imports.verify(runtime, request, "edit", payload.pop("editor", None))
            store.check(payload.get("journal_revision") == expected, "CONFLICT", 409)
            if request.method == "DELETE":
                store.check("ids" not in payload)
                payload["ids"] = [key]
                return response(store.remove(runtime, request, collection, payload))
            if collection == "batch-delete":
                return response(store.remove(runtime, request, "trades", payload))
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

    @router.get("/sync")
    @router.patch("/sync")
    @router.post("/sync")
    async def journal_sync(request: Request):
        from app.services import settings
        from app.services.automation import journal
        from app.services.update_permissions import active_account

        username, uid = runtime.get_current_username(request), request.state.user_id

        def session_current():
            user = runtime._get_authenticated_user(request)
            return active_account(user) and user.get("id") == uid and user.get("username") == username

        run = None
        requested = None
        try:
            store.path_for(username)
            store.check(session_current(), "DENIED", 403)
            if request.method != "GET":
                store.check(not journal_recovery_read_only(), "JOURNAL_RECOVERY_READ_ONLY", 409)
                store.check(journal_origin(runtime, request), "ORIGIN_DENIED", 403)
                payload = await body_of(request)
                expected = imports.verify(runtime, request, "edit", payload.pop("editor", None))
                store.check(expected == store.read(username, uid)["revision"], "CONFLICT", 409)
                if request.method == "PATCH":
                    if payload == {"action": "rebind_scope"}:
                        store.check(not journal.schedule(username, uid)["enabled"], "CONFLICT", 409)
                        context = store.scope(runtime, username)
                        scope_key = store.sync_scope(context)
                        client = runtime.TossOpenAPI(username=username)
                        store.check(client.configured, "OPENAPI_REQUIRED", 409)
                        _, provider_key = await imports.verified_sync_accounts(client, username, context,
                                                                               secrets.token_bytes(32))
                        start = datetime.now(journal.KST).date() - timedelta(days=6)

                        def rebind(doc, current_scope, stamp):
                            store.check(session_current() and client.credentials_current(), "DENIED", 403)
                            store.check(store.sync_scope(current_scope) == scope_key, "ACCOUNT_SCOPE_CHANGED", 409)
                            return store.rebind_progress(doc, uid, scope_key, provider_key, start)

                        if await request.is_disconnected():
                            raise store.JournalError("DENIED", 403)
                        with settings.journal_schedule_lock(username):
                            store.check(not journal.schedule(username, uid)["enabled"], "CONFLICT", 409)
                            return response(store.mutate(runtime, request, expected, rebind))
                    settings.save_journal_schedule(username, uid, payload)
                else:
                    from app.services.automation.dispatcher import sync_journal_now
                    requested = journal.requested_window(payload, datetime.now(journal.KST).date())
                    def account_scope():
                        owners, accounts, data = store.scope(runtime, username)
                        bindings = [(a.get("id"), a.get("owner"), store.binding(a))
                                    for a in data.get("accounts", []) if a.get("source") == "toss_api"]
                        return owners, accounts, bindings

                    original = account_scope()

                    def same_scope():
                        return session_current() and account_scope() == original

                    run = await sync_journal_now({"username": username, "id": uid}, same_scope,
                                                 request.is_disconnected, requested_range=requested)
                    store.check(session_current(), "DENIED", 403)
                    store.check(not any(j.get("error") == "JOURNAL_STATE_UNVERIFIED" for j in run["jobs"]),
                                "WRITE_UNVERIFIED", 503)
                    store.check(len(run["jobs"]) == 2 and all(j["status"] != "skipped" for j in run["jobs"]),
                                "SYNC_BUSY", 409)
            status = journal.status(username, uid)
            status["recovery_read_only"] = journal_recovery_read_only()
            fingerprint = store.sync_scope(store.scope(runtime, username))
            progress = store.read(username, uid).get("sync_progress", {})
            latest = [max((m.get(market, {}) for m in (status["markets"], status["manual_markets"])),
                          key=lambda item: item.get("last_attempt_at", "")) for market in ("kr", "us")]
            status["rebind_required"] = any(s["scope"] != fingerprint for s in progress.values()) or any(
                item.get("error") == "ACCOUNT_SCOPE_CHANGED" for item in latest)
            if run is not None:
                status["sync_result"] = journal.sync_outcome(run["jobs"])
                if requested:
                    status["requested_range"] = requested
            return response(status)
        except store.JournalError as exc:
            return response({"code": exc.code}, exc.status)
        except OrderReadError as exc:
            return response({"code": exc.code}, 429 if exc.code == "ORDER_RATE_LIMITED" else 409)
        except (settings.SettingsValidationError, ValueError, TypeError):
            return response({"code": "INVALID_INPUT"}, 400)
        except Exception:
            return response({"code": "JOURNAL_UNAVAILABLE"}, 503)

    @router.get("/realized-period-accounts")
    async def realized_period_accounts(request: Request):
        from datetime import datetime
        from zoneinfo import ZoneInfo
        from fastapi.responses import JSONResponse
        from app.services.portfolio import read_portfolio_readonly
        from app.services.update_permissions import active_account
        username = runtime.get_current_username(request)
        user = runtime._get_authenticated_user(request)
        if not active_account(user) or str(user.get("id")) != str(request.state.user_id):
            return JSONResponse({"code": "DENIED"}, status_code=403)
        accounts = [{"id": a["id"], "label": a.get("name") or "토스 계좌",
                     "owner": a.get("owner") or "모두"}
                    for a in read_portfolio_readonly(username).get("accounts", [])
                    if a.get("id") and a.get("source") == "toss_api"
                    and a.get("broker") in ("토스", "토스증권")]
        today = datetime.now(ZoneInfo("Asia/Seoul")).date()
        return JSONResponse({"accounts": accounts, "from_date": today.replace(day=1).isoformat(),
                             "to_date": today.isoformat()}, headers={"Cache-Control": "no-store"})

    @router.post("/realized-period-comparison")
    async def realized_period_comparison(request: Request):
        import asyncio
        from datetime import date, datetime
        from zoneinfo import ZoneInfo
        from fastapi.responses import JSONResponse
        from app.services.toss_period_pnl_comparison import fetch_period
        from app.services.automation.toss_income import toss_account
        from app.services.update_permissions import active_account
        headers = {"Cache-Control": "no-store"}
        username, uid = runtime.get_current_username(request), request.state.user_id
        user = runtime._get_authenticated_user(request)
        if not active_account(user) or str(user.get("id")) != str(uid) or user.get("username") != username:
            return JSONResponse({"code": "DENIED"}, status_code=403, headers=headers)
        try:
            body = await request.json()
            account_id = body["account_id"]
            start, end = date.fromisoformat(body["from_date"]), date.fromisoformat(body["to_date"])
            today = datetime.now(ZoneInfo("Asia/Seoul")).date()
            if not isinstance(account_id, str) or not start <= end <= today or (end - start).days >= 200:
                raise ValueError
        except (KeyError, TypeError, ValueError):
            return JSONResponse({"code": "INVALID_REQUEST"}, status_code=400, headers=headers)
        if not toss_account(runtime, username, account_id):
            return JSONResponse({"code": "ACCOUNT_MAPPING_REQUIRED"}, status_code=409, headers=headers)
        decision = runtime.check_wts_feed_runtime_confirmation_for_username(uid, username)
        if not decision.confirmed:
            return JSONResponse({"code": decision.code}, status_code=409, headers=headers)
        generation = runtime.get_current_runtime_generation_id_for_username(uid, username)
        try:
            result = await fetch_period(runtime, username, account_id, start, end, runtime.TossWtsAdapter(username=username))
        except (OrderReadError, runtime.TossWtsAdapterError) as exc:
            return JSONResponse({"code": exc.code}, status_code=502, headers=headers)
        except Exception:
            return JSONResponse({"code": "COMPARISON_FAILED"}, status_code=503, headers=headers)
        if not generation or generation != runtime.get_current_runtime_generation_id_for_username(uid, username):
            return JSONResponse({"code": "SESSION_CHANGED"}, status_code=409, headers=headers)
        return JSONResponse(result, headers=headers)

    @router.get("/realized-shadow")
    async def toss_realized_shadow(request: Request):
        """Read-only API/WTS comparison for the currently linked Toss account."""
        try:
            from app.services.automation.toss_income import read_link, toss_account
            from app.services.automation.toss_realized_shadow import read_shadow
            from app.services.update_permissions import active_account

            username, uid = runtime.get_current_username(request), request.state.user_id
            user = runtime._get_authenticated_user(request)
            if not active_account(user) or str(user.get("id")) != str(uid) or user.get("username") != username:
                return response({"code": "DENIED"}, 403)
            link = read_link(username)
            generation = runtime.get_current_runtime_generation_id_for_username(uid, username)
            account_id = link.get("account_id")
            if (not account_id or link.get("user_id") != str(uid)
                    or not generation or link.get("generation") != generation):
                return response({"status": "not_linked", "comparisons": []})
            # The link is private to this authenticated user. Resolve it only
            # against that user's portfolio instead of loading the journal's
            # family scope, which is unrelated to the account binding here.
            destination = toss_account(runtime, username, account_id)
            if not destination:
                return response({"status": "not_linked", "comparisons": []})
            return response(read_shadow(username, account_id))
        except runtime.HTTPException:
            raise
        except Exception as exc:
            _LOGGER.exception("Toss realized shadow read failed (%s)", type(exc).__name__)
            return response({"code": "SHADOW_UNAVAILABLE"}, 503)

    @router.post("/review")
    async def journal_review(request: Request):
        import asyncio
        from app.services.automation import journal
        from app.services.update_permissions import active_account

        username, uid = runtime.get_current_username(request), request.state.user_id

        def authorize():
            active = runtime._get_authenticated_user(request)
            store.check(active_account(active) and active.get("id") == uid
                        and active.get("username") == username, "DENIED", 403)

        try:
            authorize()
            store.check(journal_origin(runtime, request), "ORIGIN_DENIED", 403)
            payload = await body_of(request)
            expected = imports.verify(runtime, request, "edit", payload.pop("editor", None))
            market = payload.pop("market", None)
            store.check(market in ("kr", "us"))
            store.check(expected == store.read(username, uid)["revision"], "CONFLICT", 409)
            today = datetime.now(journal.KST).date()
            requested = journal.requested_window(payload, today)
            start = date.fromisoformat(requested["from_date"]) if requested else today - timedelta(days=6)
            end = date.fromisoformat(requested["to_date"]) if requested else today
            result = await asyncio.wait_for(imports.review_orders(
                runtime, username, uid, start, end, market, authorize, request=request,
                explicit_window=bool(requested)),
                timeout=120)
            authorize()
            return response(result)
        except asyncio.TimeoutError:
            return response({"code": "JOURNAL_WINDOW_CLOSED"}, 409)
        except store.JournalError as exc:
            return response({"code": exc.code}, exc.status)
        except OrderReadError as exc:
            return response({"code": exc.code}, 429 if exc.code == "ORDER_RATE_LIMITED" else 409)
        except (ValueError, TypeError):
            return response({"code": "INVALID_INPUT"}, 400)
        except (FinancialStorageError, OSError):
            return response({"code": "STORAGE_UNAVAILABLE"}, 503)
        except Exception:
            return response({"code": "JOURNAL_UNAVAILABLE"}, 503)

    @router.post("/review/confirm")
    async def journal_review_confirm(request: Request):
        return await dispatch(request, "value-confirm")

    @router.post("/fx/resolve")
    async def journal_fx_resolve(request: Request):
        from app.services.journal_toss_fx import journal_reference_rate
        from app.services.update_permissions import active_account

        username, uid = runtime.get_current_username(request), request.state.user_id

        def authorize():
            active = runtime._get_authenticated_user(request)
            store.check(active_account(active) and active.get("id") == uid
                        and active.get("username") == username, "DENIED", 403)

        def permitted(ids):
            context = store.scope(runtime, username)
            return {row["id"]: row for row in store.read(username, uid)["trades"]
                    if row["id"] in ids and row["currency"] == "USD" and store.allowed(row, context)}

        try:
            authorize()
            store.check(journal_origin(runtime, request), "ORIGIN_DENIED", 403)
            payload = await body_of(request)
            ids = payload.get("ids")
            store.check(isinstance(ids, list) and 0 < len(ids) <= 5
                        and all(isinstance(key, str) and len(key) == 32 for key in ids)
                        and len(set(ids)) == len(ids))
            rows = permitted(ids)
            store.check(len(rows) == len(ids), "DENIED", 403)
            client = runtime.TossOpenAPI(username=username)
            results = {}
            if client.configured:
                for key, row in rows.items():
                    quote = await journal_reference_rate(client, username, row.get("filled_at"))
                    if quote:
                        results[key] = quote
            authorize()
            store.check(client.credentials_current(), "ORDER_AUTH_CHANGED", 409)
            current = permitted(ids)
            results = {key: value for key, value in results.items() if key in current
                       and current[key]["filled_at"] == rows[key]["filled_at"]}
            return response({"quotes": results})
        except store.JournalError as exc:
            return response({"code": exc.code}, exc.status)
        except (ValueError, TypeError):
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

    @router.delete("/records/{key}")
    async def remove_record(request: Request, key: str):
        return await dispatch(request, "trades", key)

    @router.post("/records/batch-delete")
    async def remove_records(request: Request):
        return await dispatch(request, "batch-delete")

    @router.get("/exclusions")
    async def exclusions(request: Request):
        return await dispatch(request, "excluded_orders")

    @router.delete("/exclusions/{key}")
    async def release_order(request: Request, key: str):
        return await dispatch(request, "excluded_orders", key)

    @router.post("/import/preview")
    async def journal_preview(request: Request):
        return await dispatch(request, "preview")

    @router.post("/import/confirm")
    async def journal_confirm(request: Request):
        return await dispatch(request, "confirm")

    return router
