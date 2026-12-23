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
import {verifyKachaSource,isKachaReceipt} from '../services/kachabaoSource';
import {KachabaoAccountLine} from './KachabaoAccountLine';
import {planKachaImport} from '../services/kachabaoPlan';
export type KachaPlan=ReturnType<typeof planKachaImport>;
interface Props{onClose:()=>void;onLoad:()=>Promise<ContactImportSnapshot>;onApply:(snapshot:ContactImportSnapshot,plan:KachaPlan,verifySource?:()=>Promise<void>)=>Promise<void>;targetAccountLabel?:string;previewOnly?:boolean;}
type Source = {kind:'file'}|{kind:'bridge';receipt:string;label:string};

export default function KachabaoImportModal({onLoad,onApply,onClose,targetAccountLabel='',previewOnly=false}:Props){
 const bridge=useKachaBridge();
 const [source,setSource]=useState<Source|null>(null),[confirmed,confirm]=useState(false),[checking,setChecking]=useState(false),[loginWaiting,setLoginWaiting]=useState(false);
 const [packet,setPacket]=useState<KachaData|null>(null),[snap,setSnap]=useState<ContactImportSnapshot|null>(null),[choices,choose]=useState<Record<string,string>>({});
 const [error,err]=useState(''),[state,status]=useState<'idle'|'waiting'|'reading'|'saving'|'done'>('idle'),[page,setPage]=useState(0);
 useEffect(()=>{if(bridge.info.phase==='ready')err(old=>old==='未收到采集助手的响应，请重新检测。'?'':old);},[bridge.info.phase]);
 const picker=useRef<HTMLInputElement>(null),pending=useRef(''),timeout=useRef<ReturnType<typeof setTimeout>|undefined>(undefined),version=useRef(0),saved=useRef(false);
 const callbacks=useRef({onLoad});callbacks.current={onLoad};
 const clear=()=>{clearTimeout(timeout.current);pending.current='';};
 const drop=()=>{++version.current;setPacket(null);setSnap(null);setSource(null);choose({});confirm(false);setChecking(false);};
 const fail=(e:unknown)=>{clear();drop();setLoginWaiting(false);err(e instanceof Error?e.message:'采集失败，请重新尝试。');status('idle');};
 const accept=async(p:KachaData,from:Source)=>{const v=++version.current;clear();status('reading');err('');setPacket(null);setSnap(null);setSource(null);confirm(false);setLoginWaiting(false);choose({});setPage(0);
  try{const s=await callbacks.current.onLoad();if(v!==version.current)return;setSnap(s);setPacket(p);setSource(from);status('idle');}catch(e){if(v===version.current)fail(e);}};
 useEffect(()=>{function receive(e:MessageEvent){const d=e.data;if(e.source!==window||e.origin!==location.origin||!pending.current||d?.requestId!==pending.current)return;
  if(d.type==='BAOBAO_KCB_ACK'){clearTimeout(timeout.current);timeout.current=setTimeout(()=>fail(new Error('等待采集超时。请检查登录状态后重试。')),300000);return;}
  if(d.type==='BAOBAO_KCB_PROGRESS'){if(d.phase==='awaiting_login')setLoginWaiting(true);if(d.phase==='collecting')setLoginWaiting(false);return;}
  if(d.type==='BAOBAO_KCB_ERROR'){fail(new Error(typeof d.message==='string'?d.message:'采集未完成。'));return;}
  if(d.type==='BAOBAO_KCB_DONE')try{const rows=sanitizeKachaRows(d.rows);if(!Number.isSafeInteger(d.total)||d.total!==rows.length||d.filtered!==0||!Number.isSafeInteger(d.exportTotal)||!Number.isSafeInteger(d.exportOnly)||d.exportOnly<0||d.exportTotal!==d.total+d.exportOnly)throw Error('未收到完整的官网对账结果，已停止导入。请更新采集助手后重试。');if(!isKachaReceipt(d.sourceReceipt))throw Error('未能确认采集来源，未生成预览。请更新并重新采集。');
   // Only the extension's already-masked display label may cross this boundary.
   const label=typeof d.sourceLabel==='string'&&d.sourceLabel.length<=48&&/[*＊•·…]/u.test(d.sourceLabel)&&!/[\r\n\u0000-\u001f]/u.test(d.sourceLabel)?d.sourceLabel.trim():'';
   void accept({rows,total:d.total,filtered:0,exportTotal:d.exportTotal,exportOnly:d.exportOnly},{kind:'bridge',receipt:d.sourceReceipt,label});}catch(ex){fail(ex);}}
  window.addEventListener('message',receive);return()=>{window.removeEventListener('message',receive);
   if(pending.current)window.postMessage({type:'BAOBAO_KCB_CANCEL',requestId:pending.current},location.origin);
   clear();version.current++;};},[]);
 // A source-account switch in another tab invalidates the whole preview, not merely its save button.
 useEffect(()=>{
  if(!source||source.kind!=='bridge'||state==='done')return;
  let active=true,running=false; const ticket=source.receipt;
  const check=async()=>{if(!active||running||saved.current||document.visibilityState==='hidden')return;
   running=true;setChecking(true);
   try{await verifyKachaSource(ticket);}catch(e){if(active)fail(e);}finally{running=false;if(active)setChecking(false);}
  };
  const tick=window.setInterval(()=>{void check();},30000); const focus=()=>{void check();};
  window.addEventListener('focus',focus);document.addEventListener('visibilitychange',focus);void check();
  return ()=>{active=false;window.clearInterval(tick);window.removeEventListener('focus',focus);document.removeEventListener('visibilitychange',focus);};
 },[source,state==='done']);
 const planResult=useMemo(()=>{if(!snap||!packet)return {};try{return {plan:planKachaImport(snap.contacts,snap.renewalData,packet.rows,choices)};}catch(e){return {error:(e as Error).message};}},[packet,snap,choices]);
 const plan=planResult.plan,locked=state!=='idle'||checking;function start(){if(locked||bridge.info.phase!=='ready')return;drop();setLoginWaiting(false);err('');status('waiting');const requestId=crypto.randomUUID();pending.current=requestId;
 timeout.current=setTimeout(()=>{bridge.disconnect();fail(new Error('未收到采集助手的响应，请重新检测。'));},3000);window.postMessage({type:'BAOBAO_KCB_START',requestId},location.origin);}
 async function file(f?:File){if(!f)return;try{if(f.size>32*1024*1024)throw Error('文件超过 32 MB，请分批导出。');await accept(parseKachaCsv(await f.text()),{kind:'file'});}catch(e){fail(e);}if(picker.current)picker.current.value='';}
 async function commit(){if(!plan||!snap||!source||!plan.changed||plan.unresolved||!confirmed||previewOnly||!targetAccountLabel||locked||saved.current)return;saved.current=true;status('saving');err('');
 try{
   const check=source.kind==='bridge'?()=>verifyKachaSource(source.receipt):undefined;
   if(check)await check();
   await onApply(snap,plan,check);status('done');
 }catch(e){saved.current=false;clear();setPacket(null);setSnap(null);fail(e);}}
 const input=<input hidden ref={picker} type="file" accept=".csv,text/csv" aria-label="选择咔嚓保 CSV" onChange={e=>void file(e.target.files?.[0])}/>;
 if(!packet&&state!=='done')return <CaptureDialogShell title="咔嚓保保单采集" className="kachabao-capture-dialog" onClose={onClose}>
  <KachabaoBridgePanel info={bridge.info} retry={()=>{err('');bridge.retry();}} start={start} chooseFile={()=>picker.current?.click()} onClose={onClose} busy={locked} loginWaiting={loginWaiting} waiting={state==='waiting'} reading={state==='reading'} error={error}/>{input}
 </CaptureDialogShell>;
 return <WorkspaceDialog title="咔嚓保保单导入" size="import" mobileFullscreen className="kachabao-import-dialog" onClose={onClose} closeDisabled={state==='saving'}>
 <div className="space-y-4 text-sm">
 {(error||planResult.error)&&<p role="alert" className="flex items-start gap-2 text-danger-600"><AlertCircle size={16}/>{error||planResult.error}</p>}
 {state==='done'?<PolicyImportSuccess title="保单已导入">已保存 {plan?.changed||0} 份保单。</PolicyImportSuccess>:
 packet&&plan&&source&&<><KachabaoAccountLine sourceLabel={source.kind==='bridge'?source.label:''} file={source.kind==='file'} targetLabel={targetAccountLabel} previewOnly={previewOnly} checked={confirmed} busy={locked} onChange={confirm}/>
 <KachabaoReviewPanel packet={packet} plan={plan} choices={choices} baseContacts={snap?.contacts} page={page} setPage={setPage} busy={locked} onChoose={(k,v)=>choose(c=>({...c,[k]:v}))}/></>}
 {input}</div>
 <WorkspaceDialogFooter>
 <Button variant="secondary" disabled={state==='saving'} onClick={onClose}>{state==='done'?'完成':'关闭'}</Button>
 {state!=='done'&&plan&&!previewOnly&&<Button variant="primary" disabled={locked||!targetAccountLabel||!confirmed||!plan.changed||!!plan.unresolved} onClick={commit}>{state==='saving'?'正在保存…':('确认导入'+(plan.changed?' '+plan.changed+' 份':''))}</Button>}
 </WorkspaceDialogFooter></WorkspaceDialog>;
}
