"""KIS realized-profit HTTP routes."""
from __future__ import annotations

from types import ModuleType
from typing import Any
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse


def create_kis_realized_router(runtime: ModuleType) -> APIRouter:
    kis_router = APIRouter()

    @kis_router.get("/api/kis/status")
    async def kis_status(request: Request) -> JSONResponse:
        """Read-only KIS OpenAPI readiness status and account scope."""
        username = runtime.get_current_username(request)
        client = runtime.KISOpenAPI(username=username)
        cano, prdt_cd = client._parse_account_no()
        source_account_key = client.get_source_account_key() if cano else ""
        masked_account = client.get_masked_account()

        mapped_account_id = runtime._read_kis_mapping(username).get(source_account_key) if source_account_key else None
        resolution = runtime._realized_destination_resolution(
            username, "kis", provider_account_identity=f"{cano}{prdt_cd}" if cano else None,
            mapped_destination_account_id=mapped_account_id,
        )

        return JSONResponse(
            status_code=200,
            content={
                "configured": client.configured,
                "has_account": bool(cano),
                "masked_account": masked_account,
                "source_account_key": source_account_key,
                "source_account_label": masked_account,
                "source_scope_verified": bool(cano),
                "mapped_destination_account_id": resolution.auto_selected_account_id if resolution.mapping_status == "valid" else None,
                **runtime._realized_destination_payload(resolution),
                "is_virtual": client.is_virtual,
                "broker": "한국투자증권",
            },
            headers={"Cache-Control": "no-store"},
        )

    @kis_router.post("/api/kis/realized-feed/fetch")
    async def kis_realized_feed_fetch(request: Request) -> JSONResponse:
        """Fetch read-only, non-persisted realized P/L feed from KIS OpenAPI."""
        username = runtime.get_current_username(request)
        user_id = getattr(request.state, "user_id", None) or username

        try:
            body = await request.json()
            if not isinstance(body, dict):
                raise ValueError("Request body must be a JSON object")
        except Exception:
            raise HTTPException(
                status_code=400,
                detail={"code": "INVALID_REQUEST", "message": "Invalid JSON body"},
                headers={"Cache-Control": "no-store"},
            )

        try:
            market, from_date, to_date = runtime.validate_kis_feed_request(
                body.get("market"),
                body.get("from_date"),
                body.get("to_date"),
            )
        except ValueError as exc:
            raise HTTPException(
                status_code=400,
                detail={"code": "INVALID_REQUEST", "message": str(exc)},
                headers={"Cache-Control": "no-store"},
            )

        client = runtime.KISOpenAPI(username=username)
        if not client.configured:
            raise HTTPException(
                status_code=400,
                detail={"code": "CONFIG_REQUIRED", "message": "한국투자증권 OpenAPI AppKey/AppSecret이 설정되지 않았습니다."},
                headers={"Cache-Control": "no-store"},
            )
        source_account_key = client.get_source_account_key()
        masked_account = client.get_masked_account()
        if not source_account_key:
            raise HTTPException(
                status_code=400,
                detail={"code": "ACCOUNT_REQUIRED", "message": "한국투자증권 계좌번호가 설정되지 않았습니다."},
                headers={"Cache-Control": "no-store"},
            )

        try:
            rows, fetched_key, fetched_label = await client.fetch_realized_profit(
                market=market,
                from_date=from_date,
                to_date=to_date,
            )
            feed_response = runtime.build_kis_realized_feed_response(
                market=market,
                from_date=from_date,
                to_date=to_date,
                rows_raw=rows,
                source_account_key=source_account_key,
                source_account_label=masked_account,
                user_id=str(user_id),
            )
            return JSONResponse(
                status_code=200,
                content=feed_response,
                headers={"Cache-Control": "no-store"},
            )
        except runtime.KISOpenAPIError as exc:
            raise HTTPException(
                status_code=502,
                detail={"code": "KIS_API_ERROR", "message": str(exc)},
                headers={"Cache-Control": "no-store"},
            )
        except Exception as exc:
            runtime.logger.exception("KIS feed fetch failed: %s", exc)
            raise HTTPException(
                status_code=500,
                detail={"code": "FEED_FETCH_FAILED", "message": "KIS 실현손익 조회 중 오류가 발생했습니다."},
                headers={"Cache-Control": "no-store"},
            )

    @kis_router.post("/api/kis/realized-feed/import-preview")
    async def kis_realized_feed_import_preview(request: Request) -> JSONResponse:
        """Preview duplicate classification for selected KIS rows without persisting."""
        username = runtime.get_current_username(request)
        user_id = getattr(request.state, "user_id", None) or username

        try:
            body = await request.json()
            if not isinstance(body, dict):
                raise ValueError("Request body must be a JSON object")
        except Exception:
            raise HTTPException(
                status_code=400,
                detail={"code": "INVALID_REQUEST", "message": "Invalid JSON body"},
                headers={"Cache-Control": "no-store"},
            )

        selected_items = body.get("selected_items")
        if not isinstance(selected_items, list) or len(selected_items) == 0:
            raise HTTPException(
                status_code=400,
                detail={"code": "INVALID_REQUEST", "message": "selected_items must be a non-empty list"},
                headers={"Cache-Control": "no-store"},
            )

        account_id = body.get("account_id")
        if not isinstance(account_id, str) or not account_id.strip():
            raise HTTPException(
                status_code=400,
                detail={"code": "INVALID_REQUEST", "message": "account_id is required"},
                headers={"Cache-Control": "no-store"},
            )

        client = runtime.KISOpenAPI(username=username)
        source_account_key = client.get_source_account_key()
        masked_account = client.get_masked_account()
        if not source_account_key:
            raise HTTPException(
                status_code=400,
                detail={"code": "ACCOUNT_REQUIRED", "message": "한국투자증권 계좌 설정이 필요합니다."},
                headers={"Cache-Control": "no-store"},
            )
        cano, prdt_cd = client._parse_account_no()
        destination_account = runtime._require_realized_destination(
            username, "kis", account_id,
            provider_account_identity=f"{cano}{prdt_cd}" if cano else None,
            mapped_destination_account_id=runtime._read_kis_mapping(username).get(source_account_key),
        )

        existing_records = runtime.read_pnl_records(username=username)
        market = str(body.get("market") or "kr").strip().lower()

        preview_result = runtime.preview_kis_realized_selection(
            selected_items=selected_items,
            destination_account=destination_account,
            existing_records=existing_records,
            user_id=str(user_id),
            source_account_key=source_account_key,
            source_account_label=masked_account,
            market=market,
        )
        preview_result = runtime._apply_broker_import_preferences(preview_result, selected_items)

        items_hash = runtime._broker_import_items_hash(runtime.compute_kis_items_hash(selected_items), selected_items)
        preview_ticket = runtime.sign_kis_import_preview_ticket(
            account_id=str(destination_account["id"]),
            items_hash=items_hash,
            user_id=str(user_id),
            source_account_key=source_account_key,
        )
        preview_result["preview_ticket"] = preview_ticket

        return JSONResponse(
            status_code=200,
            content=preview_result,
            headers={"Cache-Control": "no-store"},
        )

    @kis_router.post("/api/kis/realized-feed/import")
    async def kis_realized_feed_import(request: Request) -> JSONResponse:
        """Commit eligible selected KIS rows into user normal realized P/L records.

        Rechecks duplicates at commit time to prevent race conditions.
        """
        username = runtime.get_current_username(request)
        user_id = getattr(request.state, "user_id", None) or username

        try:
            body = await request.json()
            if not isinstance(body, dict):
                raise ValueError("Request body must be a JSON object")
        except Exception:
            raise HTTPException(
                status_code=400,
                detail={"code": "INVALID_REQUEST", "message": "Invalid JSON body"},
                headers={"Cache-Control": "no-store"},
            )

        selected_items = body.get("selected_items")
        if not isinstance(selected_items, list) or len(selected_items) == 0:
            raise HTTPException(
                status_code=400,
                detail={"code": "INVALID_REQUEST", "message": "selected_items must be a non-empty list"},
                headers={"Cache-Control": "no-store"},
            )

        account_id = body.get("account_id")
        if not isinstance(account_id, str) or not account_id.strip():
            raise HTTPException(
                status_code=400,
                detail={"code": "INVALID_REQUEST", "message": "account_id is required"},
                headers={"Cache-Control": "no-store"},
            )

        client = runtime.KISOpenAPI(username=username)
        source_account_key = client.get_source_account_key()
        masked_account = client.get_masked_account()
        if not source_account_key:
            raise HTTPException(
                status_code=400,
                detail={"code": "ACCOUNT_REQUIRED", "message": "한국투자증권 계좌 설정이 필요합니다."},
                headers={"Cache-Control": "no-store"},
            )
        cano, prdt_cd = client._parse_account_no()
        destination_account = runtime._require_realized_destination(
            username, "kis", account_id,
            provider_account_identity=f"{cano}{prdt_cd}" if cano else None,
            mapped_destination_account_id=runtime._read_kis_mapping(username).get(source_account_key),
        )

        items_hash = runtime._broker_import_items_hash(runtime.compute_kis_items_hash(selected_items), selected_items)

        preview_ticket = body.get("preview_ticket")
        if runtime.has_wealth_import_preferences(selected_items) and not preview_ticket:
            raise HTTPException(
                status_code=400,
                detail={"code": "PREVIEW_TICKET_MISSING", "message": "Fresh import preview is required"},
                headers={"Cache-Control": "no-store"},
            )
        if preview_ticket:
            valid_ticket, ticket_err = runtime.verify_kis_import_preview_ticket(
                preview_ticket,
                account_id=str(destination_account["id"]),
                items_hash=items_hash,
                user_id=str(user_id),
                expected_account_key=source_account_key,
            )
            if not valid_ticket:
                raise HTTPException(
                    status_code=400,
                    detail={"code": ticket_err or "PREVIEW_TICKET_INVALID", "message": f"Preview verification failed: {ticket_err}"},
                    headers={"Cache-Control": "no-store"},
                )

        include_possible_duplicates = bool(body.get("include_possible_duplicates", False))
        market = str(body.get("market") or "kr").strip().lower()

        # Validate an existing binding before any financial record is created.  KIS
        # imports used to overwrite this mapping after the import completed.
        with runtime._KIS_IMPORT_LOCK:
            runtime._assert_kis_mapping_compatible(
                username,
                source_account_key,
                str(destination_account["id"]),
            )

        with runtime._KIS_IMPORT_LOCK, runtime.financial_user_locks(username, 'realized_pnl_records.json'):
            fresh_existing = runtime.read_pnl_records(username=username)
            classification = runtime.preview_kis_realized_selection(
                selected_items=selected_items,
                destination_account=destination_account,
                existing_records=fresh_existing,
                user_id=str(user_id),
                source_account_key=source_account_key,
                source_account_label=masked_account,
                market=market,
            )
            classification = runtime._apply_broker_import_preferences(classification, selected_items)

            imported_count = 0
            already_imported_count = 0
            possible_duplicate_skipped = 0
            invalid_count = 0
            imported_ids: list[str] = []
            completed_indices = []
            now_iso = runtime.datetime.now().astimezone().isoformat()

            for item in classification["items"]:
                status = item["status"]
                if status == "ALREADY_IMPORTED":
                    already_imported_count += 1
                    completed_indices.append(item["index"])
                    continue
                if status == "INVALID":
                    invalid_count += 1
                    continue
                if status == "POSSIBLE_DUPLICATE":
                    if not include_possible_duplicates:
                        possible_duplicate_skipped += 1
                        continue

                candidate = item.get("candidate")
                if not candidate:
                    invalid_count += 1
                    continue

                candidate_payload = dict(candidate)
                candidate_payload["source"] = "kis"
                candidate_payload["source_fingerprint"] = item["fingerprint"]
                candidate_payload["source_account_key"] = source_account_key
                candidate_payload["source_account_label"] = masked_account
                candidate_payload["source_account_scope"] = f"kis:{source_account_key}"
                candidate_payload["source_scope_verified"] = True
                candidate_payload["account_id"] = str(destination_account["id"])
                candidate_payload["destination_account_id"] = str(destination_account["id"])
                candidate_payload["imported_by_user_action"] = True
                candidate_payload["imported_at"] = now_iso

                created = runtime.create_pnl_record(candidate_payload, username=username)
                imported_ids.append(created["id"])
                completed_indices.append(item["index"])
                imported_count += 1

            # Do not silently remap a verified KIS source to another Wealth account.
            if source_account_key and destination_account.get("id"):
                with runtime._KIS_IMPORT_LOCK:
                    runtime._write_kis_mapping(username, source_account_key, str(destination_account["id"]))

            return JSONResponse(
                status_code=200,
                content={
                    "selected": len(selected_items),
                    "imported": imported_count,
                    "already_imported": already_imported_count,
                    "possible_duplicate_skipped": possible_duplicate_skipped,
                    "invalid": invalid_count,
                    "imported_ids": imported_ids,
                    "completed_indices": completed_indices,
                    "scope_kind": "verified",
                    "scope_verified": True,
                    "source_account_key": source_account_key,
                    "source_account_label": masked_account,
                    "destination_account": {
                        "id": destination_account.get("id"),
                        "broker": destination_account.get("broker") or "한국투자증권",
                        "account_name": destination_account.get("account_name") or destination_account.get("name"),
                        "owner": destination_account.get("owner"),
                    },
                },
                headers={"Cache-Control": "no-store"},
            )

    return kis_router
