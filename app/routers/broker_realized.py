from __future__ import annotations

from types import ModuleType
from typing import Any

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse

from app.routers.broker_realized_kis import create_kis_realized_router
from app.routers.broker_realized_nh import create_nh_realized_router
from app.routers.broker_realized_kb import create_kb_realized_router
from app.routers.broker_realized_kiwoom import create_kiwoom_realized_router


def create_broker_import_http_helpers(runtime: ModuleType) -> dict[str, object]:
    # Use live app bindings for existing callers and patches.
    def _broker_import_items_hash(provider_hash: str, selected_items: list[dict[str, Any]]) -> str:
        if not runtime.has_wealth_import_preferences(selected_items):
            return provider_hash
        try:
            return runtime.compute_wealth_import_items_hash(provider_hash, selected_items)
        except runtime.BrokerRealizedImportError as exc:
            raise runtime.HTTPException(
                status_code=400,
                detail={"code": str(exc), "message": "Broker import accounting selection is invalid"},
            ) from exc

    def _apply_broker_import_preferences(
        result: dict[str, Any], selected_items: list[dict[str, Any]],
    ) -> dict[str, Any]:
        if not runtime.has_wealth_import_preferences(selected_items):
            return result
        try:
            return runtime.apply_wealth_import_preferences(result, selected_items)
        except runtime.BrokerRealizedImportError as exc:
            raise runtime.HTTPException(
                status_code=400,
                detail={"code": str(exc), "message": "Broker import accounting selection is invalid"},
            ) from exc

    return {
        "_broker_import_items_hash": _broker_import_items_hash,
        "_apply_broker_import_preferences": _apply_broker_import_preferences,
    }

def create_broker_realized_routers(
    runtime: ModuleType,
) -> tuple[APIRouter, APIRouter, APIRouter, APIRouter]:
    return (
        create_kis_realized_router(runtime),
        create_nh_realized_router(runtime),
        create_kb_realized_router(runtime),
        create_kiwoom_realized_router(runtime),
    )
