"""IPO web action landing route."""
from __future__ import annotations
from types import ModuleType
from fastapi import APIRouter, Request
from fastapi.responses import HTMLResponse
from app.routers.ipo_web_action_common import _fmt_qty, _fmt_krw


def register_landing(router: APIRouter, runtime: ModuleType) -> None:
    @router.get("/a/{token}", include_in_schema=False)
    async def get_web_action_landing(request: Request, token: str) -> HTMLResponse:
        from app.services.action_v2 import (
            ACTION_TYPE_MARK_IPO_APPLIED,
            ACTION_TYPE_OPEN_IPO_SALE_FLOW,
            get_web_action_metadata,
            is_action_expired,
            validate_action_token,
        )
        from app.services.ipo.applications import get_user_applications
        from app.services.ipo.store import read_market_store_read_only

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

        # Cross-user authorization check: strict username binding
        if action.get("username") != current_user:
            return runtime._render_action_card(
                page_title="접근 제한",
                header_title="접근 권한 없음",
                description="해당 작업에 대한 접근 권한이 없습니다. 올바른 계정으로 로그인해 주세요.",
                info_dict={"요청 계정": current_user},
                action_content="",
                status_code=403,
            )

        action_type = action.get("action_type")
        meta = action.get("metadata", {})
        ipo_id = meta.get("ipo_id")
        owner = meta.get("owner") or "-"

        # Canonical IPO display resolve: authoritative source is read_market_store_read_only()
        ipo_name = "공모주"
        matched_ipo = None
        if ipo_id:
            try:
                market_ipos = read_market_store_read_only().get("ipos", [])
                matched_ipo = next((x for x in market_ipos if x.get("ipo_id") == ipo_id), None)
                if matched_ipo and matched_ipo.get("company_name"):
                    ipo_name = matched_ipo["company_name"]
                elif matched_ipo and matched_ipo.get("name"):
                    ipo_name = matched_ipo["name"]
            except Exception as exc:
                runtime.logger.warning("Failed to resolve canonical IPO company name: %s", type(exc).__name__)

        # Expiration check
        if is_action_expired(action):
            return runtime._render_action_card(
                page_title="만료된 링크",
                header_title="작업 기한 만료",
                description="해당 청약 신청 기한이 이미 만료되었습니다.",
                info_dict={
                    "종목명": ipo_name,
                    "대상자": owner,
                    "상태": "기한 만료",
                },
                action_content="",
                status_code=410,
            )

        # Already consumed check
        if action.get("consumed_at"):
            return runtime._render_action_card(
                page_title="처리 완료된 작업",
                header_title="이미 처리된 작업",
                description="해당 작업은 이미 성공적으로 처리되었습니다.",
                info_dict={
                    "종목명": ipo_name,
                    "대상자": owner,
                    "처리 상태": "완료됨",
                },
                action_content="",
                status_code=200,
            )

        # Check live application state
        apps = get_user_applications(current_user)
        app_record = apps.get("applications", {}).get(ipo_id, {})
        applied_owners = list(app_record.get("applied_owners") or [])
        if action_type == ACTION_TYPE_MARK_IPO_APPLIED and owner in applied_owners:
            return runtime._render_action_card(
                page_title="청약 완료 상태",
                header_title="청약 신청 완료 확인",
                description="해당 대상자는 이미 청약 완료 상태로 등록되어 있습니다.",
                info_dict={
                    "종목명": ipo_name,
                    "대상자": owner,
                    "현재 상태": "청약 완료",
                },
                action_content="",
                status_code=200,
            )

        if action_type == ACTION_TYPE_MARK_IPO_APPLIED:
            action_button = f"""<form method="post" action="/a/{runtime.html.escape(token)}/execute">
          <button type="submit">청약 완료 확인 및 상태 변경</button>
        </form>"""
            return runtime._render_action_card(
                page_title="청약 완료 확인",
                header_title="IPO 청약 완료 확인",
                description="아래 정보를 확인하고 청약 완료 처리를 진행해 주세요.",
                info_dict={
                    "종목명": ipo_name,
                    "신청 대상": owner,
                    "현재 상태": "청약 전 (확인 대기)",
                },
                action_content=action_button,
                status_code=200,
            )
        elif action_type == ACTION_TYPE_OPEN_IPO_SALE_FLOW:
            from app.services.ipo.allocation import allocation_summary, sale_candidates
            from app.services.ipo.applications import InvalidApplicationError

            # Metadata contains only opaque authoritative identifiers.  Resolve
            # mutable market facts from the canonical market store on every view.
            stock_code = str((matched_ipo or {}).get("stock_code") or "")
            listing_date = str(
                (matched_ipo or {}).get("actual_listing_date")
                or (matched_ipo or {}).get("expected_listing_date")
                or ""
            )[:10] or None

            # Resolve account mapping before allocation state so that an applied
            # owner with no bound account is distinct from a mapped owner whose
            # allocation quantity has not been recorded yet.
            applicant = (app_record.get("applicants") or {}).get(owner)
            account_resolved = (
                isinstance(applicant, dict)
                and bool(applicant.get("broker_id"))
                and bool(applicant.get("account_id"))
            )
            alloc_status = "UNRESOLVED_ACCOUNT" if not account_resolved else None
            alloc_data = None
            candidates: list[dict] = []
            alloc_error: str | None = None
            if account_resolved:
                try:
                    summary = allocation_summary(current_user, ipo_id, owner, stock_code, listing_date)
                    alloc_status = summary.get("status")
                    alloc_data = summary.get("allocation")
                    if alloc_status in ("UNSOLD", "PARTIALLY_SOLD"):
                        candidates = sale_candidates(current_user, ipo_id, owner, stock_code, listing_date)
                except InvalidApplicationError:
                    # Canonical application/allocation state is unavailable.  Do
                    # not offer a mutation form from an ambiguous state.
                    alloc_error = "DATA_UNAVAILABLE"
                except Exception as exc:
                    runtime.logger.warning(
                        "IPO allocation summary unavailable in GET handler: %s",
                        type(exc).__name__,
                    )
                    alloc_error = "DATA_UNAVAILABLE"

            if alloc_status == "FULLY_SOLD":
                return runtime._render_action_card(
                    page_title="매도 기록 완료",
                    header_title="매도 기록 완료",
                    description="해당 배정 물량이 전량 매도 처리 완료되었습니다.",
                    info_dict={
                        "종목명": ipo_name,
                        "대상자": owner,
                        "배정수량": _fmt_qty(alloc_data.get("quantity") if alloc_data else None),
                        "상태": "전량 매도 완료",
                    },
                    action_content="",
                    status_code=200,
                )


            if alloc_status == "UNRESOLVED_ACCOUNT":
                return runtime._render_action_card(
                    page_title="계좌 연결 필요",
                    header_title="청약 계좌 연결 필요",
                    description="매도 기록을 연결하려면 먼저 청약 계좌를 연결해 주세요.",
                    info_dict={
                        "종목명": ipo_name,
                        "대상자": owner,
                        "상태": "청약 계좌 연결 필요",
                    },
                    action_content="",
                    status_code=200,
                )

            if alloc_status == "NO_ALLOCATION":
                return runtime._render_action_card(
                    page_title="배정 없음",
                    header_title="배정 0주",
                    description="해당 공모주 청약 결과 배정이 이루어지지 않았습니다.",
                    info_dict={
                        "종목명": ipo_name,
                        "대상자": owner,
                        "배정수량": "0주",
                        "상태": "미배정",
                    },
                    action_content="",
                    status_code=200,
                )

            if alloc_status == "UNRESOLVED":
                return runtime._render_action_card(
                    page_title="배정 미기록",
                    header_title="배정수량 미기록",
                    description="배정수량이 아직 기록되지 않았습니다. Wealth에서 배정수량을 먼저 입력해 주세요.",
                    info_dict={
                        "종목명": ipo_name,
                        "대상자": owner,
                        "상태": "배정수량 미기록",
                    },
                    action_content="",
                    status_code=200,
                )

            if alloc_error:
                return runtime._render_action_card(
                    page_title="상태 확인 필요",
                    header_title="매도 기록 상태 확인 필요",
                    description="현재 배정 및 매도 연결 상태를 안전하게 확인할 수 없습니다. Wealth에서 상태를 확인해 주세요.",
                    info_dict={"종목명": ipo_name, "대상자": owner, "상태": "확인 필요"},
                    action_content="",
                    status_code=409,
                )

            if alloc_status == "LINK_DATA_MISSING":
                return runtime._render_action_card(
                    page_title="데이터 확인 필요",
                    header_title="매도 연결 데이터 오류",
                    description="기존 매도 연결 데이터 확인이 필요합니다. Wealth에서 연결된 실현손익 기록을 확인해 주세요.",
                    info_dict={
                        "종목명": ipo_name,
                        "대상자": owner,
                        "배정수량": _fmt_qty(alloc_data.get("quantity") if alloc_data else None),
                        "상태": "LINK_DATA_MISSING",
                    },
                    action_content="",
                    status_code=200,
                )

            # UNSOLD or PARTIALLY_SOLD — show form with candidates
            sold_qty = alloc_data.get("sold_quantity", 0) if alloc_data else 0
            remaining_qty = alloc_data.get("remaining_quantity", 0) if alloc_data else 0
            total_qty = alloc_data.get("quantity", 0) if alloc_data else 0

            if not candidates:
                form_html = (
                    "<p style='font-size:13px;color:#91a0c1;text-align:center;margin:0'>"
                "연결 가능한 매도 실현손익 기록이 없습니다.</p>"
                )
            else:
                candidate_options = ""
                for c in candidates:
                    pnl_id = runtime.html.escape(str(c.get("pnl_record_id", "")))
                    date_str = runtime.html.escape(str(c.get("date") or "-"))
                    avail = c.get("available_quantity", 0)
                    pnl_krw = c.get("pnl_krw")
                    pnl_label = _fmt_krw(pnl_krw)
                    candidate_options += (
                        f'<option value="{pnl_id}" data-avail="{avail}">'
                    f'{date_str} | 가능수량 {avail:,}주 | 실현손익 {pnl_label}'
                    f'</option>\n'
                    )
                esc_token = runtime.html.escape(token)
                form_html = f"""<form method="post" action="/a/{esc_token}/link-sale" id="lsform"
  style="display:flex;flex-direction:column;gap:12px;margin-top:4px">
  <div>
    <label style="font-size:12px;color:#7e8ea8;display:block;margin-bottom:4px">매도 실현손익 기록 선택</label>
    <select name="pnl_record_id" id="pnl_sel" required
      style="width:100%;padding:10px;border-radius:8px;border:1px solid #3d2c73;
             background:#080e1e;color:#f3f5ff;font-size:13px;box-sizing:border-box">
      <option value="">— 기록 선택 —</option>
      {candidate_options}
    </select>
  </div>
  <div>
    <label style="font-size:12px;color:#7e8ea8;display:block;margin-bottom:4px">
      연결 수량 <span id="avail_hint" style="color:#c4b5fd"></span>
    </label>
    <input name="matched_quantity" id="qty_inp" type="number" min="1" max="{remaining_qty}" required
      placeholder="수량 입력"
      style="width:100%;padding:10px;border-radius:8px;border:1px solid #3d2c73;
             background:#080e1e;color:#f3f5ff;font-size:13px;box-sizing:border-box" />
  </div>
  <button type="submit">매도 기록 연결</button>
</form>
<script>
(function(){{
  var sel=document.getElementById('pnl_sel');
  var inp=document.getElementById('qty_inp');
  var hint=document.getElementById('avail_hint');
  sel.addEventListener('change',function(){{
    var opt=sel.options[sel.selectedIndex];
    var avail=opt.getAttribute('data-avail');
    if(avail){{hint.textContent='(가능 '+parseInt(avail,10).toLocaleString()+'주)';inp.max=avail;inp.value='';}}
    else{{hint.textContent='';inp.max='{remaining_qty}';}}
  }});
}})();
</script>"""

            status_label = "매도 전" if alloc_status == "UNSOLD" else f"일부 매도 ({sold_qty:,}주/{total_qty:,}주)"
            return runtime._render_action_card(
                page_title="매도 기록 연결",
                header_title="IPO 상장일 매도 기록",
                description="아래에서 실현손익 기록을 선택하고 연결 수량을 입력해 주세요.",
                info_dict={
                    "종목명": ipo_name,
                    "대상자": owner,
                    "배정수량": _fmt_qty(total_qty),
                    "잔여수량": _fmt_qty(remaining_qty),
                    "상태": status_label,
                },
                action_content=form_html,
                status_code=200,
            )
        else:
            return runtime._render_action_card(
                page_title="지원하지 않는 작업",
                header_title="알 수 없는 작업",
                description="지원되지 않는 작업 유형입니다.",
                info_dict={"작업 유형": str(action_type)},
                action_content="",
                status_code=400,
            )
