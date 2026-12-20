"""KB realized-profit HTTP routes."""
from __future__ import annotations

from types import ModuleType
from typing import Any
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse


def create_kb_realized_router(runtime: ModuleType) -> APIRouter:
    kb_router = APIRouter()

    @kb_router.get("/api/kb/status")
    async def kb_status(request: Request) -> JSONResponse:
        username = runtime.get_current_username(request)
        client = runtime.KBOpenAPI(username=username)
        if not client.realized_configured:
            return JSONResponse(
                {
                    "configured": False, "accounts": [], "broker": "KB증권",
                    "missing_configuration": [
                        name for name, present in (
                            ("api_credentials", client.configured),
                            ("account", bool(client.gnl_ac_no)),
                            ("product", bool(client.gds_no)),
                        ) if not present
                    ],
                    "available_markets": ["kr"], "source_scope_verified": False,
                },
                headers={"Cache-Control": "no-store"},
            )
        source_key, label = client.get_realized_source_account_state()
        mapping = runtime._read_kb_mapping(username)
        resolution = runtime._realized_destination_resolution(
            username, "kb", mapped_destination_account_id=mapping.get(source_key),
        )
        account = {
            "source_account_key": source_key,
            "source_account_label": label,
            "mapped_destination_account_id": resolution.auto_selected_account_id if resolution.mapping_status == "valid" else None,
            **runtime._realized_destination_payload(resolution),
            "source_scope_verified": False,
        }
        return JSONResponse(
            {
                "configured": True, "accounts": [account], "broker": "KB증권",
                "available_markets": ["kr"], "source_scope_verified": False,
            },
            headers={"Cache-Control": "no-store"},
        )

    @kb_router.post("/api/kb/realized-feed/fetch")
    async def kb_realized_feed_fetch(request: Request) -> JSONResponse:
        username = runtime.get_current_username(request)
        user_id = getattr(request.state, "user_id", None)
        if not user_id:
            raise HTTPException(status_code=401, detail={"code": "USER_ID_REQUIRED", "message": "Stable user identity required"})
        body = await request.json()
        market = str(body.get("market") or "").lower()
        if market in {"overseas", "us", "foreign"}:
            raise HTTPException(status_code=400, detail={"code": "UNSUPPORTED_MARKET", "message": "KB overseas realized P/L is not supported"})
        if market not in {"kr", "domestic"}:
            raise HTTPException(status_code=400, detail={"code": "INVALID_REQUEST", "message": "market must be kr or domestic"})
        client = runtime.KBOpenAPI(username=username)
        if not client.realized_configured:
            raise HTTPException(status_code=400, detail={"code": "KB_NOT_READY", "message": "KB realized account configuration is incomplete"})
        try:
            rows, source_key, label = await client.fetch_domestic_realized_pnl(
                from_date=str(body.get("from_date") or ""),
                to_date=str(body.get("to_date") or ""),
                stock_code=body.get("stock_code"),
            )
            return JSONResponse(
                runtime.build_kb_realized_feed(
                    rows, market="kr", source_account_key=source_key,
                    source_account_label=label, user_id=str(user_id),
                ),
                headers={"Cache-Control": "no-store"},
            )
        except runtime.KBOpenAPIError as exc:
            raise HTTPException(
                status_code=502,
                detail={"code": "KB_API_ERROR", "message": "KB realized feed unavailable"},
            ) from exc

    @kb_router.post("/api/kb/realized-feed/import-preview")
    async def kb_realized_feed_import_preview(request: Request) -> JSONResponse:
        username = runtime.get_current_username(request)
        user_id = getattr(request.state, "user_id", None)
        if not user_id:
            raise HTTPException(status_code=401, detail={"code": "USER_ID_REQUIRED", "message": "Stable user identity required"})
        body = await request.json()
        selected = body.get("selected_items")
        market = str(body.get("market") or "").lower()
        source_key = str(body.get("source_account_key") or "")
        if market in {"overseas", "us", "foreign"}:
            raise HTTPException(status_code=400, detail={"code": "UNSUPPORTED_MARKET", "message": "KB overseas realized P/L is not supported"})
        if not isinstance(selected, list) or not selected or market not in {"kr", "domestic"}:
            raise HTTPException(status_code=400, detail={"code": "INVALID_REQUEST", "message": "Invalid KB preview request"})
        market = "kr"
        _, label = runtime._verify_kb_source_context(runtime.KBOpenAPI(username=username), source_key)
        destination = runtime._kb_destination(username, body.get("account_id"), source_key)
        result = runtime.preview_kb_realized_selection(
            selected, destination, runtime._read_kb_pnl_records_strict(username),
            user_id=str(user_id), source_account_key=source_key,
            source_account_label=label, market=market,
        )
        result = runtime._apply_broker_import_preferences(result, selected)
        result["preview_ticket"] = runtime.sign_kb_import_preview_ticket(
            account_id=str(destination["id"]),
            items_hash=runtime._broker_import_items_hash(runtime.compute_kb_items_hash(selected), selected),
            user_id=str(user_id), source_account_key=source_key, market=market,
        )
        return JSONResponse(result, headers={"Cache-Control": "no-store"})

    @kb_router.post("/api/kb/realized-feed/import")
    async def kb_realized_feed_import(request: Request) -> JSONResponse:
        username = runtime.get_current_username(request)
        user_id = getattr(request.state, "user_id", None)
        if not user_id:
            raise HTTPException(status_code=401, detail={"code": "USER_ID_REQUIRED", "message": "Stable user identity required"})
        body = await request.json()
        selected = body.get("selected_items")
        market = str(body.get("market") or "").lower()
        source_key = str(body.get("source_account_key") or "")
        if market in {"overseas", "us", "foreign"}:
            raise HTTPException(status_code=400, detail={"code": "UNSUPPORTED_MARKET", "message": "KB overseas realized P/L is not supported"})
        if not isinstance(selected, list) or not selected or market not in {"kr", "domestic"}:
            raise HTTPException(status_code=400, detail={"code": "INVALID_REQUEST", "message": "Invalid KB import request"})
        market = "kr"
        _, label = runtime._verify_kb_source_context(runtime.KBOpenAPI(username=username), source_key)
        destination = runtime._kb_destination(username, body.get("account_id"), source_key)
        valid, error = runtime.verify_kb_import_preview_ticket(
            str(body.get("preview_ticket") or ""), account_id=str(destination["id"]),
            items_hash=runtime._broker_import_items_hash(runtime.compute_kb_items_hash(selected), selected),
            user_id=str(user_id), source_account_key=source_key, market=market,
        )
        if not valid:
            raise HTTPException(
                status_code=400,
                detail={"code": error or "PREVIEW_TICKET_INVALID", "message": "KB preview verification failed"},
            )
        with runtime._KB_IMPORT_LOCK, runtime.financial_user_locks(username, 'realized_pnl_records.json'):
            destination_id = str(destination["id"])
            mapping_exists = runtime._assert_kb_mapping_compatible(username, source_key, destination_id)
            current = runtime._read_kb_pnl_records_strict(username)
            runtime._assert_kb_source_records_destination(current, source_key, destination_id)
            result = runtime.preview_kb_realized_selection(
                selected, destination, current, user_id=str(user_id),
                source_account_key=source_key, source_account_label=label, market=market,
            )
            result = runtime._apply_broker_import_preferences(result, selected)
            already_items = [item for item in result["items"] if item.get("status") == "ALREADY_IMPORTED"]
            if already_items and not runtime._kb_imported_items_match_destination(
                {"items": already_items}, current, source_key, destination_id,
            ):
                raise HTTPException(
                    status_code=409,
                    detail={"code": "DESTINATION_MAPPING_CONFLICT", "message": "Imported KB records belong to another destination"},
                )
            now = runtime.datetime.now().astimezone().isoformat()
            imported = 0
            imported_ids: list[str] = []
            completed_indices = [item["index"] for item in already_items]
            include_possible = bool(body.get("include_possible_duplicates", False))
            for item in result["items"]:
                if item["status"] != "NEW" and not (include_possible and item["status"] == "POSSIBLE_DUPLICATE"):
                    continue
                candidate = dict(item["candidate"])
                source_meta = candidate.get("source_meta") if isinstance(candidate.get("source_meta"), dict) else {}
                source_meta = {
                    key: source_meta[key]
                    for key in ("api_id", "pnl_netness")
                    if key in source_meta
                }
                candidate.update({
                    "source": "kb",
                    "source_fingerprint": item["fingerprint"],
                    "source_account_key": source_key,
                    "source_account_scope": f"kb:{source_key}",
                    "source_scope_verified": False,
                    "account_id": destination_id,
                    "destination_account_id": destination_id,
                    "imported_by_user_action": True,
                    "imported_at": now,
                    "source_meta": source_meta,
                })
                created = runtime.create_pnl_record(candidate, username=username)
                imported_ids.append(created["id"])
                completed_indices.append(item["index"])
                imported += 1
            repairable = (
                not mapping_exists
                and imported == 0
                and runtime._kb_imported_items_match_destination(result, current, source_key, destination_id)
            )
            mapping_status = "already_present" if mapping_exists else "not_written"
            mapping_warning = None
            mapping_repaired = False
            if imported or repairable:
                try:
                    changed = runtime._write_kb_mapping(username, source_key, destination_id)
                    mapping_status = "repaired" if repairable and changed else "persisted" if changed else "already_present"
                    mapping_repaired = bool(repairable and changed)
                except OSError:
                    mapping_status = "warning"
                    mapping_warning = "MAPPING_PERSISTENCE_FAILED"
        return JSONResponse(
            {
                "selected": len(selected), "imported": imported,
                "already_imported": result["counts"]["already_imported"],
                "possible_duplicate_skipped": 0 if include_possible else result["counts"]["possible_duplicate"],
                "invalid": result["counts"]["invalid"], "imported_ids": imported_ids,
                "completed_indices": completed_indices,
                "destination_account": {"id": destination.get("id")},
                "mapping_status": mapping_status, "mapping_warning": mapping_warning,
                "mapping_repaired": mapping_repaired,
                "partial_success": bool(imported and mapping_warning),
                "source_scope_verified": False,
            },
            headers={"Cache-Control": "no-store"},
        )

    return kb_router
