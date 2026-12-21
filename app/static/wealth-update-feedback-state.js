(() => {
  'use strict';
  function create() {
    const entries=new Map();
    const priority=['session','operation','permission','status'];
    return {
      set(kind,message) { if(message) entries.set(kind,message); else entries.delete(kind); },
      clear(kind) { entries.delete(kind); },
      reset() { entries.clear(); },
      value() { return priority.map(kind=>entries.get(kind)).find(Boolean)||''; },
    };
  }
  window.WealthUpdateFeedbackState=Object.freeze({create});
})();
