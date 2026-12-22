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

})();
