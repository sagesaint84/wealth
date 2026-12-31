"""Synthetic accounts and integer-share allocation. No broker/production access."""
from copy import deepcopy
from decimal import Decimal
from types import SimpleNamespace

import pytest
from fastapi import FastAPI, HTTPException, Request
from fastapi.testclient import TestClient

from app.services import account_rebalancing as service
from app.services import portfolio
from app.services.rebalancing_calculator import calculate


def data():
    return {'accounts':[{'id':'account-a','owner':'아빠','name':'연금저축 A','cash_krw':0,'cash_usd':0}],
            'holdings':[{'id':'one','account_id':'account-a','name':'1번','quantity':70,'current_price':10000,'currency':'KRW'},
                        {'id':'two','account_id':'account-a','name':'2번','quantity':30,'current_price':10000,'currency':'KRW'}],
            'settings':{'wealth_planning':{'sentinel':'unchanged'}}}


TARGETS=[{'holding_id':'one','weight':60},{'holding_id':'two','weight':40}]


@pytest.mark.parametrize('deposit,cash,expected',[(0,0,[(10,0),(0,10)]),
    (200000,0,[(0,2),(0,18)]),(100000,0,[(4,0),(0,14)]),(0,200000,[(0,2),(0,18)])])
def test_auto_selects_sales_only_when_allocation_needs_them(deposit,cash,expected):
    source=data();before=deepcopy(source)
    result=calculate(source['holdings'],TARGETS,cash=cash,available_cash=cash,deposit=deposit)
    assert [(r['sell_quantity'],r['buy_quantity']) for r in result['rows']]==expected
    assert result['target_reached'] and Decimal(result['remaining_cash'])==0
    assert source==before


def test_already_balanced_does_not_trade():
    rows=data()['holdings'];rows[0]['quantity']=60;rows[1]['quantity']=40
    result=calculate(rows,TARGETS,cash=0,available_cash=0)
    assert Decimal(result['sell_amount'])==Decimal(result['buy_amount'])==0


def test_costs_and_reserved_cash_never_overspend():
    result=calculate(data()['holdings'],TARGETS,cash=100000,available_cash=50000,
                     deposit=100000,minimum_cash=60000,buy_cost_percent='0.25',sell_cost_percent='0.25')
    remaining=Decimal(result['remaining_cash']);cost=Decimal(result['estimated_cost'])
    assert remaining>=60000
    assert sum(Decimal(r['after_value']) for r in result['rows'])+remaining==Decimal(result['after_total'])
    assert Decimal(result['after_total'])==Decimal(result['before_total'])+100000-cost
    assert all(isinstance(r['after_quantity'],int) and r['after_quantity']>=0 for r in result['rows'])


def test_unsellable_stock_is_not_sold():
    rows=data()['holdings']
    for row in rows:row['sellable_quantity']=0
    result=calculate(rows,TARGETS,cash=0,available_cash=0,deposit=100000)
    assert Decimal(result['sell_amount'])==0
    assert not result['target_reached'] and result['warnings']


@pytest.mark.parametrize('change',[{'current_price':0},{'current_price':float('nan')},{'quantity':1.5},{'currency':'USD'}])
def test_invalid_holdings_rejected(change):
    rows=data()['holdings'];rows[0].update(change)
    with pytest.raises(ValueError):calculate(rows,TARGETS,cash=0,available_cash=0)


@pytest.mark.parametrize('targets',[[{'holding_id':'one','weight':60}],
    [{'holding_id':'one','weight':60},{'holding_id':'two','weight':39}],
    [{'holding_id':'one','weight':60},{'holding_id':'one','weight':40}],
    [{'holding_id':'one','weight':-1},{'holding_id':'two','weight':101}]])
def test_targets_must_cover_whole_account_and_sum_to_100(targets):
    with pytest.raises(ValueError):calculate(data()['holdings'],targets,cash=0,available_cash=0)


def payload(source):
    account,rows=service.account_rows(source,'account-a')
    return {'account_id':'account-a','targets':deepcopy(TARGETS),'deposit':0,'available_cash':0,
            'snapshot_token':service.snapshot_token(account,rows)}


def test_stale_snapshot_requires_reload():
    source=data();request=payload(source);source['holdings'][0]['current_price']=11000
    with pytest.raises(service.RebalancingConflict):service.simulate(source,request)


def test_usd_prices_cash_and_target_are_converted_and_fx_changes_invalidate():
    source=data()
    source['fx_rates']={'USD':1400}
    source['holdings'][1].update(currency='USD',current_price=10,quantity=20)
    source['accounts'][0]['cash_usd']=10
    snap=service.snapshot(source,{'revision':0,'targets':[]},'account-a')
    assert Decimal(snap['holdings'][1]['price_krw'])==14000
    assert Decimal(snap['cash_krw'])==14000
    request={'account_id':'account-a','snapshot_token':snap['snapshot_token'],
             'targets':[{'holding_id':'one','weight':60},{'holding_id':'two','weight':30}],
             'cash_weight':10,'deposit':0}
    result=service.simulate(source,request)
    assert Decimal(result['before_total'])==994000
    assert Decimal(result['cash_target_weight'])==10
    assert sum(Decimal(r['after_value']) for r in result['rows'])+Decimal(result['remaining_cash'])==Decimal(result['after_total'])
    source['fx_rates']['USD']=1401
    with pytest.raises(service.RebalancingConflict):service.simulate(source,request)


def test_missing_usd_rate_is_not_assumed():
    source=data()
    source['holdings'][1]['currency']='USD'
    with pytest.raises(ValueError,match='환율'):
        service.snapshot(source,{'revision':0,'targets':[]},'account-a')


