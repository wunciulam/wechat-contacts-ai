import type {ReactNode} from 'react';
import {AlertCircle,Check,Download,LoaderCircle,Puzzle,ShieldCheck} from 'lucide-react';
import Button from './ui/Button';
import WorkspaceDialog, {WorkspaceDialogFooter} from './WorkspaceDialog';

export function CaptureDialogShell({title,className,onClose,children,locked=false}:{title:string;className:string;onClose:()=>void;children:ReactNode;locked?:boolean}){
  return <WorkspaceDialog title={title} size="import" className={'policy-capture-dialog '+className} mobileFullscreen closeDisabled={locked} onClose={onClose}>{children}</WorkspaceDialog>;
}
export function CaptureAlternative({children,title='已经有以前导出的文件'}:{title?:string;children:ReactNode}){
  return <details className="border-t border-gray-100 pt-4"><summary className="cursor-pointer text-xs text-gray-500">{title}</summary>{children}</details>;
}
export function CaptureInstallGuide({title,description,url,downloadLabel='下载采集助手',assistantName,extensionUrl='chrome://extensions',loginLabel,returnDescription,management,alternative}:{title:string;description:string;url:string;downloadLabel?:string;assistantName:string;extensionUrl?:string;loginLabel:string;returnDescription:string;management:ReactNode;alternative:ReactNode}){return <div className="space-y-5 text-sm">
      <div className="wb-capture-intro">
        <ShieldCheck size={20} className="mt-0.5 shrink-0 text-gray-600" aria-hidden="true"/>
      <div><p className="font-medium text-gray-900">{title}</p><p className="mt-1 leading-relaxed text-gray-600">{description}</p></div>
      </div>
      <ol className="wb-capture-steps grid gap-3 sm:grid-cols-3">
        <li className="rounded-xl border border-gray-200 p-4">
          <a className="flex h-16 items-center justify-center gap-2 rounded-lg bg-gray-50 text-gray-700 hover:bg-gray-100" href={url} download aria-label={downloadLabel} title={downloadLabel}><Download size={23} aria-hidden="true"/><span className="text-sm font-medium">{assistantName}</span></a>
          <p className="mt-3 text-xs font-semibold text-gray-900">1. 下载并解压</p><p className="mt-1 text-xs leading-relaxed text-gray-500">解压后保留这个文件夹，不要移动其中文件。</p>
        </li>
        <li className="rounded-xl border border-gray-200 p-4">
          <div className="flex h-16 flex-col justify-center rounded-lg bg-gray-50 px-3 text-gray-700">
            <div className="flex items-center gap-2"><Puzzle size={18} aria-hidden="true"/><span className="text-xs font-medium">扩展管理</span></div>
            <span className="mt-2 truncate rounded border border-gray-200 bg-white px-2 py-1 font-mono text-[13px] text-gray-600">{extensionUrl}</span>
          </div>
          <p className="mt-3 text-xs font-semibold text-gray-900">2. 加载解压后的文件夹</p><p className="mt-1 text-xs leading-relaxed text-gray-500">开启开发者模式，点“加载已解压的扩展程序”。</p>
        </li>
        <li className="rounded-xl border border-gray-200 p-4">
          <div className="flex h-16 items-center justify-center gap-3 rounded-lg bg-gray-50 text-gray-700"><span className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-medium">{loginLabel}</span><span aria-hidden="true" className="text-gray-400">→</span><span className="rounded-lg bg-gray-900 px-3 py-2 text-xs font-medium text-white">保宝预览</span></div>
          <p className="mt-3 text-xs font-semibold text-gray-900">3. 返回保宝采集</p><p className="mt-1 text-xs leading-relaxed text-gray-500">{returnDescription}</p>
        </li>
      </ol>
      <div className="flex flex-wrap items-center gap-2">{management}</div>
      {alternative}
    </div>;}
export function CaptureStatusCard({title,message,kind='ready',progress,footnote}:{title:string;message:ReactNode;kind?:'ready'|'error'|'collecting'|'checking';progress?:ReactNode;footnote?:ReactNode}){
 const error=kind==='error', spinning=kind==='collecting'||kind==='checking';
 return <div className="space-y-5 text-sm"><div className="rounded-xl border border-gray-200 p-5">
 <div className="flex items-start gap-3">
 <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${error?'bg-red-50 text-danger-600':kind==='collecting'?'bg-blue-50 text-blue-600':'bg-gray-100 text-gray-700'}`}>{error?<AlertCircle size={18} aria-hidden="true"/>:spinning?<LoaderCircle size={18} className="animate-spin" aria-hidden="true"/>:<Check size={18} aria-hidden="true"/>}</span>
 <div className="min-w-0"><p className="font-medium text-gray-900">{title}</p><p role="status" aria-live="polite" className="mt-1 leading-relaxed text-gray-600">{message}</p></div>
 </div>{progress&&<p className="mt-4 text-xs text-gray-500">{progress}</p>}</div>{footnote&&<p className="text-xs leading-relaxed text-gray-500">{footnote}</p>}</div>;
}
export function CaptureFooter({className,children}:{className:string;children:ReactNode}){return <WorkspaceDialogFooter className={className}>{children}</WorkspaceDialogFooter>;}
export function InstallDownload({url}:{url:string}){return <a className="btn btn-primary text-sm" href={url} download><Download size={16} aria-hidden="true"/>下载采集助手</a>;}
export function LegacyImport({onClick}:{onClick:()=>void}){return <CaptureAlternative><Button className="mt-3" variant="secondary" onClick={onClick}>导入采集文件</Button></CaptureAlternative>;}
