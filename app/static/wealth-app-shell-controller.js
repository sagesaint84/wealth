(() => {
  "use strict";

  function initializeSummaryPeriodLabels(getKstYearMonth) {
    const {year, month} = getKstYearMonth();
    for (const prefix of ['pnl', 'div']) {
      const yearLabel = document.querySelector(`#${prefix}YearLabel`);
      const monthLabel = document.querySelector(`#${prefix}MonthLabel`);
      if (yearLabel) yearLabel.textContent = `${String(year).slice(2)}년`;
      if (monthLabel) monthLabel.textContent = `${String(month).padStart(2, '0')}월`;
    }
    for (const prefix of ['pnl', 'dividend']) {
      const text = document.querySelector(`#${prefix}CurrentMonthText`);
      const picker = document.querySelector(`#${prefix}MonthPicker`);
      const select = document.querySelector(`#${prefix}YearSelect`);
      if (text) text.textContent = `${year}년 ${month}월`;
      if (picker) picker.value = `${year}-${String(month).padStart(2, '0')}`;
      if (select?.options?.[0]) {
        select.options[0].value = String(year);
        select.options[0].textContent = `${year}년`;
        select.value = String(year);
      }
    }
  }

  function formatKoreanMoneyFriendly(value) {
    return globalThis.WealthMoneyInput.formatKoreanMoneyFriendly(value);
  }

  function updateKoreanCurrencyHint(input, format) {
    return globalThis.WealthMoneyInput.updateKoreanCurrencyHint(input, format);
  }

  function refreshDialogKoreanHints(dialog, update) {
    return globalThis.WealthMoneyInput.refreshDialogKoreanHints(dialog, update);
  }

  function bindOpenBankingResult(getToast) {
    if (typeof URLSearchParams === 'undefined' || typeof window === 'undefined' || !window.location || !window.location.search) {
      return;
    }
    const params = new URLSearchParams(window.location.search);
    if (params.get('kftc_connected') === '1') {
      window.addEventListener('DOMContentLoaded', () => {
        getToast()('🎉 금융결제원 오픈뱅킹 연결이 성공적으로 완료되었습니다!');
        if (typeof history !== 'undefined' && history.replaceState) {
          history.replaceState(null, '', window.location.pathname);
        }
      });
    } else if (params.get('kftc_error')) {
      const errCode = params.get('kftc_error');
      window.addEventListener('DOMContentLoaded', () => {
        getToast()(`오픈뱅킹 인증에 실패했습니다 (${errCode}).`, true);
        if (typeof history !== 'undefined' && history.replaceState) {
          history.replaceState(null, '', window.location.pathname);
        }
      });
    }
  }

  function create({ window, document, loadLedger }) {
    let deferredInstallPrompt = null;
    let currentModule = "wealth"; // "wealth" | "ledger"

    let handlesDialogCancel = false;
    let handlesDialogControls = false;
    let dialogClickBound = false;

    function bindDialogClick() {
      if (dialogClickBound) return;
      document.addEventListener('click', handleDialogClick);
      dialogClickBound = true;
    }

    function bindDialogCancel() {
      handlesDialogCancel = true;
      bindDialogClick();
    }

    function handleDialogClick(event) {
      let dismissed = null;
      if (handlesDialogCancel) {
        const cancel = event.target.closest(".dialog .close, .dialog .dialog-actions button[value='cancel']");
        if (cancel) {
          event.preventDefault();
          dismissed = cancel.closest('dialog');
          if (dismissed) closeDialog(dismissed);
        }
      }

      if (!handlesDialogControls) return;
      const control = event.target.closest('[data-close-dialog], .close, .dialog-close-btn, [aria-label="닫기"]');
      if (!control) return;

      const targetId = control.getAttribute('data-close-dialog');
      if (targetId) {
        const dialog = document.getElementById(targetId);
        if (dialog !== dismissed) closeDialog(dialog);
        return;
      }
      const dialog = control.closest('dialog');
      if (dialog && dialog !== dismissed) closeDialog(dialog);
    }

    function bindMoneyHints() {
      window.WealthMoneyInput?.bindInputEvents();
    }

    function closeDialog(idOrEl) {
      if (idOrEl === 'forcePasswordModal' || idOrEl?.id === 'forcePasswordModal') return;
      window.WealthDialogShell.close(idOrEl, document);
    }

    function bindDialogControls() {
      handlesDialogControls = true;
      bindDialogClick();

      // 다이얼로그 내부 입력창에서 Enter 키 누를 때 화면이 닫히지 않고 [저장] 버튼 자동 실행
      document.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        if (e.isComposing) return; // 한글 조합 중 엔터는 무시

        // textarea 내에서의 줄바꿈은 허용
        if (e.target && e.target.tagName === 'TEXTAREA') return;

        const dialog = e.target?.closest?.('dialog');
        if (!dialog || !dialog.open) return;

        // input, select 등 다이얼로그 폼 입력 요소에서 Enter를 친 경우
        if (e.target && ['INPUT', 'SELECT'].includes(e.target.tagName)) {
          e.preventDefault(); // 기본 submit 또는 dialog 자동 닫기 방지

          // 해당 다이얼로그 안의 [저장] 버튼 우선 탐색 후 클릭
          const saveBtn = dialog.querySelector('#accountAddSaveBtn, button[type="submit"]:not([value="cancel"]), button.primary:not([value="cancel"])');
          if (saveBtn) {
            saveBtn.click();
          } else {
            const form = dialog.querySelector('form');
            if (form) {
              if (typeof form.requestSubmit === 'function') form.requestSubmit();
              else form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
            }
          }
        }
      });
    }

    function bindPwa() {
      window.addEventListener("beforeinstallprompt", (e) => {
        e.preventDefault();
        deferredInstallPrompt = e;
        console.log("[PWA] beforeinstallprompt event fired! PWA is installable.");
        const btn = document.getElementById("pwaInstallButton");
        if (btn) btn.style.display = "inline-flex";
      });

      window.addEventListener("appinstalled", () => {
        deferredInstallPrompt = null;
        console.log("[PWA] PWA was installed successfully.");
        const btn = document.getElementById("pwaInstallButton");
        if (btn) btn.style.display = "none";
      });

      if ("serviceWorker" in window.navigator) {
        window.addEventListener("load", () => {
          window.navigator.serviceWorker.register("/sw.js", { scope: "/" })
            .then((reg) => {
              reg.update();
              console.log("[PWA] Service Worker registered with scope:", reg.scope);
            })
            .catch((err) => console.error("[PWA] Service Worker registration failed:", err));
        });
      }
    }

    function triggerPwaInstall() {
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        deferredInstallPrompt.userChoice.then((choiceResult) => {
          if (choiceResult.outcome === "accepted") {
            console.log("[PWA] User accepted install prompt");
          }
          deferredInstallPrompt = null;
        });
      } else {
        alert("현재 브라우저 환경에서는 [메뉴 ⋮] -> [앱 설치] 또는 [홈 화면에 추가]를 이용해 주세요.");
      }
    }

    function setAppTheme(theme) {
      const validThemes = ['purple', 'oled', 'white'];
      if (!validThemes.includes(theme)) theme = 'purple';

      if (theme === 'purple') {
        document.documentElement.removeAttribute('data-theme');
      } else {
        document.documentElement.setAttribute('data-theme', theme);
      }

      document.querySelectorAll('#themeSwitcherTabs .theme-tab').forEach(tab => {
        tab.classList.toggle('active', tab.dataset.theme === theme);
      });

      try {
        window.localStorage.setItem('app_theme', theme);
      } catch (e) {}
    }

    function initAppTheme() {
      let savedTheme = 'purple';
      try {
        savedTheme = window.localStorage.getItem('app_theme') || 'purple';
      } catch (e) {}
      setAppTheme(savedTheme);
    }

    function handleThemeClick(event) {
      const themeTab = event.target.closest('#themeSwitcherTabs .theme-tab');
      if (!themeTab) return false;
      event.preventDefault();
      if (typeof window.setAppTheme === 'function') window.setAppTheme(themeTab.dataset.theme);
      return true;
    }

    function switchMainModule(mod) {
      currentModule = mod;
      const wealthNavBtn = document.getElementById("navTabWealth");
      const ledgerNavBtn = document.getElementById("navTabLedger");
      const wealthWrapper = document.getElementById("userAssetDashboardWrapper");
      const ledgerWrapper = document.getElementById("userLedgerWrapper");

      if (mod === "wealth") {
        if (wealthNavBtn) { wealthNavBtn.className = "button primary"; wealthNavBtn.style.color = "#fff"; }
        if (ledgerNavBtn) { ledgerNavBtn.className = "button secondary"; ledgerNavBtn.style.color = "#94a3b8"; }
        if (wealthWrapper) wealthWrapper.style.display = "block";
        if (ledgerWrapper) ledgerWrapper.style.display = "none";
      } else {
        if (wealthNavBtn) { wealthNavBtn.className = "button secondary"; wealthNavBtn.style.color = "#94a3b8"; }
        if (ledgerNavBtn) { ledgerNavBtn.className = "button primary"; ledgerNavBtn.style.color = "#fff"; }
        if (wealthWrapper) wealthWrapper.style.display = "none";
        if (ledgerWrapper) ledgerWrapper.style.display = "block";
        loadLedger();
      }
    }

    function initAppVersion() {
      const metaVer = document.querySelector('meta[name="application-version"]')?.content;
      const verEl = document.getElementById('appVersionDisplay');
      if (verEl && metaVer) {
        verEl.textContent = `앱 버전 v${metaVer}`;
      }
    }

    async function bootstrap({ brokerImports, initializeFeatures, initializeSession }) {
      brokerImports.initializeScreens();
      initAppTheme();
      initAppVersion();
      initializeFeatures();
      brokerImports.bindEvents();
      await initializeSession();
    }

    function bindLifecycle({ bootstrap, getDashboard, getUserProfile, getIncomeTab, cancelPendingIncome, renderInvestmentView }) {
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bootstrap);
      } else {
        bootstrap();
      }

      window.addEventListener('wealth:view', ({ detail }) => {
        // Hidden subview notifications must not cancel a direct dividend entry.
        const activeView = document.querySelector('.wealth-workspace')?.dataset.activeView;
        if (activeView ? activeView !== 'income' : detail !== 'income' && detail !== 'ledger') cancelPendingIncome();
        window.WealthStartup?.dashboardRendered(getDashboard());
        void window.WealthStartup?.loadVisible();
        if (detail === 'invest') renderInvestmentView();
        const currentUserProfile = getUserProfile();
        if (detail === 'ledger' && currentUserProfile && !currentUserProfile.must_change_password && currentUserProfile.username !== 'admin') loadLedger();
      });
      window.addEventListener('wealth:role', ({ detail }) => {
        if (!detail.isAdminUser && getIncomeTab() === 'ledger') loadLedger();
      });
    }

    return {
      closeDialog, initAppTheme, initAppVersion, setAppTheme, switchMainModule, triggerPwaInstall,
      getCurrentModule: () => currentModule,
      bindDialogCancel, bindMoneyHints, bindDialogControls, bindPwa, handleThemeClick, bootstrap, bindLifecycle,
    };
  }

  window.WealthAppShellController = {
    create, initializeSummaryPeriodLabels, formatKoreanMoneyFriendly,
    updateKoreanCurrencyHint, refreshDialogKoreanHints, bindOpenBankingResult,
  };
})();
