"""Read-only estimates from settled Toss account income transactions."""
from __future__ import annotations

from calendar import monthrange
from datetime import date, timedelta
from decimal import Decimal, InvalidOperation

from app.services.toss_openapi import TossOpenAPI, TossOpenAPIError


def project_income(transactions: list[dict], today: date) -> list[dict]:
    """Repeat each settled payment in the next corresponding calendar year.

    Amounts are account-level historical net receipts, with no quantity scaling.
    """
    result = []
    previous_year = today.year - 1
    cutoff = date(previous_year, today.month, min(today.day, monthrange(previous_year, today.month)[1]))
    for row in transactions:
        if not isinstance(row, dict) or row.get('settled') is not True or row.get('isCancellation') is not False:
            continue
        kind = row.get('transactionType')
        if kind not in ('DIVIDEND', 'INTEREST') or row.get('currency') not in ('KRW', 'USD'):
            continue
        try:
            paid = date.fromisoformat(row['settlementDate'])
            amount = Decimal(str(row['netAmount']))
        except (KeyError, ValueError, TypeError, InvalidOperation):
            continue
        if not amount.is_finite() or amount <= 0 or paid > today or paid <= cutoff:
            continue
        year = today.year
        projected = date(year, paid.month, min(paid.day, monthrange(year, paid.month)[1]))
        if projected <= today:
            year += 1
            projected = date(year, paid.month, min(paid.day, monthrange(year, paid.month)[1]))
        result.append({'type': kind, 'symbol': row.get('symbol'), 'isin': row.get('isinCode'), 'name': row.get('name'), 'currency': row['currency'],
                       'amount': str(amount), 'historical_date': paid.isoformat(),
                       'estimated_date': projected.isoformat()})
    return sorted(result, key=lambda item: item['estimated_date'])


async def fetch_income_forecast(username: str, accounts: list[dict], owner: str, today: date) -> dict:
    client = TossOpenAPI(username=username)
    if not client.configured:
        return {'status': 'config_required', 'items': []}
    local = [a for a in accounts if str(a.get('broker') or '') in ('토스', '토스증권')
             and (owner == '모두' or a.get('owner') == owner)
             and a.get('source') == 'toss_api' and str(a.get('account_key') or '').isdigit()]
    keys = [str(a['account_key']) for a in local]
    if not local or len(set(keys)) != len(keys):
        return {'status': 'account_mapping_required', 'items': []}
    remote = await client._get('/api/v1/accounts')
    if isinstance(remote, dict):
        client._require_complete_collection(remote, '계좌')
        remote = remote.get('items', remote.get('accounts'))
    if not isinstance(remote, list):
        raise TossOpenAPIError('토스 계좌 응답을 확인할 수 없습니다.')
    allowed = {str(a.get('accountSeq')) for a in remote if isinstance(a, dict)}
    if not set(keys).issubset(allowed):
        raise TossOpenAPIError('연결된 토스 계좌를 확인할 수 없습니다.')
    items = []
    for account in local:
        params = {'transactionTypes': 'DIVIDEND,INTEREST', 'from': (today - timedelta(days=366)).isoformat(),
                  'to': today.isoformat(), 'limit': 100}
        seen = set()
        rows = []
        while True:
            page = await client._get('/api/v1/transactions', params=params, account_seq=int(account['account_key']))
            if not isinstance(page, dict) or not isinstance(page.get('transactions'), list):
                raise TossOpenAPIError('토스 거래내역 응답을 확인할 수 없습니다.')
            rows.extend(page['transactions'])
            if page.get('hasNext') is False:
                break
            cursor = page.get('nextCursor')
            if not cursor or cursor in seen:
                raise TossOpenAPIError('토스 거래내역 연속조회를 완료하지 못했습니다.')
            seen.add(cursor)
            params = {**params, 'cursor': cursor}
        items.extend({**item, 'account_id': account.get('id'), 'account_name': account.get('name') or '토스 계좌',
                      'owner': account.get('owner') or '모두'}
                     for item in project_income(rows, today))
    return {'status': 'ok', 'items': items}


