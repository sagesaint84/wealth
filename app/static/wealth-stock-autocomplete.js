/* Shared stock autocomplete. Form callbacks retain their feature-specific calculations. */
(() => {
  'use strict';
  function create({ api, html, document, getDashboard, getActualDividendData, getPnlData }) {
const {getAllKnownStockList, populateStockDatalists, rememberStock} =
  window.WealthStockAutocompleteCatalog.create({document, getDashboard, getActualDividendData, getPnlData});

function attachStockAutoFill(formId, updateFieldsFn) {
  const form = document.getElementById(formId);
  if (!form) return;
  const codeInput = form.querySelector("[name='code']");
  const nameInput = form.querySelector("[name='name']");
  const currSelect = form.querySelector("[name='currency']");
  const pnlDialog = formId === 'pnlRecordForm' ? form.closest('dialog') : null;

  form._stockUpdateFieldsFn = updateFieldsFn;

  // 종목 자동완성 추천 드롭다운 컨테이너 생성/확보
  if (nameInput) {
    if (!nameInput.parentElement.style.position) {
      nameInput.parentElement.style.position = "relative";
    }
    let dropdownEl = nameInput.parentElement.querySelector(".stock-suggestions-dropdown");
    if (!dropdownEl) {
      dropdownEl = document.createElement("div");
      dropdownEl.className = "stock-suggestions-dropdown";
      dropdownEl.style.display = "none";
      nameInput.parentElement.appendChild(dropdownEl);
    }
  }

  if (form._stockInvalidateSearch) {
    form._stockInvalidateSearch();
    return;
  }

  const {lookupStock, isMixedDomesticCode} = window.WealthStockIdentity;
  const {invalidateSearch, searchSnapshot, isCurrentSearch, scheduleSearch} =
    window.WealthStockSearchLifecycle.create({form, codeInput, nameInput, currSelect, pnlDialog});

  function highlightAutofill(inputEl) {
    if (!inputEl) return;
    inputEl.classList.remove("input-autofill-flash");
    void inputEl.offsetWidth; // reflow 강제
    inputEl.classList.add("input-autofill-flash");
    setTimeout(() => {
      inputEl.classList.remove("input-autofill-flash");
    }, 1300);
  }



  function onCodeChanged() {
    invalidateSearch();
    const raw = (codeInput?.value || "").trim().toUpperCase();
    if (!raw) return;

    // 이자 코드 즉시 매칭
    const INTEREST_CODES = {
      "INTEREST_KRW": { name: "원화이자", currency: "KRW" },
      "INTEREST_USD": { name: "달러이자", currency: "USD" },
      "INTEREST_RP": { name: "RP이자", currency: "KRW" },
      "INTEREST_CASH": { name: "예탁금이자", currency: "KRW" },
    };
    if (INTEREST_CODES[raw]) {
      const match = INTEREST_CODES[raw];
      if (nameInput && (!nameInput.value || nameInput.value.includes("이자"))) nameInput.value = match.name;
      if (currSelect) currSelect.value = match.currency;
      if (typeof form._stockUpdateFieldsFn === 'function') form._stockUpdateFieldsFn();
      return;
    }

    const mixedCode = isMixedDomesticCode(raw);
    const all = getAllKnownStockList();
    // PnL historically also accepted a holding name in the code field.
    const holdingMatch = pnlDialog && (getDashboard()?.holdings || []).find(h =>
      h.code && (String(h.code).toUpperCase() === raw || h.name === raw));
    const found = holdingMatch ? {...holdingMatch, currency: holdingMatch.currency || 'KRW'} :
      all.find(s => s.code.toUpperCase() === raw || s.code.toUpperCase().replace(/\s+/g, '') === raw.replace(/\s+/g, ''));
    if (found) {
      if (mixedCode) codeInput.value = raw;
      if (nameInput) {
        nameInput.value = found.name;
        highlightAutofill(nameInput);
      }
      if (currSelect && found.currency) currSelect.value = found.currency;
      if (typeof form._stockUpdateFieldsFn === 'function') form._stockUpdateFieldsFn();
    } else if (raw.length >= 2) {
      // 온라인 검색으로 코드 -> 종목명 탐색
      const request = searchSnapshot();
      lookupStock(api, raw).then(res => {
        if (!isCurrentSearch(request)) return;
        if (mixedCode && String(res?.code || '').toUpperCase() !== raw) return;
        if (res && res.found && res.name) {
          if (mixedCode) codeInput.value = raw;
          if (nameInput) {
            nameInput.value = res.name;
            highlightAutofill(nameInput);
          }
          if (currSelect && res.currency) currSelect.value = res.currency;
          rememberStock(raw, { code: res.code || raw, name: res.name, currency: res.currency || 'KRW' });
          populateStockDatalists();
          if (typeof form._stockUpdateFieldsFn === 'function') form._stockUpdateFieldsFn();
        }
      }).catch(() => {});
    }
  }

  const {hideSuggestions, renderSuggestions, onNameKeydown} =
    window.WealthStockSuggestionView.create({document, html, nameInput, selectSuggestion});

  function selectSuggestion(item) {
    if (!item) return;
    invalidateSearch();
    if (nameInput) nameInput.value = item.name;
    if (codeInput) {
      codeInput.value = item.code;
      highlightAutofill(codeInput);
    }
    if (currSelect && item.currency) {
      currSelect.value = item.currency;
    }
    hideSuggestions();

    rememberStock(item.code.toUpperCase(), { ...item });
    populateStockDatalists();

    if (typeof form._stockUpdateFieldsFn === 'function') form._stockUpdateFieldsFn();
  }

  function onNameChanged(e) {
    invalidateSearch();
    const raw = (nameInput?.value || "").trim();
    if (!raw) {
      hideSuggestions();
      return;
    }

    const cleanRaw = raw.toLowerCase().replace(/\s+/g, '');
    const isIpo = (form.querySelector("[name='asset_type']")?.value === "ipo") || (form.querySelector("[name='is_ipo']")?.value === "true");

    // [중요] 이자 관련 키워드 우선 매칭 (화이자 주식 오매칭 완벽 방어)
    const INTEREST_KEYWORDS = {
      "원화이자": { code: "INTEREST_KRW", name: "원화이자", currency: "KRW" },
      "원화예탁금이용료": { code: "INTEREST_KRW", name: "원화이자", currency: "KRW" },
      "달러이자": { code: "INTEREST_USD", name: "달러이자", currency: "USD" },
      "외화이자": { code: "INTEREST_USD", name: "달러이자", currency: "USD" },
      "usd이자": { code: "INTEREST_USD", name: "달러이자", currency: "USD" },
      "rp이자": { code: "INTEREST_RP", name: "RP이자", currency: "KRW" },
      "예탁금이자": { code: "INTEREST_CASH", name: "예탁금이자", currency: "KRW" },
      "예탁금이용료": { code: "INTEREST_CASH", name: "예탁금이자", currency: "KRW" },
      "이자": { code: "INTEREST_KRW", name: "원화이자", currency: "KRW" },
    };

    if (INTEREST_KEYWORDS[cleanRaw]) {
      const match = INTEREST_KEYWORDS[cleanRaw];
      if (codeInput) codeInput.value = match.code;
      if (currSelect) currSelect.value = match.currency;
      hideSuggestions();
      if (typeof form._stockUpdateFieldsFn === 'function') form._stockUpdateFieldsFn();
      return;
    }

    const {localMatches, exactMatch} = window.WealthStockSearchModel.localCandidates(getAllKnownStockList(), raw);

    if (exactMatch) {
      if (codeInput) {
        codeInput.value = exactMatch.code;
        highlightAutofill(codeInput);
      }
      if (currSelect && exactMatch.currency) currSelect.value = exactMatch.currency;
      if (typeof form._stockUpdateFieldsFn === 'function') form._stockUpdateFieldsFn();
    }

    if (localMatches.length > 0 && nameInput === document.activeElement) {
      renderSuggestions(localMatches, isIpo);
    }

    // 2. 온라인 백엔드 검색 디바운스 (180ms) - 리센스메디컬 등 미색인 공모주 즉각 반영
    const delay = (e && (e.type === 'change' || e.type === 'blur')) ? 0 : 180;
    const request = searchSnapshot();
    scheduleSearch(async () => {
      if (!isCurrentSearch(request)) return;
      try {
        const res = await lookupStock(api, raw);
        if (!isCurrentSearch(request) || !res) return;

        const candidates = window.WealthStockSearchModel.mergeCandidates(res.suggestions, localMatches);

        if (nameInput === document.activeElement && candidates.length > 0) {
          renderSuggestions(candidates.slice(0, 8), isIpo);
        }

        // 검색 성공 시 코드 입력칸 업데이트 (기존 코드와 무관하게 종목명에 맞추어 갱신)
        if (confirmedSearchResult(res, raw) &&
            (!isMixedDomesticCode(raw) || res.code.toUpperCase() === raw.toUpperCase())) {
          if (codeInput) {
            codeInput.value = res.code;
            highlightAutofill(codeInput);
          }
          if (currSelect && res.currency) {
            currSelect.value = res.currency;
          }
          rememberStock(res.code.toUpperCase(), {
            code: res.code,
            name: res.name || raw,
            currency: res.currency || 'KRW',
          });
          populateStockDatalists();
          if (typeof form._stockUpdateFieldsFn === 'function') form._stockUpdateFieldsFn();
        }
      } catch (err) {}
    }, delay);
  }

  if (!codeInput._boundAuto) {
    codeInput._boundAuto = true;
    codeInput.addEventListener("input", onCodeChanged);
    codeInput.addEventListener("change", onCodeChanged);
  }
  if (!nameInput._boundAuto) {
    nameInput._boundAuto = true;
    nameInput.addEventListener("input", onNameChanged);
    nameInput.addEventListener("change", onNameChanged);
    nameInput.addEventListener("keydown", onNameKeydown);
    nameInput.addEventListener("blur", () => {
      setTimeout(hideSuggestions, 250);
    });
  }
}

    return Object.freeze({ populateStockDatalists, attachStockAutoFill });
  }
  // Keep the public entry points used by holding and income forms.
  function confirmedSearchResult(result, query) {
    return window.WealthStockIdentity.confirmedSearchResult(result, query);
  }
  function lookupConfirmed(api, query) {
    return window.WealthStockIdentity.lookupConfirmed(api, query);
  }

  window.WealthStockAutocomplete = Object.freeze({ create, confirmedSearchResult, lookupConfirmed });
})();
