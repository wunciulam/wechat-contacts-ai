import {useCallback,useEffect,useRef,useState} from 'react';
import {AlertCircle,CheckCircle2,Copy,Download,LoaderCircle,Puzzle,RefreshCw,ShieldCheck} from 'lucide-react';
import Button from './ui/Button';
export const KCB_CURRENT='1.0.1';
export const KCB_ZIP='/downloads/kachabao-capture-v1.0.1.zip';
export const KCB_RESUME='baobao-kcb-capture-resume';
type Phase='checking'|'unsupported'|'ready'|'outdated'|'disconnected'|'missing';
type Info={phase:Phase;version?:string};
export function desktopChromium(ua=navigator.userAgent){return /(?:Chrome|Chromium|Edg)\//.test(ua)&&!/(?:Android|iPhone|iPod|iPad|Mobile|OPR\/|Firefox\/)/i.test(ua)&&!(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);}
function usableVersion(v:string){if(!/^\d+(?:\.\d+){0,3}$/.test(v))return false;const a=v.split('.').map(Number),b=KCB_CURRENT.split('.').map(Number);for(let i=0;i<4;i++){const delta=(a[i]||0)-(b[i]||0);if(delta)return delta>0;}return true;}
export function useKachaBridge(){
 const [info,setInfo]=useState<Info>({phase:'checking'}),[round,bump]=useState(0),previous=useRef<string|undefined>(undefined);
 const retry=useCallback(()=>{setInfo({phase:'checking'});bump(r=>r+1);},[]);
 useEffect(()=>{
  if(!desktopChromium()){setInfo({phase:'unsupported'});return;}
  let active=true,done=false;const id=crypto.randomUUID();const ping=()=>window.postMessage({type:'BAOBAO_KCB_PING',requestId:id},location.origin);
  const receive=(e:MessageEvent)=>{const d=e.data;if(!active||done||e.source!==window||e.origin!==location.origin||d?.type!=='BAOBAO_KCB_PONG'||d.requestId!==id||typeof d.version!=='string'||d.version.length>36||typeof d.ready!=='boolean')return;
   if(d.ready&&(!d.version||!/^\d+(?:\.\d+){0,3}$/.test(d.version)))return;
   done=true;clearInterval(interval);clearTimeout(timeout);previous.current=d.version||previous.current||'';
   setInfo({phase:d.version&&!usableVersion(d.version)?'outdated':d.ready?'ready':'disconnected',version:d.version||undefined});};
  window.addEventListener('message',receive);
  const interval=window.setInterval(ping,280); const timeout=window.setTimeout(()=>{if(done)return;done=true;clearInterval(interval);setInfo(previous.current===undefined?{phase:'missing'}:{phase:'disconnected',version:previous.current});},2100);
  ping();return()=>{active=false;clearInterval(interval);clearTimeout(timeout);window.removeEventListener('message',receive);};
 },[round]);
 useEffect(()=>{const check=()=>{if(document.visibilityState==='visible')bump(r=>r+1);};window.addEventListener('focus',check);document.addEventListener('visibilitychange',check);return()=>{window.removeEventListener('focus',check);document.removeEventListener('visibilitychange',check);};},[]);
 const disconnect=useCallback(()=>setInfo({phase:'disconnected',version:previous.current}),[]);
 return {info,retry,disconnect};
}
export function KachabaoBridgePanel({info,retry,start,busy,waiting}:{info:Info;retry:()=>void;start:()=>void;busy:boolean;waiting:boolean}){
 const {phase,version}=info,[hint,setHint]=useState(''),extensionURL=/Edg\//.test(navigator.userAgent)?'edge://extensions':'chrome://extensions';
 async function copy(){try{await navigator.clipboard.writeText(extensionURL);setHint('已复制，在地址栏粘贴即可打开。');}catch{setHint('请在地址栏输入 '+extensionURL);}}
 function reload(){try{sessionStorage.setItem(KCB_RESUME,'1');}catch{/* still reload */}window.location.reload();}
 const title={checking:'正在检测咔嚓保采集助手…',missing:'未检测到可用的咔嚓保助手',outdated:'采集助手需要更新',disconnected:'采集助手未接通',ready:'咔嚓保采集助手已就绪',unsupported:'请用电脑上的 Chrome 或 Edge'}[phase];
 const desc={checking:'只检查插件是否可用，不读取订单。',missing:'首次使用请安装。已装 1.0.0、已停用或页面尚未刷新，也可能检测不到。',outdated:'当前 v'+version+'，请更新至 v'+KCB_CURRENT+' 或更高版本后再采集。',disconnected:'保宝未连上插件后台。请在扩展管理页确认已启用、重新加载插件，再刷新保宝。',ready:'助手 v'+version+' · 只读取「投保完成」订单；核对预览后才会保存。',unsupported:'该浏览器不能运行此电脑扩展。可以切换浏览器，也可以直接导入咔嚓保官方 CSV。'}[phase];
 const guide=['missing','outdated','disconnected'].includes(phase);
 return <section data-kcb-bridge={phase} className="space-y-4" aria-label="采集助手状态">
 <div className="wb-capture-intro">{phase==='checking'?<LoaderCircle className="mt-0.5 shrink-0 animate-spin" size={20}/>:phase==='ready'?<CheckCircle2 className="mt-0.5 shrink-0" size={20}/>:phase==='unsupported'?<AlertCircle className="mt-0.5 shrink-0" size={20}/>:<ShieldCheck className="mt-0.5 shrink-0" size={20}/>}<div><p className="font-medium text-gray-900" role="status">{title}</p><p className="mt-1 text-sm leading-relaxed text-gray-600">{desc}</p></div></div>
 {guide&&<ol className="wb-capture-steps grid gap-3 sm:grid-cols-3">
 <li className="rounded-xl border border-gray-200 p-4"><a className="flex h-14 items-center justify-center gap-2 rounded-lg bg-gray-50 text-gray-700" href={KCB_ZIP} download><Download size={18}/>咔嚓保 v{KCB_CURRENT}</a><p className="mt-3 text-xs font-semibold">1. 下载并解压</p><p className="mt-1 text-xs leading-relaxed text-gray-600">保留解压后的文件夹。更新时替换原文件夹，或先停用旧助手。</p></li>
 <li className="rounded-xl border border-gray-200 p-4"><div className="flex h-14 items-center justify-center gap-2 rounded-lg bg-gray-50 text-gray-700"><Puzzle size={16}/><code>{extensionURL}</code></div><p className="mt-3 text-xs font-semibold">2. 加载扩展</p><p className="mt-1 text-xs leading-relaxed text-gray-600">在扩展管理中开启开发者模式，点「加载已解压的扩展程序」并选择该文件夹。</p></li>
 <li className="rounded-xl border border-gray-200 p-4"><div className="flex h-14 items-center justify-center gap-2 rounded-lg bg-gray-50 text-gray-700"><RefreshCw size={16}/>回到保宝</div><p className="mt-3 text-xs font-semibold">3. 刷新并检测</p><p className="mt-1 text-xs leading-relaxed text-gray-600">刷新保宝和已打开的咔嚓保页面。就绪后再点采集。</p></li></ol>}
 <div className="flex flex-wrap items-center gap-2">
 {guide&&<><a className="btn btn-primary text-sm" href={KCB_ZIP} download><Download size={16}/>下载采集助手</a><Button variant="secondary" onClick={reload}><RefreshCw size={15}/>安装好了，刷新并检测</Button><Button variant="text" onClick={copy}><Copy size={15}/>复制扩展管理地址</Button></>}
 {phase==='ready'&&<Button variant="primary" onClick={start} disabled={busy}><Download size={16}/>{waiting?'正在采集…':'采集投保完成订单'}</Button>}
 {phase!=='unsupported'&&phase!=='checking'&&<Button variant="text" onClick={retry} disabled={busy}>重新检测</Button>}</div>
 {hint&&guide&&<p role="status" className="text-xs text-gray-600">{hint}</p>}
 </section>;
}
