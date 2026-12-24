import {useCallback,useEffect,useRef,useState} from 'react';
import {Copy,RefreshCw,Upload} from 'lucide-react';
import {CaptureInstallGuide,CaptureAlternative,CaptureStatusCard,CaptureFooter,InstallDownload} from './PolicyCaptureUI';
import Button from './ui/Button';
import {CollectorInstallSteps} from './CollectorInstallSteps';
export const KCB_CURRENT='1.0.3';
export const KCB_ZIP='/downloads/kachabao-capture-v1.0.3.zip';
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
export function KachabaoBridgePanel({info,retry,start,onClose,chooseFile,busy,waiting,loginWaiting,reading,error}:{info:Info;retry:()=>void;start:()=>void;chooseFile:()=>void;onClose:()=>void;busy:boolean;waiting:boolean;loginWaiting:boolean;reading:boolean;error:string}){
 const {phase,version}=info,[hint,setHint]=useState(''),extensionUrl=/Edg\//.test(navigator.userAgent)?'edge://extensions':'chrome://extensions';
 async function copy(){try{await navigator.clipboard.writeText(extensionUrl);setHint('地址已复制。');}catch{setHint('请在地址栏输入 '+extensionUrl);}}
 function reload(){try{sessionStorage.setItem(KCB_RESUME,'1');}catch{/* Reload still works. */}window.location.reload();}
 const guide=['missing','outdated','disconnected'].includes(phase)&&!reading&&!waiting;
 const title={checking:'正在检测咔嚓保采集助手…',missing:'未检测到可用的咔嚓保助手',outdated:'采集助手需要更新',disconnected:'采集助手未接通',ready:'咔嚓保采集助手已就绪',unsupported:'请用电脑上的 Chrome 或 Edge'}[phase];
 const desc={checking:'只检测浏览器扩展，不读取订单。',missing:'请按下方步骤安装助手。已安装却检测不到时，请确认扩展已启用，再刷新保宝。',outdated:'当前 v'+version+'，请更新至 v'+KCB_CURRENT+' 或更高版本后再采集。',disconnected:'请在扩展管理中确认助手已启用，重新加载扩展后刷新保宝。',ready:'助手 v'+version+' · 读取投保完成的订单，含续保和非续保。',unsupported:'手机只能查看教程；Safari、Firefox 无法安装这三个采集助手。请在电脑 Chrome 或 Edge 安装，也可以直接选择咔嚓保导出的 CSV 文件。'}[phase];
 const orderLink=<a className="btn btn-secondary text-sm" href="https://www.kachabao.com/index/pcHome/order" target="_blank" rel="noopener noreferrer">打开咔嚓保</a>;
 const fileButton=<Button variant="secondary" disabled={busy} onClick={chooseFile}><Upload size={16} aria-hidden="true"/>选择官网 CSV</Button>;
 const alternative=<CaptureAlternative><div className="mt-3 flex flex-wrap gap-2">{fileButton}{orderLink}</div></CaptureAlternative>;
 const failed=!!error&&!guide&&!reading&&!waiting;
 return <div data-kcb-bridge={phase} data-kcb-install-guide={guide?'true':undefined} className="space-y-5 text-sm">
 {guide?<CaptureInstallGuide title={title} description={desc} url={KCB_ZIP} assistantName="咔嚓保采集助手" loginLabel="咔嚓保登录" extensionUrl={extensionUrl}
 returnDescription="回到保宝刷新并检测，点采集后在咔嚓保登录，完成后在保宝预览。" management={<><Button variant="secondary" onClick={copy}><Copy size={16} aria-hidden="true"/>复制扩展管理地址</Button>{hint&&<p role="status" className="text-xs text-gray-600">{hint}</p>}</>} alternative={alternative}/>:
 <><CaptureStatusCard title={reading?'正在准备导入预览':loginWaiting?'等待咔嚓保登录':waiting?'正在读取咔嚓保订单':failed?'采集遇到问题':title}
 message={reading?'正在核对已有的客户和保单。':loginWaiting?'请在刚打开的咔嚓保标签页登录。若停在首页，进入「投保订单」即可自动继续；请保留此保宝窗口。':waiting?'正在核对投保完成订单与导出份数…':failed?error:desc}
 kind={failed||phase==='unsupported'?'error':waiting||reading?'collecting':phase==='checking'?'checking':'ready'}
 footnote={!reading&&!waiting&&phase==='ready'?'使用当前 Chrome 个人资料里已登录的咔嚓保账号；未登录时请在官网登录。账号会在预览里核对。':undefined}/>
 {phase==='unsupported'&&!reading?<><div className="flex flex-wrap gap-2">{fileButton}{orderLink}</div><details className="border-t border-gray-100 pt-3"><summary className="cursor-pointer">查看电脑安装步骤</summary><div className="mt-3"><CollectorInstallSteps url={KCB_ZIP} assistantName="咔嚓保采集助手" downloadLabel="下载采集助手" returnDescription="在电脑正式保宝页面安装后点击采集助手检测。" management={null}/></div></details></>:!waiting&&!reading&&phase!=='checking'&&alternative}</>}
 {guide&&error&&<p role="alert" className="text-danger-600">{error}</p>}
 <CaptureFooter className="kachabao-capture-footer">
 <Button variant="secondary" onClick={onClose}>{guide?'稍后安装':'关闭'}</Button>
 {guide?<><Button variant="secondary" onClick={reload}><RefreshCw size={16} aria-hidden="true"/>安装好了，刷新并检测</Button><InstallDownload url={KCB_ZIP}/></>:
 !waiting&&!reading&&phase==='ready'?<><Button variant="secondary" onClick={retry}>重新检测</Button><Button variant="primary" onClick={start} disabled={busy}>{failed?(/登录/.test(error)?'我已登录，继续采集':'重新尝试'):'采集投保完成订单'}</Button></>:null}
 </CaptureFooter></div>;
}
