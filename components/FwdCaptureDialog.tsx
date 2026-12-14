import React, {useEffect, useRef, useState} from 'react';
import {AlertCircle, Check, Download, ExternalLink, LoaderCircle, Puzzle, RefreshCw, ShieldCheck} from 'lucide-react';
import Button from './ui/Button';
import WorkspaceDialog, {WorkspaceDialogFooter} from './WorkspaceDialog';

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
  return <WorkspaceDialog title="FWD 保单采集" size="import" className="fwd-capture-dialog" mobileFullscreen closeDisabled={false} onClose={onClose}>
    {bridge==='missing'?<div className="space-y-5 text-sm">
      <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
        <ShieldCheck size={20} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true"/>
      <div><p className="font-medium text-gray-900">未检测到 FWD 采集助手</p><p className="mt-1 leading-relaxed text-gray-600">请按下面三步安装或重新加载扩展，再点“安装好了，重新检测”。已安装却仍提示未检测到时，请在扩展管理里重新加载扩展，并刷新一次保宝页面。</p></div>
      </div>
      <ol className="grid gap-3 sm:grid-cols-3">
        <li className="rounded-xl border border-gray-200 p-4">
          <a className="flex h-16 items-center justify-center gap-2 rounded-lg bg-gray-50 text-gray-700 hover:bg-gray-100" href={DOWNLOAD_URL} download aria-label="下载 FWD 采集助手" title="下载 FWD 采集助手"><Download size={23} aria-hidden="true"/><span className="text-sm font-medium">FWD 采集助手</span></a>
          <p className="mt-3 text-xs font-semibold text-gray-900">1. 下载并解压</p><p className="mt-1 text-xs leading-relaxed text-gray-500">解压后保留这个文件夹，不要移动其中文件。</p>
        </li>
        <li className="rounded-xl border border-gray-200 p-4">
          <div className="flex h-16 flex-col justify-center rounded-lg bg-gray-50 px-3 text-gray-700">
            <div className="flex items-center gap-2"><Puzzle size={18} aria-hidden="true"/><span className="text-xs font-medium">扩展管理</span></div>
            <span className="mt-2 truncate rounded border border-gray-200 bg-white px-2 py-1 font-mono text-[13px] text-gray-600">{EXTENSIONS_URL}</span>
          </div>
          <p className="mt-3 text-xs font-semibold text-gray-900">2. 加载解压后的文件夹</p><p className="mt-1 text-xs leading-relaxed text-gray-500">开启开发者模式，点“加载已解压的扩展程序”。</p>
        </li>
        <li className="rounded-xl border border-gray-200 p-4">
          <div className="flex h-16 items-center justify-center gap-3 rounded-lg bg-gray-50 text-gray-700"><span className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-medium">FWD 登录</span><span aria-hidden="true" className="text-gray-400">→</span><span className="rounded-lg bg-gray-900 px-3 py-2 text-xs font-medium text-white">保宝预览</span></div>
          <p className="mt-3 text-xs font-semibold text-gray-900">3. 返回保宝采集</p><p className="mt-1 text-xs leading-relaxed text-gray-500">点“安装好了，重新检测”，检测到扩展后会自动打开 FWD 并采集。</p>
        </li>
      </ol>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" onClick={openExtensions} aria-label="打开扩展管理页"><ExternalLink size={16} aria-hidden="true"/>打开扩展管理页</Button>
        {extensionsHint?<p role="status" className="text-xs leading-relaxed text-gray-600">{extensionsHint}</p>:null}
      </div>
      <details className="border-t border-gray-100 pt-4"><summary className="cursor-pointer text-xs text-gray-500">已经有以前导出的文件</summary><Button className="mt-3" variant="secondary" onClick={onLegacyImport}>导入采集文件</Button></details>
    </div>:<div className="space-y-5 text-sm">
      <div className="rounded-xl border border-gray-200 p-5">
        <div className="flex items-start gap-3">
          <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${status.phase==='error'?'bg-red-50 text-danger-600':collecting?'bg-blue-50 text-blue-600':'bg-gray-100 text-gray-700'}`}>
            {status.phase==='error'?<AlertCircle size={18} aria-hidden="true"/>:collecting?<LoaderCircle size={18} className="animate-spin" aria-hidden="true"/>:<Check size={18} aria-hidden="true"/>}
          </span>
          <div className="min-w-0"><p className="font-medium text-gray-900">{status.phase==='error'?'采集遇到问题':collecting?'正在读取 FWD 保单':'采集已准备'}</p><p role="status" aria-live="polite" className="mt-1 leading-relaxed text-gray-600">{status.message||'正在连接 FWD…'}</p></div>
        </div>
        {(collecting||status.total!=null)&&<p className="mt-4 text-xs text-gray-500"><strong className="text-lg font-semibold tabular-nums text-gray-900">{status.count||0}</strong> / {status.total??'—'} 份正式保单{status.detailDone!=null?`，详情 ${status.detailDone} 份`:''}{status.failed?`，失败 ${status.failed} 份`:''}</p>}
      </div>
      <p className="text-xs leading-relaxed text-gray-500">只读取当前登录账号在 FWD 查询页本来能看到的正式保单；采集完成后会在这里预览，确认后才保存。</p>
    </div>}
    <WorkspaceDialogFooter className="fwd-capture-footer">
      <Button variant="secondary" onClick={onClose}>{bridge==='missing'?'稍后安装':'关闭'}</Button>
      {bridge==='missing'&&<><Button variant="secondary" onClick={restartDetection}><RefreshCw size={16} aria-hidden="true"/>安装好了，重新检测</Button><a className="btn btn-primary text-sm" href={DOWNLOAD_URL} download><Download size={16} aria-hidden="true"/>下载采集助手</a></>}
      {bridge!=='missing'&&status.phase==='error'&&<><Button variant="secondary" onClick={restartDetection}><RefreshCw size={16} aria-hidden="true"/>重新检测</Button><Button variant="primary" onClick={()=>request(true)}>重新尝试</Button></>}
      {bridge!=='missing'&&status.phase==='waiting_login'&&<Button variant="primary" onClick={()=>request(true)}>再次打开 FWD</Button>}
    </WorkspaceDialogFooter>
  </WorkspaceDialog>;
}
