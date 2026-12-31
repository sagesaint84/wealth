"""Account-scoped adapters and metadata persistence; balances remain untouched."""
from copy import deepcopy
from datetime import datetime, timezone
import hashlib
import json

from app.services import portfolio
from app.services.rebalancing_calculator import calculate, clean_targets, number
from app.services.fx_validation import valid_usd_krw_rate


class RebalancingConflict(ValueError):
    pass


def account_rows(data, account_id):
    if not isinstance(account_id, str) or not account_id or len(account_id) > 200:
        raise ValueError('계좌를 선택하세요.')
    accounts = [a for a in data.get('accounts', []) if str(a.get('id')) == account_id]
    if len(accounts) != 1:
        raise ValueError('접근 가능한 계좌를 확인할 수 없습니다.')
    rows = [deepcopy(h) for h in data.get('holdings', []) if str(h.get('account_id')) == account_id]
    if not rows or len(rows) > 40:
        raise ValueError('보유종목 1~40개가 있는 계좌를 선택하세요.')
    if any((h.get('currency') or 'KRW').upper() not in ('KRW', 'USD') for h in rows):
        raise ValueError('원화·달러 종목만 지원합니다.')
    ids = [str(h.get('id') or '') for h in rows]
    if not all(ids) or len(set(ids)) != len(ids):
        raise ValueError('보유내역 식별자가 유효하지 않습니다. 계좌를 다시 동기화하세요.')
    for row in rows:
        row['id'] = str(row['id'])
        row['currency'] = (row.get('currency') or 'KRW').upper()
        if 'sellable_quantity' not in row and row.get('available_quantity') is not None:
            row['sellable_quantity'] = row['available_quantity']
    return accounts[0], rows


def conversion(data, account, rows):
    usd_cash = number(account.get('cash_usd') or 0, '달러 예수금')
    needs_usd = usd_cash != 0 or any(h['currency'] == 'USD' for h in rows)
    rate = valid_usd_krw_rate((data.get('fx_rates') or {}).get('USD')) if needs_usd else None
    if needs_usd and (rate is None or rate < 100 or rate > 10000):
        raise ValueError('원달러 환율을 확인할 수 없습니다. 시세 갱신 후 다시 불러오세요.')
    return rate, usd_cash


def snapshot_token(account, rows, fx_rate=None):
    value = {'account_id':str(account['id']),'cash':str(account.get('cash_krw')),
             'cash_usd':str(account.get('cash_usd') or 0), 'usd_krw':str(fx_rate) if fx_rate is not None else None,
             'holdings':sorted([(str(h['id']), str(h.get('quantity')),str(h.get('current_price')),str(h.get('sellable_quantity')),str(h.get('price_updated_at')),h.get('currency','KRW')) for h in rows])}
    return hashlib.sha256(json.dumps(value,sort_keys=True).encode()).hexdigest()


def read_config(username, account_id):
    pf = portfolio.read_financial_json(portfolio._get_portfolio_file(username), default=portfolio.EMPTY_PORTFOLIO)
    return deepcopy(pf.get('settings', {}).get('wealth_planning', {}).get('account_rebalancing', {}).get(account_id, {'revision': 0, 'targets': []}))


def snapshot(data, config, account_id):
    account, rows = account_rows(data, account_id)
    rate, usd_cash = conversion(data, account, rows)
    cash = account.get('cash_krw')
    # Missing cash must remain unconfirmed rather than silently becoming zero.
    if cash is not None:
        cash = str(number(cash, '계좌 예수금') + usd_cash * number(rate or 1, '원달러 환율'))
    for row in rows:
        price = row.get('current_price')
        row['price_krw'] = None if price is None else str(number(price, '기준가격') * number(rate if row['currency'] == 'USD' else 1, '환율'))
    return {'account': {k: account.get(k) for k in ('id', 'name', 'broker', 'owner', 'account_type')},
            'cash_krw': cash, 'usd_krw_rate': rate, 'config': config,
            'holdings': [{k: h.get(k) for k in ('id', 'code', 'name', 'quantity', 'current_price', 'price_krw', 'currency', 'price_updated_at', 'sellable_quantity')} for h in rows],
            'snapshot_at': datetime.now(timezone.utc).isoformat(), 'updated_at': data.get('updated_at'),
            'snapshot_token':snapshot_token(account,rows,rate)}


