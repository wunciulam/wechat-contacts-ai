'use strict';

importScripts('query-url.js');
const PORTAL_TABS = 'https://irisplus.fwd.com.hk/*';
const { QUERY_PATH, isQueryUrl } = FwdQueryUrl;
const JOB_KEY = 'fwdAutoCaptureJob';
let ticking = false, exporting = false;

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
function isLoginUrl(url) {
  const value = String(url || '');
  return /\/login(?:[/?]|$)/.test(value) || /logout/.test(value) || /^https:\/\/irisplus\.fwd\.com\.hk\/login\//.test(value);
}
const QUERY_URL = 'https://irisplus.fwd.com.hk' + QUERY_PATH;
async function ensureFwdAssist(tabId) {
  // Reused tabs may predate an extension update, so their content scripts can be
  // orphaned. Inject again; both scripts guard against duplicate installation.
  await chrome.scripting.executeScript({target: {tabId, allFrames: true}, world: 'MAIN', files: ['collector.js']}).catch(() => null);
  await chrome.scripting.executeScript({target: {tabId}, world: 'ISOLATED', files: ['auto.js']}).catch(() => null);
}
async function openFwd(job) {
  let tab = null;
  try {
    const tabs = await chrome.tabs.query({url: PORTAL_TABS});
    tab = tabs.find(item => isQueryUrl(item.url)) || tabs.find(item => !isLoginUrl(item.url)) || tabs[0] || null;
  } catch { /* Host permission still lets us create the page. */ }
  if (!tab) {
    tab = await chrome.tabs.create({url: QUERY_URL, active: true});
  } else {
    await focusTab(tab);
    // Always land on the policy enquiry page itself, without composing any filters.
    if (!isQueryUrl(tab.url) && !isLoginUrl(tab.url)) await chrome.tabs.update(tab.id, {url: QUERY_URL}).catch(() => null);
  }
  await ensureFwdAssist(tab.id);
  const onQueryPage = isQueryUrl(tab.url);
  const alreadySearched = onQueryPage && /[?&]searchSubmitTriggerOn=/.test(tab.url);
  job.fwdTabId = tab.id;
  return updateJob(job, {
    phase: onQueryPage ? 'opening' : 'waiting_login',
    collectorStarted: false,
    assistInjected: true,
    queryOpenedAt: onQueryPage ? Date.now() : null,
    searchedAt: alreadySearched ? Date.now() : (job.searchedAt || null),
    message: alreadySearched
      ? '已找到筛选后的查询结果，正在读取保单…'
      : onQueryPage
        ? '已打开 FWD 保单查询页，请筛选（如保單生效、投保人）并点「搜尋」。'
        : '正在打开 FWD 保单查询页…'
  });
}

function withTimeout(promise, ms, message) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}
// Some FWD pages contain restricted iframes; injecting into every frame can reject
// the whole call. Fall back to the main frame so one bad frame cannot stall capture.
async function injectCollector(tabId, injection) {
  try {
    return await chrome.scripting.executeScript({target: {tabId, allFrames: true}, world: 'MAIN', ...injection});
  } catch {
    return chrome.scripting.executeScript({target: {tabId}, world: 'MAIN', ...injection});
  }
}
async function collectorSnapshot(tabId) {
  const results = await injectCollector(tabId, {
    func: () => {
      if (!window.__fwdExport) return null;
      try { return {ready: true, status: window.__fwdExport.status()}; }
      catch { return null; }
    }
  });
  const statuses = results.map(r => r.result).filter(Boolean);
  return statuses.find(item => item.status?.ready) || statuses[0] || null;
}
async function startCollector(tabId) {
  await injectCollector(tabId, {func: () => window.__fwdExport?.start()});
}
async function exportCollector(tabId) {
  const results = await injectCollector(tabId, {func: () => window.__fwdExport?.export() || null});
  return results.map(r => r.result).find(Boolean) || null;
}
async function sendPreview(job, payload) {
  if (!job.appTabId) return updateJob(job, {phase: 'error', message: '找不到保宝页面，请重新尝试。'});
  let delivered = false;
  try {
    // The bridge relays the payload inside the page; avoids serialising a large
    // payload through scripting.executeScript arguments.
    await chrome.tabs.sendMessage(job.appTabId, {type: 'FWD_IMPORT_PREVIEW', payload});
    delivered = true;
  } catch { /* Bridge missing; fall back to a direct page message. */ }
  if (!delivered) {
    await chrome.scripting.executeScript({
      target: {tabId: job.appTabId}, world: 'MAIN',
      func: payload => window.postMessage({type: 'FWD_IMPORT_PREVIEW', payload}, window.location.origin),
      args: [payload]
    });
  }
  await chrome.tabs.update(job.appTabId, {active: true});
  return updateJob(job, {phase: 'done', message: '采集完成，已回到保宝预览。'});
}

