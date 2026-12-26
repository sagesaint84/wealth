(() => {
  'use strict';
    function parseRows(rows, currentYear = new Date().getFullYear()) {
      const result = [], years = new Set();
      rows.forEach(row => {
        const year = row.year.trim();
        const raw = row.raw.trim().replace(/,/g, '');
        if (!year && !raw) return;
        const amount = Number(raw);
        if (!/^\d{4}$/.test(year) || Number(year) < 1988 || Number(year) > currentYear || years.has(year)) throw new Error('1988년부터 당해연도까지 중복 없는 연도를 입력하세요.');
        if (!raw || !Number.isFinite(amount) || amount < 0) throw new Error('실제 납부액을 입력하세요. 납부 없음은 0원, 미확인은 행을 추가하지 않습니다.');
        years.add(year); result.push({year, deposit: amount});
      });
      return result;
    }

  window.WealthNationalPensionHistoryModel = Object.freeze({ parseRows });

})();
