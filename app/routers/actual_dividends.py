from __future__ import annotations

from collections.abc import Awaitable, Callable
from datetime import datetime
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, File, HTTPException, Request, UploadFile
from fastapi.responses import JSONResponse

from app.routers.income_file_transfer import import_income_records, sample_workbook


def create_actual_dividends_router(
    *,
    get_current_username: Callable[[Request], str],
    get_dashboard: Callable[..., dict],
    get_root_dir: Callable[[], Path],
    log_exception: Callable[[str], None],
    get_actual_dividend_summary: Callable[..., dict],
    _actual_dividend_evidence: Callable[..., Awaitable[dict]],
    create_dividend_record: Callable[..., dict],
    update_dividend_record: Callable[..., dict | None],
    delete_dividend_record: Callable[..., bool],
    import_dividend_file_data: Callable[..., list[dict]],
    clear_dividend_records: Callable[..., None],
    sync_historical_fx: Callable[..., Awaitable[dict[str, float]]],
    recalculate_dividend_historical_fx: Callable[..., int],
    get_historical_fx_rate: Callable[..., float],
    now: Callable[[], datetime],
    get_historical_fx_quote: Callable[..., tuple[float, str | None, str]] | None = None,
) -> APIRouter:
    router = APIRouter()

    @router.get("/api/actual-dividends")
    async def get_actual_dividends(
        request: Request, owner: str = "모두", year: str | None = None,
        include_tax_evidence: bool = True,
    ) -> dict:
        """Return actual dividend records and 12-month summary."""
        username = get_current_username(request)
        summary = get_actual_dividend_summary(owner=owner, year=year, username=username)
        from datetime import date
        from zoneinfo import ZoneInfo
        from app.services.high_dividend_application import cached_evidence, annotate_actual
        from app.services.dividend_records import estimate_record_dividend
        evidence = cached_evidence(username)
        accounts = get_dashboard(username=username).get('accounts', [])
        records = annotate_actual(summary['records'], evidence, accounts, as_of=now().date())
        summary['records'] = [{**r, 'tax_estimate': estimate_record_dividend(r, evidence.get(r.get('code')))}
            if include_tax_evidence or r.get('_high_dividend_auto') or r.get('high_dividend_mode') == 'MANUAL_ON' else r for r in records]
        return summary


    @router.post('/api/dividend-tax-evidence/refresh')
    async def refresh_dividend_tax_evidence(request: Request, background_tasks: BackgroundTasks,
                                            owner: str = "모두", year: str = "2026") -> dict:
        from app.services.high_dividend_application import refresh_evidence, refresh_kind_evidence
        username = get_current_username(request)
        if year != '2026':
            return {'status': 'unsupported_year'}
        summary = get_actual_dividend_summary(owner=owner, year=year, username=username)
        records = summary.get('records') or []
        dashboard = get_dashboard(username=username)
        account_ids = {str(a.get('id')) for a in dashboard.get('accounts', [])
                       if owner == '모두' or a.get('owner') == owner}
        holdings = [h for h in dashboard.get('holdings', [])
                    if h.get('account_id') is not None and str(h['account_id']) in account_ids]
        result, snapshot = await refresh_kind_evidence([*records, *holdings], username, as_of=now().date())
        if result.get('status') == 'ok':
            background_tasks.add_task(refresh_evidence, records, username, kind_snapshot=snapshot)
        return result

    @router.post('/api/actual-dividends/estimate')
    async def preview_actual_dividend_estimate(request: Request) -> JSONResponse:
        username = get_current_username(request)
        from app.services.dividend_records import estimate_record_dividend, _record_tax_metadata
        try:
            body = await request.json()
            if not isinstance(body, dict):
                raise ValueError('invalid record')
            _record_tax_metadata(body)
            from app.services.high_dividend_application import cached_evidence, annotate_actual
            evidence = cached_evidence(username)
            clean = {k: v for k, v in body.items() if not k.startswith('_')}
            annotated = annotate_actual([clean], evidence, get_dashboard(username=username).get('accounts', []),
                                        as_of=now().date())[0]
            result = estimate_record_dividend(annotated, evidence.get(body.get('code')))
        except (ValueError, TypeError):
            raise HTTPException(400, '배당 세금 입력값을 확인해 주세요.') from None
        return JSONResponse(result, headers={'Cache-Control': 'no-store'})


    @router.post("/api/actual-dividends")
    async def add_actual_dividend(request: Request) -> dict:
        """Add a new actual dividend record."""
        username = get_current_username(request)
        body = await request.json()
        try:
            record = create_dividend_record(body, username=username)
        except ValueError as exc:
            raise HTTPException(400, str(exc)) from exc
        return {"message": "배당금이 등록되었습니다.", "record": record}


    @router.put("/api/actual-dividends/{record_id}")
    async def edit_actual_dividend(record_id: str, request: Request) -> dict:
        """Update an existing actual dividend record."""
        username = get_current_username(request)
        body = await request.json()
        try:
            record = update_dividend_record(record_id, body, username=username)
        except ValueError as exc:
            raise HTTPException(400, str(exc)) from exc
        if not record:
            raise HTTPException(status_code=404, detail="배당 기록을 찾을 수 없습니다.")
        return {"message": "배당금이 수정되었습니다.", "record": record}


    @router.delete("/api/actual-dividends/{record_id}")
    async def remove_actual_dividend(record_id: str, request: Request) -> dict:
        """Delete an actual dividend record."""
        username = get_current_username(request)
        try:
            ok = delete_dividend_record(record_id, username=username)
        except ValueError as exc:
            raise HTTPException(400, str(exc)) from exc
        if not ok:
            raise HTTPException(status_code=404, detail="배당 기록을 찾을 수 없습니다.")
        return {"message": "배당 기록이 삭제되었습니다."}


    @router.post("/api/import-dividends")
    async def import_dividends_endpoint(request: Request, file: UploadFile = File(...)) -> dict:
        """Import actual dividend records from Excel or CSV."""
        return await import_income_records(
            request, file,
            get_current_username=get_current_username,
            get_dashboard=get_dashboard,
            import_records=import_dividend_file_data,
            log_exception=log_exception,
            record_label="배당금",
            error_label="배당",
        )


    @router.post("/api/actual-dividends/clear")
    async def clear_actual_dividends_endpoint(request: Request) -> dict:
        """Clear all actual dividend records."""
        username = get_current_username(request)
        clear_dividend_records(username=username)
        return {"message": "모든 실제 배당금 기록이 삭제되었습니다."}


    @router.post("/api/actual-dividends/recalculate-fx")
    async def recalculate_actual_dividends_fx(request: Request) -> dict:
        """Recalculate USD dividend amounts using historical exchange rates for each deposit date."""
        username = get_current_username(request)
        await sync_historical_fx()
        updated = recalculate_dividend_historical_fx(username=username)
        return {"message": f"총 {updated}건의 해외 배당금 환율이 입금일자 기준으로 재계산되었습니다.", "updated_count": updated}


    @router.get("/api/historical-fx")
    async def get_historical_fx_endpoint(date: str = "") -> dict:
        """Get historical USD/KRW exchange rate for a given date."""
        today = now().strftime("%Y-%m-%d")
        target = date.strip() or today
        from datetime import date as calendar_date
        try:
            if calendar_date.fromisoformat(target).isoformat() != target:
                raise ValueError()
        except ValueError:
            raise HTTPException(status_code=400, detail="날짜는 YYYY-MM-DD 형식으로 입력해 주세요.") from None
        if get_historical_fx_quote is not None:
            rate, reference_date, basis = get_historical_fx_quote(target)
        else:
            rate = get_historical_fx_rate(target)
            from app.services.historical_fx import lookup_historical_fx_strict
            cached = lookup_historical_fx_strict(target)
            reference_date = cached[1] if cached is not None and cached[0] == rate else None
            basis = "historical_fx_cache" if reference_date else "legacy_fallback"
        return {"date": target, "rate": rate, "currency": "USD",
                "rate_date": reference_date if basis == "historical_fx_cache" else None,
                "rate_source": "historical_fx_cache" if basis == "historical_fx_cache" else "legacy_fallback",
                "rate_basis": basis, "reference_rate_date": reference_date}


    @router.get("/api/sample/dividends")
    async def download_sample_dividends():
        """Download sample Excel file for actual dividend tracking."""
        return sample_workbook(get_root_dir, "샘플_배당.xlsx")

    return router