def save_targets(username, payload):
    account_id = payload.get('account_id')
    path = portfolio._get_portfolio_file(username)
    with portfolio.financial_lock(path):
        from app.services.planning import empty
        pf = portfolio.read_financial_json(path, default=portfolio.EMPTY_PORTFOLIO)
        _, rows = account_rows(pf, account_id)
        settings = pf.setdefault('settings', {}).setdefault('wealth_planning', empty()).setdefault('account_rebalancing', {})
        previous = settings.get(account_id, {'revision': 0, 'targets': []})
        if type(payload.get('revision')) is not int or payload['revision'] != previous['revision']:
            raise RebalancingConflict('다른 화면에서 목표가 변경됐습니다. 다시 불러오세요.')
        cash_weight = number(payload.get('cash_weight', 0), '현금 목표 비중', maximum=100)
        targets = clean_targets(payload.get('targets'), {str(h['id']) for h in rows}, cash_weight)
        # Older clients may omit the deposit; preserve the existing account value.
        deposit = number(payload.get('deposit', previous.get('deposit', 0)), '납입예정금액')
        if deposit != deposit.to_integral_value():
            raise ValueError('납입예정금액은 원 단위로 입력하세요.')
        config = {'revision': previous['revision'] + 1,
                  'deposit': str(deposit),
                  'cash_weight': str(cash_weight),
                  'targets': [{'holding_id': key, 'weight': str(value)} for key, value in targets.items()]}
        settings[account_id] = config
        path.parent.mkdir(parents=True, exist_ok=True)
        portfolio.write_financial_json(path, pf)
        return deepcopy(config)


def simulate(data, payload, cost_config=None):
    account, rows = account_rows(data, payload.get('account_id'))
    rate, usd_cash = conversion(data, account, rows)
    if payload.get('snapshot_token') != snapshot_token(account,rows,rate):
        raise RebalancingConflict('잔고·가격이 변경됐습니다. 다시 불러온 뒤 계산하세요.')
    deposit = number(payload.get('deposit', 0), '추가 납입금')
    if account.get('cash_krw') is None:
        raise ValueError('계좌 예수금이 미확인 상태입니다. 계좌 동기화 후 다시 계산하세요.')
    converted = [{**h, 'currency':'KRW', 'current_price':number(h.get('current_price'), '기준가격') * number(rate if h['currency'] == 'USD' else 1, '환율')} for h in rows]
    cash = number(account['cash_krw'], '계좌 예수금') + usd_cash * number(rate or 1, '환율')
    from app.services.trading_costs import resolve
    result = calculate(converted, payload.get('targets'), cash=cash, cash_weight=payload.get('cash_weight', 0),
                       available_cash=payload.get('available_cash'), deposit=deposit,
                       minimum_cash=payload.get('minimum_cash', 0),
                       buy_cost_percent=payload.get('buy_cost_percent', 0),
                       sell_cost_percent=payload.get('sell_cost_percent', 0),
                       cost_profiles=({str(h['id']): resolve(cost_config, account['id'], h['id']) for h in rows}
                                      if cost_config is not None else None))
    result.update(account_id=str(account['id']), snapshot_at=datetime.now(timezone.utc).isoformat(),
                  usd_krw_rate=rate, price_times={str(h['id']): h.get('price_updated_at') for h in rows})
    sold_ids = {row['holding_id'] for row in result['rows'] if row['after_quantity'] < row['before_quantity']}
    if any(str(h['id']) in sold_ids and h.get('sellable_quantity') is None for h in rows):
        result['warnings'].append('일부 종목의 매도 가능 수량이 미확인입니다. 보유수량을 기준으로 계산했습니다.')
    if result.get('search_limit_reached'):
        result['warnings'].append('계산 탐색 한도에 도달했습니다. 표시된 수량은 근사 결과입니다.')
    if rate is not None:
        result['warnings'].append('달러 자산·예수금은 적용 환율로 원화 환산합니다. 실제 환전 비용과 통화별 주문 가능 금액은 별도 확인하세요.')
    result['warnings'].append('미체결 주문·계좌별 상품 제한은 별도 확인이 필요합니다. 실제 주문은 실행하지 않습니다.')
    return result
