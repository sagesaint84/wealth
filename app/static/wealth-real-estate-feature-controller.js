(() => {
  "use strict";

  function create(app) {
    let rawRealEstates = [];
    let rawSoldRealEstates = [];
    let currentRealEstateSubtab = 'all'; // 'all' | 'own' | 'rental' | 'lease' | 'sold'

    const PROPERTY_TYPE_LABELS = {
      own: "🏠 자가",
      rental: "🏢 임대",
      lease: "🔑 임차",
      sold: "🏷️ 매도",
    };

    const realEstateView = window.WealthRealEstateView.create({ $: app.$, html: app.html, number: app.number });

    function replaceData(reList, soldList = null) {
      rawRealEstates = reList || [];
      rawSoldRealEstates = window.WealthRealEstateDataModel.soldRecords(
        rawRealEstates, soldList, app.rawDashboard, app.pnlData,
      );
    }

    function renderRealEstate(reList, owner = '모두', soldList = null, paint = true) {
      replaceData(reList, soldList);
      if (paint) renderRealEstateWithOwner(owner);
    }
    function renderRealEstateWithOwner(owner = '모두') {
      const screen = window.WealthRealEstateScreenModel.buildScreen({
        owner, currentOwner: app.currentOwner, rawRealEstates, rawSoldRealEstates,
        loans: app.rawLoanAccounts, currentRealEstateSubtab
      });
      realEstateView.updateSummary(screen.summary);
      window.WealthRealEstateCardRenderer.renderCards({
        app, realEstateView, PROPERTY_TYPE_LABELS, currentRealEstateSubtab, ...screen
      });
    }

    const {calcRealEstatePreview, updateRealEstateTypeFields, renderJointOwnershipRows,
      updateJointTotalRatio, openRealEstateDialog} =
      window.WealthRealEstateFormController.create(app, realEstateView);
    const {fetchKbMarketPrice, getKbTypes} =
      window.WealthRealEstateMarketController.create(app, realEstateView, calcRealEstatePreview);

    const { openRealEstateSellDialog, openDirectAddSoldReDialog, calcRealEstateSellProfit, submitRealEstateSell } =
      window.WealthRealEstateSaleController.create(app);

    const {bindForm} = window.WealthRealEstateFormEvents.create({
      app, realEstateView, updateRealEstateTypeFields, calcRealEstatePreview,
      fetchKbMarketPrice, getKbTypes, renderJointOwnershipRows, updateJointTotalRatio
    });

    function showSoldRealEstates() {
      applyRealEstateSubtab('sold');
    }

    function selectRealEstateSubtab(reSubtabBtn) {
      applyRealEstateSubtab(reSubtabBtn.dataset.subtab);
    }

    function applyRealEstateSubtab(subtab) {
      currentRealEstateSubtab = subtab;
      window.WealthIncomeTabsController.applyTabSelection(document.querySelectorAll('.real-estate-subtab'), 'subtab', subtab, false);
      renderRealEstateWithOwner(app.currentOwner);
    }

    function editSoldRealEstate(soldEditBtn) {
      const sid = soldEditBtn.dataset.soldReEdit;
      const soldItem = rawSoldRealEstates.find(s => s.id === sid);
      if (soldItem) openRealEstateSellDialog(null, soldItem);
    }

    async function deleteSoldRealEstate(soldDelBtn) {
      const sid = soldDelBtn.dataset.soldReDel;
      const soldItem = rawSoldRealEstates.find(s => s.id === sid);
      const sName = soldItem ? (soldItem.clean_name || soldItem.name || '부동산') : '이 부동산 매도';
      await window.WealthOperationFeedback.confirmAndDelete(app, {
        confirmMessage: `'${sName}'의 매도 실현손익 기록을 삭제하시겠습니까?`,
        request: () => app.api(`/api/realized-pnl/${sid}`, { method: 'DELETE' }),
        successMessage: '부동산 매도 실현손익 기록이 삭제되었습니다.',
        afterSuccess: () => app.loadRealizedPnl(app.currentOwner),
      });
    }

    async function refreshRealEstateKbPrice(reKbRefreshBtn) {
      const rid = reKbRefreshBtn.dataset.reRefreshKbId;
      window.WealthOperationFeedback.setButtonPending(reKbRefreshBtn, true, '⏳');
      try {
        const res = await app.api(`/api/real-estates/${rid}/refresh-kb-price`, { method: 'POST' });
        app.toast(res.message || 'KB시세가 갱신되었습니다.');
        await app.loadDashboard();
      } catch (err) {
        app.toast(err.message || 'KB시세 갱신 실패', true);
      } finally {
        window.WealthOperationFeedback.setButtonPending(reKbRefreshBtn, false, '🔄');
      }
    }

    function openRealEstateSale(reSellBtn) {
      const rid = reSellBtn.dataset.reSellId;
      const reItem = rawRealEstates.find(r => r.id === rid);
      if (reItem) openRealEstateSellDialog(reItem);
    }

    function editRealEstate(reEditBtn) {
      const rid = reEditBtn.dataset.reEditId;
      const reItem = rawRealEstates.find(r => r.id === rid);
      if (reItem) openRealEstateDialog(reItem);
    }

    async function deleteRealEstate(reDelBtn) {
      const rid = reDelBtn.dataset.reDelId;
      const reItem = rawRealEstates.find(r => r.id === rid);
      const reName = reItem ? reItem.name : '이 부동산 자산';
      await window.WealthOperationFeedback.confirmAndDelete(app, {
        confirmMessage: `'${reName}'을(를) 삭제하시겠습니까?\n(연결된 대출과의 링크도 함께 해제됩니다.)`,
        request: () => app.api(`/api/real-estates/${rid}`, { method: 'DELETE' }),
        successMessage: '부동산 자산이 삭제되었습니다.',
      });
    }

    return {
      publicActions: {
        renderRealEstate,
        renderRealEstateWithOwner,
        calcRealEstatePreview,
        updateRealEstateTypeFields,
        renderJointOwnershipRows,
        updateJointTotalRatio,
        openRealEstateDialog,
        fetchKbMarketPrice,
        openRealEstateSellDialog,
        openDirectAddSoldReDialog,
        calcRealEstateSellProfit,
        submitRealEstateSell,
      },
      actions: {
        bindForm,
        showSoldRealEstates,
        selectRealEstateSubtab,
        editSoldRealEstate,
        deleteSoldRealEstate,
        refreshRealEstateKbPrice,
        openRealEstateSale,
        editRealEstate,
        deleteRealEstate,
      },
      get rawRealEstates() { return rawRealEstates; },
      replaceData,
    };
  }

  window.WealthRealEstateFeatureController = { create };
})();
