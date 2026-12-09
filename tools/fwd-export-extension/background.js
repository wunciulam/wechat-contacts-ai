'use strict';

const FWD_PORTAL_URL = 'https://irisplus.fwd.com.hk/';
const FWD_QUERY_URL = 'https://irisplus.fwd.com.hk/customer-and-policy-enquiry-zh/aes/policy-and-customer-v2?relation=PH&policy_status_key=G1';
const PORTAL_TABS = 'https://irisplus.fwd.com.hk/*';
const QUERY_PATH = '/customer-and-policy-enquiry-zh/aes/policy-and-customer-v2';
const JOB_KEY = 'fwdAutoCaptureJob';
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
    await chrome.tabs.sendMessage(job.appTabId, {type: 'FWD_CAPTURE_STATUS', status: publicStatus(job)});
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
function isQueryUrl(url) {
  return String(url || '').includes(QUERY_PATH) && /[?&]agent_id=/.test(String(url || ''));
}
function isLoginUrl(url) {
  const value = String(url || '');
  return /\/login(?:[/?]|$)/.test(value) || /logout/.test(value) || /^https:\/\/irisplus\.fwd\.com\.hk\/login\//.test(value);
}
async function openFwd(job) {
  let tab = null;
  try {
    const tabs = await chrome.tabs.query({url: PORTAL_TABS});
    tab = tabs.find(item => isQueryUrl(item.url)) || tabs.find(item => !isLoginUrl(item.url)) || tabs[0] || null;
  } catch { /* Host permission still lets us create the page. */ }
  if (!tab) tab = await chrome.tabs.create({url: FWD_QUERY_URL, active: true});
  else await focusTab(tab);
  const query = isQueryUrl(tab.url);
  job.fwdTabId = tab.id;
  return updateJob(job, {
    phase: query ? 'opening' : 'waiting_login',
    collectorStarted: false,
    queryOpenedAt: query ? Date.now() : null,
    message: query
      ? '已找到 FWD 查询页，正在读取正式保单…'
      : '正在打开 FWD 正式保单查询页；登录后会自动开始采集。'
  });
}

async function collectorSnapshot(tabId) {
  const results = await chrome.scripting.executeScript({
    target: {tabId, allFrames: true, world: 'MAIN'},
    func: () => {
      if (!window.__fwdExport) return null;
      try { return {ready: true, status: window.__fwdExport.status()}; }
      catch { return null; }
    }
  });
  return results.map(r => r.result).find(Boolean) || null;
}
async function startCollector(tabId) {
  await chrome.scripting.executeScript({
    target: {tabId, allFrames: true, world: 'MAIN'},
    func: () => window.__fwdExport?.start()
  });
}
async function exportCollector(tabId) {
  const results = await chrome.scripting.executeScript({
    target: {tabId, allFrames: true, world: 'MAIN'},
    func: () => window.__fwdExport?.export() || null
  });
  return results.map(r => r.result).find(Boolean) || null;
}
async function sendPreview(job, payload) {
  if (!job.appTabId) return updateJob(job, {phase: 'error', message: '找不到保宝页面，请重新尝试。'});
  try {
    await chrome.tabs.sendMessage(job.appTabId, {type: 'FWD_IMPORT_PREVIEW', payload});
  } catch {
    // App bridge on BaoBao relays status only; preview is sent directly via page message below.
  }
  await chrome.scripting.executeScript({
    target: {tabId: job.appTabId, world: 'MAIN'},
    func: payload => window.postMessage({type: 'FWD_IMPORT_PREVIEW', payload}, window.location.origin),
    args: [payload]
  });
  await chrome.tabs.update(job.appTabId, {active: true});
  return updateJob(job, {phase: 'done', message: '采集完成，已回到保宝预览。'});
}

