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
  let lastSelection = null;
  function project({balance, monthly = 0, annual = 0, contributionMode = 'monthly', rate, years, kind, taxRate, taxableBase, contributionShare, exemption, ordinaryRate,
    contributionEndYear = years, withdrawalStartYear = 0, withdrawalAmount = 0, withdrawalMode = 'annual'}) {
    const monthlyRate = Math.pow(1 + rate / 100, 1 / 12) - 1;
    let gross = balance, ordinary = balance, principal = balance;
    let withdrawn = 0;
    const points = [];
    function record(year) {
      const gain = gross - principal;
      const tax = kind === 'isa'
        ? Math.max(0, gain - exemption) * taxRate / 100
        : Math.min(gross, Math.max(0, taxableBase + (principal - balance) * contributionShare / 100 + gain)) * taxRate / 100;
      points.push({year, gross, ordinary, net: gross - tax, principal, tax, withdrawn});
    }
    record(0);
    for (let y = 1; y <= years; y++) {
      const contributing = y <= contributionEndYear;
      const upfront = contributing && contributionMode === 'annual' ? annual : 0;
      const monthlyContribution = contributing && contributionMode !== 'annual' ? monthly : 0;
      gross += upfront;
      ordinary += upfront;
      principal += upfront;
      const start = ordinary;
      let ordinaryWithdrawalsYear = 0;
      for (let m = 0; m < 12; m++) {
        gross = gross * (1 + monthlyRate) + monthlyContribution;
        ordinary = ordinary * (1 + monthlyRate) + monthlyContribution;
        principal += monthlyContribution;
        if (withdrawalStartYear >= 1 && y >= withdrawalStartYear) {
          const request = withdrawalMode === 'monthly' ? withdrawalAmount : m === 11 ? withdrawalAmount : 0;
          const taken = Math.min(Math.max(0, gross), Math.max(0, request));
          const principalShare = gross > 0 ? Math.min(1, taken / gross) : 0;
          principal *= 1 - principalShare;
          gross -= taken;
          const takenOrdinary = Math.min(Math.max(0, ordinary), Math.max(0, request));
          ordinary -= takenOrdinary;
          ordinaryWithdrawalsYear += takenOrdinary;
          withdrawn += taken;
        }
      }
      ordinary -= Math.max(0, ordinary + ordinaryWithdrawalsYear - start - monthlyContribution * 12) * ordinaryRate / 100;
      ordinary = Math.max(0, ordinary);
      record(y);
    }
    return points;
  }
  function mount(container, accounts) {
    if (!accounts.length) return;
    const root = document.createElement('section');
    root.className = 'wealth-projection';
    container.append(root);
    const options = accounts.map(a => '<option value="' + esc(a.id) + '">' + esc(a.name) + '</option>').join('');
    const selected = new Set(accounts.map(a => String(a.id)).filter(id => lastSelection?.has(id)));
    if (!selected.size) selected.add(String(accounts[0].id));
    root.innerHTML = '<h3>과세이연 효과 시뮬레이션</h3><p>여러 계좌를 선택하면 계좌별 세금을 계산한 뒤 결과를 합산합니다.</p><fieldset class="wealth-projection-selection"><legend>합산할 계좌</legend>' +
      accounts.map(a => '<label><input type="checkbox" data-account-id="' + esc(a.id) + '"' + (selected.has(String(a.id)) ? ' checked' : '') + '>' + esc(a.name) + '</label>').join('') +
      '</fieldset><label>가정 편집 계좌 <select data-field="account">' + options + '</select></label><div data-body></div>';
    const selector = root.querySelector('select');
    const body = root.querySelector('[data-body]');
    let horizon = 15;
    let selectedYear = 15;
    root.querySelectorAll('[data-account-id]').forEach(box => box.addEventListener('change', () => {
      if (box.checked) selected.add(box.dataset.accountId);
      else selected.delete(box.dataset.accountId);
      if (!selected.size) { selected.add(box.dataset.accountId); box.checked = true; }
      lastSelection = new Set(selected);
      show();
    }));
    function draftFor(a) {
      const key = String(a.id);
      const d = drafts.get(key) || {balance:Math.round(a.balance), monthly:0, annual:0, contributionMode:'annual', rate:7, years:15,
        taxRate:a.kind === 'isa' ? 9.9 : 5.5, taxableBase:a.deductible ? Math.round(a.balance) : 0,
        contributionShare:a.deductible ? 100 : 0, exemption:2000000, ordinaryRate:15.4,
        contributionEndYear:null, withdrawalStartYear:0, withdrawalAmount:0, withdrawalMode:'annual'};
      if (!d.balanceEdited) {
        d.balance = Math.round(a.balance);
        if (!d.baseEdited) d.taxableBase = a.deductible ? d.balance : 0;
      }
      drafts.set(key, d);
      return d;
    }
    function show() {
      const a = accounts.find(x => String(x.id) === selector.value) || accounts[0];
      const d = draftFor(a);
      const field = (id, label, min, max, step) => '<label>' + label + '<input type="number" data-field="' + id + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + (id === 'years' || id === 'contributionEndYear' && d[id] == null ? horizon : d[id]) + '"></label>';
      body.innerHTML = '<div class="wealth-projection-fields">' +
        field('balance','시작 자산 (원)',0,1e15,1) +
        '<label>납입 방식<select data-contribution-mode><option value="annual"' + (d.contributionMode === 'annual' ? ' selected' : '') + '>연초 일시납</option><option value="monthly"' + (d.contributionMode === 'monthly' ? ' selected' : '') + '>매월 말 납입</option></select></label>' +
        (d.contributionMode === 'annual' ? field('annual','연 납입액 (원)',0,1e12,1) : field('monthly','월 납입액 (원)',0,1e12,1)) +
        field('rate','연 기대수익률 (%)',-90,100,0.1) + field('years','공통 투자 기간 (년)',1,40,1) +
        field('contributionEndYear','납입 종료 연도 (0은 납입 없음)',0,40,1) +
        field('withdrawalStartYear','인출 시작 연도 (0은 미사용)',0,40,1) +
        '<label>인출 주기<select data-withdrawal-mode><option value="annual"' + (d.withdrawalMode !== 'monthly' ? ' selected' : '') + '>매년 말</option><option value="monthly"' + (d.withdrawalMode === 'monthly' ? ' selected' : '') + '>매월 말</option></select></label>' +
        field('withdrawalAmount',d.withdrawalMode === 'monthly' ? '매월 인출액 (원)' : '매년 인출액 (원)',0,1e12,1) +
        field('ordinaryRate','일반계좌 연간 과세율 (%)',0,100,0.1) +
        field('taxRate',a.kind === 'isa' ? 'ISA 초과소득 세율 (%)' : '연금 수령 시 가정 세율 (%)',0,100,0.1) +
        (a.kind === 'isa' ? field('exemption','ISA 비과세 한도 (원)',0,1e15,1) :
          field('taxableBase','현재 과세대상 원금 (원)',0,1e15,1) + field('contributionShare','향후 납입액 중 공제 비율 (%)',0,100,1)) +
        '</div><div data-plot></div><p class="wealth-projection-note">' +
        (a.kind === 'isa' ? 'ISA는 시작 자산을 원금으로 가정하고 종료 시 순이익에 비과세 한도를 적용합니다.' :
          '연금은 과세대상 원금과 운용수익에 수령 시 가정 세율을 적용합니다. IRP 퇴직금은 별도 과세이므로 과세대상 원금과 세율을 직접 조정하세요.') +
        ' 납입 종료 연도까지 납입하고 다음 해부터 중단합니다. 인출액은 해당 계좌 잔액에서 차감하며 인출 시점의 실제 세금과 수령액은 추정하지 않습니다. 일반계좌는 매년 양의 수익 전액에 과세하는 비교 가정입니다. 비과세 한도와 세율은 계좌마다 적용합니다. 실제 매매·분배금 과세, 세액공제 환급, 수령 한도와 비용은 반영하지 않습니다.</p>';
      function draw() {
        selectedYear = Math.min(horizon, Math.max(0, selectedYear));
        const projections = accounts.filter(account => selected.has(String(account.id))).map(account => {
          const inputs = draftFor(account);
          return {account, points:project({...inputs, contributionEndYear:inputs.contributionEndYear ?? horizon, taxableBase:Math.min(inputs.balance,inputs.taxableBase),
            years:horizon,kind:account.kind})};
        });
        const pts = Array.from({length:horizon+1},(_,year) => projections.reduce((sum,item) => {
          const point = item.points[year];
          return {year,net:sum.net+point.net,ordinary:sum.ordinary+point.ordinary,
            tax:sum.tax+point.tax,withdrawn:sum.withdrawn+point.withdrawn};
        },{year,net:0,ordinary:0,tax:0,withdrawn:0}));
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
          plot.innerHTML = '<div data-visual></div><label class="wealth-projection-year">조회 연도 <b data-year-label></b><input type="range" min="0"></label><div data-stats class="wealth-projection-stats"></div><div data-account-results></div>';
          plot.querySelector('input').addEventListener('input', e => {
            selectedYear = Number(e.target.value);
            draw();
          });
        }
        plot.querySelector('[data-visual]').innerHTML = '<div class="wealth-projection-legend"><span>● 절세계좌 세후</span><span>● 일반계좌 세후</span></div>' +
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
          '<div>절세계좌 세후<strong>' + won(p.net) + '</strong></div><div>일반계좌 세후<strong>' + won(p.ordinary) + '</strong></div><div>차이<strong>' + won(p.net-p.ordinary) + '</strong></div><div>조회 연도 가정 세금<strong>' + won(p.tax) + '</strong></div><div>누적 인출액<strong>' + won(p.withdrawn) + '</strong></div>';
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
        if (input.dataset.field === 'taxableBase') d.baseEdited = true;
        input.value = input.dataset.field === 'years' ? horizon : d[input.dataset.field];
        draw();
      }));
      draw();
    }
    selector.addEventListener('change', show);
    show();
  }
  window.WealthTaxProjection = Object.freeze({mount, project});
})();
