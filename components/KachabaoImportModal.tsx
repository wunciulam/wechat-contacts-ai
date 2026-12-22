import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Download,Upload} from 'lucide-react';
import Button from './ui/Button';import Select from './ui/Select';import Input from './ui/Input';
import WorkspaceDialog,{WorkspaceDialogFooter} from './WorkspaceDialog';import BuddyEmptyState from './BuddyEmptyState';
import type {ContactImportSnapshot} from '../services/supabaseService';
import {parseKachaCsv,sanitizeKachaRows,type KachaData} from '../services/kachabaoCsv.mjs';
import {planKachaImport} from '../services/kachabaoPlan';
export type KachaPlan=ReturnType<typeof planKachaImport>;
interface Props{onClose:()=>void;onLoad:()=>Promise<ContactImportSnapshot>;onApply:(snapshot:ContactImportSnapshot,plan:KachaPlan)=>Promise<void>}
const ORDER='https://www.kachabao.com/index/pcHome/order';
export default function KachabaoImportModal({onLoad,onApply,onClose}:Props){
 const [packet,setPacket]=useState<KachaData|null>(null),[snap,setSnap]=useState<ContactImportSnapshot|null>(null),[choices,choose]=useState<Record<string,string>>({});
 const [error,err]=useState(''),[state,status]=useState<'idle'|'waiting'|'reading'|'saving'|'done'>('idle'),[page,setPage]=useState(0);
 const picker=useRef<HTMLInputElement>(null),pending=useRef(''),timeout=useRef<ReturnType<typeof setTimeout>|undefined>(undefined),version=useRef(0),saved=useRef(false);
 const callbacks=useRef({onLoad});callbacks.current={onLoad};
 const clear=()=>{clearTimeout(timeout.current);pending.current='';};
 const fail=(e:unknown)=>{clear();err(e instanceof Error?e.message:'采集失败，请重新尝试。');status('idle');};
 const accept=async(p:KachaData)=>{const v=++version.current;clear();status('reading');err('');setPacket(null);setSnap(null);choose({});setPage(0);
  try{const s=await callbacks.current.onLoad();if(v!==version.current)return;setSnap(s);setPacket(p);status('idle');}catch(e){if(v===version.current)fail(e);}};
 useEffect(()=>{function receive(e:MessageEvent){const d=e.data;if(e.source!==window||e.origin!==location.origin||!pending.current||d?.requestId!==pending.current)return;
  if(d.type==='BAOBAO_KCB_ACK'){clearTimeout(timeout.current);timeout.current=setTimeout(()=>fail(new Error('等待采集超时。请检查登录状态后重试。')),180000);return;}
  if(d.type==='BAOBAO_KCB_ERROR'){fail(new Error(typeof d.message==='string'?d.message:'采集未完成。'));return;}
  if(d.type==='BAOBAO_KCB_DONE')try{const rows=sanitizeKachaRows(d.rows);if(!Number.isSafeInteger(d.total)||d.total!==rows.length||d.filtered!==0)throw Error('官网总数与导出份数不一致，已停止导入。');void accept({rows,total:d.total,filtered:0});}catch(ex){fail(ex);}}
  window.addEventListener('message',receive);return()=>{window.removeEventListener('message',receive);clear();version.current++;};},[]);
 const planResult=useMemo(()=>{if(!snap||!packet)return {};try{return {plan:planKachaImport(snap.contacts,snap.renewalData,packet.rows,choices)};}catch(e){return {error:(e as Error).message};}},[packet,snap,choices]);
 const plan=planResult.plan,locked=state!=='idle';function start(){if(locked)return;setPacket(null);err('');status('waiting');const requestId=crypto.randomUUID();pending.current=requestId;
 timeout.current=setTimeout(()=>fail(new Error('未连接采集插件。请安装插件并刷新保宝，或选择官网导出的 CSV。')),2500);window.postMessage({type:'BAOBAO_KCB_START',requestId},location.origin);}
 async function file(f?:File){if(!f)return;try{if(f.size>32*1024*1024)throw Error('文件超过 32 MB，请分批导出。');await accept(parseKachaCsv(await f.text()));}catch(e){fail(e);}if(picker.current)picker.current.value='';}
 async function commit(){if(!plan||!snap||!plan.changed||plan.unresolved||saved.current)return;saved.current=true;status('saving');err('');
 try{await onApply(snap,plan);status('done');}catch(e){saved.current=false;clear();setPacket(null);setSnap(null);fail(e);}}
 const shown=plan?.items.slice(page*15,(page+1)*15)||[];
 return <WorkspaceDialog title="咔嚓保保单导入" size="import" onClose={onClose} closeDisabled={state==='saving'}><WorkspaceDialogFooter>
 <Button variant="secondary" disabled={state==='saving'} onClick={onClose}>{state==='done'?'完成':'关闭'}</Button>
 {state!=='done'&&plan&&<Button variant="primary" disabled={locked||!plan.changed||!!plan.unresolved} onClick={commit}>确认导入{plan.changed?' '+plan.changed+' 份':''}</Button>}
 </WorkspaceDialogFooter>
 <div className="space-y-4 p-5" aria-live="polite">
 {state==='done'?<BuddyEmptyState scene="check" title="保单已导入" description={'已保存 '+(plan?.changed||0)+' 份保单'}/>:<>
 {!packet&&<BuddyEmptyState scene="check" title="咔嚓保投保订单" description="仅采集「投保完成」" details="请先用本浏览器登录咔嚓保。预览并确认后才会写入保宝。">
 <Button variant="primary" disabled={locked} onClick={start}><Download size={16}/> {state==='waiting'?'正在采集…':state==='reading'?'正在读取…':'采集投保完成订单'}</Button></BuddyEmptyState>}
 <div className="flex flex-wrap items-center gap-3"><a className="ui-text-button" href="/downloads/kachabao-capture-v1.0.0.zip" download>下载采集插件</a><a className="ui-text-button" href={ORDER} target="_blank" rel="noopener noreferrer">打开咔嚓保</a>
 <Button variant="text" disabled={locked} onClick={()=>picker.current?.click()}><Upload size={14}/>选择官网 CSV</Button><Input ref={picker} type="file" accept=".csv,text/csv" className="hidden" aria-label="选择咔嚓保 CSV" onChange={e=>void file(e.target.files?.[0])}/></div>
 {!packet&&<details className="text-sm text-gray-600"><summary>首次使用</summary><p>解压插件，在 Chrome「管理扩展程序」开启开发者模式并加载解压后的文件夹；刷新保宝后采集。浏览器会弹出授权确认，仅在保宝正式站 baobao-46d.pages.dev（本地测试限 localhost:4197 或 127.0.0.1:4197）且确认本次采集时继续，其他站点不要授权。也可在咔嚓保「投保订单」导出 CSV 后选择文件。</p></details>}
 {packet&&plan&&<><h3 className="text-base font-semibold">导入预览</h3><p className="text-sm">读取 {packet.total} 条 · 投保完成 {packet.rows.length} 条 · 过滤其他状态 {packet.filtered} 条</p>
 <p className="text-sm text-gray-600">{plan.changed} 份待保存 · {plan.unresolved} 条待核对。不会覆盖现有的缴费记录或不续期决定。</p>
 {!plan.items.length&&<p>没有投保完成的订单。</p>}
 <ul className="space-y-2">{shown.map(x=><li key={x.key} className="rounded-lg border border-gray-200 p-3 text-sm"><div className="flex justify-between gap-3"><strong>{x.applicant} · {x.productName}</strong><span>{x.action}</span></div><div className="text-gray-600">{x.policyNumber}</div>
 {x.reason&&<p className="mt-1 text-gray-600">{x.reason}</p>}
 {(x.action==='待核对'||x.action==='冲突'||choices[x.key])&&<Select aria-label={'核对 '+x.policyNumber} value={choices[x.key]||''} onValueChange={v=>choose(c=>({...c,[x.key]:v}))}><option value="">请选择归属或跳过</option>{x.candidates?.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}{x.allowNew&&<option value="new">另建联系人</option>}<option value="skip">本次跳过</option></Select>}
 </li>)}</ul>
 {plan.items.length>15&&<div className="flex items-center gap-2"><Button variant="secondary" disabled={page===0} onClick={()=>setPage(p=>p-1)}>上一页</Button><span>{page+1} / {Math.ceil(plan.items.length/15)}</span><Button variant="secondary" disabled={(page+1)*15>=plan.items.length} onClick={()=>setPage(p=>p+1)}>下一页</Button></div>}</>}
 </>}
 {(error||planResult.error)&&<p role="alert" className="text-sm text-red-700">{error||planResult.error}</p>}
 </div></WorkspaceDialog>;
}
