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
const active = new Map();
const KACHA_LOGIN='https://www.kachabao.com/index/pcHome/login?redirect='+encodeURIComponent(KACHA_ORDER);
const isLoginRoute=value=>{try{const u=new URL(value);return u.origin==='https://www.kachabao.com'&&u.pathname.replace(/\/$/,'')==='/index/pcHome/login';}catch{return false;}};
const requesterFrom=sender=>Number.isSafeInteger(sender.tab?.id)&&typeof sender.documentId==='string'&&sender.documentId.length>0&&sender.documentId.length<=80?{tabId:sender.tab.id,documentId:sender.documentId,origin:new URL(sender.url).origin}:null;
const sameRequester=(a,b)=>!!a&&!!b&&a.tabId===b.tabId&&a.documentId===b.documentId&&a.origin===b.origin;
const errorWith=(reason,message)=>Object.assign(new Error(message),{reason});
function checkTask(task){if(task.cancelled)throw errorWith('source_cancelled','已取消采集。');}
async function progress(task,phase){
  checkTask(task);
  try{const reply=await chrome.tabs.sendMessage(task.requester.tabId,{type:'BAOBAO_KCB_PROGRESS',requestId:task.requestId,phase},{documentId:task.requester.documentId});if(reply?.ok!==true)throw Error('closed');}
  catch{task.cancelled=true;checkTask(task);}
}
async function cancelTask(task){
  task.cancelled=true;
  if(Number.isSafeInteger(task.portalTabId))try{await chrome.tabs.sendMessage(task.portalTabId,{type:'BAOBAO_KCB_COLLECTOR_CANCEL',captureId:task.requestId,requester:task.requester},{frameId:0});}catch{/* document gone */}
}
const pause = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function checkCollector(tabId) {
  try {
    const result = await chrome.tabs.sendMessage(tabId,{type:'BAOBAO_KCB_COLLECTOR_PING'},{frameId:0});
    return result?.type==='BAOBAO_KCB_COLLECTOR_PONG' && result.ready===true &&
      result.version===chrome.runtime.getManifest().version;
  } catch { return false; }
}

