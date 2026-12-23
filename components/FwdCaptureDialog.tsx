import React, {useEffect, useRef, useState} from 'react';
import {ExternalLink, RefreshCw} from 'lucide-react';
import Button from './ui/Button';
import {CaptureDialogShell,CaptureInstallGuide,CaptureStatusCard,CaptureFooter,InstallDownload,LegacyImport} from './PolicyCaptureUI';

type Phase = 'checking' | 'opening' | 'waiting_login' | 'collecting' | 'error';
type CaptureStatus = {phase?: Phase; message?: string; count?: number; total?: number; detailDone?: number; failed?: number};
const EXTENSIONS_URL = 'chrome://extensions';
const DOWNLOAD_URL = '/downloads/fwd-capture-extension-v1.1.6.zip';
const DETECT_TIMEOUT = 1500;
const STATUS_TIMEOUT = 45000;

export default function FwdCaptureDialog({open,onClose,onLegacyImport}:{
  open:boolean;
  onClose:()=>void;
  onLegacyImport:()=>void;
}) {
  const [bridge,setBridge]=useState<'checking'|'ready'|'missing'>('checking');
  const [status,setStatus]=useState<CaptureStatus>({phase:'checking',message:'正在检测 FWD 采集助手…'});
  const [extensionsHint,setExtensionsHint]=useState('');
  const [detectionRound,setDetectionRound]=useState(0);
  const extensionsRequest=useRef(0);
  const requested=useRef(false);
  const watchdog=useRef<number|undefined>(undefined);
  const forcedExport=useRef<number|undefined>(undefined);
  const forcedKey=useRef('');
  const forcedSent=useRef(false);

  function clearWatchdog(){
    if(watchdog.current!==undefined){window.clearTimeout(watchdog.current);watchdog.current=undefined;}
  }
  function restartDetection(){
    requested.current=false;
    forcedKey.current='';
    forcedSent.current=false;
    if(forcedExport.current!==undefined){window.clearTimeout(forcedExport.current);forcedExport.current=undefined;}
    setDetectionRound(round=>round+1);
  }
  // Background polling may stall after the collector finishes (count == total == detailDone).
  // Ask the extension to export directly instead of waiting for the next background tick.
  function scheduleForcedExport(next:CaptureStatus){
    if(next.phase!=='collecting'||forcedSent.current)return;
    if(next.total==null||next.count==null||next.count<next.total)return;
    if(next.detailDone!=null&&next.detailDone<next.total)return;
    const key=`${next.count}/${next.total}/${next.detailDone}`;
    if(forcedKey.current===key)return;
    forcedKey.current=key;
    if(forcedExport.current!==undefined)window.clearTimeout(forcedExport.current);
    forcedExport.current=window.setTimeout(()=>{
      forcedSent.current=true;
      window.postMessage({type:'FWD_EXPORT_NOW'},window.location.origin);
    },4000);
  }
  function armWatchdog(){
    clearWatchdog();
    watchdog.current=window.setTimeout(()=>restartDetection(),STATUS_TIMEOUT);
  }
  function request(retry=false){
    if(requested.current&&!retry)return;
    requested.current=true;
    setStatus({phase:'opening',message:'正在打开 FWD 正式保单查询页…'});
    window.postMessage({type:retry?'FWD_CAPTURE_RETRY':'FWD_CAPTURE_REQUEST'},window.location.origin);
    armWatchdog();
  }

  useEffect(()=>{
    if(!open){requested.current=false;clearWatchdog();}
  },[open]);

  useEffect(()=>{
    if(!open)return;
    setExtensionsHint('');setBridge('checking');
    forcedKey.current='';forcedSent.current=false;
    setStatus({phase:'checking',message:'正在检测 FWD 采集助手…'});
    let active=true,pong=false;
    let interval:number|undefined,timeout:number|undefined;
    const receive=(event:MessageEvent)=>{
      if(!active||event.source!==window||event.origin!==window.location.origin)return;
      const type=event.data?.type;
      if(type==='FWD_EXTENSIONS_OPENED'){
        extensionsRequest.current++;
        setExtensionsHint('已在新标签页打开扩展管理页。');
        return;
      }
      if(type==='FWD_BRIDGE_PONG'){
        if(pong)return;
        pong=true;
        if(interval!==undefined)window.clearInterval(interval);
        if(timeout!==undefined)window.clearTimeout(timeout);
        setBridge('ready');
        request();
        return;
      }
      if(type==='FWD_CAPTURE_STATUS'){
        const next=event.data.status as CaptureStatus|undefined;
        if(!next||typeof next!=='object')return;
        setStatus(next);
        if(next.phase==='error'||next.phase==='waiting_login'){
          clearWatchdog();
          if(forcedExport.current!==undefined){window.clearTimeout(forcedExport.current);forcedExport.current=undefined;}
        }else{
          armWatchdog();
          scheduleForcedExport(next);
        }
      }
    };
    window.addEventListener('message',receive);
    const ping=()=>{if(active)window.postMessage({type:'FWD_BRIDGE_PING'},window.location.origin);};
    ping();
    interval=window.setInterval(ping,200);
    timeout=window.setTimeout(()=>{
      if(!active||pong)return;
      if(interval!==undefined)window.clearInterval(interval);
      setBridge('missing');
      setStatus({phase:'checking',message:'未检测到 FWD 采集助手'});
    },DETECT_TIMEOUT);
    return()=>{
      active=false;
      if(interval!==undefined)window.clearInterval(interval);
      if(timeout!==undefined)window.clearTimeout(timeout);
      window.removeEventListener('message',receive);
    };
  },[open,detectionRound]);

  useEffect(()=>()=>{clearWatchdog();if(forcedExport.current!==undefined)window.clearTimeout(forcedExport.current);},[]);

  function openExtensions(){
    const request=++extensionsRequest.current;
    setExtensionsHint('正在打开扩展管理页…');
    window.postMessage({type:'FWD_OPEN_EXTENSIONS'},window.location.origin);
    window.setTimeout(async()=>{
      if(extensionsRequest.current!==request)return;
      // Chrome blocks ordinary web pages from opening chrome:// URLs, so fall back to
      // copying the address when no live extension confirms it opened a new tab.
      try{
        await navigator.clipboard.writeText(EXTENSIONS_URL);
        setExtensionsHint('Chrome 不允许网页直接打开扩展管理页；地址已复制，请粘贴到地址栏（Ctrl/⌘+L）打开。');
      }catch{
        setExtensionsHint('Chrome 不允许网页直接打开扩展管理页，请在地址栏输入 chrome://extensions。');
      }
    },500);
  }

  if(!open)return null;
  const collecting=status.phase==='collecting';
  return <CaptureDialogShell title="FWD 保单采集" className="fwd-capture-dialog" onClose={onClose}>
    {bridge==='missing'?<CaptureInstallGuide title="未检测到 FWD 采集助手" description="请按下面三步安装或重新加载扩展，再点“安装好了，重新检测”。已安装却仍提示未检测到时，请在扩展管理里重新加载扩展，并刷新一次保宝页面。" assistantName="FWD 采集助手" downloadLabel="下载 FWD 采集助手" loginLabel="FWD 登录" returnDescription="点“安装好了，重新检测”，检测到扩展后会自动打开 FWD 并采集。" management={<><Button variant="secondary" onClick={openExtensions} aria-label="打开扩展管理页"><ExternalLink size={16} aria-hidden="true"/>打开扩展管理页</Button>{extensionsHint?<p role="status" className="text-xs leading-relaxed text-gray-600">{extensionsHint}</p>:null}</>} url={DOWNLOAD_URL} alternative={<LegacyImport onClick={onLegacyImport}/>}/>:
    <CaptureStatusCard title={status.phase==='error'?'采集遇到问题':collecting?'正在读取 FWD 保单':'采集已准备'} message={status.message||'正在连接FWD…'} kind={status.phase==='error'?'error':collecting?'collecting':'ready'}
      progress={(collecting||status.total!=null)?<><strong className="text-lg font-semibold tabular-nums text-gray-900">{status.count||0}</strong> / {status.total??'—'} 份正式保单{status.detailDone!=null?`，详情 ${status.detailDone} 份`:''}{status.failed?`，失败 ${status.failed} 份`:''}</>:null} footnote="只读取当前登录账号在 FWD 查询页本来能看到的正式保单；采集完成后会在这里预览，确认后才保存。"/>}
    <CaptureFooter className="fwd-capture-footer">
      <Button variant="secondary" onClick={onClose}>{bridge==='missing'?'稍后安装':'关闭'}</Button>
      {bridge==='missing'&&<><Button variant="secondary" onClick={restartDetection}><RefreshCw size={16} aria-hidden="true"/>安装好了，重新检测</Button><InstallDownload url={DOWNLOAD_URL}/></>}
      {bridge!=='missing'&&status.phase==='error'&&<><Button variant="secondary" onClick={restartDetection}><RefreshCw size={16} aria-hidden="true"/>重新检测</Button><Button variant="primary" onClick={()=>request(true)}>重新尝试</Button></>}
      {bridge!=='missing'&&status.phase==='waiting_login'&&<Button variant="primary" onClick={()=>request(true)}>再次打开 FWD</Button>}
    </CaptureFooter>
  </CaptureDialogShell>;
}
