"""Read-only projection of the WTS annual dividend report."""
import math

from app.services.toss_wts_adapter import TossWtsAdapterError


def _amount(value):
    if not isinstance(value, dict):
        raise TossWtsAdapterError('INVALID_SCHEMA')
    result = {}
    for currency in ('krw', 'usd'):
        n = value.get(currency)
        if n is None:
            n = 0
        if isinstance(n, bool) or not isinstance(n, (int, float)) or not math.isfinite(n):
            raise TossWtsAdapterError('INVALID_SCHEMA')
        result[currency] = n
    return result


def project_annual_report(payload, year, holdings=()):
    if payload.get('year') != year or payload.get('by_payment_date') is not True:
        raise TossWtsAdapterError('INVALID_SCHEMA')
    months = []
    seen = set()
    names_by_code = {}
    for holding in holdings:
        code = str(holding.get('code') or '').strip().upper()
        name = str(holding.get('name') or '').strip()
        if code and name:
            names_by_code.setdefault(code, set()).add(name)
    missing_identity_count = 0
    for row in payload['monthly']:
        month = row.get('month') if isinstance(row, dict) else None
        if type(month) is not int or not 1 <= month <= 12 or month in seen:
            raise TossWtsAdapterError('INVALID_SCHEMA')
        seen.add(month)
        summary = row.get('summary') or {}
        estimated = _amount(summary.get('estimated'))
        paid = _amount(summary.get('paid'))
        stocks = []
        for stock in row.get('stocks') or []:
            if not isinstance(stock, dict):
                raise TossWtsAdapterError('INVALID_SCHEMA')
            code = str(stock.get('product_code') or stock.get('productCode') or stock.get('code') or stock.get('symbol') or '').strip()
            name = str(stock.get('name') or stock.get('productName') or stock.get('product_name') or '').strip()
            matches = names_by_code.get(code.upper(), set())
            if not name and len(matches) == 1:
                name = next(iter(matches))
            if not name and not code:
                missing_identity_count += 1
            total = stock.get('total_amount')
            stocks.append({'code': code, 'name': name, 'isin': stock.get('isin'),
                           'quantity': stock.get('quantity'), 'amount': _amount(stock.get('amount')),
                           'total_amount': _amount(total) if isinstance(total, dict) else None,
                           'paid': stock.get('paid') if isinstance(stock.get('paid'), bool) else None})
        months.append({'month': month, 'estimated': estimated, 'paid': paid, 'stocks': stocks})
    return {'year': year, 'monthly': sorted(months, key=lambda x: x['month']),
            'missing_identity_count': missing_identity_count,
            'scope': 'wts_primary_account_unverified'}