def compare_wts(items: list[dict], records: list[dict]) -> dict:
    """Compare stored WTS receipts by account label, date, symbol and net amount.

    WTS account scope is unverified, so matches remain candidates.
    """
    from collections import Counter
    def key(day, symbol, currency, account, owner, kind, amount):
        try:
            value = Decimal(str(amount))
            if not value.is_finite():
                return None
            return (str(day), str(symbol or '').upper(), str(currency).upper(), str(account),
                    str(owner or '모두'), kind, value)
        except (InvalidOperation, ValueError):
            return None
    wts = Counter()
    for row in records:
        if row.get('source') != 'toss_wts':
            continue
        kind = 'INTEREST' if row.get('income_type') == 'account_interest' else 'DIVIDEND'
        k = key(row.get('date'), '' if kind == 'INTEREST' else row.get('code'), row.get('currency'),
                row.get('account_name'), row.get('owner'), kind, row.get('amount'))
        if k: wts[k] += 1
    matched = 0
    for item in items:
        k = key(item['historical_date'], '' if item['type'] == 'INTEREST' else item.get('symbol'),
                item['currency'], item.get('account_name'), item.get('owner'), item['type'], item['amount'])
        if k and wts[k]:
            matched += 1
            wts[k] -= 1
    return {'candidate_matches': matched, 'api_only': len(items) - matched,
            'wts_only': sum(wts.values()), 'scope_verified': False}


def compare_live_wts(items: list[dict], rows: list[dict], start: date, end: date, securities=()) -> dict:
    """Compare a shared date window without assigning the unverified WTS account."""
    from collections import Counter
    from app.services.toss_wts_income import map_toss_wts_income_row
    from app.services.toss_comparison_securities import ComparisonSecurities

    catalog = ComparisonSecurities([*securities, *(
        {'code': i.get('symbol'), 'currency': i.get('currency'), 'name': i.get('name')}
        for i in items if i.get('symbol'))])

    def identity(day, code, currency, kind, amount):
        try:
            value = Decimal(str(amount))
            if not value.is_finite() or value <= 0:
                return None
            return (day, str(code or '').upper(), currency, kind, value)
        except (InvalidOperation, ValueError):
            return None

    aliases = {}
    for item in items:
        if item.get('isin') and item.get('symbol'):
            aliases[(item['currency'], str(item['isin']).upper())] = item['symbol']
    api = Counter()
    details = {}
    labels = {}
    for item in items:
        if start.isoformat() <= item['historical_date'] <= end.isoformat():
            k = identity(item['historical_date'], item.get('symbol') if item['type'] == 'DIVIDEND' else '',
                         item['currency'], item['type'], item['amount'])
            if k:
                api[k] += 1
                details.setdefault(k, item.get('account_name'))
    wts = Counter()
    for row in rows:
        try:
            mapped = map_toss_wts_income_row(row)
        except (ValueError, TypeError, KeyError):
            continue
        if not mapped or not start.isoformat() <= mapped['date'] <= end.isoformat():
            continue
        kind = 'INTEREST' if mapped['income_type'] == 'account_interest' else 'DIVIDEND'
        meta = row.get('source_meta') or {}
        code = aliases.get((mapped['currency'], str(mapped['code']).upper())) or catalog.resolve(
            mapped['currency'], code=mapped['code'], name=mapped['name'], names=(meta.get('product_name'),))
        k = identity(mapped['date'], code, mapped['currency'], kind, mapped['amount'])
        if k:
            wts[k] += 1
            labels.setdefault(k, catalog.label(mapped['currency'], code, mapped['name']))
    matched = sum((api & wts).values())
    differences = []
    comparison_rows = []
    for (day, code, currency, kind, amount), count in sorted((api | wts).items(), reverse=True):
        k = (day, code, currency, kind, amount)
        matched_count = min(api[k], wts[k])
        for status, n in (('일치 후보', matched_count), ('API만', api[k] - matched_count),
                          ('WTS만', wts[k] - matched_count)):
            if n:
                comparison_rows.append({'date': day, 'code': code, 'name': labels.get(k) or catalog.label(currency, code), 'currency': currency,
                    'type': kind, 'amount': str(amount), 'count': n, 'status': status,
                    'account_name': details.get(k)})
    for side, counter in (('API', api - wts), ('WTS', wts - api)):
        for (day, code, currency, kind, amount), count in sorted(counter.items()):
            differences.append({'source': side, 'date': day, 'code': code, 'currency': currency,
                                'type': kind, 'amount': str(amount), 'count': count})
    return {'candidate_matches': matched, 'api_only': sum(api.values()) - matched,
            'wts_only': sum(wts.values()) - matched, 'scope_verified': False,
            'from_date': start.isoformat(), 'to_date': end.isoformat(),
            'differences': differences[:50], 'difference_rows': len(differences),
            'rows': comparison_rows[:100], 'row_count': len(comparison_rows)}
