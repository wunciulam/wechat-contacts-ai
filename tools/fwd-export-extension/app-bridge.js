(() => {
  'use strict';
  if (window.top !== window) return;
  if (window.__fwdBridgeInstalled) return;
  window.__fwdBridgeInstalled = true;
  const mark = () => { try { document.documentElement.dataset.fwdBridge = '1'; } catch { /* loading */ } };
  mark();
  document.addEventListener('DOMContentLoaded', mark, {once: true});
  const relay = data => window.postMessage(data, window.location.origin);
  // The page must verify the extension is really alive: a stale dataset flag from a
  // removed extension must never be trusted. Only answer while this context is valid.
  const alive = () => {
    try { return Boolean(chrome.runtime?.id); } catch { return false; }
  };
  window.addEventListener('message', event => {
    if (event.source !== window || event.origin !== window.location.origin) return;
    const type = event.data?.type;
    if (type === 'FWD_BRIDGE_PING') {
      if (alive()) relay({type: 'FWD_BRIDGE_PONG', version: chrome.runtime.getManifest?.().version || ''});
      return;
    }
    if (type === 'FWD_EXPORT_NOW') {
      if (!alive()) return;
      try {
        chrome.runtime.sendMessage({type: 'FWD_EXPORT_NOW'}).then(response => {
          if (response?.status) relay({type: 'FWD_CAPTURE_STATUS', status: response.status});
          if (!response?.ok) relay({type: 'FWD_CAPTURE_STATUS', status: {phase: 'error', message: response?.error || '回传预览失败，请点重新尝试。'}});
        }).catch(error => relay({type: 'FWD_CAPTURE_STATUS', status: {phase: 'error', message: error?.message || '回传预览失败，请点重新尝试。'}}));
      } catch { /* Extension is gone. */ }
      return;
    }
    if (type === 'FWD_OPEN_EXTENSIONS') {
      if (!alive()) return;
      try {
        const pending = chrome.runtime.sendMessage({type: 'FWD_OPEN_EXTENSIONS'});
        pending?.then?.(() => relay({type: 'FWD_EXTENSIONS_OPENED'}));
        pending?.catch?.(() => {});
      } catch { /* Extension is gone. */ }
      return;
    }
    if (!['FWD_CAPTURE_REQUEST', 'FWD_CAPTURE_RETRY'].includes(type)) return;
    if (!alive()) {
      relay({type: 'FWD_CAPTURE_STATUS', status: {phase: 'error', message: 'FWD 采集助手已断开，请重新安装或刷新页面。'}});
      return;
    }
    try {
      const pending = chrome.runtime.sendMessage({type});
      if (!pending?.then) throw new Error('无法连接 FWD 采集助手。');
      pending.then(response => {
        if (response?.status) relay({type: 'FWD_CAPTURE_STATUS', status: response.status});
        if (!response?.ok) relay({type: 'FWD_CAPTURE_STATUS', status: {phase: 'error', message: response?.error || '无法连接 FWD 采集助手。'}});
      }).catch(error => relay({type: 'FWD_CAPTURE_STATUS', status: {phase: 'error', message: error?.message || '无法连接 FWD 采集助手。'}}));
    } catch (error) {
      relay({type: 'FWD_CAPTURE_STATUS', status: {phase: 'error', message: 'FWD 采集助手已断开，请重新安装或刷新页面。'}});
    }
  });
  chrome.runtime.onMessage.addListener(message => {
    if (message?.type === 'FWD_CAPTURE_STATUS' && message.status) {
      relay({type: 'FWD_CAPTURE_STATUS', status: message.status});
    }
    if (message?.type === 'FWD_IMPORT_PREVIEW' && message.payload) {
      relay({type: 'FWD_IMPORT_PREVIEW', payload: message.payload});
    }
  });
})();
