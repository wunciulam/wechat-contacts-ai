(() => {
  'use strict';
  if (window.top !== window) return;
  if (window.__fwdBridgeInstalled) return;
  window.__fwdBridgeInstalled = true;
  const mark = () => { try { document.documentElement.dataset.fwdBridge = '1'; } catch { /* loading */ } };
  mark();
  document.addEventListener('DOMContentLoaded', mark, {once: true});
  const relay = data => window.postMessage(data, window.location.origin);
  window.addEventListener('message', event => {
    if (event.source !== window || event.origin !== window.location.origin) return;
    const type = event.data?.type;
    if (!['FWD_CAPTURE_REQUEST', 'FWD_CAPTURE_RETRY'].includes(type)) return;
    chrome.runtime.sendMessage({type}).then(response => {
      if (response?.status) relay({type: 'FWD_CAPTURE_STATUS', status: response.status});
      if (!response?.ok) relay({type: 'FWD_CAPTURE_STATUS', status: {phase: 'error', message: response?.error || '无法连接 FWD 采集助手。'}});
    }).catch(error => relay({type: 'FWD_CAPTURE_STATUS', status: {phase: 'error', message: error?.message || '无法连接 FWD 采集助手。'}}));
  });
  chrome.runtime.onMessage.addListener(message => {
    if (message?.type === 'FWD_CAPTURE_STATUS' && message.status) {
      relay({type: 'FWD_CAPTURE_STATUS', status: message.status});
    }
  });
})();
