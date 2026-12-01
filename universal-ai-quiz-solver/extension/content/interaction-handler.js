window.UAQS = window.UAQS || {};
window.UAQS.interactions = (() => {
  let config = {enabled: true, clickMode: false, hoverMode: false, aiDetect: true, explanations: true, highlights: true, autoSelect: false, authorizedPractice: false, autoSolve: false, autoSites: [], imageConsent: false};
  let lastSelectionKey = '';
  const cache = new Map();
  const inFlight = new Map();
  const failedAt = new Map();

  function update(next) {
    config = {...config, ...next};
    failedAt.clear();
  }
  async function captureImage(item) {
    if (!config.imageConsent || !item.image) return;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = item.image.naturalWidth; canvas.height = item.image.naturalHeight;
      if (!canvas.width || !canvas.height || canvas.width * canvas.height > 4_000_000) return;
      canvas.getContext('2d').drawImage(item.image, 0, 0);
      item.question.image_data = canvas.toDataURL('image/png').split(',')[1];
      item.question.image_mime_type = 'image/png';
    } catch { /* Cross-origin images cannot be read without permission. */ }
  }
  async function solve(item, requestId) {
    if (!config.enabled) return;
    const id = item.question.id;
    if (cache.has(id)) { UAQS.ui.render(item, cache.get(id), config, {single: true}); return cache.get(id); }
    if (inFlight.has(id)) return inFlight.get(id);
    UAQS.ui.state(item, 'Solving…', {single: true});
    const task = (async () => {
      try {
        await captureImage(item);
        const answer = await chrome.runtime.sendMessage({type: 'SOLVE', question: item.question, requestId});
        if (answer.error && !answer.status) throw new Error(answer.error);
        cache.set(id, answer); UAQS.ui.render(item, answer, config, {single: true}); return answer;
      } catch (error) { failedAt.set(id, Date.now()); UAQS.ui.state(item, `Error: ${error.message}`, {single: true}); throw error; }
      finally { inFlight.delete(id); }
    })();
    inFlight.set(id, task); return task;
  }
  function extractContext(target) {
    let node = target instanceof Element ? target : target?.parentElement;
    let best = node;
    while (node && node !== document.body) {
      const txt = (node.innerText || '').trim();
      if (txt.length >= 150 && txt.length <= 6000) { best = node; break; }
      if (txt.length > 6000) break;
      best = node;
      node = node.parentElement;
    }
    let content = (best?.innerText || document.body?.innerText || '').trim();
    if (content.length < 150) content = (document.body?.innerText || '').trim();
    return {
      content: content.slice(0, 12000),
      hint: (target?.innerText || target?.textContent || '').trim().slice(0, 400) || null,
    };
  }
  async function solveWithAI(target, requestId, mode = 'single', overrideCtx = null) {
    if (!config.enabled) return;
    const dummyItem = {question: {id: 'ai-pending'}};
    UAQS.ui.state(dummyItem, 'Solving…', {single: mode === 'single'});
    try {
      const ctx = overrideCtx || (mode === 'all'
        ? {content: (document.body?.innerText || '').trim().slice(0, 18000), hint: null}
        : extractContext(target));
      if (!ctx.content || ctx.content.length < 2) throw new Error('No readable text found.');
      const response = await chrome.runtime.sendMessage({
        type: 'EXTRACT_SOLVE',
        payload: {content: ctx.content, hint: ctx.hint, mode},
        requestId,
      });
      if (response.error) throw new Error(response.error);
      UAQS.ui.renderExtracted(response.items || [], config, {single: mode === 'single'});
      return {count: (response.items || []).length, errors: 0};
    } catch (error) {
      UAQS.ui.state(dummyItem, `Error: ${error.message}`, {single: mode === 'single'});
      return {error: error.message};
    }
  }
  function onClick(event) {
    if (!config.enabled || !config.clickMode || event.target.closest?.('#uaqs-panel')) return;
    if ((window.getSelection()?.toString() || '').trim()) return;
    UAQS.detector.invalidate();
    const item = UAQS.detector.nearest(event.target, event.composedPath?.());
    if (item && (!config.aiDetect || item.question.extraction_confidence >= 0.9)) {
      solve(item).catch(() => {});
    } else if (config.aiDetect) {
      solveWithAI(event.target, `click-${Date.now()}`, 'single').catch(() => {});
    }
  }
  function onMouseUp(event) {
    if (!config.enabled || !config.hoverMode || !event.ctrlKey) return;
    if (event.target.closest?.('#uaqs-panel')) return;
    const selection = window.getSelection();
    const selectedText = (selection?.toString() || '').trim();
    if (selectedText.length < 2) return;
    if (selectedText === lastSelectionKey) return;
    lastSelectionKey = selectedText;
    const anchorEl = selection.anchorNode instanceof Element ? selection.anchorNode : selection.anchorNode?.parentElement;
    const hasOptionsInSelection = selectedText.includes('\n') && selectedText.length >= 40;
    const ctx = hasOptionsInSelection
      ? {content: selectedText.slice(0, 12000), hint: selectedText.slice(0, 400)}
      : {...extractContext(anchorEl || event.target), hint: selectedText.slice(0, 400)};
    solveWithAI(anchorEl || event.target, `select-${Date.now()}`, 'single', ctx).catch(() => {});
  }
  function onKey(event) {
    if (event.key === 'Control' && !event.ctrlKey) lastSelectionKey = '';
  }
  async function solveAll({automatic = false} = {}) {
    UAQS.detector.invalidate();
    const items = UAQS.detector.detect().filter(item => {
      const rect = item.root.getBoundingClientRect();
      return rect.width && rect.height;
    }).slice(0, 20);
    const confident = items.filter(item => item.question.extraction_confidence >= 0.9);
    if (!items.length || (!automatic && config.aiDetect && !confident.length)) {
      if (!automatic && config.aiDetect) return await solveWithAI(document.body, `all-${Date.now()}`, 'all');
      return automatic ? {count: 0, errors: 0} : {error: 'No supported questions found on this page.'};
    }
    if (!automatic) items.filter(item => cache.has(item.question.id)).forEach(item => UAQS.ui.render(item, cache.get(item.question.id), config));
    const fresh = items.filter(item => !cache.has(item.question.id) && !inFlight.has(item.question.id) &&
      (!automatic || Date.now() - (failedAt.get(item.question.id) || 0) > 60000));
    const answers = [];
    for (let offset = 0; offset < fresh.length; offset += 5) {
      const group = fresh.slice(offset, offset + 5);
      group.forEach(item => UAQS.ui.state(item, 'Solving…'));
      await Promise.all(group.map(item => captureImage(item)));
      const response = await chrome.runtime.sendMessage({type: 'BATCH', questions: group.map(item => item.question)});
      if (response.error) {
        group.forEach(item => { failedAt.set(item.question.id, Date.now()); UAQS.ui.state(item, `Error: ${response.error}`); });
        return {error: response.error};
      }
      response.answers.forEach((answer, index) => {
        if (answer.status === 'error') failedAt.set(group[index].question.id, Date.now());
        else cache.set(group[index].question.id, answer);
        UAQS.ui.render(group[index], answer, config);
        answers.push(answer);
      });
    }
    return {count: automatic ? answers.length : items.length, errors: answers.filter(answer => answer.status === 'error').length};
  }
  document.addEventListener('click', onClick, true);
  document.addEventListener('mouseup', onMouseUp, true);
  document.addEventListener('keyup', onKey);
  return {update, solveAll, cache};
})();
