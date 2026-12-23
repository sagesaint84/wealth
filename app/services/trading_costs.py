"""User-scoped trading cost assumptions for read-only calculators."""
from copy import deepcopy
from app.services import portfolio
from app.services.rebalancing_calculator import number
from decimal import Decimal


def read(username):
    data = portfolio.read_financial_json(portfolio._get_portfolio_file(username), default=portfolio.EMPTY_PORTFOLIO)
    config = deepcopy(data.get('settings', {}).get('trading_costs', {'revision': 0, 'accounts': {}, 'holdings': {}}))
    accounts = {str(a['id']) for a in data.get('accounts', []) if a.get('id')}
    holdings = {str(h['id']) for h in data.get('holdings', []) if h.get('id') and str(h.get('account_id')) in accounts}
    config['accounts'] = {key: value for key, value in config.get('accounts', {}).items() if key in accounts}
    config['holdings'] = {key: value for key, value in config.get('holdings', {}).items() if key in holdings}
    return config


def rates(value):
    if not isinstance(value, dict) or set(value) != {'buy', 'sell', 'tax'}:
        raise ValueError('비용률 입력을 확인하세요.')
    result = {key: number(value[key], '비용률', maximum=Decimal(20)) for key in ('buy', 'sell', 'tax')}
    if result['sell'] + result['tax'] > 20:
        raise ValueError('매도 수수료율과 세율 합계는 20% 이하여야 합니다.')
    return {key: str(rate) for key, rate in result.items()}


def resolve(config, account_id, holding_id):
    return config.get('holdings', {}).get(str(holding_id), config.get('accounts', {}).get(str(account_id), {'buy': '0', 'sell': '0', 'tax': '0'}))


def save(username, payload):
    path = portfolio._get_portfolio_file(username)
    with portfolio.financial_lock(path):
        data = portfolio.read_financial_json(path, default=portfolio.EMPTY_PORTFOLIO)
        settings = data.setdefault('settings', {})
        previous = settings.get('trading_costs', {'revision': 0})
        if type(payload.get('revision')) is not int or payload['revision'] != previous['revision']:
            raise ValueError('다른 화면에서 비용 설정이 변경됐습니다. 다시 불러오세요.')
        accounts = {str(a['id']) for a in data.get('accounts', []) if a.get('id')}
        holdings = {str(h['id']) for h in data.get('holdings', []) if h.get('id') and str(h.get('account_id')) in accounts}
        result = {'revision': previous['revision'] + 1}
        for kind, allowed in (('accounts', accounts), ('holdings', holdings)):
            entries = payload.get(kind)
            if not isinstance(entries, dict) or not set(entries).issubset(allowed):
                raise ValueError('접근 가능한 계좌와 종목을 확인하세요.')
            result[kind] = {key: rates(value) for key, value in entries.items()}
        settings['trading_costs'] = result
        path.parent.mkdir(parents=True, exist_ok=True)
        portfolio.write_financial_json(path, data)
        return deepcopy(result)
