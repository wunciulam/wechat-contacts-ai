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
export function sanitizeKachaRows(input){
 if(!Array.isArray(input)||input.length>100000)throw Error('采集结果格式不正确。');
 return input.map((v,i)=>{if(!v||v.status!=='投保完成')throw Error('发现非投保完成订单，已停止预览。');
 const obj={};for(const k of Object.keys(cols)){if(typeof v[k]!=='string'||v[k].length>1500)throw Error('第 '+(i+1)+' 条字段异常。');obj[k]=v[k].trim();}
 if(!obj.orderId||!obj.policyNumber||!obj.productName||!obj.applicant)throw Error('第 '+(i+1)+' 条已完成订单缺少订单号、保单号、商品名或投保人。');
 obj.personGroup=typeof v.personGroup==='string'&&/^g[1-9]\d{0,6}$/.test(v.personGroup)?v.personGroup:'';return obj;});
}
export function parseKachaCsv(text){
 const records=readCsv(text),h=records.shift();if(!h||Object.values(cols).some(c=>h.filter(k=>k===c).length!==1))throw Error('不是咔嚓保个人投保订单原始 CSV，或表头已改变。');
 const idx=Object.fromEntries(Object.entries(cols).map(([k,c])=>[k,h.indexOf(c)]));const groups=new Map(),rows=[];let filtered=0;
 for(const [i,r] of records.entries()){if(r.length!==h.length)throw Error('CSV 第 '+(i+2)+' 行列数异常，已停止预览。');
 if(r[idx.status]!=='投保完成'){filtered++;continue;} const item=Object.fromEntries(Object.entries(idx).map(([k,j])=>[k,r[j]]));item.personGroup='';
 const doc=r[h.indexOf('投保人证件号')]||'';if(/^(?:\d{17}[\dXx]|\d{15})$/.test(doc)){const key=item.applicant+'|'+doc.toUpperCase();if(!groups.has(key))groups.set(key,'g'+(groups.size+1));item.personGroup=groups.get(key);}
 rows.push(item);}return {rows:sanitizeKachaRows(rows),total:records.length,filtered};
}
