// The public order page's normal export flow: getDeals -> checkParams ->
// exportDeals. Do not read tokens, cookies, private page objects or bypass
// verification. No portal filters are changed. Never return a partial result.
const ORDER_PARAMS = Object.freeze({
  insuranceBegTime:'', insuranceEndTime:'', refundBegTime:'', refundEndTime:'',
  dealId:'', insuranceSn:'', itemName:'', insuranceIdentity:'', insuredName:'',
  insuredIdentity:'', insuranceName:'', dealState:'5', renewalType:'0',
  selType:'1', pagesize:'10'
});
const MAX_BYTES = 32*1024*1024;
const MAX_ORDERS = 50000;
const ORDER_URL = 'https://www.kachabao.com/index/pcHome/order';
function portalOrderPath() {
  const u = new URL(location.href);
  return u.origin === 'https://www.kachabao.com' && u.pathname.replace(/\/$/,'') === '/index/pcHome/order';
}
function requestError() {
  return new Error('咔嚓保未允许读取全部已完成订单。请确认已登录、通过网站校验，或在投保订单中选择“投保完成”并使用官方导出的 CSV。');
}
async function request(path, method, params) {
  const payload = new URLSearchParams(params);
  const url = path+(method === 'GET'?'?'+payload.toString():'');
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(),25000);
  try {
    const res = await fetch(url,{
      method, credentials:'same-origin', redirect:'error', cache:'no-store',
      ...(method==='POST'?{headers:{'Content-Type':'application/x-www-form-urlencoded','X-Requested-With':'XMLHttpRequest'},body:payload.toString()}:{}),
      signal:controller.signal,
    });
    if (!res.ok || !res.body) throw requestError();
    if (Number(res.headers.get('Content-Length') || 0)>MAX_BYTES) throw new Error('订单文件超过安全大小限制，请使用官方 CSV 分批导入。');
    const reader = res.body.getReader();
    const chunks = [];
    let length=0;
    while(true) {
      const {done,value}=await reader.read();
      if(done) break;
      length+=value.byteLength;
      if(length>MAX_BYTES) {
        await reader.cancel();
        throw new Error('订单文件超过安全大小限制，请使用官方 CSV 分批导入。');
      }
      chunks.push(value);
    }
    const data = new Uint8Array(length);
    let pos=0;
    for(const chunk of chunks){data.set(chunk,pos);pos+=chunk.byteLength;}
    return new TextDecoder('utf-8',{fatal:true}).decode(data);
  } catch(e) {
    if(e instanceof Error && e.message.includes('安全大小')) throw e;
    throw requestError();
  } finally { clearTimeout(timer); }
}
async function jsonRequest(path, params) {
  let result;
  try { result=JSON.parse(await request(path,'POST',params)); } catch { throw requestError(); }
  if(!result || String(result.ret)!=='0') throw requestError();
  return result;
}
async function count() {
  const result=await jsonRequest('/PcDeal/getDeals',{...ORDER_PARAMS,page:'1'});
  const total=String(result.data?.dealNum ?? '');
  if(!/^\d+$/.test(total)||!Number.isSafeInteger(Number(total))||!Array.isArray(result.data?.dealList)) throw requestError();
  if(Number(total)>MAX_ORDERS) throw new Error('订单超过单次安全处理上限，请从咔嚓保官方分批导出 CSV。');
  return Number(total);
}
async function collectAll() {
  if(!portalOrderPath()) throw requestError();
  const expected = await count();
  if(expected===0) return {rows:[],filtered:0,total:0};
  await jsonRequest('/PcDeal/checkParams',ORDER_PARAMS);
  let parsed;
  try { parsed=parseKachaCsv(await request('/PcDeal/exportDeals','GET',ORDER_PARAMS)); }
  catch { throw new Error('下载结果不是可核验的咔嚓保订单 CSV，请使用官网导出的文件。'); }
  if(parsed.filtered!==0 || parsed.total!==expected || !Array.isArray(parsed.rows) || parsed.rows.length!==expected) {
    throw new Error('咔嚓保返回的完成订单数量与官网统计不一致，已停止采集，未导入任何保单。');
  }
  const keys = parsed.rows.map(row=>row.orderId);
  if(keys.some(key=>typeof key!=='string'||!key.trim()) || new Set(keys).size!==expected) {
    throw new Error('咔嚓保返回重复或缺少订单编号的记录，已停止自动采集。');
  }
  // A second count catches detectable changes during export.
  if(await count()!==expected) throw new Error('订单数量在采集期间发生变化，请重新采集。');
  return {rows:parsed.rows,filtered:0,total:expected};
}
let collecting = false;
chrome.runtime.onMessage.addListener((message,sender,sendResponse)=>{
  if(message?.type!=='BAOBAO_KCB_COLLECT'||sender.id!==chrome.runtime.id||sender.tab||!portalOrderPath()) return false;
  if(collecting){sendResponse({ok:false,message:'正在读取咔嚓保，请稍候。'});return false;}
  collecting=true;
  collectAll().then(result=>sendResponse({ok:true,...result}))
    .catch(e=>sendResponse({ok:false,message:e instanceof Error?e.message:'咔嚓保读取失败，请使用官方 CSV。'}))
    .finally(()=>{collecting=false;});
  return true;
});
