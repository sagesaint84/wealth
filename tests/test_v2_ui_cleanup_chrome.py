"""Synthetic UI-only geometry/meaning checks; reuses the native Chrome harness."""
import json

import pytest

from tests.test_account_reorder_runtime import chrome_preview, wait_for
from tests.test_defaults_interest_chrome import prepare
from tests.test_workflow_ux_chrome import FRAMES, no_overflow


@pytest.mark.parametrize('width', [1280, 390])
@pytest.mark.parametrize('theme', ['purple', 'white', 'oled'])
def test_tax_cards_keep_titles_and_selection_on_one_line(chrome_preview, width, theme):
    call, evaluate = prepare(chrome_preview, width)
    evaluate(f"document.documentElement.dataset.theme={json.dumps(theme)}")
    evaluate(r'''(()=>{
      currentOwner='모두';
      const types=['isa','irp','pension_savings'];
      const accounts=types.map((type,i)=>({id:'v2-'+type,name:i===0?'매우 긴 한글 절세계좌 이름을 가진 중개형 ISA 계좌':type,
        broker:'합성',owner:'모두',account_type:type,cash_krw:1000,cash_usd:0}));
      dashboard.accounts.push(...accounts);
      rawDashboard.holdings=types.map((type,i)=>({id:'v2-h'+i,account_id:'v2-'+type,name:'합성 종목 '+i,
        code:'V2'+i,currency:'KRW',quantity:1,current_price:1100,avg_price:1000,
        market_value_krw:1100,cost_value_krw:1000,profit_krw:100,owner:'모두'}));
      dashboard.holdings=rawDashboard.holdings;
      location.hash='invest';window.dispatchEvent(new Event('hashchange'));
      document.querySelector('[data-invest=tax_accounts]').click();
      renderTaxAccountHoldings('모두');document.querySelector('[data-tax-filter=all]').click();
    })()''')
    wait_for(evaluate, "document.querySelectorAll('.tax-card-head').length>=7")
    for selected in ('all', 'isa', 'irp', 'pension_savings', 'acc_v2-isa'):
        evaluate(f"document.querySelector('[data-tax-filter=' + {json.dumps(selected)} + ']').click()")
        evaluate(FRAMES)
        state = evaluate(r'''[...document.querySelectorAll('.tax-card')].map(card=>{
          const title=card.querySelector('.tax-card-title'),badge=card.querySelector('.tax-card-selected');
          const t=title.getBoundingClientRect(),r=card.getBoundingClientRect();
          return {filter:card.dataset.taxFilter,titleText:title.textContent,
            font:parseFloat(getComputedStyle(title).fontSize),height:t.height,
            titleRight:t.right,cardRight:r.right,scroll:card.scrollWidth,client:card.clientWidth,
            badge:badge&&{text:badge.textContent,whiteSpace:getComputedStyle(badge).whiteSpace,
              left:badge.getBoundingClientRect().left,right:badge.getBoundingClientRect().right}};
        })''')
        assert state
        assert len([row for row in state if row['badge']]) == 1
        for row in state:
            assert row['height'] < row['font'] * 2
            assert row['scroll'] <= row['client'] + 1
            assert row['titleRight'] <= row['cardRight'] + 1
            if row['badge']:
                assert row['filter'] == selected
                assert row['badge']['text'] == '선택'
                assert row['badge']['whiteSpace'] == 'nowrap'
                assert row['titleRight'] <= row['badge']['left'] + 1
                assert row['badge']['right'] <= row['cardRight'] + 1
        no_overflow(evaluate, width)


