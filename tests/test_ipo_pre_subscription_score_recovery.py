"""Synthetic filings only: interactive recovery must not borrow reference metrics."""
from contextlib import nullcontext
from copy import deepcopy
from io import BytesIO
from unittest.mock import MagicMock
from zipfile import ZipFile

import pytest

from app.services.ipo import refresh_adapter as adapter
from app.services.ipo.dart_parser import DartSemanticParser
from app.services.ipo.score import calculate_wealth_ipo_score


DOCUMENT = '''<html><body><h2>상장 직후 유통가능 주식</h2>
<table><tr><th>구분</th><th>주식수</th><th>비율</th></tr>
<tr><td>상장 직후 유통가능</td><td>2,333,000</td><td>23.33%</td></tr>
</table></body></html>'''


def company():
    values = {'lockup_commitment_ratio':28, 'institutional_competition_ratio':1000,
              'high_bid_ratio':95, 'pricing_discipline':100,
              'relative_valuation':0.8, 'revenue_cagr':20,
              'operating_margin':15, 'net_debt_to_assets':10}
    row = {'ipo_id':'synthetic-ms', 'company_name':'엠에스바이오', 'corp_code':'12345678',
           'subscription_start':'2026-10-12', 'features':{
               key:{'status':'ok', 'value':value, 'source_date':'20261006'}
               for key,value in values.items()},
           'sources':{'metalogos160':{'attractiveness_score':86,
               'tradable_share_ratio_reference':23.33,
               'demand_participant_count_reference':2269,
               'lockup_participant_count_reference':636}}}
    row['score'] = calculate_wealth_ipo_score(row, [row])
    return row


def dart_client():
    dart = MagicMock()
    dart.is_configured.return_value = True
    dart.get_equity_registration_statements.return_value = {}
    # Deliberately return out-of-window filings too, testing the selector itself.
    dart.get_filing_list.return_value = {'list':[
        {'rcept_no':f'{day}000001', 'rcept_dt':day,
         'report_nm':'[기재정정]증권신고서(지분증권)'}
        for day in ['20261006','20261008','20261010','20261012','20261015']]}
    archive = BytesIO()
    with ZipFile(archive, 'w') as zipped:
        zipped.writestr('document.xml', DOCUMENT)
    dart.download_document_zip.return_value = archive.getvalue()
    return dart




def test_real_parser_extracts_canonical_tradable_ratio_with_filing_provenance():
    feature = DartSemanticParser().parse_document(
        doc_text=DOCUMENT, rcept_no='20261006000001', source_date='20261006')['tradable_share_ratio']
    assert feature['status'] == 'ok'
    assert feature['value'] == 23.33
    assert feature['source_date'] == '20261006'
    assert feature['rcept_no'] == '20261006000001'
