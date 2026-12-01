window.UAQS = window.UAQS || {};
window.UAQS.ui = (() => {
  let panel;
  function ensurePanel() {
    if (panel?.isConnected) return panel;
    panel = document.createElement('aside'); panel.id = 'uaqs-panel';
    panel.setAttribute('aria-live', 'polite');
    const heading = document.createElement('strong'); heading.textContent = 'Quiz suggestions';
    const clear = document.createElement('button'); clear.textContent = 'Clear'; clear.type = 'button';
    clear.addEventListener('click', clearAll);
    const list = document.createElement('div'); list.id = 'uaqs-results';
    panel.append(heading, clear, list); document.documentElement.append(panel);
    return panel;
  }
  function row(id, single = false) {
    ensurePanel();
    const list = panel.querySelector('#uaqs-results');
    if (single) list.replaceChildren();
    let el = [...list.querySelectorAll('[data-question-id]')].find(item => item.dataset.questionId === id);
    if (!el) { el = document.createElement('section'); el.dataset.questionId = id; list.append(el); }
    el.replaceChildren(); return el;
  }
  function state(item, message, {single = false} = {}) { row(item.question.id, single).textContent = message; }
  function render(item, answer, settings, {single = false} = {}) {
    const el = row(item.question.id, single);
    const result = document.createElement('p');
    if (answer.status === 'error') result.textContent = `Error: ${answer.error || 'Unknown error'}`;
    else {
      const selected = item.question.options.filter(o => answer.selected_option_ids.includes(o.id)).map(o => o.text);
      result.textContent = `${answer.status === 'uncertain' ? 'Uncertain: ' : ''}${selected.join(', ') || answer.text_answer || 'No answer'}`;
    }
    el.append(result);
    if (settings.highlights && answer.status === 'solved') {
      item.optionElements.forEach((control, index) => {
        const option = item.question.options[index];
        const target = control.closest('label') || control;
        if (answer.selected_option_ids.includes(option?.id)) target.classList.add('uaqs-suggested');
      });
      if (item.optionElements[0]?.tagName === 'OPTION' && answer.selected_option_ids.length) {
        item.optionElements[0].parentElement.classList.add('uaqs-suggested');
      }
    }
    if (settings.autoSelect && settings.authorizedPractice && answer.status === 'solved') {
      if (item.optionElements[0]?.tagName === 'OPTION') {
        const selected = item.optionElements.find((_, index) => answer.selected_option_ids.includes(item.question.options[index]?.id));
        if (selected) {
          selected.parentElement.value = selected.value;
          selected.parentElement.dispatchEvent(new Event('input', {bubbles: true}));
          selected.parentElement.dispatchEvent(new Event('change', {bubbles: true}));
        }
      }
      item.optionElements.forEach((control, index) => {
        if (!answer.selected_option_ids.includes(item.question.options[index]?.id)) return;
        if (control.matches('input[type="radio"],input[type="checkbox"]')) {
          control.checked = true;
          control.dispatchEvent(new Event('input', {bubbles: true}));
          control.dispatchEvent(new Event('change', {bubbles: true}));
        } else if (control.matches('[role="radio"],[role="checkbox"]') && control.tagName !== 'BUTTON') control.click();
      });
    }
  }
  function highlightByTexts(texts) {
    if (!texts?.length) return;
    const norm = s => (s || '').replace(/\s+/g, ' ').trim().toLowerCase();
    const targets = texts.map(norm).filter(Boolean);
    if (!targets.length) return;
    const candidates = [...document.querySelectorAll('label,[role="option"],[role="radio"],[role="checkbox"],button,[role="button"],li,div,span')];
    for (const targetText of targets) {
      const matches = candidates.filter(el => {
        if (el.closest('#uaqs-panel')) return false;
        const rect = el.getBoundingClientRect();
        if (!rect.width || !rect.height) return false;
        const t = norm(el.innerText || el.textContent);
        return t === targetText || (targetText.length >= 4 && t.includes(targetText) && t.length <= targetText.length + 20);
      });
      const deepest = matches.filter(el => !matches.some(other => other !== el && el.contains(other)));
      deepest.forEach(el => el.classList.add('uaqs-suggested'));
    }
  }
  function renderExtracted(items, settings, {single = false} = {}) {
    ensurePanel();
    const list = panel.querySelector('#uaqs-results');
    if (single) list.replaceChildren();
    if (!items?.length) {
      const el = document.createElement('section');
      el.textContent = 'No question found.';
      list.append(el);
      return;
    }
    items.forEach((item, index) => {
      const el = row(`ai-${index}-${item.question_text?.slice(0, 24) || index}`, single && index === 0);
      const result = document.createElement('p');
      if (item.status === 'error') result.textContent = `Error: ${item.error || 'Unknown error'}`;
      else {
        const prefix = item.status === 'uncertain' ? 'Uncertain: ' : '';
        const answerText = (item.selected_option_texts || []).join(', ') || item.text_answer || 'No answer';
        result.textContent = `${prefix}${answerText}`;
      }
      el.append(result);
      if (settings.highlights && item.status === 'solved') highlightByTexts(item.selected_option_texts);
    });
  }
  function clearAll() {
    document.querySelectorAll('.uaqs-suggested').forEach(el => el.classList.remove('uaqs-suggested'));
    panel?.remove(); panel = null;
  }
  return {state, render, renderExtracted, clearAll};
})();
