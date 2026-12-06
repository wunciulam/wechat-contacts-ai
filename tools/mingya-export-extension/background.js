'use strict';

const MINGYA_POLICY_URL = 'https://app.mingya.com.cn/salespolicy/#/policy-list-p';
const JOB_KEY = 'mingyaAutoCaptureJob';
let ticking = false;

async function getJob() {
  const stored = await chrome.storage.session.get(JOB_KEY);
  return stored[JOB_KEY] || null;
}
async function saveJob(job) {
  await chrome.storage.session.set({[JOB_KEY]: job});
}
function publicStatus(job) {
  if (!job) return {phase: 'error', message: '采集任务已结束，请重新打开。'};
  return {phase: job.phase, message: job.message, count: job.count || 0, total: job.total, detailDone: job.detailDone, failed: job.failed};
}
async function notifyApp(job) {
  if (!job?.appTabId) return;
  try {
    await chrome.tabs.sendMessage(job.appTabId, {type: 'MINGYA_CAPTURE_STATUS', status: publicStatus(job)});
  } catch { /* The BaoBao tab may have navigated or closed. */ }
}
async function updateJob(job, patch) {
  Object.assign(job, patch);
  await saveJob(job);
  await notifyApp(job);
  return job;
}
async function focusTab(tab) {
  await chrome.tabs.update(tab.id, {active: true});
  if (tab.windowId != null) await chrome.windows.update(tab.windowId, {focused: true});
}
async function openMingya(job) {
  let tab = null;
  try {
    const tabs = await chrome.tabs.query({url: 'https://app.mingya.com.cn/*'});
    tab = tabs[0] || null;
  } catch { /* Host permission still lets us create the page. */ }
  if (!tab) tab = await chrome.tabs.create({url: MINGYA_POLICY_URL, active: true});
  else {
    if (!String(tab.url || '').includes('/salespolicy/')) await chrome.tabs.update(tab.id, {url: MINGYA_POLICY_URL});
    await focusTab(tab);
  }
  job.mingyaTabId = tab.id;
  return updateJob(job, {
    phase: 'waiting_login',
    collectorStarted: false,
    message: '登录明亚并进入「保单」页后，采集会自动开始。'
  });
}
async function collectorSnapshot(tabId) {
  const results = await chrome.scripting.executeScript({
    target: {tabId, allFrames: true},
    world: 'MAIN',
    func: () => ({
      ready: document.documentElement.dataset.mingyaCollectorReady === '1',
      status: window.__mingyaExport?.status?.() || null
    })
  });
  return results.map(item => item.result).find(result => result?.status) || null;
}
async function startCollector(tabId) {
  await chrome.scripting.executeScript({
    target: {tabId, allFrames: true},
    world: 'MAIN',
    func: () => window.__mingyaExport?.start?.('all')
  });
}
async function exportCollector(tabId) {
  const results = await chrome.scripting.executeScript({
    target: {tabId, allFrames: true},
    world: 'MAIN',
    func: () => window.__mingyaExport?.export?.() || null
  });
  return results.map(item => item.result).find(Boolean) || null;
}
async function sendPreview(job, payload) {
  try {
    await chrome.tabs.get(job.appTabId);
  } catch {
    return updateJob(job, {phase: 'error', message: '保宝页面已关闭，这次采集结果未导入。'});
  }
  await chrome.scripting.executeScript({
    target: {tabId: job.appTabId},
    world: 'MAIN',
    func: payload => window.postMessage({type: 'MINGYA_IMPORT_PREVIEW', payload}, window.location.origin),
    args: [payload]
  });
  const tab = await chrome.tabs.get(job.appTabId);
  await focusTab(tab);
  return updateJob(job, {phase: 'done', message: '采集完成，已打开保宝预览。'});
}
async function tick() {
  if (ticking) return;
  ticking = true;
  try {
    const job = await getJob();
    if (!job || !['waiting_login', 'collecting'].includes(job.phase) || !job.mingyaTabId) return;
    let tab;
    try {
      tab = await chrome.tabs.get(job.mingyaTabId);
    } catch {
      return updateJob(job, {phase: 'error', message: '明亚页面已关闭，请重新尝试。'});
    }
    const snapshot = await collectorSnapshot(tab.id);
    const status = snapshot?.status;
    if (!snapshot?.ready || !status) {
      if (job.phase !== 'waiting_login') await updateJob(job, {
        phase: 'waiting_login',
        message: '登录明亚并进入「保单」页后，采集会自动开始。'
      });
      return;
    }
    if (!status.running && !job.collectorStarted) {
      await startCollector(tab.id);
      return updateJob(job, {
        phase: 'collecting',
        collectorStarted: true,
        message: '正在读取明亚保单和详情…',
        count: status.count,
        total: status.total,
        detailDone: status.detailDone,
        failed: status.failed
      });
    }
    const progress = {
      count: status.count,
      total: status.total,
      detailDone: status.detailDone,
      failed: status.failed
    };
    if (status.running) {
      return updateJob(job, {
        ...progress,
        phase: 'collecting',
        collectorStarted: true,
        message: status.message || '正在读取明亚保单和详情…'
      });
    }
    if (status.complete || status.count > 0) {
      const payload = await exportCollector(tab.id);
      if (payload?.records?.length) return sendPreview(job, payload);
    }
    if (/登录|失效|401|403/.test(status.message || '')) {
      return updateJob(job, {
        ...progress,
        phase: 'waiting_login',
        message: '登录已失效，请在明亚页面重新登录；进入保单页后会继续采集。'
      });
    }
    return updateJob(job, {
      ...progress,
      phase: 'error',
      message: status.message || '没有读到保单，请确认已进入明亚「保单」页。'
    });
  } catch (error) {
    const job = await getJob();
    if (job) await updateJob(job, {phase: 'error', message: error?.message || '采集连接中断，请重新尝试。'});
  } finally {
    ticking = false;
  }
}
async function requestCapture(appTabId) {
  const job = {
    id: crypto.randomUUID(),
    appTabId,
    mingyaTabId: null,
    phase: 'opening',
    message: '正在打开明亚保单页…',
    count: 0
  };
  await saveJob(job);
  await notifyApp(job);
  await openMingya(job);
  setTimeout(tick, 300);
  return job;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'MINGYA_CAPTURE_REQUEST' && sender.tab?.id) {
    requestCapture(sender.tab.id).then(job => sendResponse({ok: true, status: publicStatus(job)})).catch(error => sendResponse({ok: false, error: error.message}));
    return true;
  }
  if (message?.type === 'MINGYA_CAPTURE_RETRY') {
    getJob().then(async job => {
      if (!job) {
        const next = await requestCapture(sender.tab?.id);
        sendResponse({ok: true, status: publicStatus(next)});
        return;
      }
      await openMingya(job);
      sendResponse({ok: true, status: publicStatus(job)});
      setTimeout(tick, 300);
    }).catch(error => sendResponse({ok: false, error: error.message}));
    return true;
  }
  if (message?.type === 'MINGYA_AUTO_TICK') {
    tick();
    sendResponse({ok: true});
  }
  return false;
});

chrome.tabs.onUpdated.addListener((tabId, info) => {
  if (info.status === 'complete') tick();
});
chrome.tabs.onRemoved.addListener(async tabId => {
  const job = await getJob();
  if (job?.mingyaTabId === tabId && !['done', 'error'].includes(job.phase)) {
    await updateJob(job, {phase: 'error', message: '明亚页面已关闭，请重新尝试。'});
  }
});
chrome.runtime.onStartup.addListener(tick);
chrome.runtime.onInstalled.addListener(tick);
