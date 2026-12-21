// A prepared response is valid only for the navigation that requested it.
window.WealthDividendRead = Object.freeze({
  preparedResponse(prepared, {owner, year, currentOwner, selectedYear, mode, epoch, scope}) {
    if (!prepared || prepared.error || !prepared.response || prepared.owner !== owner
        || owner !== currentOwner || year !== selectedYear || mode !== 'actual'
        || prepared.readEpoch !== epoch || prepared.scope !== scope) return null;
    return prepared.response;
  }
});
