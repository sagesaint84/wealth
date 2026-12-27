(() => {
  'use strict';
  function money(value) {
    const number = Number(value);
    return Number.isFinite(number) ? `₩${window.WealthFormat.roundGroupedKoKr(number)}` : '-';
  }

  function percent(value) {
    const number = Number(value);
    return Number.isFinite(number) ? `${number.toFixed(2)}%` : '-';
  }

  function escapeHtml(value) {
    // Preserve the legacy apostrophe entity in generated HTML.
    return window.WealthFormat.escapeHtmlWithPaddedApostrophe(String(value ?? ''));
  }

  function chip(label, value, tone = 'neutral') {
    const tones = {
      official: 'border:rgba(56,189,248,.32);background:rgba(14,116,144,.13);color:#bae6fd;',
      confirmed: 'border:rgba(52,211,153,.32);background:rgba(5,150,105,.11);color:#a7f3d0;',
      estimate: 'border:rgba(167,139,250,.28);background:rgba(109,40,217,.10);color:#ddd6fe;',
      warning: 'border:rgba(251,191,36,.30);background:rgba(180,83,9,.10);color:#fde68a;',
      neutral: 'border:rgba(148,163,184,.24);background:rgba(30,41,59,.38);color:#cbd5e1;',
    };
    return `<span style="display:inline-flex;gap:5px;align-items:center;padding:4px 8px;border:1px solid;border-radius:999px;font-size:calc(11px * var(--wealth-font-scale,1));line-height:var(--wealth-body-leading,1);${tones[tone] || tones.neutral}"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></span>`;
  }


  window.WealthDividendViewFormat = Object.freeze({ money, percent, escapeHtml, chip });
})();
