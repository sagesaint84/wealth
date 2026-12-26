from __future__ import annotations

from types import ModuleType

from fastapi import APIRouter, Request


def create_dashboard_overview_router(runtime: ModuleType) -> APIRouter:
    router = APIRouter()

    @router.get('/api/toss/wts-dividend-report')
    async def wts_dividend_report(request: Request, year: int, refresh: bool = False) -> dict:
        import asyncio
        from datetime import datetime
        from zoneinfo import ZoneInfo
        from app.services.toss_wts_dividend_report import project_annual_report

        username = runtime.get_current_username(request)
        current = datetime.now(ZoneInfo('Asia/Seoul')).year
        if year not in (current, current + 1):
            return {'status': 'invalid_year'}
        uid = getattr(request.state, 'user_id', None)
        if not runtime.check_wts_feed_runtime_confirmation_for_username(uid, username).confirmed:
            return {'status': 'runtime_confirmation_required'}
        from app.services import dividend_forecast_live_cache as cache
        from app.services.financial_json import FinancialStorageError
        generation = runtime.get_current_runtime_generation_id_for_username(uid, username)
        if not refresh:
            try:
                saved = cache.load(username, 'wts', year)
            except (FinancialStorageError, OSError, ValueError):
                saved = None
            if not generation or generation != runtime.get_current_runtime_generation_id_for_username(uid, username):
                return {'status': 'session_changed'}
            return saved or {'status': 'not_cached', 'year': year}
        try:
            adapter = runtime.TossWtsAdapter(username=username)
            raw = await asyncio.to_thread(adapter.get_annual_dividends, year)
            holdings = runtime.get_dashboard(username=username).get('holdings', [])
            report = project_annual_report(raw, year, holdings)
            if not generation or generation != runtime.get_current_runtime_generation_id_for_username(uid, username):
                return {'status': 'session_changed'}
            result = {'status': 'ok', **report, 'checked_at': cache.timestamp()}
            try:
                cache.save(username, 'wts', year, result)
            except (FinancialStorageError, OSError, ValueError, TypeError):
                result['cache_status'] = 'save_failed'
            return result
        except runtime.TossWtsAdapterError as exc:
            return {'status': 'lookup_failed', 'reason': exc.code}
        except (KeyError, TypeError, ValueError):
            return {'status': 'lookup_failed', 'reason': 'INVALID_SCHEMA'}

    @router.get("/api/dashboard")
    async def dashboard(request: Request, record_snapshots: bool = False) -> dict:
        username = runtime.get_current_username(request)
        return runtime.get_full_dashboard_for_user(username=username, record_snapshots=record_snapshots)

    @router.get("/api/dividends")
    async def get_dividends(request: Request, owner: str = "모두", refresh: bool = False, full_scan: bool = False) -> dict:
        """Return dividend summary and 12-month schedule for holdings."""
        username = runtime.get_current_username(request)
        return await runtime._get_dividend_overview(username, owner, force_refresh=refresh or full_scan, full_scan=full_scan)

    @router.get('/api/toss/income-forecast')
    async def toss_income_forecast(request: Request, owner: str = '모두') -> dict:
        from datetime import datetime, timedelta
        from zoneinfo import ZoneInfo
        import httpx
        from app.services.toss_income_forecast import fetch_income_forecast, compare_wts, compare_live_wts
        from app.services.dividend_records import read_dividend_records
        from app.services.toss_openapi import TossOpenAPIError
        from app.services.network_policy import ExternalNetworkDisabled

        username = runtime.get_current_username(request)
        dashboard = runtime.get_dashboard(username=username)
        accounts = dashboard.get('accounts', [])
        try:
            today = datetime.now(ZoneInfo('Asia/Seoul')).date()
            result = await fetch_income_forecast(username, accounts, owner, today)
            if result['status'] == 'ok':
                names = {(str(a.get('name')), str(a.get('owner') or '모두')) for a in accounts
                         if a.get('source') == 'toss_api' and (owner == '모두' or a.get('owner') == owner)}
                records = [r for r in read_dividend_records(username) if
                           (today - timedelta(days=366)).isoformat() < str(r.get('date') or '') <= today.isoformat()
                           and (str(r.get('account_name')), str(r.get('owner') or '모두')) in names]
                result['wts_comparison'] = compare_wts(result['items'], records)
                user_id = getattr(request.state, 'user_id', None)
                decision = runtime.check_wts_feed_runtime_confirmation_for_username(user_id, username)
                if not decision.confirmed:
                    result['live_wts_status'] = 'runtime_confirmation_required'
                else:
                    import asyncio
                    start = today - timedelta(days=29)
                    try:
                        generation = runtime.get_current_runtime_generation_id_for_username(user_id, username)
                        adapter = runtime.TossWtsAdapter(username=username)
                        ledger = await asyncio.to_thread(adapter.get_income_transactions, start.isoformat(), today.isoformat())
                        if generation != runtime.get_current_runtime_generation_id_for_username(user_id, username):
                            result['live_wts_status'] = 'lookup_failed'
                        else:
                            account_ids = {a.get('id') for a in accounts if owner == '모두' or a.get('owner') == owner}
                            securities = [h for h in dashboard.get('holdings', []) if h.get('account_id') in account_ids]
                            result['live_wts_comparison'] = compare_live_wts(result['items'], ledger['rows'], start, today, securities)
                            result['live_wts_status'] = 'ok'
                    except (runtime.TossWtsAdapterError, KeyError, ValueError):
                        result['live_wts_status'] = 'lookup_failed'
            return result
        except (TossOpenAPIError, ExternalNetworkDisabled, httpx.HTTPError, ValueError):
            return {'status': 'lookup_failed', 'items': []}

    return router
