(() => {
  'use strict';
  const { money, percent, escapeHtml, chip } = window.WealthDividendViewFormat;
  const { sourceLabel, safeLink } = window.WealthDividendPresentationModel;
  function sourceConnection(policy) {
    const status = policy?.status || 'legacy_only';
    if (status === 'ok') {
      return { html: chip('공식자료', '연결됨', 'official'), note: 'OpenDART/KIND 공식 근거를 함께 확인합니다.' };
    }
    if (status === 'missing_api_key') {
      return { html: chip('OpenDART', '미연동', 'warning'), note: '현재 금액은 네이버/Yahoo 기반 추정입니다. OpenDART 키를 설정하면 공식 이력과 최근 공시 존재 여부를 함께 확인합니다.' };
    }
    if (status === 'network_disabled') {
      return { html: chip('외부 네트워크', '비활성', 'warning'), note: '외부 네트워크가 비활성이라 공식자료를 조회하지 못했습니다. 기존 추정은 유지합니다.' };
    }
    if (status === 'opendart_unavailable' || status === 'official_enrichment_failed') {
      return { html: chip('공식자료', '조회 실패', 'warning'), note: '공식자료 조회에 실패해 기존 추정을 유지했습니다.' };
    }
    return { html: chip('예측 source', '기존 추정', 'neutral'), note: '현재 확인 가능한 기존 추정 데이터를 표시합니다.' };
  }

  function ensureBanner() {
    const section = document.getElementById('dividendPanel')
      || document.getElementById('dividendSection')
      || document.querySelector('[data-dividend-section]')
      || document.getElementById('dividendModeTabs')?.closest('section')
      || document.getElementById('dividendModeTabs')?.parentElement;
    if (!section) return null;
    let banner = document.getElementById('dividendSourceStatus');
    if (banner) return banner;
    banner = document.createElement('div');
    banner.id = 'dividendSourceStatus';
    banner.style.cssText = [
      'margin:10px 0 12px',
      'padding:11px 12px',
      'border:1px solid rgba(148,163,184,.22)',
      'border-radius:10px',
      'background:rgba(15,23,42,.36)',
      'font-size:calc(11.5px * var(--wealth-font-scale,1))',
      'line-height:1.55',
    ].join(';');
    const modeTabs = document.getElementById('dividendModeTabs');
    if (modeTabs?.parentElement) modeTabs.parentElement.insertAdjacentElement('afterend', banner);
    else section.prepend(banner);
    return banner;
  }

  function renderSourceStatus(data) {
    const banner = ensureBanner();
    if (!banner) return;
    const policy = data?.forecast_source_policy || {};
    const intelligence = data?.dividend_intelligence || {};
    const trust = intelligence?.trust || {};
    const counts = policy.source_counts || policy.numeric_source_counts || {};
    const recentDecisionCount = Number(policy.recent_decision_disclosure_count || 0);
    const confirmedAmountCount = Number(policy.confirmed_amount_count || 0);
    const confirmedOverrideCount = Number(policy.confirmed_numeric_override_count || trust.official_confirmed_applied_count || 0);
    const kindEtfConfirmedEventCount = Number(policy.kind_etf_confirmed_event_count || 0);
    const kindEtfOverrideCount = Number(policy.kind_etf_numeric_override_count || 0);
    const officialCount = Number(trust.official_evidence_count || 0);
    const estimatedCount = Number(trust.estimated_or_heuristic_count || 0);
    const dartUrl = safeLink(policy.opendart_guide_url);
    const kindUrl = safeLink(policy.kind_etf_reference_url || policy.kind_reference_url);
    const connection = sourceConnection(policy);

    const sourceBreakdown = Object.entries(counts)
      .filter(([, count]) => Number(count) > 0)
      .map(([source, count]) => `${sourceLabel(source)} ${Number(count)}종목`);
    if (recentDecisionCount) sourceBreakdown.push(`최근 배당결정 공시 ${recentDecisionCount}건`);
    if (confirmedAmountCount) sourceBreakdown.push(`구조 검증 확정금액 ${confirmedAmountCount}종목`);
    if (kindEtfConfirmedEventCount) sourceBreakdown.push(`KIND ETF 확정 이벤트 ${kindEtfConfirmedEventCount}건`);
    if (kindEtfOverrideCount) sourceBreakdown.push(`KIND 공식금액 반영 ${kindEtfOverrideCount}건`);

    const links = [
      dartUrl ? `<a href="${escapeHtml(dartUrl)}" target="_blank" rel="noopener noreferrer" style="color:#7dd3fc;">OpenDART 공식자료 ↗</a>` : '',
      kindUrl ? `<a href="${escapeHtml(kindUrl)}" target="_blank" rel="noopener noreferrer" style="color:#7dd3fc;">KIND ETF/배당정보 ↗</a>` : '',
    ].filter(Boolean).join('<span style="color:#475569;">·</span>');

    banner.innerHTML = `
      <div style="display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;">
        <div style="display:flex;gap:7px;align-items:center;flex-wrap:wrap;">
          <strong style="font-size:calc(12px * var(--wealth-font-scale,1));">배당 예상 근거</strong>
          ${connection.html}
          ${chip('공식 근거', `${officialCount}종목`, 'official')}
          ${chip('확정금액 반영', `${confirmedOverrideCount}종목`, confirmedOverrideCount ? 'confirmed' : 'neutral')}
          ${chip('이력·시장 추정', `${estimatedCount}종목`, 'estimate')}
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">${links}</div>
      </div>
      <details style="margin-top:8px;">
        <summary style="cursor:pointer;color:#94a3b8;font-size:calc(11px * var(--wealth-font-scale,1));">출처별 상세와 확정금액 반영 원칙</summary>
        <div style="margin-top:6px;color:#94a3b8;">
          ${escapeHtml(connection.note)}<br>
          ${sourceBreakdown.length ? escapeHtml(sourceBreakdown.join(' · ')) : '현재 보유종목의 배당 자료가 없습니다.'}
          <br>공식 공시 존재와 forecast 확정금액 반영은 별개입니다. 지급예정일과 금액을 구조적으로 검증하고 기존 예상월과 안전하게 일치할 때만 확정 공시값을 반영하며, 지급일은 임의 생성하지 않습니다.
        </div>
      </details>
    `;
  }


  window.WealthDividendSourceView = Object.freeze({ renderSourceStatus });
})();
