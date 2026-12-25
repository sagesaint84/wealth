"""Seasonal planning estimates from dated public distribution/dividend history."""
from __future__ import annotations

import asyncio
from datetime import date, timedelta
import re
import time

import httpx

from app.services.network_policy import external_network_allowed
from app.services.tiger_distribution_history import TIGER_URL, tiger_history

KODEX_URL = 'https://www.samsungfund.com/api/v1/kodex/distribution.do'
_cache: dict[str, tuple[float, list[dict]]] = {}


def parse_kodex_history(payload: dict, code: str) -> list[dict]:
    events = []
    for row in payload.get('dividList') or []:
        if str(row.get('stkTicker') or '').strip().upper() != code.upper():
            continue
        try:
            paid = date.fromisoformat(str(row['payD'])[:4] + '-' + str(row['payD'])[4:6] + '-' + str(row['payD'])[6:8])
            amount = float(str(row['dividA']).replace(',', ''))
            if amount > 0:
                events.append({'date': paid.isoformat(), 'amount': amount, 'date_kind': 'payment_date'})
        except (KeyError, TypeError, ValueError):
            continue
    return events


async def kodex_history(client: httpx.AsyncClient, code: str) -> list[dict]:
    if not external_network_allowed() or not re.fullmatch(r'[0-9A-Z]{6}', code):
        return []
    cached = _cache.get(code)
    if cached and time.monotonic() - cached[0] < 6 * 3600:
        return cached[1]
    try:
        events = []
        received_rows = 0
        for page in range(1, 21):
            response = await client.get(KODEX_URL, params={
                'pageNo': page, 'ordrColm': 'DIVID_Y', 'period': '18', 'ordrSort': 'DESC', 'srchVal': code,
            }, timeout=12)
            response.raise_for_status()
            payload = response.json()
            page_rows = payload.get('dividList') or []
            received_rows += len(page_rows)
            events.extend(parse_kodex_history(payload, code))
            if not page_rows or received_rows >= int(payload.get('totalCnt') or 0):
                break
        if events:
            if len(_cache) >= 512:
                _cache.clear()
            _cache[code] = (time.monotonic(), events)
        return events
    except (httpx.HTTPError, ValueError, TypeError, AttributeError):
        return []


def seasonal_events(history: list[dict], as_of: date) -> list[dict]:
    """Use the latest observed event in each target month, one year forward.

    Ex-date proxies remain explicitly identified; they are never confirmed payments.
    """
    selected = {}
    end_month = as_of.year * 12 + as_of.month - 1 + 12
    for event in history:
        try:
            observed = date.fromisoformat(event['date'])
            amount = float(event['amount'])
            if not 0 <= (as_of - observed).days <= 400 or not 0 < amount < float('inf'):
                continue
            try:
                projected = observed.replace(year=observed.year + 1)
            except ValueError:
                projected = date(observed.year + 1, 2, 28)
            month = projected.year * 12 + projected.month - 1
            if projected < as_of or month >= end_month:
                continue
            key = projected.strftime('%Y-%m')
            if key not in selected or observed > selected[key][0]:
                selected[key] = (observed, {**event, 'projected_date': projected.isoformat(), 'amount': amount})
        except (KeyError, TypeError, ValueError, OverflowError):
            continue
    return [selected[key][1] for key in sorted(selected)]


