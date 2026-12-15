'use strict';

const MINGYA_WORKBENCH_URL = 'https://d.mingya.com.cn/workbench-web/#/workBench/myTask/index';
const WORKBENCH_TABS = 'https://d.mingya.com.cn/workbench-web/*';
const POLICY_TABS = 'https://app.mingya.com.cn/salespolicy/*';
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
function isWorkbenchUrl(url) {
  return /^https:\/\/d\.mingya\.com\.cn\/workbench-web\//.test(String(url || ''));
}
function isPolicyUrl(url) {
  return /^https:\/\/app\.mingya\.com\.cn\/salespolicy\//.test(String(url || ''));
}
function isLoginUrl(url) {
  const value = String(url || '');
  return /^https:\/\/m\.mingya\.com\.cn\//.test(value) || /#\/login(?:[/?]|$)/.test(value);
}
async function openMingya(job) {
  let tab = null;
  try {
    const tabs = await chrome.tabs.query({url: WORKBENCH_TABS});
    tab = tabs.find(item => !isLoginUrl(item.url)) || tabs[0] || null;
  } catch { /* Host permission still lets us create the page. */ }
  if (!tab) {
    try {
      const tabs = await chrome.tabs.query({url: POLICY_TABS});
      tab = tabs.find(item => /[?&]erpToken=/.test(String(item.url || '')) && /[?&]appToken=/.test(String(item.url || ''))) || null;
    } catch { /* A workbench tab can still be created below. */ }
  }
  if (!tab) tab = await chrome.tabs.create({url: MINGYA_WORKBENCH_URL, active: true});
  else await focusTab(tab);
  const workbench = isWorkbenchUrl(tab.url);
  const policy = isPolicyUrl(tab.url);
  job.mingyaTabId = tab.id;
  return updateJob(job, {
    phase: policy ? 'opening' : 'waiting_login',
    collectorStarted: false,
    policyOpenedAt: policy ? Date.now() : null,
    message: policy
      ? '已找到登录后的明亚保单页，正在读取…'
      : workbench
        ? '请在明亚工作台登录；登录后会自动打开「保单」并采集。'
        : '正在打开明亚工作台…'
  });
}
async function prepareWorkbench(tabId) {
  const results = await chrome.scripting.executeScript({
    target: {tabId},
    func: () => {
      const href = String(location.href);
      const loginVisible = !!document.querySelector('input[type="password"]') || /用户名密码登录/.test(document.body?.innerText || '');
      const policyUrl = Array.from(document.querySelectorAll('iframe')).map(frame => frame.src).find(src => {
        try {
          const url = new URL(src);
          const hashQuery = new URLSearchParams(url.hash.split('?')[1] || '');
          return url.hostname === 'app.mingya.com.cn' && url.pathname.startsWith('/salespolicy/') &&
            (url.searchParams.has('erpToken') || hashQuery.has('erpToken')) &&
            (url.searchParams.has('appToken') || hashQuery.has('appToken'));
        } catch { return false; }
      }) || '';
      let clicked = false;
      if (!policyUrl && !loginVisible) {
        const visible = element => {
          const rect = element.getBoundingClientRect();
          const style = getComputedStyle(element);
          return rect.width > 1 && rect.height > 1 && style.display !== 'none' && style.visibility !== 'hidden';
        };
        const candidates = Array.from(document.querySelectorAll('button,a,li,[role="tab"],[role="button"],.el-tabs__item,span,div'))
          .filter(element => element.textContent?.trim() === '保单' && visible(element))
          .map(element => element.closest('button,a,li,[role="tab"],[role="button"],.el-tabs__item') || element)
          .filter((element, index, list) => list.indexOf(element) === index)
          .sort((a, b) => {
            const left = a.getBoundingClientRect(), right = b.getBoundingClientRect();
            return left.width * left.height - right.width * right.height;
          });
        if (candidates[0]) {
          candidates[0].click();
          clicked = true;
        }
      }
      return {loggedIn: !/userName|username|account|accountName/.test(href) && !loginVisible && !(/#\/login(?:[/?]|$)/.test(href)), policyUrl, clicked};
    }
  });
  return results[0]?.result || {loggedIn: false, policyUrl: '', clicked: false};
}
async function preparePolicyFrame(tabId) {
  const results = await chrome.scripting.executeScript({
    target: {tabId, allFrames: true},
    world: 'MAIN',
    func: () => {
      if (location.hostname !== 'app.mingya.com.cn') return {ready: false, clicked: false};
      if (window.__mingyaExport?.status?.().ready) return {ready: true, clicked: false};
      const visible = element => {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return rect.width > 1 && rect.height > 1 && style.display !== 'none' && style.visibility !== 'hidden';
      };
      const candidate = Array.from(document.querySelectorAll('.van-tab,[role="tab"]'))
        .find(element => element.textContent?.trim() === '保单' && visible(element));
      if (candidate) candidate.click();
      return {ready: false, clicked: !!candidate};
    }
  });
  return results.map(item => item.result).find(result => result?.ready || result?.clicked) || {ready: false, clicked: false};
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
  // A workbench tab can host several Mingya frames; pick the frame that
  // actually observed the policy list instead of whichever result happens first.
  const items = results.map(item => item.result).filter(result => result?.status);
  if (!items.length) return null;
  return items.find(item => item.ready && (item.status.running || item.status.startedAt || item.status.finishedAt))
    || items.find(item => item.ready)
    || items.find(item => item.status.running || item.status.startedAt || item.status.finishedAt)
    || items[0];
}
async function startCollector(tabId) {
  // Frames without a learned policy endpoint must not fail the whole injection;
  // only the frame that observed pageList has a recipe to start from.
  await chrome.scripting.executeScript({
    target: {tabId, allFrames: true},
    world: 'MAIN',
    func: () => {
      if (!window.__mingyaExport?.status?.().ready) return {started: false};
      try {
        window.__mingyaExport.start('all');
        return {started: true};
      } catch (error) {
        return {started: false, error: error.message};
      }
    }
  });
}
async function exportCollector(tabId) {
  const results = await chrome.scripting.executeScript({
    target: {tabId, allFrames: true},
    world: 'MAIN',
    func: () => {
      try { return window.__mingyaExport?.export?.() || null; } catch { return null; }
    }
  });
  return results.map(item => item.result).find(result => result?.records) || null;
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
    if (!job || !['opening', 'waiting_login', 'collecting'].includes(job.phase) || !job.mingyaTabId) return;
    let tab;
    try {
      tab = await chrome.tabs.get(job.mingyaTabId);
    } catch {
      return updateJob(job, {phase: 'error', message: '明亚页面已关闭，请重新尝试。'});
    }
    if (isLoginUrl(tab.url)) {
      return updateJob(job, {
        phase: 'waiting_login',
        message: '请在明亚完成登录；登录后会自动进入「保单」并继续采集。'
      });
    }
    if (isWorkbenchUrl(tab.url)) {
      const workbench = await prepareWorkbench(tab.id);
      if (workbench.policyUrl) {
        if (!job.policyOpenedAt) {
          await updateJob(job, {
            phase: 'opening',
            collectorStarted: false,
            policyOpenedAt: Date.now(),
            message: '已登录明亚，正在读取「保单」…'
          });
        }
      } else {
        const phase = workbench.loggedIn ? 'opening' : 'waiting_login';
        const message = workbench.loggedIn
          ? workbench.clicked
            ? '已登录明亚，正在打开「保单」…'
            : '已登录明亚，正在等待工作台加载「保单」入口…'
          : '请在明亚工作台完成登录；登录后会自动打开「保单」并采集。';
        if (job.phase !== phase || job.message !== message) await updateJob(job, {phase, message});
        return;
      }
    }
    const snapshot = await collectorSnapshot(tab.id);
    const status = snapshot?.status;
    if (!snapshot?.ready || !status) {
      const policyFrame = await preparePolicyFrame(tab.id);
      const waitingLong = job.policyOpenedAt && Date.now() - job.policyOpenedAt > 20000;
      const phase = waitingLong ? 'error' : 'opening';
      const message = waitingLong
        ? '保单页没有加载出可采集数据，请重新从明亚工作台打开「保单」后再试。'
        : policyFrame.clicked
          ? '已进入明亚，正在打开「保单」列表…'
          : '正在加载明亚「保单」，加载完成后会自动开始采集。';
      if (job.phase !== phase || job.message !== message) await updateJob(job, {phase, message});
      return;
    }
    // A reloaded page or iframe creates a fresh collector instance that has
    // never started (no startedAt/finishedAt); restart it even though the job
    // already started an earlier instance, otherwise the capture stalls at 0.
    const freshInstance = !status.startedAt && !status.finishedAt;
    if (!status.running && (freshInstance || !job.collectorStarted)) {
      const restarts = (job.restarts || 0) + 1;
      if (restarts > 8) {
        return updateJob(job, {
          phase: 'error',
          restarts,
          message: '明亚保单页反复刷新或跳转，采集没有完成。请回到明亚「保单」列表，点浏览器工具栏的采集助手手动采集。'
        });
      }
      await startCollector(tab.id);
      return updateJob(job, {
        phase: 'collecting',
        collectorStarted: true,
        restarts,
        collectStartedAt: Date.now(),
        message: '正在读取明亚保单和详情…',
        count: status.count,
        total: status.total,
        detailDone: status.detailDone,
        failed: status.failed
      });
    }
    // Guard against a silently stuck capture: no progress for 90s means the
    // collector cannot read the list; surface the endpoint so it can be fixed.
    if (status.running && status.count === 0 && job.collectStartedAt &&
        Date.now() - job.collectStartedAt > 150000) {
      return updateJob(job, {
        phase: 'error',
        message: `采集超过 150 秒没有读到任何保单（接口 ${status.apiBase || '未知'}，${status.confirmed ? '参数已确认' : '参数未确认'}）。请回明亚「保单」页手动确认能显示列表后重试；若仍失败请截图弹窗提示反馈。`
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
      message: status.count === 0
        ? `没有读到保单（接口 ${status.apiBase || '未知'}，${status.confirmed ? '参数已确认' : '参数未确认'}）：${status.message || '请确认已进入明亚「保单」页，并能看到保单列表。'}`
        : (status.message || '没有读到保单，请确认已进入明亚「保单」页。')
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
    message: '正在打开明亚工作台…',
    policyOpenedAt: null,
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