async function collect(task) {
  checkTask(task);
  let tabs = await chrome.tabs.query({url:'https://www.kachabao.com/index/pcHome/order*'});
  tabs = tabs.filter(tab => isOrder(tab.url));
  if (tabs.length > 1) throw errorWith('source_tab_ambiguous','检测到多个咔嚓保订单页，请只保留当前要采集的账号订单页后重试。');
  let tab = tabs[0];
  if(Number.isSafeInteger(task.portalTabId)&&(!tab||tab.id!==task.portalTabId))throw errorWith('source_unavailable','原咔嚓保登录标签页已变化，请返回保宝重新采集。');
  if (!tab) tab = await chrome.tabs.create({url:KACHA_ORDER,active:false});
  task.portalTabId=tab.id;
  const loginDeadline=task.loginDeadline||(task.loginDeadline=Date.now()+4*60*1000);
  let awaitingLogin=false;
  let loginPrompted=false;
  let waitingTicks=0;
  let readerReady = false;
  let sawOrder = false;
  let lastReaderFailure = false;
  let injectionAttempts = 0;
  let attempts=0;
  while(attempts<30 || awaitingLogin) {
    checkTask(task);
    if(Date.now()>loginDeadline)throw errorWith('source_login_required','登录等待已超时。请在咔嚓保登录正确账号后，返回保宝继续采集。');
    const i=attempts++;
    let latest;
    try { latest=await chrome.tabs.get(tab.id); }
    catch { throw new Error('咔嚓保订单标签页已关闭，请重新打开后再采集。'); }
    if (isLoginRoute(latest.url)) {
      awaitingLogin=true;
      if(!loginPrompted){await chrome.tabs.update(tab.id,{active:true});loginPrompted=true;}
      if(waitingTicks++%3===0)await progress(task,'awaiting_login');
      await pause(1500);continue;
    }
    if (!isOrder(latest.url)) {
      if(awaitingLogin){if(waitingTicks++%3===0)await progress(task,'awaiting_login');await pause(1500);continue;}
      if(latest.status==='complete' && latest.url && latest.url!=='about:blank') {
        await chrome.tabs.update(tab.id,{active:true});
        throw new Error('当前未停留在咔嚓保投保订单页，请打开投保订单页后再采集。');
      }
      await pause(500);
      continue;
    }
    if(awaitingLogin){awaitingLogin=false;attempts=0;injectionAttempts=0;await progress(task,'collecting');}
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
  checkTask(task);
  await progress(task,'collecting');
  let response;
  try { response=await chrome.tabs.sendMessage(tab.id,{type:'BAOBAO_KCB_COLLECT',requester:task.requester,captureId:task.requestId},{frameId:0}); }
  catch { throw new Error('咔嚓保订单页采集期间连接中断，请重新采集或使用官方 CSV。'); }
  checkTask(task);
  if(response?.reason==='source_login_required'&&!task.retriedLogin){
    task.retriedLogin=true;
    await progress(task,'awaiting_login');
    // The official public router redirects expired sessions to /login?redirect=...
    await chrome.tabs.update(tab.id,{active:true,url:KACHA_LOGIN});
    // Wait only for the same tab to return via the site's ordinary login flow.
    while(Date.now()<loginDeadline){
      checkTask(task);
      let current;
      try{current=await chrome.tabs.get(tab.id);}catch{throw errorWith('source_unavailable','咔嚓保登录标签页已关闭，请重新采集。');}
      if(isOrder(current.url)&&current.status==='complete'){
        await progress(task,'collecting');
        return collect(task);
      }
      if(waitingTicks++%3===0)await progress(task,'awaiting_login');
      await pause(1500);
    }
    throw errorWith('source_login_required','登录等待已超时。请先登录咔嚓保，再返回保宝继续采集。');
  }
  if (!response || response.ok !== true) {
    throw errorWith(response?.reason,typeof response?.message === 'string' ? response.message : '咔嚓保无法读取订单，请检查网站权限或使用官方导出的 CSV。');
  }
  if(!isRequestId(response.sourceReceipt)||typeof response.sourceLabel!=='string'||response.sourceLabel.length>40)throw errorWith('source_identity_unverified','未获取有效的咔嚓保账号核验凭据，请重新采集。');
  return {rows:response.rows,total:response.total,filtered:response.filtered,exportTotal:response.exportTotal,exportOnly:response.exportOnly,sourceReceipt:response.sourceReceipt,sourceLabel:response.sourceLabel};
}

async function verifySource(requester,receipt) {
  if(active.size)return {ok:false,reason:'source_busy'};
  const tabs=(await chrome.tabs.query({url:'https://www.kachabao.com/index/pcHome/order*'})).filter(tab=>isOrder(tab.url));
  if(tabs.length!==1)return {ok:false,reason:tabs.length?'source_tab_ambiguous':'source_unavailable'};
  try{
    const result=await chrome.tabs.sendMessage(tabs[0].id,{type:'BAOBAO_KCB_COLLECTOR_VERIFY_SOURCE',sourceReceipt:receipt,requester},{frameId:0});
    return {ok:result?.ok===true,...(result?.ok===true?{}:{reason:result?.reason||'source_unavailable'})};
  }catch{return {ok:false,reason:'source_unavailable'};}
}

chrome.runtime.onMessage.addListener((message,sender,sendResponse) => {
  if (!['BAOBAO_KCB_START','BAOBAO_KCB_PING','BAOBAO_KCB_VERIFY_SOURCE','BAOBAO_KCB_CANCEL'].includes(message?.type) || sender.id !== chrome.runtime.id || sender.frameId !== 0 ||
      !sender.tab || !isBaoBao(sender.url) || !isBaoBao(sender.tab.url || sender.url) ||
      !isRequestId(message.requestId)) return false;
  const requestId = message.requestId;
  if (message.type === 'BAOBAO_KCB_PING') {
    // The real runtime handshake only; never inspect tabs, login, or orders.
    try {
      const version = chrome.runtime.getManifest().version;
      if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) throw new Error('invalid revision');
      sendResponse({type:'BAOBAO_KCB_PONG',requestId,version,ready:true,capabilities:['captureCompletedOrders','healthCheck','verifySource','resumeAfterLogin']});
    } catch {
      sendResponse({type:'BAOBAO_KCB_PONG',requestId,version:'',ready:false,reason:'background_unreachable'});
    }
    return false;
  }
  const requester=requesterFrom(sender);
  if(message.type==='BAOBAO_KCB_CANCEL'){
    const task=active.get(requestId);
    if(task&&sameRequester(task.requester,requester))cancelTask(task).then(()=>sendResponse({ok:true}));
    else{sendResponse({ok:false});return false;}
    return true;
  }
  if(message.type==='BAOBAO_KCB_VERIFY_SOURCE'){
    if(!requester||!isRequestId(message.sourceReceipt)){sendResponse({type:'BAOBAO_KCB_SOURCE_RESULT',requestId,sourceReceipt:message.sourceReceipt,ok:false,reason:'source_expired'});return false;}
    verifySource(requester,message.sourceReceipt).then(result=>sendResponse({type:'BAOBAO_KCB_SOURCE_RESULT',requestId,sourceReceipt:message.sourceReceipt,...result}))
      .catch(()=>sendResponse({type:'BAOBAO_KCB_SOURCE_RESULT',requestId,sourceReceipt:message.sourceReceipt,ok:false,reason:'source_unavailable'}));
    return true;
  }
  if(!requester){sendResponse({type:'BAOBAO_KCB_ERROR',requestId,reason:'source_unavailable',message:'无法验证当前保宝标签页，请刷新保宝后重试。'});return false;}
  if (active.size) {
    sendResponse({type:'BAOBAO_KCB_ERROR',requestId,message:'另一次咔嚓保采集正在进行。'});
    return false;
  }
  const task={requestId,requester,cancelled:false,portalTabId:null};
  active.set(requestId,task);
  // Respond on the originating isolated content-script port, never on a queried
  // BaoBao tab, so navigations and unrelated sessions cannot receive this data.
  collect(task).then(result=>{checkTask(task);active.delete(requestId);sendResponse({type:'BAOBAO_KCB_DONE',requestId,...result});})
    .catch(e=>{active.delete(requestId);sendResponse({type:'BAOBAO_KCB_ERROR',requestId,reason:e?.reason,message:e instanceof Error?e.message:'采集失败，请使用官方 CSV。'});});
  return true;
});