async def apply_history_projections(summary: dict, *, as_of: date, fx_rate: float,
                                    client: httpx.AsyncClient | None = None) -> None:
    rows, schedule = summary.get('holding_dividends'), summary.get('monthly_schedule')
    if not isinstance(rows, list) or not isinstance(schedule, list):
        return
    own_client = client is None
    if own_client:
        client = httpx.AsyncClient()
    try:
        codes = {str(r.get('code') or '').upper() for r in rows if isinstance(r, dict)
                 and str(r.get('currency') or 'KRW').upper() == 'KRW'
                 and str(r.get('name') or '').upper().startswith('KODEX')}
        tiger_codes = {str(r.get('code') or '').upper() for r in rows if isinstance(r, dict)
                       and str(r.get('currency') or 'KRW').upper() == 'KRW'
                       and str(r.get('name') or '').upper().startswith('TIGER')}
        sem = asyncio.Semaphore(4)
        tiger_requests = asyncio.Semaphore(4)
        async def fetch(code):
            async with sem:
                return code, await kodex_history(client, code)
        async def fetch_tiger(code):
            async with sem:
                return code, await tiger_history(client, code, as_of, tiger_requests)
        kodex = dict(await asyncio.gather(*(fetch(code) for code in codes)))
        tiger = dict(await asyncio.gather(*(fetch_tiger(code) for code in tiger_codes)))
    finally:
        if own_client:
            await client.aclose()

    for row in rows:
        if not isinstance(row, dict):
            continue
        code = str(row.get('code') or '').upper()
        currency = str(row.get('currency') or 'KRW').upper()
        is_tiger = currency == 'KRW' and str(row.get('name') or '').upper().startswith('TIGER')
        history = (tiger.get(code, []) if is_tiger else kodex.get(code, []) if currency == 'KRW'
                   else row.get('dividend_history') or [] if currency == 'USD' else [])
        events = seasonal_events(history, as_of)
        if not events:
            continue
        # Confirmed OpenDART events take precedence over historical projections.
        if any(isinstance(item, dict) and item.get('code') == row.get('code')
               and item.get('forecast_source') == 'opendart_confirmed_disclosure'
               for bucket in schedule for item in bucket.get('items', [])):
            continue
        try:
            quantity = float(row.get('quantity') or 0)
        except (ValueError, TypeError):
            continue
        if quantity <= 0:
            continue
        source = 'tiger_distribution_history' if is_tiger else 'kodex_distribution_history' if currency == 'KRW' else 'yahoo_history'
        url = (TIGER_URL.replace('list.ajax', 'list.do') if is_tiger else 'https://www.samsungfund.com/etf/product/distribution.do?tab=product' if currency == 'KRW'
               else 'https://finance.yahoo.com/quote/' + code + '/history/')
        for bucket in schedule:
            kept = []
            for item in bucket.get('items') or []:
                if item.get('code') == row.get('code') and item.get('account_id') == row.get('account_id'):
                    bucket['total_krw'] = (bucket.get('total_krw') or 0) - (item.get('payout_krw') or 0)
                else:
                    kept.append(item)
            bucket['items'] = kept
        for event in events:
            month = int(event['projected_date'][5:7])
            bucket = next((b for b in schedule if b.get('month') == month), None)
            if bucket is None:
                continue
            orig = quantity * event['amount']
            krw = round(orig * (fx_rate if currency == 'USD' else 1))
            kind = '지급일' if event.get('date_kind') == 'payment_date' else '배당락일 기준'
            bucket.setdefault('items', []).append({
                'account_id': row.get('account_id'), 'code': row.get('code'), 'name': row.get('name') or code,
                'quantity': quantity, 'currency': currency, 'payout_orig': round(orig, 4), 'payout_krw': krw,
                'per_share_orig': event['amount'], 'forecast_source': source, 'source_url': url,
                'estimated_payment_date': event['projected_date'] if kind == '지급일' else None,
                'timing_label': f"{event['projected_date'][:7]} 예상 · 과거 {kind} {event['date']}",
            })
            bucket['total_krw'] = (bucket.get('total_krw') or 0) + krw
        annual_orig = quantity * sum(event['amount'] for event in events)
        row['annual_div_per_share'] = sum(event['amount'] for event in events)
        row['annual_payout_orig'] = round(annual_orig, 2)
        row['annual_payout_krw'] = round(annual_orig * (fx_rate if currency == 'USD' else 1))
        row['payout_months'] = sorted({int(event['projected_date'][5:7]) for event in events})

    total = sum(float(row.get('annual_payout_krw') or 0) for row in rows if isinstance(row, dict))
    summary['total_annual_dividend_krw'] = round(total)
    summary['monthly_avg_dividend_krw'] = round(total / 12)
    summary['dividend_paying_count'] = sum(1 for row in rows if isinstance(row, dict) and (row.get('annual_payout_krw') or 0) > 0)
    evaluation = float(summary.get('total_evaluation_krw') or 0)
    summary['portfolio_yield'] = round(total / evaluation * 100, 2) if evaluation > 0 else 0