@pytest.mark.parametrize('width', [1280, 390, 320])
def test_import_default_controls_keep_explicit_save_clear_and_no_overflow(chrome_preview, width):
    call, evaluate = prepare(chrome_preview, width)
    evaluate('window.__baseFetch=window.fetch')
    for workflow, selector, populate, route in (
        ('toss_wts_realized', 'wtsDestinationAccount', 'populateWtsAccounts', 'pnl'),
        ('toss_wts_income', 'wtsIncomeDestinationAccount', 'populateTossWtsIncomeAccounts', 'dividend'),
    ):
        evaluate(f"location.hash={json.dumps(route)};window.dispatchEvent(new Event('hashchange'));{populate}()")
        wait_for(evaluate, f"document.getElementById('{selector}').value==='toss-a'")
        assert evaluate(f"document.querySelector('label[for={selector}]').textContent") == '귀속 Wealth 계좌'
        assert evaluate(f"document.getElementById('{selector}Remember').textContent") == '기본계좌로 지정'
        assert evaluate(f"document.getElementById('{selector}Clear').textContent") == '해제'
        evaluate(r'''window.__originalAutoFetch=window.fetch;window.__clearRequests=[];
          window.fetch=(url,opts)=>{
            if(String(url).includes('/api/toss-wts/auto-import-link')){
              if(opts?.method==='POST') __clearRequests.push(JSON.parse(opts.body));
              return Promise.resolve(new Response(JSON.stringify({cleared:true,enabled:false}),{status:200,headers:{'Content-Type':'application/json'}}));
            }
            return __originalAutoFetch(url,opts);
          };''')
        assert evaluate("!document.getElementById('tossWtsAutoLink')&&!document.getElementById('tossWtsAutoUnlink')")
        evaluate(f"document.getElementById('{selector}Clear').click()")
        wait_for(evaluate, f"!__defaults.imports.{workflow}")
        wait_for(evaluate, "__clearRequests.length>0")
        assert evaluate("__clearRequests.at(-1)") == {"enabled": False, "account_id": "toss-a"}
        assert evaluate(f"document.getElementById('{selector}DefaultNotice').textContent") == '기본계좌 해제됨'
        evaluate(f"document.getElementById('{selector}Remember').click()")
        wait_for(evaluate, "document.getElementById('wealthConfirmDialog')?.open")
        evaluate("document.getElementById('wealthConfirmDialogCancel').click()")
        wait_for(evaluate, f"__defaults.imports.{workflow}==='toss-a'")
        wait_for(evaluate, "!document.getElementById('wealthConfirmDialog').open")
        evaluate(FRAMES)
        notice = evaluate(f"document.getElementById('{selector}DefaultNotice').textContent")
        assert '자동 저장 연결 확인 필요' in notice, ascii(notice)
        evaluate(r'''window.__linkRequests=[];window.__linkFetch=window.fetch;
          window.fetch=(url,opts)=>{
            if(String(url).includes('/api/toss-wts/auto-import-link')){
              if(opts?.method==='POST') __linkRequests.push(JSON.parse(opts.body));
              return Promise.resolve(new Response(JSON.stringify({enabled:true}),{status:200,headers:{'Content-Type':'application/json'}}));
            }
            return __linkFetch(url,opts);
          };''')
        evaluate(f"document.getElementById('{selector}Remember').click()")
        wait_for(evaluate, "document.getElementById('wealthConfirmDialog')?.open")
        evaluate("document.getElementById('wealthConfirmDialogAccept').click()")
        wait_for(evaluate, f"document.getElementById('{selector}DefaultNotice').textContent.includes('자동 저장 연결됨')")
        assert evaluate("__linkRequests.at(-1)") == {
            'enabled': True, 'account_id': 'toss-a', 'confirm_single_account': True}
        evaluate("window.fetch=__baseFetch")
        evaluate(FRAMES)
        geometry = evaluate(f'''(()=>{{
          const select=document.getElementById('{selector}'),control=select.parentElement;
          const head=control.querySelector('.toss-wts-account-head');
          const label=head.querySelector('label'),buttons=[...head.querySelectorAll('button')];
          const r=control.getBoundingClientRect(),h=head.getBoundingClientRect(),s=select.getBoundingClientRect();
          return {{inside:buttons.every(b=>{{const x=b.getBoundingClientRect();return x.left>=r.left-1&&x.right<=r.right+1&&x.top>=h.top-1&&x.bottom<=h.bottom+1;}}),
            buttonsApart:buttons[0].getBoundingClientRect().right<=buttons[1].getBoundingClientRect().left+1,
            singleHeader:buttons.every(b=>{{const x=b.getBoundingClientRect();return Math.abs(x.top+x.height/2-(h.top+h.height/2))<=1;}}),
            noClipping:[head,...buttons].every(e=>e.scrollWidth<=e.clientWidth+1),
            labelInside:label.getBoundingClientRect().right<=buttons[0].getBoundingClientRect().left+1,
            secondRow:s.top>=h.bottom-1,fullWidth:Math.abs(s.width-r.width)<=1,
            selectContained:s.bottom<=r.bottom+1,
            described:select.getAttribute('aria-describedby'),
            status:document.getElementById('{selector}DefaultNotice').getAttribute('role')}};
        }})()''')
        assert geometry['inside'] and geometry['labelInside']
        assert geometry['buttonsApart'] and geometry['singleHeader'] and geometry['noClipping']
        assert geometry['secondRow'] and geometry['fullWidth'] and geometry['selectContained']
        assert geometry['described'] == selector + 'DefaultNotice'
        assert geometry['status'] == 'status'
        evaluate(f"document.getElementById('{selector}').value='';document.getElementById('{selector}Remember').click()")
        assert evaluate(f"document.getElementById('{selector}DefaultNotice').textContent") == '계좌를 먼저 선택해 주세요.'
        assert evaluate(f"__defaults.imports.{workflow}") == 'toss-a'
        evaluate(f"document.getElementById('{selector}').value='toss-a'")
        evaluate(r'''window.__v201Fetch=window.fetch;window.fetch=(url,opts)=>
          String(url).includes('/api/import-destination-defaults')&&opts?.method==='PUT'
          ? Promise.resolve(new Response(JSON.stringify({detail:'합성 저장 실패'}),{status:400,headers:{'Content-Type':'application/json'}}))
          : __v201Fetch(url,opts);''')
        evaluate(f"document.getElementById('{selector}Remember').click()")
        wait_for(evaluate, f"document.getElementById('{selector}DefaultNotice').textContent.includes('합성 저장 실패')")
        assert evaluate(f"document.querySelector('label[for={selector}]').title.includes('합성 저장 실패')")
        assert evaluate(f"__defaults.imports.{workflow}") == 'toss-a'
        evaluate("window.fetch=__v201Fetch")
        evaluate(f"window.__savedImportAccounts=dashboard.accounts;dashboard.accounts=dashboard.accounts.filter(a=>a.id!=='toss-a');document.getElementById('{selector}').value='';{populate}()")
        wait_for(evaluate, f"document.getElementById('{selector}DefaultNotice').textContent.includes('저장된 기본값을 사용할 수 없습니다')")
        assert evaluate(f"document.getElementById('{selector}').value") == ''
        status_geometry = evaluate(f'''(()=>{{
          const select=document.getElementById('{selector}'),control=select.parentElement;
          const label=control.querySelector('label'),status=document.getElementById('{selector}DefaultNotice');
          const before=control.getBoundingClientRect().height;
          label.focus();
          const r=control.getBoundingClientRect(),s=status.getBoundingClientRect();
          return {{live:status.getAttribute('aria-live'),position:getComputedStyle(status).position,
            visible:getComputedStyle(status).clipPath==='none'&&s.height>1,
            inside:s.left>=r.left-1&&s.right<=r.right+1,
            noExtraRow:Math.abs(r.height-before)<=1,
            focus:document.activeElement===label}};
        }})()''')
        assert status_geometry['live'] == 'polite'
        assert status_geometry['position'] == 'absolute'
        assert status_geometry['visible'] and status_geometry['inside']
        assert status_geometry['noExtraRow'] and status_geometry['focus']
        assert evaluate(f"(()=>{{const e=document.getElementById('{selector}').parentElement;return e.scrollWidth<=e.clientWidth+1;}})()")
        no_overflow(evaluate, width)
        evaluate("window.fetch=__originalAutoFetch;dashboard.accounts=__savedImportAccounts")
