(() => {
  'use strict';
  if (window.top !== window) return;
  const mark = () => { try { document.documentElement.dataset.mingyaBridge = '1'; } catch { /* loading */ } };
  mark();
  document.addEventListener('DOMContentLoaded', mark, {once: true});
  const relay = data => window.postMessage(data, window.location.origin);
  window.addEventListener('message', event => {
    if (event.source !== window || event.origin !== window.location.origin) return;
    const type = event.data?.type;
    if (!['MINGYA_CAPTURE_REQUEST', 'MINGYA_CAPTURE_RETRY'].includes(type)) return;
    chrome.runtime.sendMessage({type}).then(response => {
      if (response?.status) relay({type: 'MINGYA_CAPTURE_STATUS', status: response.status});
      if (!response?.ok) relay({type: 'MINGYA_CAPTURE_STATUS', status: {phase: 'error', message: response?.error || '无法连接采集助手。'}});
    }).catch(error => relay({type: 'MINGYA_CAPTURE_STATUS', status: {phase: 'error', message: error?.message || '无法连接采集助手。'}}));
  });
  chrome.runtime.onMessage.addListener(message => {
    if (message?.type === 'MINGYA_CAPTURE_STATUS' && message.status) {
      relay({type: 'MINGYA_CAPTURE_STATUS', status: message.status});
    }
  });
})();
