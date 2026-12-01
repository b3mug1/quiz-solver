if (!window.UAQS.initialized) {
  window.UAQS.initialized = true;
  chrome.storage.local.get(null).then(settings => UAQS.interactions.update(settings));
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    chrome.storage.local.get(null).then(settings => UAQS.interactions.update(settings));
  });
  chrome.runtime.onMessage.addListener((message, _sender, respond) => {
    if (message.type === 'PING') { respond({ok: true}); return; }
    if (message.type === 'CLEAR') { UAQS.ui.clearAll(); respond({ok: true}); return; }
    if (message.type === 'COUNT') {
      UAQS.detector.invalidate();
      respond({count: UAQS.detector.detect().length});
      return;
    }
    if (message.type === 'SOLVE_ALL') {
      UAQS.detector.invalidate();
      UAQS.interactions.solveAll().then(respond, error => respond({error: error.message}));
      return true;
    }
  });
}
