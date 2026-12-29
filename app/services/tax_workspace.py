"""User and family scoped tax input snapshots, stored with portfolio backups."""
from copy import deepcopy
from decimal import Decimal, InvalidOperation
from app.services import portfolio

FIELDS = set('salary business expenses other interest dividend deduction national umbrella credit localCredit prepaid insurance disabledInsurance medical education donation eligibleDividend foreignIncome foreignPaid foreignLimit pensionDeposit irpDeposit isaTransfer'.split())
FLAGS = {'forced', 'specialEligible', 'foreignConfirmed','standardBlocked','faithfulBusiness','disasterDonation'}
TEXT_FIELDS = {'deductionMode','foreignRows','estimateBracket','pensionIncomeBand','isaDestination'}
FIELDS.update('medicalUnlimited medicalPremature medicalFertility politicalDonation hometownDonation'.split())


def scope(data, owner, year):
    allowed = set(data.get('settings', {}).get('family_members', ['아빠', '엄마', '자녀']))
    if not isinstance(owner, str) or owner not in allowed or owner == '모두':
        raise ValueError('등록된 개인을 선택하세요.')
    if type(year) is not int or not 2023 <= year <= 2026:
        raise ValueError('지원 귀속연도는 2023~2026년입니다.')
    return owner + ':' + str(year)


def read(username, owner, year):
    data = portfolio.read_financial_json(portfolio._get_portfolio_file(username))
    key = scope(data, owner, year)
    return deepcopy(data.get('settings', {}).get('tax_workspace', {}).get(key, {'revision': 0, 'values': {}}))


def save(username, owner, year, payload):
    if not isinstance(payload, dict) or set(payload) != {'revision', 'values'}:
        raise ValueError('저장 입력을 확인하세요.')
    values = payload['values']
    if not isinstance(values, dict) or set(values) - FIELDS - FLAGS - TEXT_FIELDS:
        raise ValueError('세금 입력 항목을 확인하세요.')
    clean = {}
    for key, value in values.items():
        if key == 'estimateBracket' and value not in ('', '6', '15', '24', '35', '38', '40', '42', '45'):
            raise ValueError('과세 구간을 확인하세요.')
        if key == 'pensionIncomeBand' and value not in ('auto', 'low', 'high'):
            raise ValueError('연금 소득 구간을 확인하세요.')
        if key == 'isaDestination' and value not in ('pension_savings', 'irp'):
            raise ValueError('ISA 전환 계좌를 확인하세요.')
        if key in TEXT_FIELDS:
            if not isinstance(value,str) or len(value)>12000:
                raise ValueError('입력 길이를 확인하세요.')
            clean[key]=value
        elif key in FLAGS:
            if type(value) is not bool:
                raise ValueError('선택값을 확인하세요.')
            clean[key] = value
        else:
            try:
                amount = Decimal(str(value or 0))
            except InvalidOperation as exc:
                raise ValueError('금액을 확인하세요.') from exc
            if not amount.is_finite() or amount < 0 or amount > 10**15 or amount != amount.to_integral_value():
                raise ValueError('금액은 0원 이상의 정수여야 합니다.')
            clean[key] = str(amount)
    path = portfolio._get_portfolio_file(username)
    with portfolio.financial_lock(path):
        data = portfolio.read_financial_json(path)
        key = scope(data, owner, year)
        states = data.setdefault('settings', {}).setdefault('tax_workspace', {})
        previous = states.get(key, {'revision': 0})
        if type(payload['revision']) is not int or payload['revision'] != previous['revision']:
            raise ValueError('다른 화면에서 변경되었습니다. 다시 불러오세요.')
        result = {'revision': previous['revision'] + 1, 'values': clean}
        states[key] = result
        portfolio.write_financial_json(path, data)
        return deepcopy(result)

def foreign_rows(text, year):
    import re
    rows=[]
    seen=set()
    for line in (text or '').splitlines():
        if not line.strip():
            continue
        parts=[p.strip() for p in line.split(',')]
        if len(parts)!=5 or not re.fullmatch('[A-Za-z]{2}',parts[0]):
            raise ValueError('국가, 발생연도, 한도용 소득, 국세 잔액, 지방세 잔액 순서로 입력하세요.')
        country=parts[0].upper()
        try:
            origin=int(parts[1])
            amounts=[Decimal(p) for p in parts[2:]]
        except (ValueError, InvalidOperation) as exc:
            raise ValueError('외국세액 연도·금액을 확인하세요.') from exc
        if not 2015<=origin<=year or any(not a.is_finite() or a<0 or a>10**15 or a!=a.to_integral_value() for a in amounts):
            raise ValueError('외국세액 연도·금액 범위를 확인하세요.')
        if (country,origin) in seen:
            raise ValueError('같은 국가·발생연도는 한 행으로 합산하세요.')
        seen.add((country,origin))
        rows.append({'country':country,'year':origin,'income':int(amounts[0]),'national':int(amounts[1]),'local':int(amounts[2])})
    if len(rows)>100:
        raise ValueError('외국세액 행은 100개 이내로 입력하세요.')
    return rows


