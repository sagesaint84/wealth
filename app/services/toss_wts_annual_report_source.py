"""Read-only WTS annual report transport preserving instrument identifiers."""
import json
import re

import httpx

from app.services.toss_wts_adapter import TossWtsAdapterError


def _display_code(value):
    code = str(value or '').strip().upper()
    match = re.fullmatch(r'A([0-9][0-9A-Z]{5})', code)
    return match.group(1) if match else code


def project_wts_annual_payload(envelope, year):
    try:
        calendar = envelope['result']['calendar']
        if calendar.get('year') != year or not isinstance(calendar['monthlySchedule'], list):
            raise ValueError
        monthly = []
        for month in calendar['monthlySchedule']:
            summary = month.get('summary') or {}
            stocks = []
            for detail in month.get('details') or []:
                stocks.append({
                    'product_code': _display_code(detail.get('stockCode') or detail.get('productCode')),
                    'name': str(detail.get('stockName') or detail.get('productName') or '').strip(),
                    'isin': detail.get('isin'),
                    'quantity': detail.get('stockQuantity', detail.get('quantity')),
                    'amount': detail.get('amount') or {},
                    'total_amount': detail.get('totalAmount') if isinstance(detail.get('totalAmount'), dict) else None,
                    'paid': detail.get('paid') if isinstance(detail.get('paid'), bool) else None,
                })
            monthly.append({
                'month': month['month'],
                'summary': {'estimated': summary.get('estimatedAmount') or {},
                            'paid': summary.get('paidAmount') or {}},
                'stocks': stocks,
            })
        return {'year': year, 'by_payment_date': True, 'monthly': monthly}
    except (KeyError, TypeError, ValueError, AttributeError) as exc:
        raise TossWtsAdapterError('INVALID_SCHEMA') from exc


def fetch_wts_annual_report(config_dir, year):
    """Use the existing authorized session for read-only requests to fixed hosts."""
    if type(year) is not int or not 2000 <= year <= 2100:
        raise TossWtsAdapterError('INVALID_SCHEMA')
    try:
        session = json.loads((config_dir / 'session.json').read_text(encoding='utf-8'))
        headers = {
            'Accept': 'application/json',
            'Referer': 'https://www.tossinvest.com/account',
            'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
            **(session.get('headers') or {}),
        }
        with httpx.Client(headers=headers, cookies=session.get('cookies') or {},
                          timeout=30, follow_redirects=False) as client:
            response = client.get('https://wts-api.tossinvest.com/api/v1/account/list')
            if response.status_code in (401, 403):
                raise TossWtsAdapterError('AUTH_REQUIRED')
            response.raise_for_status()
            accounts = response.json()['result']
            key = accounts.get('primaryKey')
            if not key:
                rows = accounts.get('accountList') or []
                key = rows[0].get('key') if rows else None
            if not key:
                raise TossWtsAdapterError('AUTH_REQUIRED')
            response = client.get(
                'https://wts-cert-api.tossinvest.com/api/v1/dividends/accounts/annual/history/by-payment-date',
                params={'year': year}, headers={'accountKey': str(key)},
            )
            if response.status_code in (401, 403):
                raise TossWtsAdapterError('AUTH_REQUIRED')
            response.raise_for_status()
            return project_wts_annual_payload(response.json(), year)
    except TossWtsAdapterError:
        raise
    except (httpx.HTTPError, OSError, ValueError, KeyError, TypeError, AttributeError) as exc:
        raise TossWtsAdapterError('NONZERO_EXIT') from exc
