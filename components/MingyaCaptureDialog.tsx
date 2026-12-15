import React, {useEffect, useRef, useState} from 'react';
import {AlertCircle, Check, Copy, Download, LoaderCircle, Puzzle, RefreshCw, ShieldCheck} from 'lucide-react';
import Button from './ui/Button';
import WorkspaceDialog, {WorkspaceDialogFooter} from './WorkspaceDialog';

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
  return <WorkspaceDialog title="明亚保单采集" size="import" className="mingya-capture-dialog" mobileFullscreen closeDisabled={false} onClose={onClose}>
    {bridge==='missing'?<div className="space-y-5 text-sm">
      <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
        <ShieldCheck size={20} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true"/>
      <div><p className="font-medium text-gray-900">需要安装一次采集助手</p><p className="mt-1 leading-relaxed text-gray-600">浏览器禁止保宝直接读取另一个网站的保单。安装后，点采集会打开明亚工作台；登录后自动进入「保单」，读取当前账号的保单、缴费银行和保障信息，并回到这里预览。</p></div>
      </div>
      <ol className="grid gap-3 sm:grid-cols-3">
        <li className="rounded-xl border border-gray-200 p-4">
          <a className="flex h-16 items-center justify-center gap-2 rounded-lg bg-gray-50 text-gray-700 hover:bg-gray-100" href="/downloads/mingya-capture-extension-v1.5.4.zip" download aria-label="下载采集助手" title="下载采集助手"><Download size={23} aria-hidden="true"/><span className="text-sm font-medium">明亚采集助手</span></a>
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
          <div className="flex h-16 items-center justify-center gap-3 rounded-lg bg-gray-50 text-gray-700"><span className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-medium">明亚登录</span><span aria-hidden="true" className="text-gray-400">→</span><span className="rounded-lg bg-gray-900 px-3 py-2 text-xs font-medium text-white">保宝预览</span></div>
          <p className="mt-3 text-xs font-semibold text-gray-900">3. 返回保宝采集</p><p className="mt-1 text-xs leading-relaxed text-gray-500">刷新此页后点采集，明亚工作台登录完成后会自动进入「保单」并读取。</p>
        </li>
      </ol>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" onClick={copyExtensions}><Copy size={16} aria-hidden="true"/>{copied?'已复制':'复制扩展管理地址'}</Button>
      </div>
      <details className="border-t border-gray-100 pt-4"><summary className="cursor-pointer text-xs text-gray-500">已经有以前导出的文件</summary><Button className="mt-3" variant="secondary" onClick={onLegacyImport}>导入采集文件</Button></details>
    </div>:<div className="space-y-5 text-sm">
      <div className="rounded-xl border border-gray-200 p-5">
        <div className="flex items-start gap-3">
          <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${status.phase==='error'?'bg-red-50 text-danger-600':collecting?'bg-blue-50 text-blue-600':'bg-gray-100 text-gray-700'}`}>
            {status.phase==='error'?<AlertCircle size={18} aria-hidden="true"/>:collecting?<LoaderCircle size={18} className="animate-spin" aria-hidden="true"/>:<Check size={18} aria-hidden="true"/>}
          </span>
          <div className="min-w-0"><p className="font-medium text-gray-900">{collecting?'正在读取明亚保单':'采集已准备'}</p><p role="status" aria-live="polite" className="mt-1 leading-relaxed text-gray-600">{status.message||'正在连接明亚…'}</p></div>
        </div>
        {(collecting||status.total!=null)&&<p className="mt-4 text-xs text-gray-500"><strong className="text-lg font-semibold tabular-nums text-gray-900">{status.count||0}</strong> / {status.total??'—'} 份保单{status.detailDone!=null?`，详情 ${status.detailDone} 份`:''}{status.failed?`，失败 ${status.failed} 份`:''}</p>}
      </div>
      <p className="text-xs leading-relaxed text-gray-500">只读取当前登录账号在明亚页面本来能看到的保单；采集完成后会在这里预览，确认后才保存。</p>
    </div>}
    <WorkspaceDialogFooter className="mingya-capture-footer">
      <a className="mr-auto inline-flex min-h-[44px] items-center gap-1 px-1 text-xs text-gray-500 underline-offset-2 hover:text-gray-700 hover:underline" href="/downloads/mingya-capture-extension-v1.5.4.zip" download><Download size={14} aria-hidden="true"/>下载 / 更新采集助手</a>
      <Button variant="secondary" onClick={onClose}>{bridge==='missing'?'稍后安装':'关闭'}</Button>
      {bridge==='missing'&&<><Button variant="secondary" onClick={refreshAfterInstall}><RefreshCw size={16} aria-hidden="true"/>安装好了，刷新并检测</Button><a className="btn btn-primary text-sm" href="/downloads/mingya-capture-extension-v1.5.4.zip" download><Download size={16} aria-hidden="true"/>下载采集助手</a></>}
      {bridge!=='missing'&&(status.phase==='waiting_login'||status.phase==='error')&&<Button variant="primary" onClick={()=>request(status.phase==='error')}>{status.phase==='error'?'重新尝试':'再次打开明亚'}</Button>}
    </WorkspaceDialogFooter>
  </WorkspaceDialog>;
}

export {RESUME_KEY};
