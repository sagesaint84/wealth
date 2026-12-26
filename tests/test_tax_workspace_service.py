"""Isolated tax snapshot persistence and bounded special-tax integration."""
import json
import pytest
from app.services import tax_workspace as service


def test_tax_snapshot_revision_scope_and_roundtrip(tmp_path, monkeypatch):
    path=tmp_path/'portfolio.json'
    path.write_text(json.dumps({'settings':{'family_members':['A','B']}}),encoding='utf-8')
    monkeypatch.setattr(service.portfolio,'_get_portfolio_file',lambda username:path)
    monkeypatch.setattr(service.portfolio,'write_financial_json',lambda p,data:p.write_text(json.dumps(data),encoding='utf-8'))
    saved=service.save('test','A',2026,{'revision':0,'values':{'salary':'1000000','forced':False}})
    assert saved['revision']==1
    assert service.read('test','A',2026)['values']['salary']=='1000000'
    assert service.read('test','B',2026)['values']=={}
    with pytest.raises(ValueError):
        service.save('test','A',2026,{'revision':0,'values':{}})
    with pytest.raises(ValueError):
        service.read('test','C',2026)
    with pytest.raises(ValueError):
        service.save('test','A',2026,{'revision':1,'values':{'salary':'NaN'}})


def test_special_dividend_and_foreign_scope():
    basic={'otherIncome':50000000,'special':0}
    result=service.calculate({'dividend':30000000,'eligibleDividend':10000000},basic,2026)
    assert result['details']['dividend_gross_up_amount_krw']>0
    with pytest.raises(ValueError):
        service.calculate({'foreignPaid':10000},basic,2026)
    with pytest.raises(ValueError):
        service.calculate({},basic,2025)

def test_foreign_credit_reuses_existing_country_limits():
    result=service.calculate({'dividend':30000000,'foreignPaid':1000000,
        'foreignIncome':5000000,'foreignLimit':80000000,'foreignConfirmed':True},
        {'otherIncome':50000000,'special':0},2026)
    assert result['details']['foreign_tax_credit_krw']>=0
    assert result['details']['local_foreign_tax_credit_krw']>=0

def test_standard_and_special_selection_and_medical_types():
    from app.services.tax.workspace_deductions import deductions
    assert deductions({'salary':50000000},2026)['special']==130000
    result=deductions({'salary':50000000,'specialEligible':True,'medical':1500000,
        'medicalFertility':1000000,'deductionMode':'special'},2026)
    assert result['medicalCredit']==300000
    assert result['special']==300000
    with pytest.raises(ValueError):
        deductions({'salary':50000000,'standardBlocked':True,'deductionMode':'standard'},2026)


def test_multiple_countries_and_carryforward_expiry():
    values={'dividend':30000000,'foreignConfirmed':True,'foreignLimit':80000000,
        'foreignRows':'US,2026,5000000,0,0\nUS,2025,0,100000,10000\nJP,2026,5000000,0,0\nJP,2015,0,100000,10000'}
    result=service.calculate(values,{'otherIncome':50000000,'special':0},2026)
    rows=result['details']['workspace_carryforward_balances']
    assert rows[0]['expired'] is True
    assert rows[1]['used']>0
    assert result['details']['workspace_local_carryforward_used']>0
