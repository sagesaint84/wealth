"""Account-scoped adapters and metadata persistence; balances remain untouched."""
from copy import deepcopy
from datetime import datetime, timezone
import hashlib
import json

from app.services import portfolio
from app.services.rebalancing_calculator import calculate, clean_targets, number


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
    if any(h.get('currency', 'KRW') != 'KRW' for h in rows) or number(accounts[0].get('cash_usd', 0), '달러 예수금') != 0:
        raise ValueError('첫 버전은 달러 자산이 없는 원화 계좌만 지원합니다.')
    ids = [str(h.get('id') or '') for h in rows]
    if not all(ids) or len(set(ids)) != len(ids):
        raise ValueError('보유내역 식별자가 유효하지 않습니다. 계좌를 다시 동기화하세요.')
    for row in rows:
        row['id'] = str(row['id'])
        row['currency'] = 'KRW'
        if 'sellable_quantity' not in row and row.get('available_quantity') is not None:
            row['sellable_quantity'] = row['available_quantity']
    return accounts[0], rows


def snapshot_token(account, rows):
    value = {'account_id':str(account['id']),'cash':str(account.get('cash_krw')),
             'holdings':sorted([(str(h['id']), str(h.get('quantity')),str(h.get('current_price')),str(h.get('sellable_quantity')),str(h.get('price_updated_at'))) for h in rows])}
    return hashlib.sha256(json.dumps(value,sort_keys=True).encode()).hexdigest()


def read_config(username, account_id):
    pf = portfolio.read_financial_json(portfolio._get_portfolio_file(username), default=portfolio.EMPTY_PORTFOLIO)
    return deepcopy(pf.get('settings', {}).get('wealth_planning', {}).get('account_rebalancing', {}).get(account_id, {'revision': 0, 'targets': []}))


def snapshot(data, config, account_id):
    account, rows = account_rows(data, account_id)
    cash = account.get('cash_krw')
    # Missing cash must remain unconfirmed rather than silently becoming zero.
    if cash is not None:
        cash = str(number(cash, '계좌 예수금'))
    return {'account': {k: account.get(k) for k in ('id', 'name', 'broker', 'owner', 'account_type')},
            'cash_krw': cash, 'config': config,
            'holdings': [{k: h.get(k) for k in ('id', 'code', 'name', 'quantity', 'current_price', 'currency', 'price_updated_at', 'sellable_quantity')} for h in rows],
            'snapshot_at': datetime.now(timezone.utc).isoformat(), 'updated_at': data.get('updated_at'),
            'snapshot_token':snapshot_token(account,rows)}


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
        targets = clean_targets(payload.get('targets'), {str(h['id']) for h in rows})
        config = {'revision': previous['revision'] + 1,
                  'targets': [{'holding_id': key, 'weight': str(value)} for key, value in targets.items()]}
        settings[account_id] = config
        path.parent.mkdir(parents=True, exist_ok=True)
        portfolio.write_financial_json(path, pf)
        return deepcopy(config)


def simulate(data, payload):
    account, rows = account_rows(data, payload.get('account_id'))
    if payload.get('snapshot_token') != snapshot_token(account,rows):
        raise RebalancingConflict('잔고·가격이 변경됐습니다. 다시 불러온 뒤 계산하세요.')
    if payload.get('cash_confirmed') is not True:
        raise ValueError('예수금·시세·주문 가능 수량을 확인한 뒤 체크하세요.')
    deposit = number(payload.get('deposit', 0), '추가 납입금')
    if account.get('cash_krw') is None:
        raise ValueError('계좌 예수금이 미확인 상태입니다. 계좌 동기화 후 다시 계산하세요.')
    result = calculate(rows, payload.get('targets'), cash=account['cash_krw'],
                       available_cash=payload.get('available_cash'), deposit=deposit,
                       minimum_cash=payload.get('minimum_cash', 0),
                       buy_cost_percent=payload.get('buy_cost_percent', 0),
                       sell_cost_percent=payload.get('sell_cost_percent', 0))
    if number(result['sell_amount'], '예상 매도금액') > 0 and payload.get('sale_proceeds_confirmed') is not True:
        raise ValueError('이 조정에는 매도가 필요합니다. 매도 가능 수량과 매도대금 사용 가능 여부를 확인한 뒤 다시 계산하세요.')
    result.update(account_id=str(account['id']), snapshot_at=datetime.now(timezone.utc).isoformat(),
                  price_times={str(h['id']): h.get('price_updated_at') for h in rows})
    result['warnings'].append('미체결 주문·계좌별 상품 제한은 별도 확인이 필요합니다. 실제 주문은 실행하지 않습니다.')
    return result
