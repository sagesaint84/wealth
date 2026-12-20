"""IPO web action execute route."""
from __future__ import annotations
from types import ModuleType
from fastapi import APIRouter, Request
from fastapi.responses import HTMLResponse
from app.routers.ipo_web_action_common import _fmt_qty, _fmt_krw


def register_execute(router: APIRouter, runtime: ModuleType) -> None:
    @router.post("/a/{token}/execute", include_in_schema=False)
    async def post_web_action_execute(request: Request, token: str) -> HTMLResponse:
        from app.services.action_v2 import execute_web_action, validate_action_token
        from app.services.ipo.actions import IpoActionError

        # 1. CSRF same-origin check
        if not runtime._validate_same_origin_request(request):
            return runtime._render_action_card(
                page_title="접근 제한",
                header_title="요청 검증 실패",
                description="안전하지 않거나 허용되지 않은 출처에서의 요청입니다.",
                info_dict={"오류": "CSRF_FORBIDDEN"},
                action_content="",
                status_code=403,
            )

        # 2. Token format validation
        try:
            token = validate_action_token(token)
        except Exception:
            return runtime._render_action_card(
                page_title="유효하지 않은 링크",
                header_title="작업 링크 오류",
                description="해당 링크가 존재하지 않거나 유효하지 않습니다.",
                info_dict={"상태": "유효하지 않음"},
                action_content="",
                status_code=404,
            )

        current_user = runtime.get_current_username(request)
        try:
            result = execute_web_action(token, authenticated_username=current_user)
        except IpoActionError as exc:
            err_msg = str(exc)
            if err_msg == "ACTION_NOT_FOUND":
                return runtime._render_action_card(
                    page_title="유효하지 않은 링크",
                    header_title="작업 링크 오류",
                    description="해당 링크가 존재하지 않거나 유효하지 않습니다.",
                    info_dict={"상태": "유효하지 않음"},
                    action_content="",
                    status_code=404,
                )
            elif err_msg == "FORBIDDEN":
                return runtime._render_action_card(
                    page_title="접근 제한",
                    header_title="접근 권한 없음",
                    description="해당 작업에 대한 접근 권한이 없습니다. 올바른 계정으로 로그인해 주세요.",
                    info_dict={"요청 계정": current_user},
                    action_content="",
                    status_code=403,
                )
            elif err_msg == "ACTION_EXPIRED":
                return runtime._render_action_card(
                    page_title="만료된 링크",
                    header_title="작업 기한 만료",
                    description="해당 청약 신청 기한이 이미 만료되었습니다.",
                    info_dict={"상태": "기한 만료"},
                    action_content="",
                    status_code=410,
                )
            elif err_msg == "ACTION_NOT_EXECUTABLE":
                return runtime._render_action_card(
                    page_title="실행 불가",
                    header_title="실행할 수 없는 작업",
                    description="해당 작업은 현재 웹 액션으로 실행할 수 없습니다.",
                    info_dict={"상태": "ACTION_NOT_EXECUTABLE"},
                    action_content="",
                    status_code=400,
                )
            elif err_msg in (
                "ACTION_ALREADY_RUNNING",
                "ACTION_V2_STATE_INVALID",
                "ACTION_TOKEN_INVALID",
                "SUBSCRIPTION_NOT_ACTIVE",
                "OWNER_NOT_ELIGIBLE",
                "IPO_NOT_FOUND",
            ):
                # Known stable business error codes
                safe_descriptions = {
                    "ACTION_ALREADY_RUNNING": "다른 작업이 처리 중입니다. 잠시 후 다시 시도해 주세요.",
                    "ACTION_V2_STATE_INVALID": "작업 저장소 상태를 확인할 수 없습니다.",
                    "ACTION_TOKEN_INVALID": "유효하지 않은 요청 토큰입니다.",
                    "SUBSCRIPTION_NOT_ACTIVE": "청약 진행 기간이 아닙니다.",
                    "OWNER_NOT_ELIGIBLE": "해당 청약의 신청 대상자가 아닙니다.",
                    "IPO_NOT_FOUND": "대상 공모주 정보를 찾을 수 없습니다.",
                }
                desc = safe_descriptions.get(err_msg, "작업을 처리할 수 없습니다.")
                return runtime._render_action_card(
                    page_title="처리 실패",
                    header_title="작업 처리 실패",
                    description=desc,
                    info_dict={"상태": err_msg},
                    action_content="",
                    status_code=400,
                )
            else:
                runtime.logger.warning("Action execution failed with unmapped error: %s", err_msg)
                return runtime._render_action_card(
                    page_title="처리 실패",
                    header_title="작업 처리 실패",
                    description="작업을 처리할 수 없습니다.",
                    info_dict={"상태": "ERROR"},
                    action_content="",
                    status_code=400,
                )

        status = result.get("status")
        owner = result.get("owner", "")
        if status == "already_applied":
            return runtime._render_action_card(
                page_title="청약 완료",
                header_title="이미 처리 완료",
                description=f"{owner} 님의 청약 완료 처리가 이미 반영되어 있습니다.",
                info_dict={"대상자": owner, "처리 결과": "기 반영됨"},
                action_content="",
                status_code=200,
            )
        elif status == "already_processed":
            return runtime._render_action_card(
                page_title="처리 완료",
                header_title="이미 처리 완료",
                description="해당 작업 링크는 이미 처리되었습니다.",
                info_dict={"처리 결과": "이미 처리됨"},
                action_content="",
                status_code=200,
            )
        elif status == "applied":
            notification_status = result.get("notification", {}).get("status")
            confirmation_info = {}
            if notification_status in {"failed", "partial", "unconfigured"}:
                confirmation_info["확인 알림"] = "일부 알림을 보내지 못했습니다. 청약 완료 기록은 저장되었습니다."
            return runtime._render_action_card(
                page_title="청약 완료 완료",
                header_title="청약 완료 처리 성공",
                description=f"축하합니다! {owner} 님의 공모주 청약이 성공적으로 완료 처리되었습니다.",
                info_dict={"대상자": owner, "처리 결과": "청약 완료 등록 성공", **confirmation_info},
                action_content="",
                status_code=200,
            )
        else:
            return runtime._render_action_card(
                page_title="작업 완료",
                header_title="작업 처리 완료",
                description="작업이 성공적으로 처리되었습니다.",
                info_dict={"처리 결과": "완료"},
                action_content="",
                status_code=200,
            )
