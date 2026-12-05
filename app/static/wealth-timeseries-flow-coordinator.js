/* Frame assembly and render attempts shared by Unified flow charts. */
(() => {
  'use strict';

  const charts = {
    pnl: {
      hostId: 'pnlBarChartWrap', titleId: 'pnlChartTitle', title: '실현손익 추이',
      sectionSelector: '.dividend-chart-section', anchorSelector: '.dividend-chart-header', visibleOnly: true,
      errorLabel: '실현손익 공통 차트 오류:',
    },
    dividend: {
      hostId: 'dividendBarChartWrap', titleId: 'dividendChartTitle', title: '실제 배당·이자 추이',
      sectionSelector: '.dividend-chart-section', anchorSelector: '.dividend-chart-header', visibleOnly: true,
      errorLabel: '배당·이자 공통 차트 오류:',
    },
    ledger: {
      hostId: 'ledgerTrendContainer', title: '현금흐름 추이',
      sectionSelector: '.ledger-sub-panel',
      errorLabel: '가계부 공통 차트 오류:',
    },
  };

  function create({sources, currentOwnerValue, modeLabels, updateDetail, renderFlowChart}) {
    const generations = {pnl: 0, dividend: 0, ledger: 0};

    function isVisible(kind) {
      const chart = charts[kind];
      // The ledger's feature controller owns its visibility gate.
      return !chart.visibleOnly || globalThis.WealthStartup?.visible(chart.hostId) !== false;
    }

    function findFrame(kind) {
      const chart = charts[kind];
      const host = document.getElementById(chart.hostId);
      const section = host?.closest(chart.sectionSelector);
      const anchor = chart.anchorSelector ? section?.querySelector(chart.anchorSelector) : section;
      return host && anchor ? {host, anchor} : null;
    }

    function nextRender(kind) {
      return ++generations[kind];
    }

    function isLatest(kind, generation) {
      return generation === generations[kind];
    }

    function canRender(kind, ticket, generation, owner) {
      return sources.isCurrent(ticket) && isLatest(kind, generation) &&
        owner === currentOwnerValue() && isVisible(kind);
    }

    function draw(kind, host, aggregated, series, options) {
      if (options.onBucketClick) updateDetail(kind, aggregated);
      renderFlowChart(host, aggregated, series, {kind, ...options});
    }

    function setTitle(kind, mode, anchor) {
      const chart = charts[kind];
      const node = chart.titleId ? document.getElementById(chart.titleId) : anchor.querySelector('h3');
      if (!node) return;
      const prefix = chart.titleId ? '📊 ' : '';
      node.textContent = `${prefix}${modeLabels[mode]} ${chart.title}`;
    }

    function reportError(kind, ticket, error) {
      if (!sources.isCurrent(ticket)) return false;
      console.error(charts[kind].errorLabel, error);
      return true;
    }

    return {isVisible, findFrame, nextRender, isLatest, canRender, draw, setTitle, reportError};
  }

  window.WealthTimeseriesFlowCoordinator = Object.freeze({create});
})();
