import type {ReactNode} from 'react';
import {AlertCircle,Check,Download,LoaderCircle,ShieldCheck} from 'lucide-react';
import Button from './ui/Button';
import {CollectorInstallSteps} from './CollectorInstallSteps';
import WorkspaceDialog, {WorkspaceDialogFooter} from './WorkspaceDialog';

export function CaptureDialogShell({title,className,onClose,children,locked=false}:{title:string;className:string;onClose:()=>void;children:ReactNode;locked?:boolean}){
  return <WorkspaceDialog title={title} size="import" className={'policy-capture-dialog '+className} mobileFullscreen closeDisabled={locked} onClose={onClose}>{children}</WorkspaceDialog>;
}
export function CaptureAlternative({children,title='已经有以前导出的文件'}:{title?:string;children:ReactNode}){
  return <details className="border-t border-gray-100 pt-4"><summary className="cursor-pointer text-xs text-gray-500">{title}</summary>{children}</details>;
}
export function CaptureInstallGuide({title,description,url,downloadLabel='下载采集助手',assistantName,extensionUrl='chrome://extensions',loginLabel,returnDescription,management,alternative}:{title:string;description:string;url:string;downloadLabel?:string;assistantName:string;extensionUrl?:string;loginLabel:string;returnDescription:string;management:ReactNode;alternative:ReactNode}){return <div className="space-y-3 text-sm">
      <div className="wb-capture-intro">
        <ShieldCheck size={20} className="mt-0.5 shrink-0 text-gray-600" aria-hidden="true"/>
      <div><p className="font-medium text-gray-900">{title}</p><p className="mt-1 leading-relaxed text-gray-600">{description}</p></div>
      </div>
      {typeof location!=='undefined'&&['127.0.0.1','localhost'].includes(location.hostname)&&location.port!=='4197'&&title!=='首次安装采集助手'&&<p role="note" className="rounded-lg bg-gray-50 p-3 text-xs leading-relaxed text-gray-600">教学预览：此本地地址用于查看安装步骤，不代表真实扩展的安装状态。正式检测请在保宝网站打开。</p>}
      <CollectorInstallSteps url={url} assistantName={assistantName} downloadLabel={downloadLabel} returnDescription={returnDescription} management={management}/>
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

// Development-only teaching deep link. It neither probes nor starts any installed extension.
export function CollectorGuideDemo({kind,onClose}:{kind:'mingya'|'fwd'|'kachabao';onClose:()=>void}){
 if(!import.meta.env.DEV)return null;
 const data={
  mingya:{title:'明亚保单采集',name:'明亚采集助手',url:'/downloads/mingya-capture-extension-v1.5.5.zip'},
  fwd:{title:'FWD 保单采集',name:'FWD 采集助手',url:'/downloads/fwd-capture-extension-v1.1.6.zip'},
  kachabao:{title:'咔嚓保保单采集',name:'咔嚓保采集助手',url:'/downloads/kachabao-capture-v1.0.3.zip'},
 }[kind];
 return <CaptureDialogShell title={data.title} className="collector-guide-demo" onClose={onClose}>
  <CaptureInstallGuide title="首次安装采集助手" description="按下方教程完成安装。此页面只展示教学，不检测已安装扩展、不采集真实保单。" url={data.url} assistantName={data.name} loginLabel="" returnDescription="回到正式保宝页面，点击安装好了并检测。检测成功后在服务商官网正常登录并采集。" management={null} alternative={null}/>
  <CaptureFooter className="kachabao-capture-footer"><Button variant="secondary" onClick={onClose}>关闭教学</Button><Button variant="secondary" disabled>正式站检测</Button><InstallDownload url={data.url}/></CaptureFooter>
 </CaptureDialogShell>;
}
