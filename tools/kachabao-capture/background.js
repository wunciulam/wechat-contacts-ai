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

async function collect() {
  let tabs = await chrome.tabs.query({url:'https://www.kachabao.com/index/pcHome/order*'});
  tabs = tabs.filter(tab => isOrder(tab.url));
  if (tabs.length > 1) throw new Error('检测到多个咔嚓保订单页，请只保留当前要采集的账号订单页后重试。');
  let tab = tabs[0];
  if (!tab) tab = await chrome.tabs.create({url:KACHA_ORDER,active:false});
  for (let i=0;i<30;i++) {
    const latest = await chrome.tabs.get(tab.id);
    if (latest.status === 'complete') {
      if (!isOrder(latest.url)) {
        await chrome.tabs.update(tab.id,{active:true});
        throw new Error('请先完成咔嚓保登录并打开投保订单，再返回保宝重试。');
      }
      // The page may be complete just before the isolated content script starts.
      let response;
      try { response = await chrome.tabs.sendMessage(tab.id,{type:'BAOBAO_KCB_COLLECT'}); }
      catch { await pause(500); continue; }
      if (!response || response.ok !== true) {
        throw new Error(typeof response?.message === 'string' ? response.message : '咔嚓保无法读取订单，请登录后重试或使用官方导出的 CSV。');
      }
      return {rows:response.rows,total:response.total,filtered:response.filtered};
    }
    await pause(500);
  }
  throw new Error('咔嚓保订单页未加载完成，请先登录并打开该页面后重试。');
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
