(() => {
  if (!['https://baobao-46d.pages.dev','http://127.0.0.1:4197','http://localhost:4197'].includes(location.origin)) return;
  const isRequestId = s => typeof s === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(s);
  const emit = msg => window.postMessage(msg,location.origin);
  let current = null;
  window.addEventListener('message',event => {
    if (event.source !== window || event.origin !== location.origin) return;
    const data = event.data;
    if (data?.type !== 'BAOBAO_KCB_START' || !isRequestId(data.requestId)) return;
    const requestId = data.requestId;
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
    emit({type:'BAOBAO_KCB_ACK',requestId});
    chrome.runtime.sendMessage({type:'BAOBAO_KCB_START',requestId},response => {
      if (current !== requestId) return;
      current = null;
      if (chrome.runtime.lastError || !response ||
          response.requestId !== requestId ||
          !['BAOBAO_KCB_DONE','BAOBAO_KCB_ERROR'].includes(response.type)) {
        emit({type:'BAOBAO_KCB_ERROR',requestId,message:'插件连接中断，请重新采集或使用官方 CSV。'});
      } else emit(response);
    });
  });
})();
