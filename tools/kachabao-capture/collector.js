/* Generated with build.py; parser from services/kachabaoCsv.mjs */
(() => {
// All personal identifiers other than the two policy names are discarded here.
const cols={orderId:'订单号',policyNumber:'保单号',productName:'商品名称',status:'保单状态',applicant:'投保人',insured:'被保人',premium:'保费',coverage:'保障额度',effectiveDate:'保险起期',expiryDate:'保险止期',paymentYears:'缴费期限',coveragePeriod:'保障时间'};
function readCsv(text){
 if(typeof text!=='string'||text.length>32*1024*1024)throw Error('文件过大或格式不正确。');
 const s=text.replace(/^\uFEFF/,'');const out=[];let row=[],cell='',quoted=false,closed=false;
 const endCell=()=>{row.push(cell.trim());cell='';closed=false;};
 const endRow=()=>{endCell();if(row.some(Boolean))out.push(row);row=[];if(out.length>100001)throw Error('记录过多，请分批导出。');};
 for(let i=0;i<s.length;i++){const c=s[i];if(quoted){if(c==='"'){if(s[i+1]==='"'){cell+='"';i++;}else{quoted=false;closed=true;}}else cell+=c;continue;}
 if(c===','){endCell();continue;}if(c==='\n'||c==='\r'){if(c==='\r'&&s[i+1]==='\n')i++;endRow();continue;}
 if(c==='"'&&!cell&&!closed){quoted=true;continue;}if(c==='"'||closed)throw Error('CSV 引号格式不正确。');cell+=c;}
 if(quoted)throw Error('CSV 未完整下载。');endRow();return out;
}
function sanitizeKachaRows(input){
 if(!Array.isArray(input)||input.length>100000)throw Error('采集结果格式不正确。');
 return input.map((v,i)=>{if(!v||v.status!=='投保完成')throw Error('发现非投保完成订单，已停止预览。');
 const obj={};for(const k of Object.keys(cols)){if(typeof v[k]!=='string'||v[k].length>1500)throw Error('第 '+(i+1)+' 条字段异常。');obj[k]=v[k].trim();}
 if(!obj.orderId||!obj.policyNumber||!obj.productName||!obj.applicant)throw Error('第 '+(i+1)+' 条已完成订单缺少订单号、保单号、商品名或投保人。');
 obj.personGroup=typeof v.personGroup==='string'&&/^g[1-9]\d{0,6}$/.test(v.personGroup)?v.personGroup:'';return obj;});
}
function parseKachaCsv(text){
 const records=readCsv(text),h=records.shift();if(!h||Object.values(cols).some(c=>h.filter(k=>k===c).length!==1))throw Error('不是咔嚓保个人投保订单原始 CSV，或表头已改变。');
 const idx=Object.fromEntries(Object.entries(cols).map(([k,c])=>[k,h.indexOf(c)]));const groups=new Map(),rows=[];let filtered=0;
 for(const [i,r] of records.entries()){if(r.length!==h.length)throw Error('CSV 第 '+(i+2)+' 行列数异常，已停止预览。');
 if(r[idx.status]!=='投保完成'){filtered++;continue;} const item=Object.fromEntries(Object.entries(idx).map(([k,j])=>[k,r[j]]));item.personGroup='';
 const doc=r[h.indexOf('投保人证件号')]||'';if(/^(?:\d{17}[\dXx]|\d{15})$/.test(doc)){const key=item.applicant+'|'+doc.toUpperCase();if(!groups.has(key))groups.set(key,'g'+(groups.size+1));item.personGroup=groups.get(key);}
 rows.push(item);}return {rows:sanitizeKachaRows(rows),total:records.length,filtered};
}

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
const MAX_ORDERS = 1000;
const PAGE_SIZE = 10;
const ORDER_URL = 'https://www.kachabao.com/index/pcHome/order';
let activeCapture=null;
function checkCancelled(){if(activeCapture?.cancelled)throw sourceError('source_cancelled','已取消采集。');}
function portalOrderPath() {
  const u = new URL(location.href);
  return u.origin === 'https://www.kachabao.com' && u.pathname.replace(/\/$/,'') === '/index/pcHome/order';
}
function requestError() {
  return new Error('咔嚓保未允许读取全部已完成订单。请确认已登录、通过网站校验，或在投保订单中选择“投保完成”并使用官方导出的 CSV。');
}
async function request(path, method, params) {
  checkCancelled();
  const payload = new URLSearchParams(params);
  const url = path+(method === 'GET'?'?'+payload.toString():'');
  const controller = new AbortController();
  const running=activeCapture;if(running)running.controller=controller;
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
    checkCancelled();
    return new TextDecoder('utf-8',{fatal:true}).decode(data);
  } catch(e) {
    checkCancelled();
    if(e instanceof Error && e.message.includes('安全大小')) throw e;
    throw requestError();
  } finally { clearTimeout(timer);if(running?.controller===controller)running.controller=null; }
}
async function jsonRequest(path, params) {
  let result;
  try { result=JSON.parse(await request(path,'POST',params)); } catch { throw requestError(); }
  if(!result || String(result.ret)!=='0') throw requestError();
  return result;
}
const identityText = value => typeof value==='string' ? value.trim().normalize('NFC') : '';
// Account information is retrieved by the official header's normal /agent/info
// request. Only the stable agent ID is used internally. The header's visible
// name is masked; no identifier or raw account response leaves this content script.
const SOURCE_PROOF_TTL = 10 * 60 * 1000;
const isSourceReceipt = value => typeof value==='string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
const trustedAppOrigin = value => ['https://baobao-46d.pages.dev','http://127.0.0.1:4197','http://localhost:4197'].includes(value);
const validRequester = value => !!value && Number.isSafeInteger(value.tabId) && typeof value.documentId==='string' &&
  value.documentId.length>0 && value.documentId.length<=80 && trustedAppOrigin(value.origin);
const sameRequester = (a,b) => validRequester(a)&&validRequester(b)&&a.tabId===b.tabId&&a.documentId===b.documentId&&a.origin===b.origin;
function sourceError(reason,message) {
  const error=new Error(message);error.reason=reason;return error;
}
function maskSourceName(value) {
  const chars=Array.from(identityText(value));
  if(chars.length<2)return '已验证咔嚓保账号';
  return chars[0]+'＊'.repeat(Math.min(3,chars.length-1));
}
async function readSourceAccount() {
  if(!portalOrderPath())throw sourceError('source_unavailable','原咔嚓保订单页已离开，请打开当前账号订单页重新采集。');
  let result;
  try { result=JSON.parse(await request('/agent/info','POST',{})); }
  catch { throw sourceError('source_identity_unverified','无法验证当前咔嚓保账号，请在官网登录并确认账号后重新采集。'); }
  if(String(result?.ret)==='10017')throw sourceError('source_login_required','咔嚓保当前登录已失效，请在官网重新登录正确账号后再采集。');
  const agent=result?.data?.agent;
  const id=listOrderId(agent?.agentId);
  if(String(result?.ret)!=='0'||!id||id.length>160)throw sourceError('source_identity_unverified','官网未返回可核验的当前账号标识，已停止采集。请重新登录后再试。');
  return {id,label:maskSourceName(agent.truename)};
}
function requireSameAccount(before,after) {
  if(before.id!==after.id)throw sourceError('source_changed','采集期间咔嚓保账号已切换，旧预览失效，请在正确账号下重新采集。');
}
function listOrderId(value) {
  if(typeof value==='string')return value.trim();
  if(typeof value==='number'&&Number.isSafeInteger(value)&&value>=0)return String(value);
  return '';
}
// Only the fields shown by the official order table: deal_id, product_title,
// insurance_name, dealStateTxt. Never transfer this raw table or excluded rows.
async function readList() {
  let total=null;
  const entries=new Map();
  for(let page=1;page===1||entries.size<total;page++){
    const result=await jsonRequest('/PcDeal/getDeals',{...ORDER_PARAMS,page:String(page)});
    const rawTotal=String(result.data?.dealNum ?? '');
    const data=result.data?.dealList;
    if(!/^\d+$/.test(rawTotal)||!Number.isSafeInteger(Number(rawTotal))||!Array.isArray(data))throw requestError();
    const reported=Number(rawTotal);
    if(reported>MAX_ORDERS)throw new Error('订单超过单次安全处理上限，请从咔嚓保官方分批导出 CSV。');
    if(total===null)total=reported;
    if(reported!==total||data.length!==Math.max(0,Math.min(PAGE_SIZE,total-(page-1)*PAGE_SIZE))){
      throw new Error('咔嚓保列表页数或行数在读取期间不一致，已停止采集，请重试。');
    }
    for(const row of data){
      const id=listOrderId(row?.deal_id);
      const applicant=identityText(row?.insurance_name);
      const product=identityText(row?.product_title);
      const state=identityText(row?.dealStateTxt);
      if(!id||!applicant||!product||state!=='投保完成'||entries.has(id)){
        throw new Error('咔嚓保已完成订单列表缺少唯一订单号、身份字段，或包含不一致状态，已停止采集。');
      }
      entries.set(id,{applicant,product,state});
    }
    if(entries.size===total)break;
  }
  if(entries.size!==total)throw new Error('咔嚓保订单列表未完整读取，已停止采集。');
  return entries;
}
function sameList(before,after) {
  if(before.size!==after.size)return false;
  for(const [id,entry] of before){
    const current=after.get(id);
    if(!current||current.applicant!==entry.applicant||current.product!==entry.product||current.state!==entry.state)return false;
  }
  return true;
}
async function collectAll() {
  if(!portalOrderPath())throw requestError();
  const before=await readList();
  const expected=before.size;
  if(expected===0)return {rows:[],filtered:0,total:0,exportTotal:0,exportOnly:0};
  await jsonRequest('/PcDeal/checkParams',ORDER_PARAMS);
  let parsed;
  try { parsed=parseKachaCsv(await request('/PcDeal/exportDeals','GET',ORDER_PARAMS)); }
  catch { throw new Error('下载结果不是可核验的咔嚓保订单 CSV，请使用官网导出的文件。'); }
  if(parsed.filtered!==0||!Array.isArray(parsed.rows)||parsed.rows.length!==parsed.total) {
    throw new Error('咔嚓保已完成订单导出含其他状态或行数不完整，已停止采集。');
  }
  const exportById=new Map();
  for(const row of parsed.rows){
    const id=listOrderId(row?.orderId);
    if(!id||exportById.has(id))throw new Error('咔嚓保导出存在重复或缺少订单编号的记录，已停止自动采集。');
    exportById.set(id,row);
  }
  let missing=0,conflicts=0;
  const rows=[];
  for(const [id,listed] of before){
    const row=exportById.get(id);
    if(!row){missing++;continue;}
    if(identityText(row.applicant)!==listed.applicant||identityText(row.productName)!==listed.product||identityText(row.status)!==listed.state){
      conflicts++;continue;
    }
    rows.push(row);
  }
  if(missing||conflicts||rows.length!==expected)throw new Error('咔嚓保列表与导出对账失败（列表 '+expected+' 条，导出 '+parsed.total+' 条，缺失 '+missing+' 条，信息冲突 '+conflicts+' 条），已停止采集。');
  // Two full snapshots (not just counts) prove no new, removed, re-keyed or
  // reassigned orders during the export. Membership, not export count, defines scope.
  const after=await readList();
  if(!sameList(before,after)) throw new Error('咔嚓保订单列表在采集期间发生变化，请重新采集。');
  return {rows,filtered:0,total:expected,exportTotal:parsed.total,exportOnly:parsed.total-expected};
}
// Static script and on-demand recovery may both execute for the same document.
// They share the extension's isolated world; install only one live listener.
const collectorVersion = chrome.runtime.getManifest().version;
const collectorMarker = '__BAOBAO_KCB_COLLECTOR_LISTENER_VERSION__';
if(portalOrderPath() && globalThis[collectorMarker] !== collectorVersion) {
  let collecting = false;
  // Latest receipt in this document only. It is never persisted or returned with the raw agent ID.
  let sourceBinding=null;
  chrome.runtime.onMessage.addListener((message,sender,sendResponse)=>{
    if(!['BAOBAO_KCB_COLLECTOR_PING','BAOBAO_KCB_COLLECT','BAOBAO_KCB_COLLECTOR_VERIFY_SOURCE','BAOBAO_KCB_COLLECTOR_CANCEL'].includes(message?.type)||
      sender.id!==chrome.runtime.id||sender.tab||!portalOrderPath()) return false;
    if(message.type==='BAOBAO_KCB_COLLECTOR_PING'){
      sendResponse({type:'BAOBAO_KCB_COLLECTOR_PONG',ready:true,version:collectorVersion});
      return false;
    }
    if(!validRequester(message.requester)){sendResponse({ok:false,reason:'source_unavailable',message:'无法验证保宝窗口来源，请刷新后重新采集。'});return false;}
    if(message.type==='BAOBAO_KCB_COLLECTOR_CANCEL'){
      if(activeCapture&&message.captureId===activeCapture.captureId&&sameRequester(message.requester,activeCapture.requester)){activeCapture.cancelled=true;activeCapture.controller?.abort();}
      if(sourceBinding&&message.captureId===sourceBinding.captureId&&sameRequester(message.requester,sourceBinding.requester))sourceBinding=null;
      sendResponse({ok:true});return false;
    }
    if(message.type==='BAOBAO_KCB_COLLECTOR_VERIFY_SOURCE'){
      const binding=sourceBinding;
      if(collecting){sendResponse({ok:false,reason:'source_busy'});return false;}
      if(!binding||!isSourceReceipt(message.sourceReceipt)||binding.receipt!==message.sourceReceipt||
         !sameRequester(binding.requester,message.requester)||Date.now()>binding.expiresAt){
        if(binding&&Date.now()>binding.expiresAt)sourceBinding=null;
        sendResponse({ok:false,reason:'source_expired'});
        return false;
      }
      readSourceAccount().then(account=>{
        if(sourceBinding!==binding||collecting||Date.now()>binding.expiresAt){
          sendResponse({ok:false,reason:'source_expired'});return;
        }
        if(account.id!==binding.accountId){
          sourceBinding=null;sendResponse({ok:false,reason:'source_changed'});return;
        }
        sendResponse({ok:true});
      }).catch(error=>{
        if(sourceBinding===binding)sourceBinding=null;
        sendResponse({ok:false,reason:error?.reason||'source_unavailable'});
      });
      return true;
    }
    if(collecting){sendResponse({ok:false,message:'正在读取咔嚓保，请稍候。'});return false;}
    if(!isSourceReceipt(message.captureId)){sendResponse({ok:false,reason:'source_unavailable'});return false;}
    collecting=true;
    sourceBinding=null;
    activeCapture={captureId:message.captureId,requester:message.requester,cancelled:false,controller:null};
    const thisCapture=activeCapture;
    const release=()=>{if(activeCapture===thisCapture){collecting=false;activeCapture=null;}};
    (async()=>{
      const account=await readSourceAccount();
      const result=await collectAll();
      const after=await readSourceAccount();
      requireSameAccount(account,after);
      checkCancelled();
      const receipt=crypto.randomUUID();
      sourceBinding={receipt,accountId:account.id,requester:message.requester,captureId:message.captureId,expiresAt:Date.now()+SOURCE_PROOF_TTL};
      release();
      sendResponse({ok:true,...result,sourceReceipt:receipt,sourceLabel:after.label});
    })().catch(error=>{release();sendResponse({ok:false,reason:error?.reason,message:error instanceof Error?error.message:'咔嚓保读取失败，请使用官方 CSV。'});});
    return true;
  });
  globalThis[collectorMarker]=collectorVersion;
}

})();
