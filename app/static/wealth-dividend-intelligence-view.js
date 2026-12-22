(() => {
  'use strict';
  const { money, percent, escapeHtml, chip } = window.WealthDividendViewFormat;
  const { renderSourceStatus } = window.WealthDividendSourceView;
  const { highDividendSummaryHtml, accuracyHtml, renderInstrumentRows } = window.WealthDividendEvidenceView;
  const { summaryHtml } = window.WealthDividendAfterTaxSummaryView;
  const { cashflowDecisionHtml } = window.WealthDividendCashflowView;
  const { loadAlertSetting, bindCashflowGoal } = window.WealthDividendPreferences;
  function estimatedModeActive() {
    const active = document.querySelector('#dividendModeTabs .heatmap-tab.active');
    return !active || active?.dataset?.divMode === 'estimated';
  }

  function ensureAfterTaxPanel() {
    const dividendPanel = document.getElementById('dividendPanel')
      || document.getElementById('dividendModeTabs')?.closest('section');
    const cards = document.getElementById('dividendSummaryCards')
      || dividendPanel?.querySelector('.dividend-summary-cards')
      || document.querySelector('[data-dividend-summary-cards]');
    if (!cards) return null;
    let panel = document.getElementById('portfolioAfterTaxDividendPanel');
    if (panel) return panel;
    panel = document.createElement('section');
    panel.id = 'portfolioAfterTaxDividendPanel';
    panel.setAttribute('aria-label', '포트폴리오 배당 현금흐름 및 Dividend Intelligence');
    panel.style.cssText = [
      'margin:14px 0',
      'padding:14px',
      'border:1px solid rgba(99,102,241,.28)',
      'border-radius:12px',
      'background:linear-gradient(180deg,rgba(15,23,42,.52),rgba(15,23,42,.34))',
      'font-size:12px',
    ].join(';');
    cards.insertAdjacentElement('afterend', panel);
    return panel;
  }

  function renderAfterTaxPanel(data) {
    const panel = ensureAfterTaxPanel();
    if (!panel) return;
    panel.hidden = !estimatedModeActive();
    if (panel.hidden) return;

    const view = data?.portfolio_after_tax;
    const intelligence = data?.dividend_intelligence || {};
    if (!view || view.calculation_status === 'unavailable') {
      panel.innerHTML = `<div style="font-weight:750;font-size:14px;">Dividend Intelligence</div><div style="margin-top:5px;font-size:12px;color:#94a3b8;">배당 forecast 또는 알려진 세금 기준을 확인할 수 없어 계산하지 않았습니다.</div>`;
      return;
    }

    const complete = view.calculation_status === 'complete';
    const coverage = Number(view.after_tax_dividend_coverage_pct || 0);
    const afterCash = complete ? view.after_known_tax_cash_krw : view.calculable_after_known_tax_cash_krw;
    const gross = Number(view.gross_annual_dividend_krw || 0);
    const knownTax = Math.max(gross - Number(afterCash || 0), 0);
    const marketAfterYield = complete ? view.after_known_tax_yield_on_market_value_pct : null;
    const costAfterYield = complete ? view.after_known_tax_yield_on_cost_pct : null;
    const attributionNote = view.forecast_attribution_complete ? '' : ` · 미귀속 예상 ${money(view.unattributed_annual_dividend_krw)}`;
    const trust = intelligence?.trust || {};
    const high = intelligence?.high_dividend || {};
    const intelligenceRows = Array.isArray(intelligence?.instruments) && intelligence.instruments.length
      ? intelligence.instruments
      : (Array.isArray(view.instruments) ? view.instruments : []);

    const instrumentRows = renderInstrumentRows(intelligenceRows);

    panel.innerHTML = `
      ${summaryHtml({ complete, afterCash, gross, knownTax, marketAfterYield, costAfterYield, coverage, trust })}

      ${cashflowDecisionHtml(data, intelligenceRows, view, trust)}

      <div style="margin-top:9px;padding:11px;border:1px solid rgba(56,189,248,.16);border-radius:10px;background:rgba(14,116,144,.05);">${highDividendSummaryHtml(high)}</div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:8px;margin-top:9px;">
        <div style="padding:10px;border-radius:9px;background:rgba(30,41,59,.30);font-size:11.5px;line-height:1.5;">${accuracyHtml(intelligence?.accuracy)}</div>
        <div style="padding:10px;border:1px solid rgba(148,163,184,.15);border-radius:9px;display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;">
          <div><strong style="font-size:11.5px;">배당·금융소득 알림</strong><div style="margin-top:2px;color:#94a3b8;font-size:10.5px;">기본 OFF · 일일 마감 새 공식 이벤트와 개인별 금융소득 상태만 중복 없이 알림</div></div>
          <label style="display:flex;gap:7px;align-items:center;font-size:11px;cursor:pointer;"><input id="dividendIntelligenceAlertsEnabled" type="checkbox"><span id="dividendIntelligenceAlertStatus">설정 확인 중…</span></label>
        </div>
      </div>

      <div style="margin-top:9px;font-size:10.8px;line-height:1.55;color:#64748b;">평가금액은 현재 주식 평가액만 사용하며 현금·예수금은 제외합니다. 평균매입가 기준은 평균매입가×수량이고 외화자산은 현재환율로 환산합니다.${attributionNote}${complete ? '' : `<br><strong style="color:#fbbf24;">커버리지가 100%가 아니므로 포트폴리오 전체 세후 수익률은 표시하지 않습니다.</strong> 계산 제외 예상 배당: ${money(view.unsupported_gross_dividend_krw)}`}</div>

      <details style="margin-top:10px;">
        <summary style="cursor:pointer;font-size:12px;font-weight:700;">종목·계좌별 근거와 공식 자격 보기</summary>
        <div style="overflow-x:auto;margin-top:8px;">
          <table style="width:100%;border-collapse:collapse;font-size:11.2px;min-width:1180px;">
            <thead style="color:#94a3b8;border-bottom:1px solid rgba(148,163,184,.22);"><tr>
              <th style="padding:7px;text-align:left;">종목 / 계좌</th>
              <th style="padding:7px;text-align:left;">배당 예상 근거</th>
              <th style="padding:7px;text-align:left;">고배당기업 공식 자격</th>
              <th style="padding:7px;text-align:right;">세전 예상 / 기여</th>
              <th style="padding:7px;text-align:right;">알려진 세금</th>
              <th style="padding:7px;text-align:right;">예상 수령 / 기여</th>
              <th style="padding:7px;text-align:right;">평가금액 수익률</th>
              <th style="padding:7px;text-align:left;">상태</th>
            </tr></thead>
            <tbody>${instrumentRows || '<tr><td colspan="8" style="padding:10px;color:#94a3b8;">예상 배당 종목이 없습니다.</td></tr>'}</tbody>
          </table>
        </div>
      </details>
    `;
    loadAlertSetting(panel);
    bindCashflowGoal(panel, data, renderAfterTaxPanel);
  }

  function syncAfterTaxVisibility() {
    const panel = document.getElementById('portfolioAfterTaxDividendPanel');
    if (panel) panel.hidden = !estimatedModeActive();
  }

  window.WealthDividendIntelligenceView = Object.freeze({ renderSourceStatus, renderAfterTaxPanel, syncAfterTaxVisibility });
})();
