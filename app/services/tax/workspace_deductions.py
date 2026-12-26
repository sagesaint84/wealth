"""Explicit 2026 deduction scenarios. Amounts are eligible, reimbursement-net costs."""
from decimal import Decimal, ROUND_DOWN

def deductions(v, year):
    if year != 2026:
        raise ValueError('확장 공제 계산은 2026년을 선택하세요.')
    n=lambda k: Decimal(str(v.get(k) or 0))
    salary=n('salary')
    threshold=salary*Decimal('.03')
    medical=Decimal(0)
    for key, cap, rate in [('medical',Decimal(7000000),Decimal('.15')),
                           ('medicalUnlimited',None,Decimal('.15')),
                           ('medicalPremature',None,Decimal('.20')),
                           ('medicalFertility',None,Decimal('.30'))]:
        paid=n(key)
        used=min(threshold,paid)
        threshold-=used
        base=paid-used
        if cap is not None:
            base=min(cap,base)
        medical+=base*rate
    ordinary=n('donation')
    donation=min(ordinary,Decimal(10000000))*Decimal('.15')+max(0,ordinary-10000000)*Decimal('.30')
    political=n('politicalDonation')
    political_credit=min(political,Decimal(100000))*100/110+min(max(0,political-100000),Decimal(29900000))*Decimal('.15')+max(0,political-30000000)*Decimal('.25')
    hometown=n('hometownDonation')
    if hometown>20000000:
        raise ValueError('고향사랑 기부금은 연 2천만원 이내로 입력하세요.')
    hometown_credit=min(hometown,Decimal(100000))*100/110+min(max(0,hometown-100000),Decimal(100000))*Decimal('.40')+max(0,hometown-200000)*(Decimal('.30') if v.get('disasterDonation') else Decimal('.15'))
    special=Decimal(0)
    if v.get('specialEligible') and salary>0:
        special=min(n('insurance'),Decimal(1000000))*Decimal('.12')+min(n('disabledInsurance'),Decimal(1000000))*Decimal('.15')+medical+n('education')*Decimal('.15')+donation
    standard=Decimal(130000 if salary>0 else 120000 if v.get('faithfulBusiness') else 70000)
    if v.get('standardBlocked'):
        standard=Decimal(0)
    mode=v.get('deductionMode','auto')
    if mode not in {'auto','standard','special'}:
        raise ValueError('공제 선택을 확인하세요.')
    if mode=='standard' and not standard:
        raise ValueError('특별소득공제·월세공제 등으로 표준세액공제를 선택할 수 없습니다.')
    selected=standard if mode=='standard' or (mode=='auto' and standard>=special) else special
    return {'special':int(selected), 'specialCandidate':int(special), 'standardCandidate':int(standard),
            'deductionChoice':'standard' if selected==standard else 'special',
            'donationSeparateCredit':int(political_credit+hometown_credit),
            'medicalCredit':int(medical) if salary>0 and v.get('specialEligible') else 0}
