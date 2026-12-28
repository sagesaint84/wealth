(() => {
  'use strict';
  function create(app) {
    const property = window.WealthPnlPropertyForm.create(app);
    const fields = window.WealthPnlAssetFields.create();
    return Object.freeze({...property, ...fields});
  }
  window.WealthPnlAssetForm = Object.freeze({create});
})();
