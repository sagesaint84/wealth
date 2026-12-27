"""Compose dividend forecasts and share user-scoped tax evidence."""

from __future__ import annotations

from types import ModuleType


def create_dividend_overview(runtime: ModuleType) -> dict[str, object]:
    # Resolve the app bindings when called to preserve existing callers and patches.
    async def _get_dividend_overview(username: str, owner: str, *, force_refresh: bool = False, full_scan: bool = False) -> dict:
        """Return dividend summary and 12-month schedule for holdings."""
        full = runtime.get_dashboard(username=username)
        holdings = full.get("holdings", [])
        accounts = full.get("accounts", [])
        if owner != "모두":
            acct_map = {a["id"]: a.get("owner", "모두") for a in accounts}
            holdings = [
                h for h in holdings
                if (h.get("owner") == owner) or (acct_map.get(h.get("account_id")) == owner)
            ]
        fx_rate = full.get("fx_rates", {}).get("USD", 1385.0)
        from app.services import dividend_forecast_live_cache as cache
        from app.services.financial_json import FinancialStorageError
        from app.services.dividend_official_sources import _attach_portfolio_after_tax, _attach_dividend_intelligence
        from copy import deepcopy
        now = runtime.datetime.now(runtime.ZoneInfo('Asia/Seoul'))
        try:
            saved = cache.load(username, 'forecasts', owner)
            if saved is None and owner != '모두':
                saved = cache.load(username, 'forecasts', '모두')
        except (FinancialStorageError, OSError, ValueError):
            saved = None
        if force_refresh or full_scan:
            try:
                fresh = await runtime.get_web_dividend_summary(holdings, fx_rate=fx_rate, username=username,
                    force_refresh=True, full_scan=full_scan)
            except Exception:
                fresh = {'unavailable': True}
            if fresh.get('unavailable') and saved:
                fresh = cache.project(saved, holdings, fx_rate) or fresh
                fresh.setdefault('forecast_cache', {})['status'] = 'refresh_failed'

            if not fresh.get('unavailable') and fresh.get('forecast_cache', {}).get('status') != 'refresh_failed':
                try:
                    cache.save(username, 'forecasts', owner, {'checked_at': cache.timestamp(), 'summary': fresh})
                except (FinancialStorageError, OSError, ValueError, TypeError):
                    fresh['forecast_cache'] = {'status': 'save_failed'}
                else:
                    fresh['forecast_cache'] = {'status': 'refreshed', 'checked_at': cache.timestamp()}
            summary = fresh
        else:
            summary = cache.project(saved, holdings, fx_rate)
            if summary is None:
                summary = {'holding_dividends': [], 'monthly_schedule': [
                    {'month': m, 'total_krw': 0, 'items': []} for m in range(1, 13)],
                    'total_annual_dividend_krw': 0, 'monthly_avg_dividend_krw': 0,
                    'portfolio_yield': 0, 'dividend_paying_count': 0,
                    'forecast_cache': {'status': 'not_cached'}}
            else:
                old_intelligence = saved['summary'].get('dividend_intelligence') or {}
                _attach_portfolio_after_tax(summary, holdings)
                _attach_dividend_intelligence(summary, holdings, username=username, as_of=now.date())
                # Reuse official filing evidence, keeping quantities and tax estimates current.
                old_rows = {str(r.get('code')): r.get('high_dividend_qualification')
                    for r in old_intelligence.get('instruments', [])}
                for row in summary.get('dividend_intelligence', {}).get('instruments', []):
                    evidence = old_rows.get(str(row.get('code')))
                    if evidence:
                        row['high_dividend_qualification'] = deepcopy(evidence)
                high = old_intelligence.get('high_dividend')
                if isinstance(high, dict):
                    high = deepcopy(high)
                    instruments = summary.get('dividend_intelligence', {}).get('instruments', [])
                    statuses = [r.get('high_dividend_qualification', {}).get('status', 'not_confirmed') for r in instruments]
                    for status in ('official_qualified', 'official_not_qualified', 'not_confirmed', 'source_unavailable', 'not_applicable'):
                        high[status + '_count'] = statuses.count(status)
                    gross = sum(float(r.get('gross_annual_dividend_krw') or 0) for r in instruments
                        if r.get('high_dividend_qualification', {}).get('status') == 'official_qualified')
                    total = float(summary.get('total_annual_dividend_krw') or 0)
                    high['qualified_projected_gross_krw'] = round(gross)
                    high['qualified_projected_gross_share_pct'] = round(gross / total * 100, 2) if total else None
                    summary['dividend_intelligence']['high_dividend'] = high
        from app.services.high_dividend_application import annotate_forecast, refresh_evidence, refresh_kind_evidence
        if force_refresh or full_scan:
            from app.services.dividend_records import get_actual_dividend_summary
            try:
                actual = get_actual_dividend_summary(owner=owner, year=str(now.year), username=username)
                candidates = [*(actual.get('records') or []), *holdings]
                if candidates:
                    await refresh_kind_evidence(candidates, username, as_of=now.date())
                if full_scan and actual.get('records'):
                    await refresh_evidence(actual['records'], username)
            except (RuntimeError, OSError, ValueError):
                pass
        from app.services.high_dividend_application import cached_evidence, share_qualifications
        share_qualifications(summary, cached_evidence(username))
        annotate_forecast(summary, accounts, as_of=now.date(), holdings=holdings)
        return {**summary, 'dividend_tax_benefits': runtime._dividend_benefit_context(
            summary, full, username=username, owner=owner, tax_year=now.year)}

    def _dividend_benefit_context(summary, full, *, username, owner, tax_year, selections=None):
        import hashlib
        from app.services.tax.what_if import build_dividend_benefit_preview
        accounts = {a['id']: a.get('owner') for a in full.get('accounts', [])}
        owners = sorted({str(h.get('owner') or accounts.get(h.get('account_id')) or '')
            for h in full.get('holdings', [])} - {'', '모두'})
        invalid_owner = owner != '모두' and owner not in owners
        context = hashlib.sha256(f'{username}\0{owner}\0{tax_year}'.encode()).hexdigest()
        # Refuse mixed/ambiguous quantity scopes without changing the legacy summary.
        import math
        from app.services.dividend_event_identity import normalize_dividend_code
        quantities = {}
        for holding in full.get('holdings', []):
            if str(holding.get('currency') or 'KRW').upper() != 'KRW':
                continue
            if str(holding.get('owner') or accounts.get(holding.get('account_id')) or '') != owner:
                continue
            code = normalize_dividend_code(holding.get('code'))
            quantity = holding.get('quantity')
            if isinstance(quantity, (int, float)) and not isinstance(quantity, bool) and math.isfinite(quantity) and quantity > 0:
                quantities[code] = quantities.get(code, 0) + quantity
        scoped = {**summary, 'monthly_schedule': [{**bucket, 'items': [item for item in bucket.get('items', [])
            if isinstance(item.get('quantity'), (int, float))
            and item.get('quantity') == quantities.get(normalize_dividend_code(item.get('code')))]}
            for bucket in summary.get('monthly_schedule', [])]}
        result = ({'owner': owner, 'tax_year': tax_year, 'events': [], 'requires_owner': True,
            'session_only': True, 'invalid_owner': invalid_owner} if owner == '모두' or invalid_owner else build_dividend_benefit_preview(
                scoped, owner=owner, tax_year=tax_year, selections=selections, as_of=runtime.datetime.now(runtime.ZoneInfo('Asia/Seoul')).date()))
        return {**result, 'context_key': context, 'owners': owners}

    _actual_dividend_evidence_cache = {}

    async def _actual_dividend_evidence(records, username):
        """Small user-scoped read cache shared by list and debounced form preview."""
        import time
        from app.services.dividend_records import get_record_tax_evidence
        codes = tuple(sorted({str(r.get('code') or '') for r in records if r.get('currency', 'KRW') == 'KRW'}))
        if not codes:
            return {}
        key = (username, codes)
        cached = runtime._actual_dividend_evidence_cache.get(key)
        if cached and time.monotonic() - cached[0] < 60:
            return cached[1]
        evidence = await get_record_tax_evidence(
            [{'code': code, 'currency': 'KRW'} for code in codes], username)
        if len(runtime._actual_dividend_evidence_cache) >= 128:
            runtime._actual_dividend_evidence_cache.clear()
        runtime._actual_dividend_evidence_cache[key] = (time.monotonic(), evidence)
        return evidence

    return {
        "_get_dividend_overview": _get_dividend_overview,
        "_dividend_benefit_context": _dividend_benefit_context,
        "_actual_dividend_evidence": _actual_dividend_evidence,
        "_actual_dividend_evidence_cache": _actual_dividend_evidence_cache,
    }
