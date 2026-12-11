(function() {
  'use strict';

  const panel = document.querySelector('[data-pledge-confirmation]');
  if (!panel) return;
  const params = new URLSearchParams(window.location.search);
  const orderId = params.get('orderId') || '';
  const workerBase = panel.dataset.workerBase;
  const retry = panel.querySelector('[data-pledge-confirmation-retry]');
  const title = panel.querySelector('h1[data-delayed]');
  const checkingTitle = title?.textContent;
  const message = panel.querySelector('[data-pledge-confirmation-message]');
  const help = panel.querySelector('[data-pledge-confirmation-help]');
  const spinner = panel.querySelector('.pledge-confirmation-spinner');
  const reference = panel.querySelector('[data-pledge-confirmation-reference]');
  reference.textContent = orderId;
  let sessionId = params.get('session_id') || '';
  let checking = false;
  function readStored(key) {
    try {
      const entry = JSON.parse(sessionStorage.getItem(key) || 'null');
      return entry && Date.now() - entry.savedAt < 86400000 ? entry.value : '';
    } catch (_error) { return ''; }
  }
  if (!sessionId) {
    try {
      const pending = JSON.parse(readStored('pool_checkout_confirmation') || 'null');
      if (pending?.orderId === orderId) sessionId = pending.sessionId || '';
    } catch (_error) {}
  }
  if (sessionId && /^pool-intent-[a-zA-Z0-9-]+$/.test(orderId)) {
    try { sessionStorage.setItem('pool_checkout_confirmation', JSON.stringify({ value: JSON.stringify({ orderId, sessionId }), savedAt: Date.now() })); } catch (_error) {}
  }
  if (params.has('session_id')) {
    params.delete('session_id');
    window.history.replaceState(null, '', `${window.location.pathname}?${params}`);
  }
  function confirmed() {
    panel.hidden = true;
    document.querySelector('[data-pledge-confirmed]').hidden = false;
    try {
      sessionStorage.setItem('pool_confirmed_pledge', JSON.stringify({ value: orderId, savedAt: Date.now() }));
      if (JSON.parse(readStored('pool_checkout_confirmation') || 'null')?.orderId === orderId) {
        sessionStorage.removeItem('pool_checkout_confirmation');
      }
    } catch (_error) {}
    window.__poolPledgeConfirmedOrderId = orderId;
    window.dispatchEvent(new CustomEvent('pool:pledge-confirmed', { detail: { orderId } }));
    try {
      for (let index = localStorage.length - 1; index >= 0; index -= 1) {
        const key = localStorage.key(index) || '';
        if (key.startsWith('pool_stats_') || key.startsWith('pool_inventory_') || key.startsWith('pool_add_on_inventory')) localStorage.removeItem(key);
      }
    } catch (_error) {}
  }
  async function readStatus(path, init) {
    try {
      const response = await fetch(workerBase + path, { ...init, cache: 'no-store', signal: AbortSignal.timeout(8000) });
      const payload = await response.json();
      const retryable = payload.retryable ?? (payload.status === 'open');
      return {
        saved: response.ok && payload.orderId === orderId && payload.persisted === true,
        stop: response.status === 400 || response.status === 429 || (response.status === 409 && !retryable)
      };
    } catch (_error) { return { saved: false }; }
  }

  async function check() {
    if (checking) return;
    checking = true;
    retry.disabled = true;
    if (title) title.textContent = checkingTitle;
    if (spinner) spinner.hidden = false;
    if (help) help.hidden = true;
    if (message) message.textContent = message.dataset.checking;
    const delayNotice = window.setTimeout(() => {
      if (title) title.textContent = title.dataset.delayed;
      if (message?.dataset.continuing) message.textContent = message.dataset.continuing;
    }, 20_000);
    try {
      if (!/^pool-intent-[a-zA-Z0-9-]+$/.test(orderId) || !workerBase) return;
      if (readStored('pool_confirmed_pledge') === orderId) { confirmed(); return; }
      for (const delay of [0, 750, 1500]) {
        if (delay) await new Promise(resolve => setTimeout(resolve, delay));
        let completion;
        if (sessionId) {
          completion = await readStatus('/checkout-intent/complete', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orderId, sessionId })
          });
          if (completion.saved) { confirmed(); return; }
        }
        const summary = await readStatus('/checkout-intent/summary?orderId=' + encodeURIComponent(orderId));
        if (summary.saved) { confirmed(); return; }
        if (summary.stop || completion?.stop) break;
      }
    } finally {
      window.clearTimeout(delayNotice);
      checking = false;
      retry.disabled = false;
      if (spinner) spinner.hidden = true;
      if (!panel.hidden) {
        if (title) title.textContent = title.dataset.delayed;
        if (message) message.textContent = message.dataset.waiting;
        if (help) help.hidden = false;
      }
    }
  }
  retry.addEventListener('click', check);
  void check();
})();
