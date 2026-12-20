"""NH realized-profit HTTP routes."""
from __future__ import annotations

from types import ModuleType
from typing import Any
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse


def create_nh_realized_router(runtime: ModuleType) -> APIRouter:
    nh_router = APIRouter()

    @nh_router.get("/api/nh/status")
    async def nh_status(request: Request) -> JSONResponse:
        username = runtime.get_current_username(request); client = runtime.NhPlugOpenAPI(username=username)
        if not client.configured:
            return JSONResponse({"configured": False, "accounts": [], "broker": "NH투자증권"}, headers={"Cache-Control":"no-store"})
        try:
            mapping = runtime._read_nh_mapping(username)
            accounts=[]
            for account in await client._accounts():
                act_no=str(account.get("acct_no") or account.get("act_no") or "").strip()
                if not act_no: continue
                key=runtime.compute_nh_account_key(act_no)
                resolution=runtime._realized_destination_resolution(
                    username, "nh", provider_account_identity=act_no,
                    mapped_destination_account_id=mapping.get(key),
                )
                accounts.append({
                    "source_account_key":key,"source_account_label":runtime.mask_nh_account(act_no),
                    "mapped_destination_account_id":resolution.auto_selected_account_id if resolution.mapping_status == "valid" else None,
                    **runtime._realized_destination_payload(resolution),
                })
            return JSONResponse({"configured":True,"accounts":accounts,"broker":"NH투자증권"},headers={"Cache-Control":"no-store"})
        except runtime.NhPlugOpenAPIError:
            raise HTTPException(status_code=502, detail={"code":"NH_API_ERROR","message":"NH status unavailable"})

    @nh_router.post("/api/nh/realized-feed/fetch")
    async def nh_realized_feed_fetch(request: Request) -> JSONResponse:
        username=runtime.get_current_username(request); user_id=getattr(request.state,"user_id",None)
        if not user_id: raise HTTPException(status_code=401,detail={"code":"USER_ID_REQUIRED","message":"Stable user identity required"})
        body=await request.json(); market=str(body.get("market") or "").lower(); source_key=str(body.get("source_account_key") or "")
        if market not in {"kr","us"}: raise HTTPException(status_code=400,detail={"code":"INVALID_REQUEST","message":"market must be kr or us"})
        client=runtime.NhPlugOpenAPI(username=username); act_no,label=await runtime._resolve_nh_source_account(client,source_key)
        try:
            rows,fetched_key,_=await client.fetch_realized_profit(act_no=act_no,market=market,from_date=str(body.get("from_date") or ""),to_date=str(body.get("to_date") or ""))
            if fetched_key != source_key: raise HTTPException(status_code=400,detail={"code":"SCOPE_MISMATCH","message":"NH source account changed"})
            return JSONResponse(runtime.build_nh_realized_feed(rows,market=market,source_account_key=source_key,source_account_label=label,user_id=str(user_id)),headers={"Cache-Control":"no-store"})
        except runtime.NhPlugOpenAPIError:
            raise HTTPException(status_code=502,detail={"code":"NH_API_ERROR","message":"NH realized feed unavailable"})

    @nh_router.post("/api/nh/realized-feed/import-preview")
    async def nh_realized_feed_import_preview(request: Request) -> JSONResponse:
        username=runtime.get_current_username(request); user_id=getattr(request.state,"user_id",None)
        if not user_id: raise HTTPException(status_code=401,detail={"code":"USER_ID_REQUIRED","message":"Stable user identity required"})
        body=await request.json(); selected=body.get("selected_items"); market=str(body.get("market") or "").lower(); key=str(body.get("source_account_key") or "")
        if not isinstance(selected,list) or not selected or market not in {"kr","us"}: raise HTTPException(status_code=400,detail={"code":"INVALID_REQUEST","message":"Invalid NH preview request"})
        client=runtime.NhPlugOpenAPI(username=username); act_no,label=await runtime._resolve_nh_source_account(client,key)
        destination=runtime._nh_destination(username,body.get("account_id"),key,act_no)
        result=runtime.preview_nh_realized_selection(selected,destination,runtime._read_nh_pnl_records_strict(username),user_id=str(user_id),source_account_key=key,source_account_label=label,market=market)
        result=runtime._apply_broker_import_preferences(result,selected)
        result["preview_ticket"]=runtime.sign_nh_import_preview_ticket(account_id=str(destination["id"]),items_hash=runtime._broker_import_items_hash(runtime.compute_nh_items_hash(selected),selected),user_id=str(user_id),source_account_key=key,market=market)
        return JSONResponse(result,headers={"Cache-Control":"no-store"})

    @nh_router.post("/api/nh/realized-feed/import")
    async def nh_realized_feed_import(request: Request) -> JSONResponse:
        username=runtime.get_current_username(request); user_id=getattr(request.state,"user_id",None)
        if not user_id: raise HTTPException(status_code=401,detail={"code":"USER_ID_REQUIRED","message":"Stable user identity required"})
        body=await request.json(); selected=body.get("selected_items"); market=str(body.get("market") or "").lower(); key=str(body.get("source_account_key") or "")
        if not isinstance(selected,list) or not selected: raise HTTPException(status_code=400,detail={"code":"INVALID_REQUEST","message":"selected_items required"})
        client=runtime.NhPlugOpenAPI(username=username); act_no,label=await runtime._resolve_nh_source_account(client,key)
        destination=runtime._nh_destination(username,body.get("account_id"),key,act_no)
        valid,error=runtime.verify_nh_import_preview_ticket(str(body.get("preview_ticket") or ""),account_id=str(destination["id"]),items_hash=runtime._broker_import_items_hash(runtime.compute_nh_items_hash(selected),selected),user_id=str(user_id),source_account_key=key,market=market)
        if not valid: raise HTTPException(status_code=400,detail={"code":error or "PREVIEW_TICKET_INVALID","message":"NH preview verification failed"})
        with runtime._NH_IMPORT_LOCK, runtime.financial_user_locks(username, 'realized_pnl_records.json'):
            destination_id=str(destination["id"])
            mapping_exists=runtime._assert_nh_mapping_compatible(username,key,destination_id)
            current=runtime._read_nh_pnl_records_strict(username)
            runtime._assert_nh_source_records_destination(current,key,destination_id)
            result=runtime.preview_nh_realized_selection(selected,destination,current,user_id=str(user_id),source_account_key=key,source_account_label=label,market=market)
            result=runtime._apply_broker_import_preferences(result,selected)
            already_items=[item for item in result["items"] if item.get("status")=="ALREADY_IMPORTED"]
            if already_items:
                already_result={"items":already_items}
                if not runtime._nh_imported_items_match_destination(already_result,current,key,destination_id):
                    raise HTTPException(status_code=409,detail={"code":"DESTINATION_MAPPING_CONFLICT","message":"Imported NH records belong to a different destination"})
            now=runtime.datetime.now().astimezone().isoformat(); imported=0; ids=[]
            include_possible=bool(body.get("include_possible_duplicates",False))
            completed_indices = [item["index"] for item in already_items]
            for item in result["items"]:
                if item["status"]!="NEW" and not (include_possible and item["status"]=="POSSIBLE_DUPLICATE"): continue
                candidate=dict(item["candidate"]); candidate.update({"source":"nh","source_fingerprint":item["fingerprint"],"source_account_key":key,"source_account_label":label,"source_account_scope":f"nh:{key}","source_scope_verified":True,"account_id":destination_id,"destination_account_id":destination_id,"imported_by_user_action":True,"imported_at":now,"source_meta":{"market":market,"country":candidate.get("country"),"classification":candidate.get("classification")}})
                created=runtime.create_pnl_record(candidate,username=username); ids.append(created["id"]); imported+=1
                completed_indices.append(item["index"])
            repairable=(not mapping_exists and imported==0 and runtime._nh_imported_items_match_destination(result,current,key,destination_id))
            mapping_status="already_present" if mapping_exists else "not_written"
            mapping_warning=None
            mapping_repaired=False
            if imported or repairable:
                try:
                    changed=runtime._write_nh_mapping(username,key,destination_id)
                    mapping_status="repaired" if repairable and changed else "persisted" if changed else "already_present"
                    mapping_repaired=bool(repairable and changed)
                except OSError:
                    mapping_status="warning"
                    mapping_warning="MAPPING_PERSISTENCE_FAILED"
        return JSONResponse({"selected":len(selected),"imported":imported,"already_imported":result["counts"]["already_imported"],"possible_duplicate_skipped":0 if include_possible else result["counts"]["possible_duplicate"],"invalid":result["counts"]["invalid"],"imported_ids":ids,"completed_indices":completed_indices,"destination_account":{"id":destination.get("id")},"mapping_status":mapping_status,"mapping_warning":mapping_warning,"mapping_repaired":mapping_repaired,"partial_success":bool(imported and mapping_warning)},headers={"Cache-Control":"no-store"})

    return nh_router