async function tick() {
  if (ticking) return;
  ticking = true;
  try {
    const job = await getJob();
    if (!job || job.phase === 'done' || job.phase === 'error') return;
    const tab = await chrome.tabs.get(job.fwdTabId).catch(() => null);
    if (!tab) {
      await updateJob(job, {phase: 'error', message: 'FWD 页面已关闭，请重新尝试。'});
      return;
    }
    if (isQueryUrl(tab.url)) {
      if (!job.queryOpenedAt) {
        await updateJob(job, {
          phase: 'opening',
          collectorStarted: false,
          queryOpenedAt: Date.now(),
          message: '已进入 FWD 查询页，正在读取正式保单…'
        });
      }
    } else {
      const phase = isLoginUrl(tab.url) ? 'waiting_login' : 'waiting_login';
      const message = '请登录 FWD 並进入「保單及客戶」查询页；进入后会开始采集。';
      if (job.phase !== phase || job.message !== message) await updateJob(job, {phase, message});
      return;
    }
    const snapshot = await collectorSnapshot(tab.id);
    const status = snapshot?.status;
    if (!snapshot?.ready || !status) {
      const waitingLong = job.queryOpenedAt && Date.now() - job.queryOpenedAt > 30000;
      const phase = waitingLong ? 'error' : 'opening';
      const message = waitingLong
        ? '查询页没有加载出可采集数据，请刷新 FWD 查询页后再试。'
        : '正在加载 FWD 查询页，加载完成后会自动开始采集。';
      if (job.phase !== phase || job.message !== message) await updateJob(job, {phase, message});
      return;
    }
    if (!status.running && !job.collectorStarted) {
      await startCollector(tab.id);
      return updateJob(job, {
        phase: 'collecting',
        collectorStarted: true,
        message: '正在读取 FWD 正式保单和详情…',
        count: status.count, total: status.total, detailDone: status.detailDone, failed: status.failed
      });
    }
    const progress = {count: status.count, total: status.total, detailDone: status.detailDone, failed: status.failed};
    if (status.running) {
      return updateJob(job, {...progress, phase: 'collecting', collectorStarted: true, message: status.message || '正在读取 FWD 正式保单和详情…'});
    }
    if (status.complete || status.count > 0) {
      const payload = await exportCollector(tab.id);
      if (payload?.records?.length) return sendPreview(job, payload);
    }
    if (/登录|失效|401|403/.test(status.message || '')) {
      return updateJob(job, {...progress, phase: 'waiting_login', message: '登录已失效，请在 FWD 页面重新登录；进入查询页后会继续采集。'});
    }
    return updateJob(job, {...progress, phase: 'error', message: status.message || '没有读到保单，请确认已进入 FWD「保單及客戶」查询页。'});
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
    fwdTabId: null,
    phase: 'opening',
    message: '正在打开 FWD 系統…',
    queryOpenedAt: null,
    collectorStarted: false,
    count: 0
  };
  await saveJob(job);
  await notifyApp(job);
  await openFwd(job);
  setTimeout(tick, 300);
  return job;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'FWD_CAPTURE_REQUEST' && sender.tab?.id) {
    requestCapture(sender.tab.id).then(job => sendResponse({ok: true, status: publicStatus(job)})).catch(error => sendResponse({ok: false, error: error.message}));
    return true;
  }
  if (message?.type === 'FWD_CAPTURE_RETRY') {
    getJob().then(async job => {
      if (!job) {
        const next = await requestCapture(sender.tab?.id);
        sendResponse({ok: true, status: publicStatus(next)});
        return;
      }
      await openFwd(job);
      sendResponse({ok: true, status: publicStatus(job)});
      setTimeout(tick, 300);
    }).catch(error => sendResponse({ok: false, error: error.message}));
    return true;
  }
  if (message?.type === 'FWD_AUTO_TICK') {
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
  if (job?.fwdTabId === tabId && !['done', 'error'].includes(job.phase)) {
    await updateJob(job, {phase: 'error', message: 'FWD 页面已关闭，请重新尝试。'});
  }
});
chrome.runtime.onStartup.addListener(tick);
chrome.runtime.onInstalled.addListener(tick);
