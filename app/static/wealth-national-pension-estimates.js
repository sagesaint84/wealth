(() => {
  'use strict';
  const cache = new Map(), selection = new Map(), drafts = new Map();
  let generation = 0;
  const years = Array.from({length:10}, (_, i) => 2026 - i);
  const esc = value => window.WealthFormat.escapeHtml(value ?? '');
  const money = value => value == null ? '미확인' : '₩' + window.WealthFormat.roundGroupedKoKr(value);
  const url = owner => '/api/tax-workspace/national-pension-estimates?' + new URLSearchParams({owner});
  function ensure(people, changed, insurances) {
    const token = generation;
    people.forEach(owner => {
      const fingerprint = JSON.stringify(insurances.filter(i => i.insurance_type === 'national_pension' && i.owner === owner));
      if (cache.get(owner)?.fingerprint === fingerprint) return;
      const entry = {loading:true,fingerprint}; cache.set(owner, entry);
      fetch(url(owner), {cache:'no-store'}).then(async response => {
        if (!response.ok) throw Error('국민연금 추정 설정을 불러오지 못했습니다.');
        return response.json();
      }).then(data => { if (generation === token && cache.get(owner) === entry) cache.set(owner,{data,fingerprint}); })
      .catch(error => { if (generation === token && cache.get(owner) === entry) cache.set(owner,{error:error.message,fingerprint}); })
        .finally(() => { if (generation === token) changed(); });
    });
  }
  function results(people) {
    const result = {};
    people.forEach(owner => Object.entries(cache.get(owner)?.data || {}).forEach(([year, value]) => {
      result[owner + ':' + year] = {...value, owner, year};
    }));
    return result;
  }
  function markup(people, key) {
    if (!people.length) return '';
    const selected = selection.get(key) || {owner:people.length === 1 ? people[0] : '', year:2025};
    if (!people.includes(selected.owner)) selected.owner = '';
    selection.set(key, selected);
    const entry = cache.get(selected.owner);
    const result = entry?.data?.[selected.year];
    const draftKey = selected.owner + ':' + selected.year;
    const settings = drafts.get(draftKey) || result?.settings || {};
    const mode = settings.mode || 'verified';
    const option = (value, label, current) => '<option value="' + esc(value) + '"' + (String(value) === String(current) ? ' selected' : '') + '>' + esc(label) + '</option>';
    return '<details class="tax-box" id="nationalEstimatePanel"><summary>국민연금 절세 추정 설정</summary>' +
      '<form id="nationalEstimateForm"><div class="tax-fields"><label>소유자<select name="owner">' +
      option('','선택',selected.owner) + people.map(p=>option(p,p,selected.owner)).join('') +
      '</select></label><label>귀속연도<select name="year">' + years.map(y=>option(y,y,selected.year)).join('') +
      '</select></label></div>' + (!selected.owner ? '<p>소유자를 선택하세요.</p>' :
      entry?.error ? '<p role="status">' + esc(entry.error) + '</p><button type="button" data-np-retry>다시 불러오기</button>' :
      !result ? '<p role="status">설정을 불러오는 중입니다.</p>' :
      '<p>공제 직전 과세표준을 입력하면 해당 연도 누진세율로 추정합니다. 사업소득금액이나 매출액과 다릅니다. 미입력 시 절세액은 미확인입니다.</p>' +
      '<div class="tax-fields"><label>과세 구간으로 대략 선택<select name="bracket">' + option('','직접 입력', '') +
      result.brackets.map(b=>option(b.representative, (b.lower ? money(b.lower) + ' 초과' : '0원부터') +
        (b.upper ? ' ~ ' + money(b.upper) : ' 이상') + ' · ' + b.rate + '%', settings.taxable_before)).join('') +
      '</select></label><label>국민연금 공제 직전 과세표준 (원)<input name="taxable_before" type="number" min="0" step="1" value="' + esc(settings.taxable_before) + '" placeholder="직접 입력"></label>' +
      '<label>공제액 기준<select name="mode">' + option('verified','확인된 공제액 사용',mode) + option('manual','본인 공제 대상액 직접 입력',mode) + option('recorded','납입 이력에서 제외액 차감',mode) + '</select></label>' +
      '<label>직접 입력한 공제 대상액 (원)<input name="eligible" type="number" min="0" step="1" value="' + esc(settings.eligible) + '"></label>' +
      [['employer','사업장 부담분'],['late','연체금'],['refund','반납금'],['other','기타 제외액']].map(([k,label]) =>
        '<label>' + label + ' (원)<input name="exclude_' + k + '" type="number" min="0" step="1" value="' +
        esc(settings.excluded_parts ? settings.excluded_parts[k] : (k === 'other' ? settings.excluded : '')) + '"></label>').join('') + '</div>' +
      '<p>구간 선택은 대표 금액을 입력합니다. 납입 이력 차감 방식에서 입력하지 않은 제외 항목은 0원으로 합산합니다. 추납은 납부 연도와 공제 요건을 확인하세요. 여러 이력이 있으면 중복을 확인하고 직접 입력하세요.</p>' +
      '<button type="submit" class="button secondary">추정 설정 저장</button> <button type="button" data-np-reload>다시 불러오기</button>' +
      '<p role="status" id="nationalEstimateStatus">' + (result.status === 'confirmed' ? '신고 확인액 ' + money(result.total) :
        result.status === 'estimated' ? '추정 국세 ' + money(result.national) + ' · 지방소득세 단순 추정 ' + money(result.local) :
        '절세액 미확인 · 과세표준과 공제 대상액을 확인하세요.') + '</p>') + '</form></details>';
  }
  function bind(panel, key, changed) {
    const form = panel.querySelector('#nationalEstimateForm');
    if (!form) return;
    const details = form.closest('details');
    const previous = selection.get(key);
    const reopen = () => { if (details.open) selection.get(key).open = true; };
    if (previous?.open) details.open = true;
    details.addEventListener('toggle', () => { if (selection.get(key) === previous) previous.open = details.open; });
    const remember = () => {
      const values = Object.fromEntries(new FormData(form));
      if (previous?.owner) drafts.set(previous.owner + ':' + previous.year, values);
    };
    form.addEventListener('input', remember);
    if (form.elements.bracket) {
      form.elements.bracket.onchange = () => {
        if (form.elements.bracket.value !== '') form.elements.taxable_before.value = form.elements.bracket.value;
        remember();
      };
      form.elements.taxable_before.oninput = () => { form.elements.bracket.value = ''; };
    }
    form.elements.owner.onchange = () => {
      reopen(); selection.set(key,{owner:form.elements.owner.value,year:Number(form.elements.year.value),open:details.open}); changed();
    };
    form.elements.year.onchange = () => {
      reopen(); selection.set(key,{owner:form.elements.owner.value,year:Number(form.elements.year.value),open:details.open}); changed();
    };
    form.querySelector('[data-np-retry]')?.addEventListener('click', () => { cache.delete(previous.owner); changed(); });
    form.querySelector('[data-np-reload]')?.addEventListener('click', () => {
      if (!confirm('이 연도의 미저장 입력을 버리고 저장값을 다시 불러올까요?')) return;
      drafts.delete(previous.owner + ':' + previous.year); cache.delete(previous.owner); changed();
    });
    form.onsubmit = async event => {
      event.preventDefault();
      const owner = previous.owner, year = previous.year;
      const result = cache.get(owner)?.data?.[year];
      if (!result) return;
      const values = Object.fromEntries(new FormData(form));
      const amount = value => value === '' || value == null ? null : Number(value);
      const parts = Object.fromEntries(['employer','late','refund','other'].map(k => [k,amount(values['exclude_' + k])]));
      const amounts = Object.values(parts).filter(v => v !== null);
      const settings = {mode:values.mode,taxable_before:amount(values.taxable_before),
        eligible:amount(values.eligible),excluded:amounts.length ? amounts.reduce((a,b)=>a+b,0) : null,excluded_parts:parts};
      const status = form.querySelector('#nationalEstimateStatus');
      const button = form.querySelector('[type=submit]'); button.disabled = true;
      const token = generation;
      try {
        const response = await fetch(url(owner) + '&year=' + year, {method:'PUT',
          headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:result.settings?.revision || 0,settings})});
        const data = await response.json();
        if (!response.ok) throw Error(data.detail || '저장하지 못했습니다.');
        if (generation !== token) return;
        drafts.delete(owner + ':' + year);
        cache.get(owner).data[year] = data;
        previous.open = true; changed();
      } catch (error) { status.textContent = error.message; }
      finally { button.disabled = false; }
    };
  }
  function clear() { generation++; cache.clear(); selection.clear(); drafts.clear(); }
  window.addEventListener('wealth:auth-session', clear);
  window.WealthNationalPensionEstimates = Object.freeze({ensure, results, markup, bind, clear});
})();