def calculate(values, basic, year):
    from app.services.tax.personal_comprehensive_tax_2026 import _ARTICLE62_FIELDS
    from app.services.tax.local_foreign_tax_credit_2026 import calculate_financial_income_article62_comparison_2026
    if year != 2026:
        raise ValueError('특례 계산은 공식 규칙이 등록된 2026년을 선택하세요.')
    import math
    for key, value in values.items():
        if key not in FIELDS | FLAGS | TEXT_FIELDS:
            raise ValueError('계산 항목을 확인하세요.')
        if key not in FLAGS | TEXT_FIELDS:
            amount = float(value or 0)
            if not math.isfinite(amount) or amount < 0 or amount > 10**15:
                raise ValueError('금액을 확인하세요.')
    for key in ('otherIncome', 'special'):
        amount = basic.get(key)
        if isinstance(amount, bool) or not isinstance(amount, (int, float)) or not math.isfinite(amount) or not 0 <= amount <= 10**15:
            raise ValueError('소득·공제 계산 기준을 확인하세요.')
    from app.services.tax.workspace_deductions import deductions
    deduction_details=deductions(values,year)
    basic={**basic,**deduction_details}
    n = lambda key: float(values.get(key) or 0)
    eligible = n('eligibleDividend')
    if eligible > n('dividend'):
        raise ValueError('배당가산 대상액은 배당소득 이하여야 합니다.')
    args = {key: 0 for key in _ARTICLE62_FIELDS}
    args.update(ordinary_interest_14_krw=0 if values.get('forced') else n('interest'),
                ordinary_dividend_14_krw=0 if values.get('forced') else n('dividend')-eligible,
                nonwithheld_interest_14_krw=n('interest') if values.get('forced') else 0,
                nonwithheld_dividend_14_krw=n('dividend')-eligible if values.get('forced') else 0,
                gross_up_eligible_dividend_krw=eligible,
                other_comprehensive_income_excluding_partnership_dividend_krw=basic['otherIncome'],
                income_deduction_krw=n('deduction')+n('national')+n('umbrella'))
    if not isinstance(values.get('foreignRows',''),str) or len(values.get('foreignRows',''))>12000:
        raise ValueError('외국세액 입력을 확인하세요.')
    rows=foreign_rows(values.get('foreignRows',''),year)
    if rows and n('foreignPaid'):
        raise ValueError('단일 미국 입력과 국가별 입력은 함께 사용할 수 없습니다.')
    if n('foreignPaid'):
        rows=[{'country':'US','year':year,'income':n('foreignIncome'),'national':n('foreignPaid'),'local':0}]
    if rows:
        if values.get('foreignConfirmed') is not True:
            raise ValueError('외국세액 선순위 공제 확인 항목을 선택하세요.')
        countries={r['country'] for r in rows}
        current=[]
        for country in sorted(countries):
            item=next((r for r in rows if r['country']==country and r['year']==year),None)
            if item is None:
                raise ValueError('이월세액 국가도 올해 한도용 소득 행을 입력하세요.')
            current.append({'country_code':country,'limit_basis_foreign_source_income_krw':item['income'],
                'eligible_current_year_foreign_income_tax_krw':item['national']})
        args.update(comprehensive_income_amount_for_foreign_tax_credit_krw=n('foreignLimit'),
                    no_other_article60_preceding_tax_reductions_or_credits_confirmed=True,
                    foreign_tax_credit_items=current)
    result = calculate_financial_income_article62_comparison_2026(**args)
    carry_used=0
    local_carry_used=0
    balances=[]
    if rows:
        limit_total=n('foreignLimit')
        national_available=result['article62_tax_after_dividend_and_foreign_tax_credit_before_other_credits_krw']
        local_available=result['article93_local_income_tax_after_dividend_and_foreign_tax_credit_before_other_credits_krw']
        national_base=result['article62_comparison_tax_before_credits_krw']
        local_base=result['article93_local_income_tax_before_credits_krw']
        for country in sorted({r['country'] for r in rows}):
            current=next(r for r in rows if r['country']==country and r['year']==year)
            ratio=current['income']/limit_total
            national_limit=int(round(national_base*ratio))
            local_limit=int(round(local_base*ratio))
            room=max(0,national_limit-min(current['national'],national_limit))
            local_room=max(0,local_limit-min(current['national'],national_limit)*.1)
            for row in sorted((r for r in rows if r['country']==country and r['year']<year),key=lambda r:r['year']):
                valid=year-row['year']<=10
                local_valid=year-row['year']<=5
                used=min(row['national'],room,max(0,national_available-carry_used)) if valid else 0
                local_used=min(row['local'],local_room,max(0,local_available-local_carry_used)) if local_valid else 0
                carry_used+=used;local_carry_used+=local_used;room-=used;local_room-=local_used
                balances.append({**row,'used':used,'localUsed':int(local_used),
                    'remaining':row['national']-used if valid else 0,
                    'localRemaining':int(row['local']-local_used) if local_valid else 0,
                    'expired':not valid,'localExpired':not local_valid})
    result['workspace_carryforward_used']=carry_used
    result['workspace_local_carryforward_used']=int(local_carry_used)
    result['workspace_carryforward_balances']=balances
    national_before=result['article62_tax_after_dividend_and_foreign_tax_credit_before_other_credits_krw']
    national=max(0,int(national_before-carry_used-n('credit')-basic['special']-basic['donationSeparateCredit']))
    local_tax=max(0,int(result['article93_local_income_tax_after_dividend_and_foreign_tax_credit_before_other_credits_krw']-local_carry_used-
                        (n('credit')+basic['special']+basic['donationSeparateCredit'])*.1-n('localCredit')))
    return {**basic, 'national':national, 'local':local_tax, 'total':national+local_tax,
            'settlement':national+local_tax-n('prepaid'), 'details':result,
            'saved':None}
