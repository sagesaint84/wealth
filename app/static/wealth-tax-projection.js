(() => {
  'use strict';
  const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const won = n => Math.round(n).toLocaleString('ko-KR') + '원';
  const axisWon = value => {
    if (value === 0) return '0원';
    for (const [unit, label] of [[1e12, '조'], [1e8, '억'], [1e4, '만']]) {
      if (value >= unit) return Number((value / unit).toFixed(1)).toLocaleString('ko-KR') + label;
    }
    return Math.round(value).toLocaleString('ko-KR') + '원';
  };
  const axisStep = maximum => {
    const rough = maximum / 4;
    const magnitude = Math.pow(10, Math.floor(Math.log10(rough)));
    return [1, 2, 5, 10].find(n => n * magnitude >= rough) * magnitude;
  };
  const drafts = new Map();
  const ownerAges = new Map();
  let lastSelection = null;
  function projectPool(entries, years) {
    const states = entries.map((config, index) => ({
      config, id:String(config.id ?? index), name:config.name || '',
      gross:Math.max(0, config.balance), ordinary:Math.max(0, config.balance),
      ordinaryBasis:Math.max(0, config.balance),
      pensionFreeBasis:Math.min(Math.max(0, config.nonDeductedPrincipal || 0), Math.max(0, config.balance)),
      principal:Math.max(0, config.balance), withdrawn:0, ordinaryWithdrawn:0,
      pensionTaxPaid:0, ordinaryTaxPaid:0, points:[],
      monthlyRate:Math.pow(1 + config.rate / 100, 1 / 12) - 1
    }));
    let depletedAt = null;
    let currentYear = 0;
    let unmetWithdrawal = 0;
    let ordinaryUnmetWithdrawal = 0;
    const ownerYear = new Map();
    const ownerKey = state => String(state.config.owner || '').trim() || 'account:' + state.id;
    const pensionTax = (state, sale) => {
      if (state.config.kind === 'isa') return 0;
      const owner = ownerYear.get(ownerKey(state)) || {taxable:0, tax:0};
      const free = Math.min(sale, state.pensionFreeBasis);
      const taxable = sale - free;
      const nextTaxable = owner.taxable + taxable;
      const age = (state.config.age ?? 60) + currentYear - 1;
      const rate = nextTaxable > 15000000 ? 0.165 : age >= 80 ? 0.033 : age >= 70 ? 0.044 : 0.055;
      return Math.max(0, nextTaxable * rate - owner.tax);
    };
    const ordinaryTax = (state, sale) => {
      const gainShare = state.ordinary > 0 ? Math.max(0, state.ordinary - state.ordinaryBasis) / state.ordinary : 0;
      return sale * gainShare * (state.config.ordinaryRate ?? 22) / 100;
    };
    const take = (state, need, accountType) => {
      const balance = accountType === 'pension' ? state.gross : state.ordinary;
      if (!need || balance <= 0) return 0;
      const taxFor = accountType === 'pension' ? pensionTax : ordinaryTax;
      let low = 0, high = balance;
      if (accountType === 'pension' && state.config.kind !== 'isa') {
        const owner = ownerYear.get(ownerKey(state)) || {taxable:0};
        const limitSale = Math.min(balance, state.pensionFreeBasis + Math.max(0, 15000000 - owner.taxable));
        if (limitSale - taxFor(state, limitSale) >= need) high = limitSale;
        else low = limitSale;
      }
      if (high - taxFor(state, high) < need) low = high;
      for (let i = 0; i < 40; i++) {
        const mid = (low + high) / 2;
        if (mid - taxFor(state, mid) < need) low = mid;
        else high = mid;
      }
      const sale = high;
      const tax = taxFor(state, sale);
      if (accountType === 'pension') {
        const free = Math.min(sale, state.pensionFreeBasis);
        state.pensionFreeBasis -= free;
        if (state.config.kind !== 'isa') {
          const owner = ownerYear.get(ownerKey(state)) || {taxable:0, tax:0};
          owner.taxable += sale - free;
          owner.tax += tax;
          ownerYear.set(ownerKey(state), owner);
        }
        state.principal *= state.gross > 0 ? 1 - sale / state.gross : 0;
        state.gross = Math.max(0, state.gross - sale);
        state.withdrawn += sale;
        state.pensionTaxPaid += tax;
      } else {
        const basisShare = state.ordinary > 0 ? state.ordinaryBasis / state.ordinary : 0;
        state.ordinaryBasis = Math.max(0, state.ordinaryBasis - sale * basisShare);
        state.ordinary = Math.max(0, state.ordinary - sale);
        state.ordinaryWithdrawn += sale;
        state.ordinaryTaxPaid += tax;
      }
      return sale - tax;
    };
    function record(state, year) {
      const c = state.config;
      const gain = state.gross - state.principal;
      const tax = c.kind === 'isa'
        ? Math.max(0, gain - c.exemption) * c.taxRate / 100
        : 0;
      state.points.push({year, gross:state.gross, ordinary:state.ordinary, net:state.gross - tax,
        principal:state.principal, tax, withdrawn:state.withdrawn,
        pensionTaxPaid:state.pensionTaxPaid, ordinaryTaxPaid:state.ordinaryTaxPaid,
        ordinaryWithdrawn:state.ordinaryWithdrawn, pensionFreeBasis:state.pensionFreeBasis});
    }
    states.forEach(state => record(state, 0));
    for (let year = 1; year <= years; year++) {
      currentYear = year;
      ownerYear.clear();
      const pensionModel = window.WealthPensionTaxModel;
      const modelAccounts = states.filter(s => s.config.useTaxModel && s.config.kind !== 'isa').map(s => ({
        id:s.id, owner:ownerKey(s), account_type:s.config.kind, tax_deductible:s.config.deductible,
        annual_deposit:year <= (s.config.contributionEndYear ?? years)
          ? (s.config.contributionMode === 'annual' ? s.config.annual || 0 : (s.config.monthly || 0) * 12) : 0
      }));
      const allocated = pensionModel && modelAccounts.length
        ? pensionModel.calculateOwnerYearPensionTaxBenefits(modelAccounts).current.byAccount : {};
      const rollovers = () => {
        if (year % 3 !== 0) return;
        for (const source of states.filter(s => s.config.kind === 'isa' && s.config.rollover)) {
          const target = states.find(s => s.config.kind === 'pension_savings' && ownerKey(s) === ownerKey(source));
          if (!target) continue;
          const gain = Math.max(0, source.gross - source.principal);
          const amount = Math.max(0, source.gross - Math.max(0, gain - (source.config.exemption || 0)) * (source.config.taxRate || 0) / 100);
          target.gross += amount;
          target.principal += amount;
          const creditBase = Math.min(amount, Math.floor(amount * 0.1), 3000000);
          target.pensionFreeBasis += amount - creditBase;
          target.ordinary += source.ordinary;
          target.ordinaryBasis += source.ordinaryBasis;
          source.ordinary = 0;
          source.ordinaryBasis = 0;
          source.gross = 0;
          source.principal = 0;
        }
      };
      states.forEach(state => {
        const c = state.config;
        const deposit = modelAccounts.find(a => a.id === state.id)?.annual_deposit || 0;
        state.creditShare = c.useTaxModel && deposit > 0
          ? Math.min(1, (allocated[state.id]?.eligibleContribution || 0) / deposit)
          : (c.contributionShare ?? 100) / 100;
        const contributing = year <= (c.contributionEndYear ?? years);
        const upfront = contributing && c.contributionMode === 'annual' ? (c.annual || 0) : 0;
        state.monthlyContribution = contributing && c.contributionMode !== 'annual' ? (c.monthly || 0) : 0;
        state.gross += upfront;
        state.ordinary += upfront;
        state.principal += upfront;
        state.ordinaryBasis += upfront;
        state.pensionFreeBasis += upfront * (1 - state.creditShare);
      });
      for (let month = 1; month <= 12; month++) {
        states.forEach(state => {
          state.gross = state.gross * (1 + state.monthlyRate) + state.monthlyContribution;
          state.ordinary = state.ordinary * (1 + state.monthlyRate) + state.monthlyContribution;
          state.principal += state.monthlyContribution;
          state.ordinaryBasis += state.monthlyContribution;
          state.pensionFreeBasis += state.monthlyContribution * (1 - state.creditShare);
        });
        states.forEach(source => {
          const c = source.config;
          if (c.withdrawalStartYear < 1 || year < c.withdrawalStartYear) return;
          const request = c.withdrawalMode === 'monthly' ? c.withdrawalAmount : month === 12 ? c.withdrawalAmount : 0;
          if (!request) return;
          const order = [source, ...states.filter(state => state !== source)];
          let remaining = Math.max(0, request);
          let ordinaryRemaining = remaining;
          for (const target of order) remaining = Math.max(0, remaining - take(target, remaining, 'pension'));
          for (const target of order) ordinaryRemaining = Math.max(0, ordinaryRemaining - take(target, ordinaryRemaining, 'ordinary'));
          unmetWithdrawal += remaining;
          ordinaryUnmetWithdrawal += ordinaryRemaining;
          if (!depletedAt && states.every(state => state.gross <= 0)) depletedAt = {year, month};
        });
      }
      rollovers();
      states.forEach(state => record(state, year));
    }
    return {accounts:states.map(state => ({id:state.id, name:state.name, points:state.points})),
      depletedAt, unmetWithdrawal, ordinaryUnmetWithdrawal};
  }
  function project(config) {
    return projectPool([config], config.years).accounts[0].points;
  }
  function mount(container, accounts) {
    if (!accounts.length) return;
    const root = document.createElement('section');
    root.className = 'wealth-projection';
    container.append(root);
    const options = accounts.map(a => '<option value="' + esc(a.id) + '">' + esc(a.name) + '</option>').join('');
    const selected = new Set(accounts.map(a => String(a.id)).filter(id => lastSelection?.has(id)));
    if (!selected.size) selected.add(String(accounts[0].id));
    root.innerHTML = '<h3>과세이연 효과 시뮬레이션</h3><p>연금 인출의 연 1,500만 원 기준은 같은 사람의 선택 계좌끼리 합산합니다. 일반계좌는 미국 상장 지수 투자로 가정하고 인출 때 실현이익에 22%를 적용합니다.</p><fieldset class="wealth-projection-selection"><legend>합산할 계좌</legend>' +
      accounts.map(a => '<label><input type="checkbox" data-account-id="' + esc(a.id) + '"' + (selected.has(String(a.id)) ? ' checked' : '') + '>' + esc(a.name) + '</label>').join('') +
      '</fieldset><label>가정 편집 계좌 <select data-field="account">' + options + '</select></label>' +
      '<fieldset class="wealth-projection-selection" data-deposits><legend>계좌별 연 입금 예상액</legend><div data-deposit-fields class="wealth-projection-fields"></div></fieldset>' +
      '<p>연 입금 예상액을 계좌별로 설정하세요. 계좌마다 설정한 인출 요청은 해당 계좌에서 먼저 차감하고 부족하면 선택 목록의 다음 계좌에서 이어서 인출합니다.</p><div data-body></div>';
    const owners = [...new Set(accounts.map(a => a.owner).filter(Boolean))];
    const ageFields = document.createElement('div');
    ageFields.className = 'wealth-projection-fields';
    ageFields.innerHTML = owners.map(owner => '<label>' + esc(owner) + ' 현재 만 나이 (미입력 60세 가정)<input type="number" min="0" max="110" data-owner-age="' + esc(owner) + '" value="' + (ownerAges.get(owner) ?? '') + '" placeholder="나이 입력"></label>').join('');
    root.insertBefore(ageFields, root.querySelector('[data-body]'));
    ageFields.querySelectorAll('[data-owner-age]').forEach(input => input.addEventListener('change', () => {
      if (input.value === '') ownerAges.delete(input.dataset.ownerAge);
      else ownerAges.set(input.dataset.ownerAge, Math.max(0, Math.min(110, Math.round(Number(input.value)))));
      show();
    }));
    const selector = root.querySelector('select');
    const body = root.querySelector('[data-body]');
    let horizon = 15;
    let selectedYear = 15;
    let viewMode = 'combined';
    root.querySelectorAll('[data-account-id]').forEach(box => box.addEventListener('change', () => {
      if (box.checked) selected.add(box.dataset.accountId);
      else selected.delete(box.dataset.accountId);
      if (!selected.size) { selected.add(box.dataset.accountId); box.checked = true; }
      lastSelection = new Set(selected);
      show();
    }));
    function draftFor(a) {
      const key = String(a.id);
      const d = drafts.get(key) || {balance:Math.round(a.balance), monthly:0, annual:a.kind === 'isa' ? 20000000 : a.annualDeposit || 0, contributionMode:'annual', rate:7, years:15,
        taxRate:a.kind === 'isa' ? 9.9 : 5.5, nonDeductedPrincipal:a.nonDeductedPrincipal || 0,
        contributionShare:a.deductible ? 100 : 0, exemption:2000000, ordinaryRate:22,
        contributionEndYear:null, withdrawalStartYear:0, withdrawalAmount:0, withdrawalMode:'annual'};
      if (!d.balanceEdited) {
        d.balance = Math.round(a.balance);
      }
      drafts.set(key, d);
      return d;
    }
    function renderDeposits() {
      const host = root.querySelector('[data-deposit-fields]');
      const visible = accounts;
      host.innerHTML = visible.map(a => {
        const d = draftFor(a);
        const amount = d.contributionMode === 'monthly' ? d.monthly * 12 : d.annual;
        return '<label>' + esc(a.name) + ' · 연 입금 예상액 (원)<input type="number" min="0" max="1000000000000" step="1" data-deposit-id="' + esc(a.id) + '" value="' + Math.round(amount) + '"></label>';
      }).join('');
      host.querySelectorAll('[data-deposit-id]').forEach(input => input.addEventListener('change', () => {
        const account = visible.find(a => String(a.id) === input.dataset.depositId);
        const d = draftFor(account);
        const amount = Math.max(0, Math.min(1e12, Number(input.value) || 0));
        if (d.contributionMode === 'monthly') d.monthly = amount / 12;
        else d.annual = amount;
        show();
      }));
    }
    function show() {
      renderDeposits();
      const a = accounts.find(x => String(x.id) === selector.value) || accounts[0];
      const d = draftFor(a);
      const field = (id, label, min, max, step) => '<label>' + label + '<input type="number" data-field="' + id + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + (id === 'years' || id === 'contributionEndYear' && d[id] == null ? horizon : d[id]) + '"></label>';
      body.innerHTML = '<p class="wealth-projection-owner">계좌 소유자: <strong>' + esc(a.owner || '미지정') + '</strong> · 기존 자료의 올해 예상 절세액 ' + won(a.currentTaxSaved || 0) + ' · 소유자가 없으면 해당 계좌만 별도로 계산합니다.</p><div class="wealth-projection-fields">' +
        field('balance','시작 자산 (원)',0,1e15,1) +
        '<label>납입 방식<select data-contribution-mode><option value="annual"' + (d.contributionMode === 'annual' ? ' selected' : '') + '>연초 일시납</option><option value="monthly"' + (d.contributionMode === 'monthly' ? ' selected' : '') + '>매월 말 납입</option></select></label>' +
        (d.contributionMode === 'annual' ? field('annual','연 납입액 (원)',0,1e12,1) : field('monthly','월 납입액 (원)',0,1e12,1)) +
        field('rate','연 기대수익률 (%)',-90,100,0.1) + field('years','공통 투자 기간 (년)',1,40,1) +
        field('contributionEndYear','납입 종료 연도 (0은 납입 없음)',0,40,1) +
        field('withdrawalStartYear','인출 시작 연도 (0은 미사용)',0,40,1) +
        '<label>인출 주기<select data-withdrawal-mode><option value="annual"' + (d.withdrawalMode !== 'monthly' ? ' selected' : '') + '>매년 말</option><option value="monthly"' + (d.withdrawalMode === 'monthly' ? ' selected' : '') + '>매월 말</option></select></label>' +
        field('withdrawalAmount',d.withdrawalMode === 'monthly' ? '매월 세후 실수령 목표 (원)' : '매년 세후 실수령 목표 (원)',0,1e12,1) +
        (a.kind === 'isa' ? field('taxRate','ISA 초과소득 가정 세율 (%)',0,100,0.1) : '') +
        (a.kind === 'isa' ? field('exemption','ISA 비과세 한도 (원)',0,1e15,1) :
          field('nonDeductedPrincipal','현재 세액공제받지 않은 원금 (원)',0,1e15,1)) +
        '</div><div data-plot></div><p class="wealth-projection-note">' +
        (a.kind === 'isa' ? 'ISA는 시작 자산을 원금으로 가정하고 종료 시 순이익에 비과세 한도를 적용합니다.' :
          '연금은 입력한 세액공제받지 않은 원금을 먼저 인출하고, 같은 소유자의 연간 과세대상 인출액을 합산합니다. 70세 미만 5.5%, 70~79세 4.4%, 80세 이상 3.3%를 적용합니다. 1,500만 원 초과 시 연간 과세대상 전액에 16.5% 분리과세를 선택한 것으로 가정합니다.') +
        ' ISA는 3년마다 같은 소유자의 첫 번째 선택 연금저축으로 전액 이전한다고 가정합니다. 이전액의 10%, 최대 300만 원을 추가 공제 대상으로 보고 나머지는 미공제 원금으로 분류합니다. 일반 납입 공제와의 한도 중복, 실제 만기일은 확인이 필요합니다. 납입 종료 연도까지 납입하고 다음 해부터 중단합니다. 인출액은 세후 실수령 목표입니다. 일반계좌는 인출 시 실현이익에 22%를 적용하며 연 250만 원 기본공제와 손익통산은 제외합니다. 종합과세 선택, IRP 퇴직금 별도 세율, 연금 수령 요건과 한도, 실제 매매·분배금 과세, 세액공제 환급과 비용은 반영하지 않습니다. 다른 사람 계좌로 넘어가는 인출은 자금 이동·증여세를 반영하지 않습니다.</p>';
      function draw() {
        selectedYear = Math.min(horizon, Math.max(0, selectedYear));
        const configFor = account => {
          const inputs = draftFor(account);
          return {...inputs, id:account.id, name:account.name, owner:account.owner || '',
            contributionEndYear:inputs.contributionEndYear ?? horizon,
            nonDeductedPrincipal:Math.min(inputs.balance,inputs.nonDeductedPrincipal),
            age:ownerAges.get(account.owner) ?? 60, rollover:true, useTaxModel:true, deductible:account.deductible,
            ordinaryRate:22, years:horizon, kind:account.kind};
        };
        const selectedAccounts = accounts.filter(account => selected.has(String(account.id)));
        const selectedPool = projectPool(selectedAccounts.map(configFor), horizon);
        const selectedProjections = selectedPool.accounts.map((item, index) => ({account:selectedAccounts[index], points:item.points}));
        const projections = viewMode === 'edited'
          ? [selectedProjections.find(item => String(item.account.id) === selector.value) || {account:a, points:project(configFor(a))}]
          : selectedProjections;
        const pts = Array.from({length:horizon+1},(_,year) => projections.reduce((sum,item) => {
          const point = item.points[year];
          return {year,net:sum.net+point.net,ordinary:sum.ordinary+point.ordinary,
            tax:sum.tax+point.tax,withdrawn:sum.withdrawn+point.withdrawn,
            pensionTaxPaid:sum.pensionTaxPaid+point.pensionTaxPaid,
            ordinaryTaxPaid:sum.ordinaryTaxPaid+point.ordinaryTaxPaid};
        },{year,net:0,ordinary:0,tax:0,withdrawn:0,pensionTaxPaid:0,ordinaryTaxPaid:0}));
        const p = pts[selectedYear];
        const max = Math.max(1, ...pts.flatMap(x => [x.net,x.ordinary]));
        const step = axisStep(max);
        const axisMax = Math.ceil(max / step) * step;
        const ticks = Array.from({length:Math.round(axisMax / step) + 1}, (_, i) => i * step);
        const x = year => 58 + year / horizon * 520;
        const y = val => 180 - val / axisMax * 154;
        const line = prop => pts.map(q => x(q.year).toFixed(2)+','+y(q[prop]).toFixed(2)).join(' ');
        const plot = body.querySelector('[data-plot]');
        if (!plot.querySelector('[data-visual]')) {
          plot.innerHTML = '<div class="wealth-projection-view"><span data-view-label></span><button class="button secondary compact" type="button" data-view-toggle></button></div>' +
            '<div data-visual></div><label class="wealth-projection-year">조회 연도 <b data-year-label></b><input type="range" min="0"></label><div data-stats class="wealth-projection-stats"></div><p data-depletion></p><div data-account-results></div>';
          plot.querySelector('[data-view-toggle]').addEventListener('click', () => {
            viewMode = viewMode === 'combined' ? 'edited' : 'combined';
            draw();
          });
          plot.querySelector('input').addEventListener('input', e => {
            selectedYear = Number(e.target.value);
            draw();
          });
        }
        plot.querySelector('[data-view-label]').textContent = viewMode === 'edited'
          ? '그래프·결과: ' + a.name + ' 단독' : '그래프·결과: 선택한 ' + selectedProjections.length + '개 계좌 합산';
        plot.querySelector('[data-view-toggle]').textContent = viewMode === 'edited' ? '합산 보기' : '편집 계좌만 보기';
        plot.querySelector('[data-view-toggle]').setAttribute('aria-pressed', viewMode === 'edited' ? 'true' : 'false');
        plot.querySelector('[data-visual]').innerHTML = '<div class="wealth-projection-legend"><span>● 절세계좌 잔액</span><span>● 일반계좌 잔액</span></div>' +
          '<svg viewBox="0 0 600 210" role="img" tabindex="0" aria-label="연도별 세후 자산 비교. 마우스 이동 또는 좌우 방향키로 조회 연도 선택">' +
          '<path d="M58 26V180H578" fill="none" stroke="currentColor" opacity=".45"/>' +
          '<g class="wealth-projection-axis">' + ticks.map(value => '<line x1="58" y1="' + y(value) + '" x2="578" y2="' + y(value) + '" stroke="currentColor" opacity=".16"/>' +
            '<text x="53" y="' + (y(value) + 3) + '" text-anchor="end">' + esc(axisWon(value)) + '</text>').join('') + '</g>' +
          '<text x="58" y="200">0년</text><text x="578" y="200" text-anchor="end">' + horizon + '년</text>' +
          '<polyline points="' + line('net') + '" fill="none" stroke="#38bdf8" stroke-width="3"/>' +
          '<polyline points="' + line('ordinary') + '" fill="none" stroke="#35c99a" stroke-width="3"/>' +
          '<path d="M' + x(selectedYear) + ' 26V180" stroke="currentColor" stroke-dasharray="4 4" opacity=".5"/>' +
          '<circle cx="' + x(selectedYear) + '" cy="' + y(p.net) + '" r="5" fill="#38bdf8"/>' +
          '<circle cx="' + x(selectedYear) + '" cy="' + y(p.ordinary) + '" r="5" fill="#35c99a"/></svg>' +
          '';
        const slider = plot.querySelector('input');
        slider.max = horizon;
        slider.value = selectedYear;
        plot.querySelector('[data-year-label]').textContent = selectedYear + '년';
        plot.querySelector('[data-stats]').innerHTML =
          '<div>절세계좌 남은 잔액<strong>' + won(p.net) + '</strong></div><div>일반계좌 남은 잔액<strong>' + won(p.ordinary) + '</strong></div><div>차이<strong>' + won(p.net-p.ordinary) + '</strong></div><div>절세계좌 누적 인출세<strong>' + won(p.pensionTaxPaid) + '</strong></div><div>일반계좌 누적 실현이익세<strong>' + won(p.ordinaryTaxPaid) + '</strong></div><div>절세계좌 누적 인출액<strong>' + won(p.withdrawn) + '</strong></div>';
        const hasWithdrawal = selectedAccounts.some(account => {
          const input = draftFor(account);
          return input.withdrawalStartYear > 0 && input.withdrawalAmount > 0;
        });
        plot.querySelector('[data-depletion]').textContent = hasWithdrawal
          ? '선택 계좌 전체 최초 소진: ' + (selectedPool.depletedAt
            ? selectedPool.depletedAt.year + '년 ' + selectedPool.depletedAt.month + '월'
            : horizon + '년 내 소진되지 않음') +
            (selectedPool.unmetWithdrawal > 0 ? ' · 절세계좌 미충당 실수령 목표 ' + won(selectedPool.unmetWithdrawal) : '') +
            (selectedPool.ordinaryUnmetWithdrawal > 0 ? ' · 일반계좌 미충당 실수령 목표 ' + won(selectedPool.ordinaryUnmetWithdrawal) : '')
          : '';
        plot.querySelector('[data-account-results]').innerHTML = projections.length > 1
          ? '<h4>계좌별 결과 · ' + selectedYear + '년</h4><div class="wealth-projection-account-results">' +
            projections.map(item => '<div><span>' + esc(item.account.name) + '</span><strong>' +
              won(item.points[selectedYear].net) + '</strong></div>').join('') + '</div>' : '';
        const svg = plot.querySelector('svg');
        svg.addEventListener('pointermove', event => {
          const point = svg.createSVGPoint();
          point.x = event.clientX; point.y = event.clientY;
          const local = point.matrixTransform(svg.getScreenCTM().inverse());
          const year = Math.min(horizon, Math.max(0, Math.round((local.x - 58) / 520 * horizon)));
          if (year !== selectedYear) { selectedYear = year; draw(); }
        });
        svg.addEventListener('keydown', event => {
          if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
          event.preventDefault();
          selectedYear = Math.min(horizon,Math.max(0,selectedYear + (event.key === 'ArrowRight' ? 1 : -1)));
          draw();
          plot.querySelector('svg').focus();
        });
      }
      body.querySelector('[data-contribution-mode]').addEventListener('change', e => {
        d.contributionMode = e.target.value;
        show();
      });
      body.querySelector('[data-withdrawal-mode]').addEventListener('change', e => {
        d.withdrawalMode = e.target.value;
        show();
      });
      body.querySelectorAll('input[data-field]').forEach(input => input.addEventListener('change', () => {
        const value = Number(input.value);
        if (!Number.isFinite(value)) return;
        const next = Math.min(Number(input.max), Math.max(Number(input.min), ['years','contributionEndYear','withdrawalStartYear'].includes(input.dataset.field) ? Math.round(value) : value));
        if (input.dataset.field === 'years') {
          horizon = next;
          selectedYear = horizon;
          if (d.contributionEndYear == null) body.querySelector('[data-field="contributionEndYear"]').value = horizon;
        }
        else d[input.dataset.field] = next;
        if (input.dataset.field === 'balance') d.balanceEdited = true;
        if (['annual','monthly'].includes(input.dataset.field)) renderDeposits();
        input.value = input.dataset.field === 'years' ? horizon : d[input.dataset.field];
        draw();
      }));
      draw();
    }
    selector.addEventListener('change', show);
    show();
  }
  window.WealthTaxProjection = Object.freeze({mount, project, projectPool});
})();
