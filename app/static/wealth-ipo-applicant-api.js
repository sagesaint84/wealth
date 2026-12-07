(() => {
  'use strict';

  async function loadBrokers(ipoId) {
    const response = await fetch(`/api/ipo/applications/${encodeURIComponent(ipoId)}/broker-options`);
    if (!response.ok) throw new Error('broker options unavailable');
    return (await response.json()).brokers || [];
  }

  async function loadAccountCandidates(ipoId, owner, broker, remap) {
    const response = await fetch(`/api/ipo/applications/${encodeURIComponent(ipoId)}/account-candidates?owner=${encodeURIComponent(owner)}&broker=${encodeURIComponent(broker)}${remap ? '&remap=true' : ''}`);
    if (!response.ok) throw new Error('account candidates unavailable');
    return response.json();
  }

  async function loadAllocation(ipoId, owner) {
    const response = await fetch(`/api/ipo/applications/${encodeURIComponent(ipoId)}/applicants/${encodeURIComponent(owner)}/allocation`);
    if (!response.ok) return undefined;
    return response.json();
  }

  async function loadSaleCandidates(ipoId, owner) {
    const response = await fetch(`/api/ipo/applications/${encodeURIComponent(ipoId)}/applicants/${encodeURIComponent(owner)}/allocation/sale-candidates`);
    return response.ok ? (await response.json()).candidates || [] : [];
  }

  async function writeApplicant(ipoId, owner, path, method, payload, errorMessage) {
    const endpoint = `/api/ipo/applications/${encodeURIComponent(ipoId)}/applicants/${encodeURIComponent(owner)}${path}`;
    const response = await fetch(endpoint, {
      method, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error(errorMessage);
    return response.json();
  }

  function saveAccount(ipoId, owner, isRemap, payload) {
    return writeApplicant(ipoId, owner, isRemap ? '/account/remap' : '/account', 'PUT', payload, 'account mapping rejected');
  }

  function saveAllocation(ipoId, owner, payload) {
    return writeApplicant(ipoId, owner, '/allocation', 'PUT', payload, 'allocation rejected');
  }

  function linkSale(ipoId, owner, payload) {
    return writeApplicant(ipoId, owner, '/allocation/links', 'POST', payload, 'sale link rejected');
  }

  function unlinkSale(ipoId, owner, recordId, payload) {
    return writeApplicant(ipoId, owner, '/allocation/links/' + encodeURIComponent(recordId), 'DELETE', payload, 'sale unlink rejected');
  }

  window.WealthIpoApplicantApi = Object.freeze({
    loadBrokers, loadAccountCandidates, loadAllocation, loadSaleCandidates,
    saveAccount, saveAllocation, linkSale, unlinkSale,
  });
})();
