"""IPO web action link sale route."""
from __future__ import annotations
from types import ModuleType
from fastapi import APIRouter, Request
from fastapi.responses import HTMLResponse
from app.routers.ipo_web_action_common import _fmt_qty, _fmt_krw


def register_link_sale(router: APIRouter, runtime: ModuleType) -> None:
    @router.post("/a/{token}/link-sale", include_in_schema=False)
    async def post_web_action_link_sale(request: Request, token: str) -> HTMLResponse:
        """Link a P&L record to an IPO allocation (OPEN_IPO_SALE_FLOW)."""
        from app.services.action_v2 import (
            ACTION_TYPE_OPEN_IPO_SALE_FLOW,
            get_web_action_metadata,
            is_action_expired,
            mark_web_action_consumed_if_current,
            validate_action_token,
        )
        from app.services.ipo.allocation import (
            AllocationConflict,
            allocation_summary,
            link_sale,
        )
        from app.services.ipo.applications import (
            ApplicationRevisionConflict,
            InvalidApplicationError,
            get_user_applications,
        )
        from app.services.ipo.store import read_market_store_read_only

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
        action = get_web_action_metadata(token)
        if not action:
            return runtime._render_action_card(
                page_title="유효하지 않은 링크",
                header_title="작업 링크 오류",
                description="해당 링크가 존재하지 않거나 유효하지 않습니다.",
                info_dict={"상태": "유효하지 않음"},
                action_content="",
                status_code=404,
            )

        # 3. Cross-user authorization
        if action.get("username") != current_user:
            return runtime._render_action_card(
                page_title="접근 제한",
                header_title="접근 권한 없음",
                description="해당 작업에 대한 접근 권한이 없습니다. 올바른 계정으로 로그인해 주세요.",
                info_dict={"요청 계정": current_user},
                action_content="",
                status_code=403,
            )

        # 4. Action type guard — only OPEN_IPO_SALE_FLOW handled here
        if action.get("action_type") != ACTION_TYPE_OPEN_IPO_SALE_FLOW:
            return runtime._render_action_card(
                page_title="지원하지 않는 작업",
                header_title="알 수 없는 작업",
                description="지원되지 않는 작업 유형입니다.",
                info_dict={"작업 유형": str(action.get("action_type"))},
                action_content="",
                status_code=400,
            )

        # 5. Expiry check
        if is_action_expired(action):
            return runtime._render_action_card(
                page_title="만료된 링크",
                header_title="작업 기한 만료",
                description="해당 상장일 매도 기록 기한이 이미 만료되었습니다.",
                info_dict={"상태": "기한 만료"},
                action_content="",
                status_code=410,
            )

        meta = action.get("metadata", {})
        ipo_id = meta.get("ipo_id") or ""
        owner = meta.get("owner") or ""
        stock_code = ""
        listing_date = None

        # Resolve canonical IPO name for display
        ipo_name = "공모주"
        matched_ipo = None
        try:
            market_ipos = read_market_store_read_only().get("ipos", [])
            matched_ipo = next((x for x in market_ipos if x.get("ipo_id") == ipo_id), None)
            if matched_ipo and matched_ipo.get("company_name"):
                ipo_name = matched_ipo["company_name"]
            elif matched_ipo and matched_ipo.get("name"):
                ipo_name = matched_ipo["name"]
            if isinstance(matched_ipo, dict):
                stock_code = str(matched_ipo.get("stock_code") or "")
                listing_date = str(
                    matched_ipo.get("actual_listing_date")
                    or matched_ipo.get("expected_listing_date")
                    or ""
                )[:10] or None
        except Exception as exc:
            runtime.logger.warning("Failed to resolve canonical IPO company name: %s", type(exc).__name__)

        if not isinstance(matched_ipo, dict) or not stock_code or not listing_date:
            return runtime._render_action_card(
                page_title="연결 실패",
                header_title="매도 기록 연결 실패",
                description="상장 종목 정보를 확인할 수 없습니다.",
                info_dict={"종목명": ipo_name, "대상자": owner, "상태": "오류"},
                action_content="",
                status_code=400,
            )

        # Re-resolve current application/account state.  The action was valid at
        # creation time, but a stale link must not bypass current owner/account
        # eligibility.
        current_apps = get_user_applications(current_user)
        current_app = (current_apps.get("applications") or {}).get(ipo_id, {})
        if owner not in list(current_app.get("applied_owners") or []):
            return runtime._render_action_card(
                page_title="연결 실패",
                header_title="매도 기록 연결 불가",
                description="현재 청약 신청 상태를 확인해 주세요.",
                info_dict={"종목명": ipo_name, "상태": "OWNER_NOT_ELIGIBLE"},
                action_content="",
                status_code=400,
            )
        current_applicant = (current_app.get("applicants") or {}).get(owner)
        if (
            not isinstance(current_applicant, dict)
            or not current_applicant.get("broker_id")
            or not current_applicant.get("account_id")
        ):
            return runtime._render_action_card(
                page_title="계좌 연결 필요",
                header_title="청약 계좌 연결 필요",
                description="매도 기록을 연결하려면 먼저 청약 계좌를 연결해 주세요.",
                info_dict={"종목명": ipo_name, "대상자": owner, "상태": "UNRESOLVED_ACCOUNT"},
                action_content="",
                status_code=400,
            )

        # A stale action must never create an additional link.  FULLY_SOLD is
        # derived from allocation links; consume the URL lifecycle only now.
        try:
            pre_status = allocation_summary(current_user, ipo_id, owner, stock_code, listing_date).get("status")
        except InvalidApplicationError:
            pre_status = "UNRESOLVED"
        if pre_status == "FULLY_SOLD":
            try:
                mark_web_action_consumed_if_current(
                    token, authenticated_username=current_user,
                    action_type=ACTION_TYPE_OPEN_IPO_SALE_FLOW,
                )
            except Exception as exc:
                runtime.logger.warning("Failed to consume stale fully-sold action: %s", type(exc).__name__)
            return runtime._render_action_card(
                page_title="매도 기록 완료", header_title="매도 기록 완료",
                description="해당 배정 물량이 전량 매도 처리 완료되었습니다.",
                info_dict={"종목명": ipo_name, "대상자": owner, "상태": "전량 매도 완료"},
                action_content="", status_code=200,
            )
        if pre_status == "LINK_DATA_MISSING":
            return runtime._render_action_card(
                page_title="연결 실패", header_title="매도 연결 데이터 오류",
                description="기존 매도 연결 데이터를 먼저 확인해 주세요.",
                info_dict={"종목명": ipo_name, "대상자": owner, "상태": "IPO_LINK_DATA_MISSING"},
                action_content="", status_code=409,
            )
        if pre_status in {"NO_ALLOCATION", "UNRESOLVED"}:
            return runtime._render_action_card(
                page_title="연결 실패", header_title="매도 기록 연결 불가",
                description="배정수량 기록을 먼저 확인해 주세요.",
                info_dict={"종목명": ipo_name, "대상자": owner, "상태": pre_status},
                action_content="", status_code=400,
            )

        # 6. Parse POST body
        try:
            form = await request.form()
            pnl_record_id = str(form.get("pnl_record_id") or "").strip()
            matched_quantity_raw = str(form.get("matched_quantity") or "").strip()
            if not pnl_record_id:
                raise ValueError("pnl_record_id is required")
            matched_quantity = int(matched_quantity_raw)
            if matched_quantity <= 0:
                raise ValueError("matched_quantity must be positive")
        except (ValueError, TypeError) as exc:
            return runtime._render_action_card(
                page_title="입력 오류",
                header_title="입력값 오류",
                description="입력값을 확인해 주세요.",
                info_dict={"종목명": ipo_name, "대상자": owner, "상태": "입력 오류"},
                action_content="",
                status_code=400,
            )

        # 7. CAS retry loop: read revision → link_sale → retry on conflict (up to 3)
        MAX_RETRIES = 3
        last_error: Exception | None = None
        link_result: dict | None = None
        for attempt in range(MAX_RETRIES):
            try:
                revision = int(get_user_applications(current_user)["revision"])
                link_result = link_sale(
                    username=current_user,
                    ipo_id=ipo_id,
                    owner=owner,
                    pnl_record_id=pnl_record_id,
                    matched_quantity=matched_quantity,
                    revision=revision,
                    stock_code=stock_code,
                    listing_date=listing_date,
                )
                break
            except ApplicationRevisionConflict:
                last_error = None  # retry
                continue
            except (InvalidApplicationError, AllocationConflict) as exc:
                last_error = exc
                break
            except Exception as exc:
                runtime.logger.warning("link_sale unexpected error: %s", type(exc).__name__)
                last_error = exc
                break
        else:
            last_error = RuntimeError("REVISION_CONFLICT_EXHAUSTED")

        if last_error is not None:
            err_str = str(last_error)
            user_messages = {
                "IPO application must be saved before allocation": "신청 정보가 없습니다. Wealth에서 청약 신청 정보를 확인해 주세요.",
                "Applicant account must be connected before allocation": "증권사 계좌 연결이 필요합니다.",
                "ALLOCATION_REQUIRED": "배정수량 기록이 필요합니다.",
                "PNL_RECORD_NOT_FOUND": "선택한 실현손익 기록을 찾을 수 없습니다.",
                "IPO_SALE_MATCH_INELIGIBLE": "선택한 기록이 이 종목·계좌 조건에 맞지 않습니다.",
                "ALLOCATION_BELOW_LINKED_QUANTITY": "배정수량보다 연결 수량이 많습니다.",
                "DUPLICATE_LINK_CONFLICT": "이미 동일한 기록이 연결되어 있습니다.",
                "ALLOCATION_OVERRUN": "연결 수량이 잔여 배정수량을 초과합니다.",
                "PNL_OVERRUN": "해당 실현손익 기록의 수량이 초과됩니다.",
                "REVISION_CONFLICT_EXHAUSTED": "동시 요청 충돌이 반복되었습니다. 잠시 후 다시 시도해 주세요.",
            }
            desc = user_messages.get(err_str, "처리 중 오류가 발생했습니다. Wealth에서 상태를 확인한 뒤 다시 시도해 주세요.")
            return runtime._render_action_card(
                page_title="연결 실패",
                header_title="매도 기록 연결 실패",
                description=desc,
                info_dict={"종목명": ipo_name, "대상자": owner, "상태": "오류"},
                action_content="",
                status_code=400,
            )

        # 8. Check post-link allocation status to decide if action is fully consumed
        new_status = "UNSOLD"
        try:
            new_summary = allocation_summary(current_user, ipo_id, owner, stock_code, listing_date)
            new_status = new_summary.get("status", "UNSOLD")
        except Exception as exc:
            runtime.logger.warning("allocation_summary after link_sale failed: %s", type(exc).__name__)

        if new_status == "FULLY_SOLD":
            # Action lifecycle is separate from the allocation/P&L authority.
            try:
                mark_web_action_consumed_if_current(
                    token,
                    authenticated_username=current_user,
                    action_type=ACTION_TYPE_OPEN_IPO_SALE_FLOW,
                )
            except Exception as exc:
                runtime.logger.warning("Failed to mark action consumed after FULLY_SOLD: %s", type(exc).__name__)

        # 9. Render success card
        link_status = (link_result or {}).get("status", "LINKED")
        if link_status == "IDEMPOTENT":
            return runtime._render_action_card(
                page_title="이미 연결됨",
                header_title="중복 연결 감지",
                description="동일한 수량과 기록이 이미 연결되어 있습니다.",
                info_dict={
                    "종목명": ipo_name,
                    "대상자": owner,
                    "연결 수량": f"{matched_quantity:,}주",
                    "상태": "기 연결됨 (변경 없음)",
                },
                action_content="",
                status_code=200,
            )

        if new_status == "FULLY_SOLD":
            return runtime._render_action_card(
                page_title="매도 기록 완료",
                header_title="전량 매도 기록 완료",
                description="배정 수량 전체가 매도 기록으로 연결되었습니다.",
                info_dict={
                    "종목명": ipo_name,
                    "대상자": owner,
                    "연결 수량": f"{matched_quantity:,}주",
                    "상태": "전량 매도 완료",
                },
                action_content="",
                status_code=200,
            )

        # PARTIALLY_SOLD — still has remaining quantity
        return runtime._render_action_card(
            page_title="매도 기록 연결 완료",
            header_title="매도 기록 연결 완료",
            description="매도 기록이 연결되었습니다. 잔여 수량이 남아 있으면 추가 연결이 가능합니다.",
            info_dict={
                "종목명": ipo_name,
                "대상자": owner,
                "연결 수량": f"{matched_quantity:,}주",
                "상태": "일부 연결 완료",
            },
            action_content=f'<a href="/a/{runtime.html.escape(token)}" style="display:block;text-align:center;margin-top:8px;font-size:14px;color:#c4b5fd">추가 연결하기 →</a>',
            status_code=200,
        )
