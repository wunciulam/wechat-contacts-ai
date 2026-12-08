import React,{useState} from 'react';
import {AlertCircle,Copy,Download,ExternalLink,Puzzle,ShieldCheck} from 'lucide-react';
import Button from './ui/Button';
import WorkspaceDialog,{WorkspaceDialogFooter} from './WorkspaceDialog';

const EXTENSIONS_URL='chrome://extensions';
const FWD_URL='https://irisplus.fwd.com.hk/';
const DOWNLOAD_URL='/downloads/fwd-capture-extension-v1.0.1.zip';

export default function FwdCaptureDialog({open,onClose,onImportFile}:{
  open:boolean;
  onClose:()=>void;
  onImportFile:()=>void;
}) {
  const [copied,setCopied]=useState(false);
  async function copyExtensions(){
    try{await navigator.clipboard.writeText(EXTENSIONS_URL);setCopied(true);window.setTimeout(()=>setCopied(false),1800);}
    catch{/* The address remains visible when clipboard access is unavailable. */}
  }
  if(!open)return null;
  return <WorkspaceDialog title="FWD 保单采集" size="import" className="fwd-capture-dialog" mobileFullscreen onClose={onClose}>
    <div className="space-y-5 text-sm">
      <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
        <ShieldCheck size={20} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true"/>
        <div><p className="font-medium text-gray-900">需要安装一次采集助手</p><p className="mt-1 leading-relaxed text-gray-600">浏览器需要扩展读取已登录的 FWD「保單及客戶」页面。采集完成后，在扩展里点「导入保宝」，保单会回到这里预览。</p></div>
      </div>
      <ol className="grid gap-3 sm:grid-cols-3">
        <li className="rounded-xl border border-gray-200 p-4">
          <a className="flex h-16 items-center justify-center gap-2 rounded-lg border border-gray-200 bg-white text-gray-700 hover:bg-gray-50" href={DOWNLOAD_URL} download aria-label="下载 FWD 采集助手" title="下载 FWD 采集助手"><Download size={23} aria-hidden="true"/><span className="text-sm font-medium">下载 FWD 采集助手</span></a>
          <p className="mt-3 text-xs font-semibold text-gray-900">1. 下载并解压</p><p className="mt-1 text-xs leading-relaxed text-gray-500">解压后保留文件夹，不要移动其中文件。</p>
        </li>
        <li className="rounded-xl border border-gray-200 p-4">
          <div className="flex h-16 flex-col justify-center rounded-lg bg-gray-50 px-3 text-gray-700"><div className="flex items-center gap-2"><Puzzle size={18} aria-hidden="true"/><span className="text-xs font-medium">扩展管理</span></div><span className="mt-2 truncate rounded border border-gray-200 bg-white px-2 py-1 font-mono text-[13px] text-gray-600">{EXTENSIONS_URL}</span></div>
          <p className="mt-3 text-xs font-semibold text-gray-900">2. 加载解压后的文件夹</p><p className="mt-1 text-xs leading-relaxed text-gray-500">开启开发者模式，点“加载已解压的扩展程序”。</p>
        </li>
        <li className="rounded-xl border border-gray-200 p-4">
          <div className="flex h-16 items-center justify-center gap-3 rounded-lg bg-gray-50 text-gray-700"><span className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-medium">FWD 登录</span><span aria-hidden="true" className="text-gray-400">→</span><span className="rounded-lg bg-gray-900 px-3 py-2 text-xs font-medium text-white">保宝预览</span></div>
          <p className="mt-3 text-xs font-semibold text-gray-900">3. 登录 FWD 并采集</p><p className="mt-1 text-xs leading-relaxed text-gray-500">进入「保單及客戶」页面，在扩展中采集后点「导入保宝」。</p>
        </li>
      </ol>
      <div className="flex flex-wrap items-center gap-2"><Button variant="secondary" onClick={copyExtensions}><Copy size={16} aria-hidden="true"/>{copied?'已复制':'复制扩展管理地址'}</Button><Button variant="secondary" onClick={onImportFile}>导入已导出的文件</Button></div>
      <p className="flex items-start gap-2 text-xs leading-relaxed text-gray-500"><AlertCircle size={15} className="mt-0.5 shrink-0" aria-hidden="true"/>只读取当前 FWD 页面筛选条件内的正式保单；登录凭证不会写入采集文件。</p>
    </div>
    <WorkspaceDialogFooter className="fwd-capture-footer">
      <Button variant="secondary" onClick={onClose}>稍后安装</Button>
      <a className="btn btn-primary text-sm" href={FWD_URL} target="_blank" rel="noreferrer"><ExternalLink size={16} aria-hidden="true"/>打开 FWD</a>
      <a className="btn btn-primary text-sm" href={DOWNLOAD_URL} download><Download size={16} aria-hidden="true"/>下载采集助手</a>
    </WorkspaceDialogFooter>
  </WorkspaceDialog>;
}
