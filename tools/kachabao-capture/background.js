// Only a request initiated in an existing, approved BaoBao tab can collect.
const KACHA_ORDER = 'https://www.kachabao.com/index/pcHome/order';
const isBaoBao = (value) => {
  try {
    const u = new URL(value);
    return u.origin === 'https://baobao-46d.pages.dev' ||
      ['http://127.0.0.1:4197','http://localhost:4197'].includes(u.origin);
  } catch { return false; }
};
const isOrder = (value) => {
  try {
    const u = new URL(value);
    return u.origin === 'https://www.kachabao.com' && u.pathname.replace(/\/$/, '') === '/index/pcHome/order';
  } catch { return false; }
};
const isRequestId = (s) => typeof s === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(s);
const active = new Set();
const pause = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function checkCollector(tabId) {
  try {
    const result = await chrome.tabs.sendMessage(tabId,{type:'BAOBAO_KCB_COLLECTOR_PING'},{frameId:0});
    return result?.type==='BAOBAO_KCB_COLLECTOR_PONG' && result.ready===true &&
      result.version===chrome.runtime.getManifest().version;
  } catch { return false; }
}

async function collect() {
  let tabs = await chrome.tabs.query({url:'https://www.kachabao.com/index/pcHome/order*'});
  tabs = tabs.filter(tab => isOrder(tab.url));
  if (tabs.length > 1) throw new Error('检测到多个咔嚓保订单页，请只保留当前要采集的账号订单页后重试。');
  let tab = tabs[0];
  if (!tab) tab = await chrome.tabs.create({url:KACHA_ORDER,active:false});
  let readerReady = false;
  let sawOrder = false;
  let lastReaderFailure = false;
  let injectionAttempts = 0;
  for (let i=0;i<30;i++) {
    let latest;
    try { latest=await chrome.tabs.get(tab.id); }
    catch { throw new Error('咔嚓保订单标签页已关闭，请重新打开后再采集。'); }
    if (!isOrder(latest.url)) {
      if(latest.status==='complete' && latest.url && latest.url!=='about:blank') {
        await chrome.tabs.update(tab.id,{active:true});
        throw new Error('当前未停留在咔嚓保投保订单页，请打开投保订单页后再采集。');
      }
      await pause(500);
      continue;
    }
    sawOrder = true;
    // Probe first (no order data), then recover missing or stale content scripts.
    // This handles existing tabs after extension installation/reload and SPA
    // route changes without ever refreshing or altering the user's filters.
    readerReady=await checkCollector(tab.id);
    if (readerReady) break;
    if(injectionAttempts<3 && (latest.status==='complete'||i>=2)) {
      injectionAttempts++;
      try {
        await chrome.scripting.executeScript({
          target:{tabId:tab.id,frameIds:[0]},files:['collector.js'],injectImmediately:true,
        });
        readerReady=await checkCollector(tab.id);
        if(readerReady)break;
      } catch { lastReaderFailure=true; }
    }
    await pause(500);
  }
  if (!readerReady) {
    if(sawOrder) throw new Error(lastReaderFailure
      ? '已找到咔嚓保订单页，但浏览器未允许连接采集脚本。请在插件设置中允许访问咔嚓保网站，然后重试或使用官方 CSV。'
      : '已找到咔嚓保订单页，但采集脚本未建立连接。请重新加载插件或刷新订单页后重试，也可使用官方 CSV。');
    throw new Error('咔嚓保订单页未完成导航，请打开投保订单页后重试。');
  }
  // The health probe has no collection side effect. Only send the authorized
  // read command once; a lost response must not automatically re-read orders.
  let response;
  try { response=await chrome.tabs.sendMessage(tab.id,{type:'BAOBAO_KCB_COLLECT'},{frameId:0}); }
  catch { throw new Error('咔嚓保订单页采集期间连接中断，请重新采集或使用官方 CSV。'); }
  if (!response || response.ok !== true) {
    throw new Error(typeof response?.message === 'string' ? response.message : '咔嚓保无法读取订单，请检查网站权限或使用官方导出的 CSV。');
  }
  return {rows:response.rows,total:response.total,filtered:response.filtered,exportTotal:response.exportTotal,exportOnly:response.exportOnly};
}

chrome.runtime.onMessage.addListener((message,sender,sendResponse) => {
  if (!['BAOBAO_KCB_START','BAOBAO_KCB_PING'].includes(message?.type) || sender.id !== chrome.runtime.id || sender.frameId !== 0 ||
      !sender.tab || !isBaoBao(sender.url) || !isBaoBao(sender.tab.url || sender.url) ||
      !isRequestId(message.requestId)) return false;
  const requestId = message.requestId;
  if (message.type === 'BAOBAO_KCB_PING') {
    // The real runtime handshake only; never inspect tabs, login, or orders.
    try {
      const version = chrome.runtime.getManifest().version;
      if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) throw new Error('invalid revision');
      sendResponse({type:'BAOBAO_KCB_PONG',requestId,version,ready:true,capabilities:['captureCompletedOrders','healthCheck']});
    } catch {
      sendResponse({type:'BAOBAO_KCB_PONG',requestId,version:'',ready:false,reason:'background_unreachable'});
    }
    return false;
  }
  if (active.size) {
    sendResponse({type:'BAOBAO_KCB_ERROR',requestId,message:'另一次咔嚓保采集正在进行。'});
    return false;
  }
  active.add(sender.tab.id);
  // Respond on the originating isolated content-script port, never on a queried
  // BaoBao tab, so navigations and unrelated sessions cannot receive this data.
  collect().then(result => sendResponse({type:'BAOBAO_KCB_DONE',requestId,...result}))
    .catch(e => sendResponse({type:'BAOBAO_KCB_ERROR',requestId,message:e instanceof Error ? e.message : '采集失败，请使用官方 CSV。'}))
    .finally(() => active.delete(sender.tab.id));
  return true;
});
