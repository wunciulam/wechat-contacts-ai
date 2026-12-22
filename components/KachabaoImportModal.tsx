import React,{useEffect,useMemo,useRef,useState} from 'react';
import {AlertCircle} from 'lucide-react';
import Button from './ui/Button';
import WorkspaceDialog,{WorkspaceDialogFooter} from './WorkspaceDialog';
import {CaptureDialogShell} from './PolicyCaptureUI';
import KachabaoReviewPanel from './KachabaoReviewPanel';
import {PolicyImportSuccess} from './PolicyImportReviewUI';
import {KachabaoBridgePanel,useKachaBridge} from './KachabaoBridgePanel';
import type {ContactImportSnapshot} from '../services/supabaseService';
import {parseKachaCsv,sanitizeKachaRows,type KachaData} from '../services/kachabaoCsv.mjs';
import {planKachaImport} from '../services/kachabaoPlan';
export type KachaPlan=ReturnType<typeof planKachaImport>;
interface Props{onClose:()=>void;onLoad:()=>Promise<ContactImportSnapshot>;onApply:(snapshot:ContactImportSnapshot,plan:KachaPlan)=>Promise<void>}

export default function KachabaoImportModal({onLoad,onApply,onClose}:Props){
 const bridge=useKachaBridge();
 const [packet,setPacket]=useState<KachaData|null>(null),[snap,setSnap]=useState<ContactImportSnapshot|null>(null),[choices,choose]=useState<Record<string,string>>({});
 const [error,err]=useState(''),[state,status]=useState<'idle'|'waiting'|'reading'|'saving'|'done'>('idle'),[page,setPage]=useState(0);
 useEffect(()=>{if(bridge.info.phase==='ready')err(old=>old==='未收到采集助手的响应，请重新检测。'?'':old);},[bridge.info.phase]);
 const picker=useRef<HTMLInputElement>(null),pending=useRef(''),timeout=useRef<ReturnType<typeof setTimeout>|undefined>(undefined),version=useRef(0),saved=useRef(false);
 const callbacks=useRef({onLoad});callbacks.current={onLoad};
 const clear=()=>{clearTimeout(timeout.current);pending.current='';};
 const fail=(e:unknown)=>{clear();err(e instanceof Error?e.message:'采集失败，请重新尝试。');status('idle');};
 const accept=async(p:KachaData)=>{const v=++version.current;clear();status('reading');err('');setPacket(null);setSnap(null);choose({});setPage(0);
  try{const s=await callbacks.current.onLoad();if(v!==version.current)return;setSnap(s);setPacket(p);status('idle');}catch(e){if(v===version.current)fail(e);}};
 useEffect(()=>{function receive(e:MessageEvent){const d=e.data;if(e.source!==window||e.origin!==location.origin||!pending.current||d?.requestId!==pending.current)return;
  if(d.type==='BAOBAO_KCB_ACK'){clearTimeout(timeout.current);timeout.current=setTimeout(()=>fail(new Error('等待采集超时。请检查登录状态后重试。')),180000);return;}
  if(d.type==='BAOBAO_KCB_ERROR'){fail(new Error(typeof d.message==='string'?d.message:'采集未完成。'));return;}
  if(d.type==='BAOBAO_KCB_DONE')try{const rows=sanitizeKachaRows(d.rows);if(!Number.isSafeInteger(d.total)||d.total!==rows.length||d.filtered!==0||!Number.isSafeInteger(d.exportTotal)||!Number.isSafeInteger(d.exportOnly)||d.exportOnly<0||d.exportTotal!==d.total+d.exportOnly)throw Error('未收到完整的官网对账结果，已停止导入。请更新采集助手后重试。');void accept({rows,total:d.total,filtered:0,exportTotal:d.exportTotal,exportOnly:d.exportOnly});}catch(ex){fail(ex);}}
  window.addEventListener('message',receive);return()=>{window.removeEventListener('message',receive);clear();version.current++;};},[]);
 const planResult=useMemo(()=>{if(!snap||!packet)return {};try{return {plan:planKachaImport(snap.contacts,snap.renewalData,packet.rows,choices)};}catch(e){return {error:(e as Error).message};}},[packet,snap,choices]);
 const plan=planResult.plan,locked=state!=='idle';function start(){if(locked||bridge.info.phase!=='ready')return;setPacket(null);err('');status('waiting');const requestId=crypto.randomUUID();pending.current=requestId;
 timeout.current=setTimeout(()=>{bridge.disconnect();fail(new Error('未收到采集助手的响应，请重新检测。'));},3000);window.postMessage({type:'BAOBAO_KCB_START',requestId},location.origin);}
 async function file(f?:File){if(!f)return;try{if(f.size>32*1024*1024)throw Error('文件超过 32 MB，请分批导出。');await accept(parseKachaCsv(await f.text()));}catch(e){fail(e);}if(picker.current)picker.current.value='';}
 async function commit(){if(!plan||!snap||!plan.changed||plan.unresolved||saved.current)return;saved.current=true;status('saving');err('');
 try{await onApply(snap,plan);status('done');}catch(e){saved.current=false;clear();setPacket(null);setSnap(null);fail(e);}}
 const input=<input hidden ref={picker} type="file" accept=".csv,text/csv" aria-label="选择咔嚓保 CSV" onChange={e=>void file(e.target.files?.[0])}/>;
 if(!packet&&state!=='done')return <CaptureDialogShell title="咔嚓保保单采集" className="kachabao-capture-dialog" onClose={onClose}>
  <KachabaoBridgePanel info={bridge.info} retry={()=>{err('');bridge.retry();}} start={start} chooseFile={()=>picker.current?.click()} onClose={onClose} busy={locked} waiting={state==='waiting'} reading={state==='reading'} error={error}/>{input}
 </CaptureDialogShell>;
 return <WorkspaceDialog title="咔嚓保保单导入" size="import" mobileFullscreen className="kachabao-import-dialog" onClose={onClose} closeDisabled={state==='saving'}>
 <div className="space-y-4 text-sm">
 {(error||planResult.error)&&<p role="alert" className="flex items-start gap-2 text-danger-600"><AlertCircle size={16}/>{error||planResult.error}</p>}
 {state==='done'?<PolicyImportSuccess title="保单已导入">已保存 {plan?.changed||0} 份保单。</PolicyImportSuccess>:
 packet&&plan&&<KachabaoReviewPanel packet={packet} plan={plan} choices={choices} baseContacts={snap?.contacts} page={page} setPage={setPage} busy={locked} onChoose={(k,v)=>choose(c=>({...c,[k]:v}))}/>}
 {input}</div>
 <WorkspaceDialogFooter>
 <Button variant="secondary" disabled={state==='saving'} onClick={onClose}>{state==='done'?'完成':'关闭'}</Button>
 {state!=='done'&&plan&&<Button variant="primary" disabled={locked||!plan.changed||!!plan.unresolved} onClick={commit}>{state==='saving'?'正在保存…':('确认导入'+(plan.changed?' '+plan.changed+' 份':''))}</Button>}
 </WorkspaceDialogFooter></WorkspaceDialog>;
}