async function tick() {
  if (ticking) return;
  ticking = true;
  try {
    const job = await getJob();
    if (!job || job.phase === 'done') return;
    const tab = await chrome.tabs.get(job.fwdTabId).catch(() => null);
    if (!tab) {
      if (job.phase !== 'error') await updateJob(job, {phase: 'error', message: 'FWD 页面已关闭，请重新尝试。'});
      return;
    }
    if (job.phase === 'error') {
      // The user may have applied the filter manually; if the page is now a valid
      // policy list, resume instead of staying on the error screen forever.
      if (!isQueryUrl(tab.url)) return;
      const snapshot = await withTimeout(collectorSnapshot(tab.id), 15000, '读取 FWD 页面状态超时，请点重新尝试。');
      if (!snapshot?.ready || !snapshot.status) return;
      await updateJob(job, {phase: 'opening', message: '已进入筛选后的保单页，正在继续采集…'});
    }
    if (!isQueryUrl(tab.url)) {
      const phase = 'waiting_login';
      const bareQuery = String(tab.url || '').includes(QUERY_PATH);
      const message = isLoginUrl(tab.url)
        ? '请在 FWD 完成登录；登录后打开「保單/客戶查詢」，筛选（如保單生效、投保人）并点「搜尋」。'
        : bareQuery
          ? '页面还没有识别到账号。请从 FWD 菜单重新进入「保單/客戶查詢」，筛选并点「搜尋」。'
          : '请在 FWD「保單/客戶查詢」页面筛选（如保單生效、投保人）并点「搜尋」；结果出来后会自动读取。';
      if (job.phase !== phase || job.message !== message) await updateJob(job, {phase, message});
      return;
    }
    if (!job.assistInjected) {
      await ensureFwdAssist(tab.id);
      await updateJob(job, {assistInjected: true});
    }
    if (!job.searchedAt && /[?&]searchSubmitTriggerOn=/.test(tab.url)) {
      await updateJob(job, {searchedAt: Date.now()});
    }
    // Do not read default filters on page load: wait until the user clicks 搜尋
    // or the page already carries a submitted search.
    if (!job.searchedAt) {
      const phase = 'waiting_login';
      const message = '请在 FWD 完成筛选（如保單生效、投保人），点击「搜尋」后会自动读取。';
      if (job.phase !== phase || job.message !== message) await updateJob(job, {phase, message});
      return;
    }
    // The representative filtered and searched manually; read whatever the page shows.
    if (!job.queryOpenedAt || job.phase === 'waiting_login') {
      await updateJob(job, {
        phase: 'opening',
        collectorStarted: false,
        queryOpenedAt: Date.now(),
        message: '已进入 FWD 查询页，正在读取保单…'
      });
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
    if (!exporting && (status.complete || status.count > 0)) {
      exporting = true;
      try {
        const payload = await withTimeout(exportCollector(tab.id), 20000, '导出 FWD 采集结果超时，请点重新尝试。');
        if (payload?.records?.length) return await withTimeout(sendPreview(job, payload), 30000, '回传 FWD 预览超时，请点重新尝试。');
      } finally {
        exporting = false;
      }
    }
    if (/登录|失效|401|403/.test(status.message || '')) {
      return updateJob(job, {...progress, phase: 'waiting_login', message: '登录已失效，请在 FWD 页面重新登录；进入查询页后会继续采集。'});
    }
    return updateJob(job, {...progress, phase: 'error', message: status.message || '没有读到保单，请确认已进入 FWD「保單及客戶」查询页。'});
  } catch (error) {
    const job = await getJob();
    const raw = error?.message || '';
    const message = /navigation rejected/i.test(raw)
      ? 'FWD 页面跳转被浏览器拦截，请保持 FWD 标签页打开后点“重新尝试”。'
      : raw || '采集连接中断，请重新尝试。';
    if (job) await updateJob(job, {phase: 'error', message});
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

async function injectBridgeIntoOpenTabs() {
  const tabs = await chrome.tabs.query({url: [
    'https://baobao-46d.pages.dev/*',
    'https://*.baobao-46d.pages.dev/*',
    'https://insurance-rose-seven.vercel.app/*',
    'http://localhost/*',
    'http://127.0.0.1/*'
  ]}).catch(() => []);
  await Promise.all(tabs.map(tab => tab.id == null ? null : chrome.scripting.executeScript({
    target: {tabId: tab.id},
    files: ['app-bridge.js'],
    world: 'ISOLATED'
  }).catch(() => null)));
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
  if (message?.type === 'FWD_SEARCH_CLICKED') {
    getJob().then(async job => {
      if (job) {
        await updateJob(job, {searchedAt: Date.now()});
        setTimeout(tick, 300);
      }
      sendResponse({ok: true});
    }).catch(() => sendResponse({ok: false}));
    return true;
  }
  if (message?.type === 'FWD_EXPORT_NOW') {
    (async () => {
      if (exporting) return sendResponse({ok: true});
      const job = await getJob();
      if (!job || !job.fwdTabId) return sendResponse({ok: false});
      exporting = true;
      try {
        const payload = await withTimeout(exportCollector(job.fwdTabId), 20000, '导出 FWD 采集结果超时，请点重新尝试。');
        if (!payload?.records?.length) throw new Error('没有可回传的采集结果，请点重新尝试。');
        await withTimeout(sendPreview(job, payload), 30000, '回传 FWD 预览超时，请点重新尝试。');
        sendResponse({ok: true, status: publicStatus(job)});
      } catch (error) {
        const message = error?.message || '回传预览失败，请点重新尝试。';
        await updateJob(job, {phase: 'error', message});
        sendResponse({ok: false, error: message});
      } finally { exporting = false; }
    })();
    return true;
  }
  if (message?.type === 'FWD_OPEN_EXTENSIONS') {
    chrome.tabs.create({url: 'chrome://extensions'}).then(() => sendResponse({ok: true})).catch(error => sendResponse({ok: false, error: error.message}));
    return true;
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
chrome.runtime.onInstalled.addListener(() => {
  injectBridgeIntoOpenTabs();
  tick();
});
