(() => {
  'use strict';

  const ATTRIBUTE = 'data-korean-currency';
  const USD_ATTRIBUTE = 'data-auto-usd-preview';
  const KRW_HINT = 'korean-currency-hint';
  const USD_HINT = 'usd-currency-hint';
  const PREVIEW_LAYOUT = 'margin-top:4px;display:flex;align-items:center;gap:6px;line-height:1.35;flex-wrap:wrap;transition:all 0.15s ease;';
  const CONTEXTUAL_KRW_IDS = new Set([
    'divFormAmount',
    'pnlFormAmount',
    'fiWhatIfExtraDividend',
    'fiWhatIfExtraInterest',
    'fiWhatIfDistribution',
    'fiWhatIfRealizedGain',
    'fiWhatIfEtfTaxGain',
    'fiWhatIfCorporateBase',
    'fiWhatIfCorporateExpense',
    'fiWhatIfOwnerDistribution',
  ]);
  const EXCLUDED_ID_OR_NAME = /(?:fx[_-]?rate|interest[_-]?rate|rate|percent|pct|ownership|quantity|year|month|duration|day|ratio)$/i;
  const KRW_LABEL = /(?:\bKRW\b|원화|₩|\(원\)|원\))/i;
  let usdKrwRate = null;

  function parseAmount(value) {
    if (value === null || value === undefined || value === '') return null;
    const parsed = Number(String(value).replace(/,/g, '').trim());
    return Number.isFinite(parsed) ? parsed : null;
  }

  function formatKrwDigits(value) {
    const parsed = parseAmount(value);
    if (parsed === null) return '';
    const rounded = Math.round(parsed);
    return `${rounded.toLocaleString('ko-KR')}원`;
  }

  function formatUsdDigits(value) {
    const parsed = parseAmount(value);
    if (parsed === null) return '';
    return `$${parsed.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
  }

  function formatChunk(value) {
    const n = Math.trunc(value);
    if (!n) return '';
    const parts = [];
    const thousands = Math.floor(n / 1000);
    const hundreds = Math.floor((n % 1000) / 100);
    const remainder = n % 100;
    if (thousands) parts.push(`${thousands}천`);
    if (hundreds) parts.push(`${hundreds}백`);
    if (remainder) parts.push(String(remainder));
    return parts.join(' ');
  }

  function formatKoreanChunks(integer, format) {
    const units = ['', '만', '억', '조', '경'];
    const chunks = [];
    let amount = integer;
    for (const unit of units) {
      if (!(amount > 0)) break;
      const chunk = amount % 10000;
      if (chunk) chunks.unshift(format(chunk) + unit);
      amount = Math.floor(amount / 10000);
    }
    return chunks.join(' ');
  }

  function formatKoreanAmount(value) {
    const parsed = parseAmount(value);
    if (parsed === null || parsed === 0) return '';
    const negative = parsed < 0;
    const integer = Math.abs(Math.round(parsed));
    if (!integer) return '';

    const joined = formatKoreanChunks(integer, formatChunk);
    const rendered = integer % 10000 ? `${joined}원` : `${joined} 원`;
    return negative ? `-${rendered} (마이너스)` : rendered;
  }

  function labelText(input) {
    return input?.closest?.('label')?.textContent || [...(input?.labels || [])].map(label => label.textContent).join(' ');
  }

  function contextualCurrency(input) {
    if (!input?.form) return null;
    if (input.id === 'divFormAmount') {
      return input.form.querySelector('#divFormCurrency')?.value || 'KRW';
    }
    if (input.id === 'pnlFormAmount') {
      return input.form.querySelector('#pnlFormCurrency')?.value || 'KRW';
    }
    const selector = input.form.querySelector('select[name="currency"]');
    return selector?.value || null;
  }

  function isExcluded(input) {
    const key = `${input?.id || ''} ${input?.name || ''}`.trim();
    return Boolean(key && EXCLUDED_ID_OR_NAME.test(key));
  }

  function isKrwMoneyInput(input) {
    if (!input || input.tagName !== 'INPUT') return false;
    if (input.type !== 'number' || input.disabled) return false;
    if (input.hasAttribute('data-money-preview-off')) return false;
    if (isExcluded(input)) return false;

    const contextCurrency = contextualCurrency(input);
    if (CONTEXTUAL_KRW_IDS.has(input.id)) {
      return contextCurrency ? String(contextCurrency).toUpperCase() === 'KRW' : true;
    }
    if (input.hasAttribute(ATTRIBUTE) || /^(?:avg_price|current_price|gross_amount|tax|fee|sell_amount|high_dividend_amount|capital_exempt_amount)$/.test(input.name || '') || input.classList.contains('yu-yearly-deposit')) return !contextCurrency || contextCurrency.toUpperCase() === 'KRW';
    if (/(?:^|_)krw(?:$|_)/i.test(input.name || '') || /Krw$/.test(input.id || '')) return true;
    if (!KRW_LABEL.test(labelText(input))) return false;
    if (contextCurrency && String(contextCurrency).toUpperCase() !== 'KRW') return false;
    return true;
  }

  function isUsdMoneyInput(input) {
    if (!input || input.tagName !== 'INPUT') return false;
    if (input.type !== 'number' || input.disabled) return false;
    if (input.hasAttribute('data-money-preview-off')) return false;
    if (input.hasAttribute(USD_ATTRIBUTE)) return true;
    if (String(input.name || '').toLowerCase() === 'cash_usd') return true;
    return contextualCurrency(input)?.toUpperCase() === 'USD' && (input.hasAttribute(ATTRIBUTE) || CONTEXTUAL_KRW_IDS.has(input.id) || /^(?:avg_price|current_price|gross_amount|tax|fee|sell_amount|high_dividend_amount|capital_exempt_amount)$/.test(input.name || ''));
  }

  // Keep the numeric source (name, validation and events) for existing form consumers.
  // Only this unnamed editor displays grouping; no financial parser reads commas.
  const editors = new WeakMap();
  let editorSequence = 0;
  function groupAmount(value) {
    const raw = String(value ?? '').replace(/,/g, '');
    if (!/^-?\d*(?:\.\d*)?$/.test(raw)) return raw;
    const [whole, fraction] = raw.split('.');
    return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (fraction === undefined ? '' : '.' + fraction);
  }
  function ensureEditor(input) {
    let editor = editors.get(input);
    if (editor) {
      if (!editor.editing) editor.visible.value = groupAmount(input.value);
      if (editor.visible.disabled !== input.disabled) editor.visible.disabled = input.disabled;
      if (editor.visible.readOnly !== input.readOnly) editor.visible.readOnly = input.readOnly;
      return editor;
    }
    const parent = input.parentElement;
    const oldHints = [...parent.children].filter(child => child.classList?.contains(KRW_HINT) || child.classList?.contains(USD_HINT));
    const row = document.createElement('span');
    row.className = 'wealth-money-inline';
    const visible = document.createElement('input');
    visible.type = 'text';
    visible.inputMode = 'decimal';
    visible.className = 'wealth-money-editor';
    visible.id = 'wealthMoneyEditor' + (++editorSequence);
    visible.placeholder = input.placeholder;
    visible.autocomplete = 'off';
    visible.value = groupAmount(input.value);
    visible.readOnly = input.readOnly;
    visible.setAttribute('aria-label', input.getAttribute('aria-label') || labelText(input).trim() || input.name || '금액');
    for (const attribute of ['aria-describedby', 'aria-labelledby']) {
      if (input.hasAttribute(attribute)) visible.setAttribute(attribute, input.getAttribute(attribute));
    }
    parent.insertBefore(row, input);
    row.append(input, visible, ...oldHints);
    input.classList.add('wealth-money-source');
    input.tabIndex = -1;
    editor = {visible, row, editing:false};
    editors.set(input, editor);
    for (const label of input.labels || []) {
      if (!label.htmlFor || label.htmlFor === input.id) label.htmlFor = visible.id;
    }
    const sync = event => {
      event.stopPropagation();
      const typed = visible.value;
      const raw = typed.replace(/,/g, '');
      const valid = /^-?\d*(?:\.\d*)?$/.test(raw);
      const error = !valid ? '숫자로 금액을 입력해주세요.' : ['-', '.', '-.'].includes(raw) ? '금액을 완성해주세요.' : '';
      visible.setCustomValidity(error);
      input.setCustomValidity(error);
      if (!valid) return;
      const position = visible.selectionStart ?? typed.length;
      const logical = typed.slice(0, position).replace(/,/g, '').length;
      const grouped = groupAmount(raw);
      visible.value = grouped;
      let cursor = 0, count = 0;
      while (cursor < grouped.length && count < logical) {
        if (grouped[cursor] !== ',') count++;
        cursor++;
      }
      visible.setSelectionRange(cursor, cursor);
      input.value = raw === '-' || raw === '.' || raw === '-.' ? '' : raw.replace(/\.$/, '');
      editor.editing = true;
      input.dispatchEvent(new Event(event.type, {bubbles:true}));
      editor.editing = false;
    };
    visible.addEventListener('input', sync);
    visible.addEventListener('change', sync);
    visible.addEventListener('focus', () => renderMoneyHints(input));
    input.addEventListener('invalid', event => {
      event.preventDefault();
      visible.setCustomValidity(input.validationMessage);
      visible.reportValidity();
    });
    visible.addEventListener('input', () => {
      if (input.validity.valid) visible.setCustomValidity('');
    });
    return editor;
  }

  function findHint(input, className) {
    const parent = input.parentElement;
    return parent ? [...parent.children].find(child => child.classList?.contains(className)) || null : null;
  }

  function createHint(input, className) {
    const hint = document.createElement('div');
    hint.className = className;
    input.parentElement?.appendChild(hint);
    return hint;
  }

  function ensurePreview(input, className, marker, color) {
    const hint = findHint(input, className) || createHint(input, className);
    hint.dataset[marker] = 'true';
    const editor = editors.get(input);
    if (editor) {
      hint.id ||= editor.visible.id + '-' + marker;
      const ids = new Set((editor.visible.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean));
      ids.add(hint.id);
      editor.visible.setAttribute('aria-describedby', [...ids].join(' '));
    }
    hint.style.cssText = `font-size:11.5px;font-weight:700;color:${color};${PREVIEW_LAYOUT}`;
    return hint;
  }

  function hidePreview(input, className, marker) {
    const hint = findHint(input, className);
    if (hint?.dataset?.[marker] === 'true') hint.style.display = 'none';
  }

  function formatKoreanMoneyFriendly(val) {
    if (val === null || val === undefined || val === '') return '';
    const num = Number(val);
    if (isNaN(num) || num === 0) return '';

    const isNegative = num < 0;
    const rawNum = Math.abs(Math.round(num));
    if (rawNum === 0) return '';

    if (rawNum < 10000) {
      return `${isNegative ? '-' : ''}${rawNum.toLocaleString()}원`;
    }

    let result = formatKoreanChunks(rawNum, chunk => {
      if (chunk >= 1000 && chunk % 1000 === 0) return `${chunk / 1000}천`;
      if (chunk >= 100 && chunk % 100 === 0 && chunk < 1000) return `${chunk / 100}백`;
      return chunk.toLocaleString();
    }) + ' 원';

    // 1,000만 ~ 9,999만 또는 1억 ~ 9.9억일 때 상세 한글 독음 (예: "1,500만 원 (1천 5백만 원)")
    if (rawNum >= 10000000 && rawNum < 100000000) {
      const cheon = Math.floor(rawNum / 10000000);
      const baek = Math.floor((rawNum % 10000000) / 1000000);
      let spoken = `${cheon}천`;
      if (baek > 0) spoken += ` ${baek}백`;
      spoken += '만 원';
      if (!result.includes(spoken)) {
        result += ` (${spoken})`;
      }
    } else if (rawNum >= 100000000 && rawNum < 1000000000) {
      const eok = Math.floor(rawNum / 100000000);
      const cheon = Math.floor((rawNum % 100000000) / 10000000);
      const baek = Math.floor((rawNum % 10000000) / 1000000);
      let spoken = `${eok}억`;
      if (cheon > 0) spoken += ` ${cheon}천`;
      if (baek > 0) spoken += ` ${baek}백`;
      spoken += '만 원';
      if (!result.includes(spoken)) {
        result += ` (${spoken})`;
      }
    }

    return isNegative ? `-${result} (마이너스)` : result;
  }

  function updateKoreanCurrencyHint(input, format) {
    if (!input) return;
    if (isKrwMoneyInput(input)) { renderKrwHint(input); return; }
    // Preserve explicitly opted-out legacy consumers.
    const existing = input.parentElement?.querySelector('.' + KRW_HINT);
    const hintEl = existing || createHint(input, KRW_HINT);
    if (!existing) {
      hintEl.style.cssText = 'font-size:11.5px;font-weight:700;color:#38bdf8;margin-top:3px;display:flex;align-items:center;gap:4px;line-height:1.3;transition:all 0.15s ease;';
    }

    const val = input.value;
    const formatted = (format === undefined ? formatKoreanMoneyFriendly : format)(val);
    if (formatted) {
      const isMinus = Number(val) < 0;
      hintEl.style.display = 'flex';
      hintEl.style.color = isMinus ? '#fb7185' : '#38bdf8';
      hintEl.innerHTML = `<span style="font-size:11px;">💬</span> <span>${formatted}</span>`;
    } else {
      hintEl.style.display = 'none';
      hintEl.innerHTML = '';
    }
  }

  function refreshDialogKoreanHints(dialogEl, update) {
    if (!dialogEl) return;
    const render = update === undefined ? updateKoreanCurrencyHint : update;
    dialogEl.querySelectorAll('[' + ATTRIBUTE + ']').forEach(input => render(input));
  }

  function renderHint(input) {
    renderKrwHint(input);
  }

  function renderKrwHint(input, legacyFallback = false) {
    if (!isKrwMoneyInput(input)) {
      if (legacyFallback && input.hasAttribute(ATTRIBUTE)) {
        updateKoreanCurrencyHint(input, window.formatKoreanMoneyFriendly);
      }
      hidePreview(input, KRW_HINT, 'moneyPreview');
      return;
    }
    ensureEditor(input);
    const parsed = parseAmount(input.value);
    const hint = ensurePreview(input, KRW_HINT, 'moneyPreview', '#38bdf8');
    if (parsed === null || parsed === 0) {
      hint.style.display = 'none';
      hint.replaceChildren();
      return;
    }

    const negative = parsed < 0;
    const friendly = document.createElement('span');
    friendly.className = 'krw-money-preview-friendly';
    friendly.textContent = formatKoreanAmount(parsed);

    hint.style.display = 'flex';
    hint.style.color = negative ? '#fb7185' : '#38bdf8';
    hint.replaceChildren(friendly);
    hint.setAttribute('aria-live', 'polite');
  }

  function renderUsdHint(input) {
    if (!isUsdMoneyInput(input)) {
      hidePreview(input, USD_HINT, 'usdMoneyPreview');
      return;
    }
    ensureEditor(input);
    const parsed = parseAmount(input.value);
    const hint = ensurePreview(input, USD_HINT, 'usdMoneyPreview', '#60a5fa');
    if (parsed === null || parsed === 0) {
      hint.style.display = 'none';
      hint.replaceChildren();
      return;
    }

    const krw = document.createElement('span');
    krw.className = 'usd-money-preview-krw';
    krw.textContent = Number.isFinite(usdKrwRate) && usdKrwRate > 0
      ? `약 ₩${window.WealthFormat.roundGroupedKoKr(parsed * usdKrwRate)}`
      : '원화 환산 대기';

    hint.style.display = 'flex';
    hint.style.color = parsed < 0 ? '#fb7185' : '#60a5fa';
    hint.replaceChildren(krw);
    hint.setAttribute('aria-live', 'polite');
  }

  function renderMoneyHints(input) {
    if (input.classList?.contains('wealth-money-editor')) return;
    if (editors.has(input)) ensureEditor(input);
    renderHint(input);
    renderUsdHint(input);
  }

  function scan(root = document) {
    if (root?.tagName === 'INPUT') renderMoneyHints(root);
    root?.querySelectorAll?.('input[type="number"]').forEach(renderMoneyHints);
  }

  function setUsdKrwRate(value) {
    const parsed = Number(value);
    usdKrwRate = Number.isFinite(parsed) && parsed > 0 ? parsed : null;
    if (typeof document !== 'undefined') scan(document);
    return usdKrwRate;
  }

  let inputEventsBound = false;
  function bindInputEvents() {
    if (inputEventsBound || typeof document === 'undefined') return;
    document.addEventListener('input', event => {
      const target = event.target;
      if (target?.tagName !== 'INPUT') return;
      // Refresh sibling calculations after existing source handlers have run.
      if (target.type === 'number') scan(target.form || target);
      else if (!target.classList.contains('wealth-money-editor')) renderKrwHint(target, true);
    });
    inputEventsBound = true;
  }

  const api = {
    parseAmount,
    groupAmount,
    formatKrwDigits,
    formatUsdDigits,
    formatKoreanAmount,
    isKrwMoneyInput,
    isUsdMoneyInput,
    renderHint,
    renderUsdHint,
    setUsdKrwRate,
    scan,
    formatKoreanMoneyFriendly,
    updateKoreanCurrencyHint,
    refreshDialogKoreanHints,
    bindInputEvents,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.WealthMoneyInput = api;
  if (typeof document === 'undefined') return;

  bindInputEvents();
  document.addEventListener('reset', event => {
    setTimeout(() => scan(event.target), 0);
  });
  document.addEventListener('change', event => {
    const target = event.target;
    if (target?.tagName === 'SELECT' && (target.name === 'currency' || target.id === 'divFormCurrency' || target.id === 'pnlFormCurrency')) {
      scan(target.form);
    }
  });
  document.addEventListener('focusin', event => {
    if (event.target?.tagName === 'INPUT') renderMoneyHints(event.target);
  });
  window.addEventListener('wealth:portfolio', event => {
    setUsdKrwRate(event?.detail?.fxRates?.USD);
  });

  const start = () => {
    scan(document);
    const observer = new MutationObserver(records => {
      records.forEach(record => {
        if (record.type === 'childList') {
          record.addedNodes.forEach(node => {
            if (node?.nodeType === 1) scan(node);
          });
        } else if (record.type === 'attributes' && ['open', 'disabled', 'readonly'].includes(record.attributeName)) {
          scan(record.target);
        }
      });
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['open', 'disabled', 'readonly'],
    });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();

(() => {
  if (typeof document === 'undefined') return;
  const load = () => {
    if (document.querySelector('script[data-accountinfo-import]')) return;
    const script = document.createElement('script');
    script.src = '/static/wealth-accountinfo-import.js?v=2.1.25-owner-year-select1';
    script.defer = true;
    script.dataset.accountinfoImport = 'true';
    document.head.appendChild(script);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', load, { once: true });
  else load();
})();

(() => {
  if (typeof document === 'undefined') return;
  const load = () => {
    if (document.querySelector('script[data-accountinfo-owner-options]')) return;
    const script = document.createElement('script');
    script.src = '/static/wealth-accountinfo-owner-options.js?v=2.2.2-dataflow2';
    script.defer = true;
    script.dataset.accountinfoOwnerOptions = 'true';
    document.head.appendChild(script);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', load, { once: true });
  else load();
})();
