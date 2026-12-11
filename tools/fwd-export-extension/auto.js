(() => {
  'use strict';
  if (window.top !== window) return;
  let timer = null;
  const ping = () => {
    try {
      const sent = chrome.runtime.sendMessage({type: 'FWD_AUTO_TICK'});
      if (sent?.catch) sent.catch(() => {});
    } catch {
      if (timer) clearInterval(timer);
      timer = null;
    }
  };
  const start = () => {
    try { document.documentElement.dataset.fwdAuto = '1'; } catch { /* loading */ }
    ping();
    timer = setInterval(ping, 1000);
    window.addEventListener('focus', ping);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) ping(); });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'session' && changes.fwdAutoCaptureJob) ping();
    });
    // Capture only starts after the representative runs their own search.
    document.addEventListener('click', event => {
      const target = event.target instanceof Element ? event.target.closest('button,a,[role="button"],input[type="submit"]') : null;
      if (!target) return;
      const label = String(target.textContent || target.value || '').trim();
      if (!/搜尋|搜索|Search/i.test(label)) return;
      try { chrome.runtime.sendMessage({type: 'FWD_SEARCH_CLICKED'}).catch(() => {}); } catch { /* page unloading */ }
    }, true);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once: true});
  else start();
})();
