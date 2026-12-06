(() => {
  'use strict';
  if (window.top !== window) return;
  const JOB_KEY = 'mingyaAutoCaptureJob';
  const ping = async () => {
    const stored = await chrome.storage.session.get(JOB_KEY).catch(() => ({}));
    const job = stored[JOB_KEY];
    if (!job || !['waiting_login', 'collecting'].includes(job.phase)) return;
    await chrome.runtime.sendMessage({type: 'MINGYA_AUTO_TICK'}).catch(() => {});
  };
  const start = () => {
    ping();
    setInterval(() => { if (!document.hidden) ping(); }, 1000);
    window.addEventListener('focus', ping);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) ping(); });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'session' && changes[JOB_KEY]) ping();
    });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once: true});
  else start();
})();
