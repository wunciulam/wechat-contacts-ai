import React, {useEffect, useRef, useState} from 'react';
import {Copy, Download, RefreshCw} from 'lucide-react';
import Button from './ui/Button';
import {CaptureDialogShell,CaptureInstallGuide,CaptureStatusCard,CaptureFooter,InstallDownload,LegacyImport} from './PolicyCaptureUI';

type Phase = 'checking' | 'opening' | 'waiting_login' | 'collecting' | 'error';
type CaptureStatus = {phase?: Phase; message?: string; count?: number; total?: number; detailDone?: number; failed?: number};
const EXTENSIONS_URL = 'chrome://extensions';
const RESUME_KEY = 'baobao-mingya-capture-resume';

export default function MingyaCaptureDialog({open,onClose,onLegacyImport}:{
  open:boolean;
  onClose:()=>void;
  onLegacyImport:()=>void;
}) {
  const [bridge,setBridge]=useState<'checking'|'ready'|'missing'>('checking');
  const [status,setStatus]=useState<CaptureStatus>({phase:'checking',message:'正在检测采集助手…'});
  const [copied,setCopied]=useState(false);
  const requested=useRef(false);

  function request(retry=false){
    if(requested.current&&!retry)return;
    requested.current=true;
    setStatus({phase:'opening',message:'正在打开明亚工作台…'});
    window.postMessage({type:retry?'MINGYA_CAPTURE_RETRY':'MINGYA_CAPTURE_REQUEST'},window.location.origin);
  }

  useEffect(()=>{
    if(!open)requested.current=false;
  },[open]);

  useEffect(()=>{
    if(!open)return;
    setCopied(false);setBridge('checking');
    setStatus({phase:'checking',message:'正在检测采集助手…'});
    let active=true,timer:number|undefined;
    const receive=(event:MessageEvent)=>{
      if(!active||event.source!==window||event.origin!==window.location.origin||event.data?.type!=='MINGYA_CAPTURE_STATUS')return;
      const next=event.data.status as CaptureStatus|undefined;
      if(next&&typeof next==='object')setStatus(next);
    };
    window.addEventListener('message',receive);
    let tries=0;
    const detect=()=>{
      if(!active)return;
      tries++;
      if(document.documentElement.dataset.mingyaBridge==='1'){
        setBridge('ready');request();return;
      }
      if(tries>=3)setBridge('missing');
      else timer=window.setTimeout(detect,350);
    };
    detect();
    return()=>{active=false;if(timer)window.clearTimeout(timer);window.removeEventListener('message',receive);};
  },[open]);

  async function copyExtensions(){
    try{await navigator.clipboard.writeText(EXTENSIONS_URL);setCopied(true);window.setTimeout(()=>setCopied(false),1800);}
    catch{/* The address remains visible and selectable. */}
  }
  function refreshAfterInstall(){
    try{sessionStorage.setItem(RESUME_KEY,'1');}catch{/* Reload still works without resume. */}
    window.location.reload();
  }

  if(!open)return null;
  const collecting=status.phase==='collecting';
  return <CaptureDialogShell title="明亚保单采集" className="mingya-capture-dialog" onClose={onClose}>
    {bridge==='missing'?<CaptureInstallGuide title="需要安装一次采集助手" description="浏览器禁止保宝直接读取另一个网站的保单。安装后，点采集会打开明亚工作台；登录后自动进入「保单」，读取当前账号的保单、缴费银行和保障信息，并回到这里预览。" assistantName="明亚采集助手" loginLabel="明亚登录" returnDescription="刷新此页后点采集，明亚工作台登录完成后会自动进入「保单」并读取。" management={<Button variant="secondary" onClick={copyExtensions}><Copy size={16} aria-hidden="true"/>{copied?'已复制':'复制扩展管理地址'}</Button>} url="/downloads/mingya-capture-extension-v1.5.5.zip" alternative={<LegacyImport onClick={onLegacyImport}/>}/>:
    <CaptureStatusCard title={collecting?'正在读取明亚保单':'采集已准备'} message={status.message||'正在连接明亚…'} kind={status.phase==='error'?'error':collecting?'collecting':'ready'}
      progress={(collecting||status.total!=null)?<><strong className="text-lg font-semibold tabular-nums text-gray-900">{status.count||0}</strong> / {status.total??'—'} 份保单{status.detailDone!=null?`，详情 ${status.detailDone} 份`:''}{status.failed?`，失败 ${status.failed} 份`:''}</>:null} footnote="只读取当前登录账号在明亚页面本来能看到的保单；采集完成后会在这里预览，确认后才保存。"/>}
    <CaptureFooter className="mingya-capture-footer">
      <a className="mr-auto inline-flex min-h-[44px] items-center gap-1 px-1 text-xs text-gray-500 underline-offset-2 hover:text-gray-700 hover:underline" href="/downloads/mingya-capture-extension-v1.5.5.zip" download><Download size={14} aria-hidden="true"/>下载 / 更新采集助手</a>
      <Button variant="secondary" onClick={onClose}>{bridge==='missing'?'稍后安装':'关闭'}</Button>
      {bridge==='missing'&&<><Button variant="secondary" onClick={refreshAfterInstall}><RefreshCw size={16} aria-hidden="true"/>安装好了，刷新并检测</Button><InstallDownload url="/downloads/mingya-capture-extension-v1.5.5.zip"/></>}
      {bridge!=='missing'&&(status.phase==='waiting_login'||status.phase==='error')&&<Button variant="primary" onClick={()=>request(status.phase==='error')}>{status.phase==='error'?'重新尝试':'再次打开明亚'}</Button>}
    </CaptureFooter>
  </CaptureDialogShell>;
}

export {RESUME_KEY};
