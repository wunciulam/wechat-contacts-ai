(() => {
  if (!['https://baobao-46d.pages.dev','http://127.0.0.1:4197','http://localhost:4197'].includes(location.origin)) return;
  const isRequestId = s => typeof s === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(s);
  const emit = msg => window.postMessage(msg,location.origin);
  let current = null;
  let sourceReceipt = null;
  const sourceChecks = new Set();
  const isVersion = value => typeof value === 'string' && /^\d+\.\d+\.\d+$/.test(value);
  // Read the installed manifest while this content script still has a runtime;
  // keep the actual observed version so later invalidation is distinguishable.
  let installedVersion = '';
  try {
    const version = chrome.runtime.getManifest().version;
    if (isVersion(version)) installedVersion = version;
  } catch { /* extension context already unavailable */ }
  const healthChecks = new Set();
  const checkHealth = requestId => {
    if (healthChecks.has(requestId) || healthChecks.size >= 8) return;
    healthChecks.add(requestId);
    let done = false, timer;
    const finish = (ready, reason, version=installedVersion) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      healthChecks.delete(requestId);
      emit({
        type:'BAOBAO_KCB_PONG',requestId,version,ready,
        ...(ready ? {capabilities:['captureCompletedOrders','healthCheck','verifySource','resumeAfterLogin']} : {reason}),
      });
    };
    timer = setTimeout(()=>finish(false,'background_unreachable'),1200);
    try {
      if (!chrome.runtime?.id) {
        finish(false,'extension_context_invalidated');
        return;
      }
      chrome.runtime.sendMessage({type:'BAOBAO_KCB_PING',requestId},response => {
        if (done) return;
        try {
          const error = chrome.runtime.lastError;
          if (error) {
            finish(false, /context invalidated/i.test(error.message || '') ? 'extension_context_invalidated' : 'background_unreachable');
            return;
          }
          if (response?.type !== 'BAOBAO_KCB_PONG' || response.requestId !== requestId ||
              response.ready !== true || !isVersion(response.version) ||
              !Array.isArray(response.capabilities) || !response.capabilities.includes('captureCompletedOrders') ||
              !response.capabilities.includes('healthCheck') || !response.capabilities.includes('verifySource') || !response.capabilities.includes('resumeAfterLogin')) {
            finish(false,'background_unreachable');
            return;
          }
          if (installedVersion && response.version !== installedVersion) {
            finish(false,'version_mismatch');
            return;
          }
          installedVersion = response.version;
          finish(true,undefined,response.version);
        } catch { finish(false,'extension_context_invalidated'); }
      });
    } catch { finish(false,'extension_context_invalidated'); }
  };
  const verifySource=(requestId,receipt)=>{
    if(sourceChecks.has(requestId)||sourceChecks.size>=8)return;
    const fail=reason=>emit({type:'BAOBAO_KCB_SOURCE_RESULT',requestId,sourceReceipt:receipt,ok:false,reason});
    // Only the most recent receipt returned by an explicitly approved collection
    // in this isolated application document may be used for read-only checks.
    if(!isRequestId(receipt)||receipt!==sourceReceipt){fail('source_expired');return;}
    sourceChecks.add(requestId);
    let done=false;
    const finish=(result)=>{
      if(done)return;done=true;clearTimeout(timer);sourceChecks.delete(requestId);
      if(receipt!==sourceReceipt){fail('source_expired');return;}
      if(result?.type==='BAOBAO_KCB_SOURCE_RESULT'&&result.requestId===requestId&&result.sourceReceipt===receipt&&result.ok===true)emit(result);
      else {sourceReceipt=null;fail(result?.reason||'source_unavailable');}
    };
    const timer=setTimeout(()=>finish(null),30000);
    try{chrome.runtime.sendMessage({type:'BAOBAO_KCB_VERIFY_SOURCE',requestId,sourceReceipt:receipt},response=>{
      try{if(chrome.runtime.lastError){finish(null);return;}finish(response);}catch{finish(null);}
    });}catch{finish(null);}
  };
  // Only worker messages on this original content-script document are accepted.
  chrome.runtime.onMessage?.addListener((message,sender,sendResponse)=>{
    if(sender.id!==chrome.runtime.id||sender.tab||message?.type!=='BAOBAO_KCB_PROGRESS'||
       current!==message.requestId||!['awaiting_login','collecting'].includes(message.phase))return false;
    emit({type:'BAOBAO_KCB_PROGRESS',requestId:message.requestId,phase:message.phase});
    sendResponse({ok:true});
    return false;
  });
  window.addEventListener('message',event => {
    if (event.source !== window || event.origin !== location.origin) return;
    const data = event.data;
    if (!isRequestId(data?.requestId)) return;
    const requestId = data.requestId;
    if (data.type === 'BAOBAO_KCB_PING') { checkHealth(requestId); return; }
    if (data.type === 'BAOBAO_KCB_VERIFY_SOURCE') {verifySource(requestId,data.sourceReceipt);return;}
    if (data.type === 'BAOBAO_KCB_CANCEL') {
      if(current!==requestId)return;
      current=null;sourceReceipt=null;
      try{chrome.runtime.sendMessage({type:'BAOBAO_KCB_CANCEL',requestId},()=>{void chrome.runtime.lastError;});}catch{}
      return;
    }
    if (data.type !== 'BAOBAO_KCB_START') return;
    if (current) {
      emit({type:'BAOBAO_KCB_ERROR',requestId,message:'采集正在进行，请稍候。'});
      return;
    }
    // Native confirmation is displayed by the isolated extension context, not
    // by an app-controlled HTML prompt. Nothing is read unless explicitly accepted.
    if (!window.confirm('允许保宝（'+location.origin+'）读取当前咔嚓保账号中全部“投保完成”订单并预览？不会自动保存。')) {
      emit({type:'BAOBAO_KCB_ERROR',requestId,message:'已取消采集，未读取订单。'});
      return;
    }
    current = requestId;
    sourceReceipt = null;
    emit({type:'BAOBAO_KCB_ACK',requestId});
    chrome.runtime.sendMessage({type:'BAOBAO_KCB_START',requestId},response => {
      if (current !== requestId) return;
      current = null;
      if (chrome.runtime.lastError || !response ||
          response.requestId !== requestId ||
          !['BAOBAO_KCB_DONE','BAOBAO_KCB_ERROR'].includes(response.type)) {
        emit({type:'BAOBAO_KCB_ERROR',requestId,message:'插件连接中断，请重新采集或使用官方 CSV。'});
      } else if(response.type==='BAOBAO_KCB_DONE'){
        if(!isRequestId(response.sourceReceipt)){emit({type:'BAOBAO_KCB_ERROR',requestId,reason:'source_identity_unverified',message:'未取得有效账号核验凭据，请重新采集。'});return;}
        sourceReceipt=response.sourceReceipt;emit(response);
      }else emit(response);
    });
  });
})();