def test_cash_target_is_saved_and_included_in_validation(storage):
    request={'account_id':'account-a','revision':0,'cash_weight':10,
             'targets':[{'holding_id':'one','weight':60},{'holding_id':'two','weight':30}]}
    assert Decimal(service.save_targets('alpha',request)['cash_weight'])==10
    request['revision']=1
    request['cash_weight']=0
    with pytest.raises(ValueError,match='100%'):service.save_targets('alpha',request)


@pytest.mark.parametrize('deposit,mode',[(0,'sell_buy'),(100000,'sell_buy'),(200000,'buy_only')])
def test_simulation_needs_no_manual_confirmation_checkboxes(deposit,mode):
    source=data();request=payload(source);request['deposit']=deposit
    assert 'cash_confirmed' not in request and 'sale_proceeds_confirmed' not in request
    result=service.simulate(source,request)
    assert result['mode']==mode and result['target_reached']
    assert source==data()


@pytest.fixture
def storage(tmp_path,monkeypatch):
    monkeypatch.setattr(portfolio,'_get_portfolio_file',lambda username:tmp_path/username/'portfolio.json')
    for username in ('alpha','beta'):
        path=portfolio._get_portfolio_file(username);path.parent.mkdir(parents=True)
        portfolio.write_financial_json(path,data())
    return tmp_path


def test_save_is_account_user_scoped_atomic_and_conflict_checked(storage):
    before=portfolio.read_financial_json(portfolio._get_portfolio_file('alpha'))
    request={'account_id':'account-a','revision':0,'targets':deepcopy(TARGETS)}
    saved=service.save_targets('alpha',request)
    assert saved['revision']==1
    assert service.read_config('beta','account-a')['targets']==[]
    after=portfolio.read_financial_json(portfolio._get_portfolio_file('alpha'))
    assert after['holdings']==before['holdings'] and after['accounts']==before['accounts']
    remaining=deepcopy(after['settings']['wealth_planning']);remaining.pop('account_rebalancing')
    assert remaining==before['settings']['wealth_planning']
    with pytest.raises(service.RebalancingConflict):service.save_targets('alpha',request)


def test_stale_financial_save_preserves_rebalancing_targets(storage):
    stale=portfolio.read_financial_json(portfolio._get_portfolio_file('alpha'))
    service.save_targets('alpha',{'account_id':'account-a','revision':0,'targets':deepcopy(TARGETS)})
    portfolio.write_portfolio(stale,'alpha')
    assert service.read_config('alpha','account-a')['revision']==1


def test_routes_reuse_authenticated_user_and_authoritative_dashboard(storage):
    from app.routers.planning import create_planning_routers
    source=data();calls=[]
    def username(request):
        value=request.headers.get('x-test-user')
        if value not in ('alpha','beta'):raise HTTPException(401,'login')
        return value
    def dashboard(**kwargs):
        calls.append(kwargs)
        return deepcopy(source) if kwargs['username']=='alpha' else {'accounts':[],'holdings':[]}
    runtime=SimpleNamespace(_require_authenticated_username=username,HTTPException=HTTPException,get_full_dashboard_for_user=dashboard)
    app=FastAPI();read,write=create_planning_routers(runtime);app.include_router(read);app.include_router(write)
    with TestClient(app) as client:
        assert client.get('/api/rebalancing/account-a').status_code==401
        assert client.get('/api/rebalancing/account-a',headers={'x-test-user':'beta'}).status_code==400
        response=client.get('/api/rebalancing/account-a',headers={'x-test-user':'alpha'})
        assert response.status_code==200
        request=payload(source);request['snapshot_token']=response.json()['snapshot_token']
        response=client.post('/api/rebalancing/calculate',headers={'x-test-user':'alpha'},json=request)
        assert response.status_code==200 and response.json()['target_reached']
        assert calls[-1]=={'username':'alpha','record_snapshots':False}
        source['holdings'][0]['quantity']=71
        assert client.post('/api/rebalancing/calculate',headers={'x-test-user':'alpha'},json=request).status_code==409


def test_deposit_is_saved_per_account_and_legacy_updates_preserve_it(storage):
    path=portfolio._get_portfolio_file('alpha')
    pf=portfolio.read_financial_json(path)
    pf['accounts'].append({'id':'account-b','owner':'엄마','cash_krw':0})
    pf['holdings'].append({'id':'three','account_id':'account-b','quantity':1,'current_price':10000,'currency':'KRW'})
    portfolio.write_financial_json(path,pf)
    request={'account_id':'account-a','revision':0,'targets':deepcopy(TARGETS),'deposit':20000000}
    saved=service.save_targets('alpha',request)
    assert Decimal(saved['deposit'])==20000000
    other=service.save_targets('alpha',{'account_id':'account-b','revision':0,'deposit':500000,
        'targets':[{'holding_id':'three','weight':100}]})
    assert Decimal(other['deposit'])==500000
    assert Decimal(service.read_config('alpha','account-a')['deposit'])==20000000
    assert Decimal(service.read_config('alpha','account-b')['deposit'])==500000
    assert service.read_config('beta','account-a')['revision']==0
    request.pop('deposit');request['revision']=1
    assert Decimal(service.save_targets('alpha',request)['deposit'])==20000000
    request.update(revision=2,deposit=0)
    assert Decimal(service.save_targets('alpha',request)['deposit'])==0
    for invalid in (-1,'NaN','Infinity',True,'1.5'):
        request.update(revision=3,deposit=invalid)
        with pytest.raises(ValueError):service.save_targets('alpha',request)
    assert service.read_config('alpha','account-a')['revision']==3
