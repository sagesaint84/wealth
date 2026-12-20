"""Register IPO action routes with shared rendering and origin validation."""
from __future__ import annotations

from types import ModuleType
from fastapi import APIRouter

from app.routers.ipo_web_action_common import (
    ACTION_LANDING_HTML, _render_action_card, _validate_same_origin_request, _fmt_qty, _fmt_krw,
)
from app.routers.ipo_web_action_landing import register_landing
from app.routers.ipo_web_action_execute import register_execute
from app.routers.ipo_web_action_link_sale import register_link_sale


def create_ipo_web_actions_router(runtime: ModuleType) -> APIRouter:
    router = APIRouter()
    register_landing(router, runtime)
    register_execute(router, runtime)
    register_link_sale(router, runtime)
    return router
