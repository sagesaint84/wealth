"""Read-only projection of the WTS annual dividend report."""
import math

from app.services.toss_wts_adapter import TossWtsAdapterError


def _amount(value):
    if not isinstance(value, dict):
        raise TossWtsAdapterError('INVALID_SCHEMA')
    result = {}
    for currency in ('krw', 'usd'):
        n = value.get(currency, 0)
        if isinstance(n, bool) or not isinstance(n, (int, float)) or not math.isfinite(n):
            raise TossWtsAdapterError('INVALID_SCHEMA')
        result[currency] = n
    return result


def project_annual_report(payload, year):
    if payload.get('year') != year or payload.get('by_payment_date') is not True:
        raise TossWtsAdapterError('INVALID_SCHEMA')
    months = []
    seen = set()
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
            stocks.append({'code': str(stock.get('product_code') or ''), 'name': str(stock.get('name') or ''),
                           'quantity': stock.get('quantity'), 'amount': _amount(stock.get('amount'))})
        months.append({'month': month, 'estimated': estimated, 'paid': paid, 'stocks': stocks})
    return {'year': year, 'monthly': sorted(months, key=lambda x: x['month']),
            'scope': 'wts_primary_account_unverified'}
