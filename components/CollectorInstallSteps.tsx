import {useEffect,useState,type ReactNode} from 'react';
import {ChevronLeft,ChevronRight,Copy,Download,Pause,Play,RotateCcw} from 'lucide-react';
import Button from './ui/Button';

type Browser='chrome'|'edge'|'360'|'other';
const browsers:{id:Browser;name:string;uri?:string;docs?:string;note:string}[]=[
 {id:'chrome',name:'Chrome',uri:'chrome://extensions',docs:'https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world',note:'桌面版 Chrome 支持加载解压后的扩展程序。'},
 {id:'edge',name:'Edge',uri:'edge://extensions',docs:'https://learn.microsoft.com/microsoft-edge/extensions/getting-started/extension-sideloading',note:'桌面版 Edge 支持加载解包扩展，开发人员模式可能显示在页面左侧。'},
 {id:'360',name:'360安全浏览器',uri:'chrome://extensions',docs:'https://browser.360.cn/se/help/faq-detail_gg_txzdwqby.html',note:'请先切换到桌面极速模式。仅支持 Chromium 扩展、Manifest V3 与加载解压扩展的版本可尝试，是否支持保宝以实际检测为准。'},
 {id:'other',name:'其他浏览器',note:'仅在桌面 Chromium 浏览器提供开发者模式和加载解压扩展时可尝试。扩展管理入口请查该浏览器官方帮助；没有入口请改用 Chrome 或 Edge。'},
];
const assets='/images/collector-install-guide/';
const steps=[
 ['01-download','下载安装包'],['02-unzip','解压文件'],['03-open-extensions','打开扩展管理'],['04-developer-mode','开启开发者模式'],['05-load-unpacked','加载解压扩展'],['06-select-folder','选择插件目录'],['07-detect','回保宝检测']
] as const;
function cannotInstallHere(){
 const ua=navigator.userAgent;
 if(/Android|iPhone|iPad|iPod|Mobile/i.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1))return '手机只能查看教程，请在电脑 Chrome 或 Edge 安装；Safari、Firefox 无法安装这三个采集助手。';
 if(/Firefox\//i.test(ua)||(/Safari\//.test(ua)&&!/Chrome\/|Chromium\/|Edg\//.test(ua)))return '当前 Safari 或 Firefox 无法安装这三个采集助手。请使用电脑上的 Chrome 或 Edge。';
 return '';
}
function detectedBrowser():Browser{
 const ua=navigator.userAgent;
 if(cannotInstallHere())return 'chrome';
 if(/Edg\//.test(ua))return 'edge';
 if(/360SE|360EE/i.test(ua))return '360';
 return /Chrome\//.test(ua)?'chrome':'other';
}
function reducedMotion(){return typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;}
export function CollectorInstallSteps({url,assistantName,downloadLabel,returnDescription,management}:{url:string;assistantName:string;downloadLabel:string;returnDescription:string;management:ReactNode}){
 const [browser,setBrowser]=useState<Browser>(detectedBrowser),[step,setStep]=useState(0),[playing,setPlaying]=useState(()=>!reducedMotion()),[replay,setReplay]=useState(0),[copyHint,setCopyHint]=useState(''),[broken,setBroken]=useState(false);
 const selected=browsers.find(b=>b.id===browser)!;
 const base=steps[step][0];
 const folder=url.includes('mingya-')?'mingya-export-extension':url.includes('fwd-')?'fwd-export-extension':'含 manifest.json 的解压文件夹（ZIP 无内部子文件夹）';
 const extensionName=browser==='edge'?'开发人员模式':'开发者模式',loadName=browser==='edge'?'加载解包扩展（或加载解压缩的扩展）':'加载未打包的扩展程序（或加载已解压的扩展程序）';
 const texts=[
  '点击本页下载 '+assistantName+'（ZIP 文件），保存至电脑。请使用这里的官方安装包，不用到其他网站搜索。',
  '在下载文件夹找到 ZIP。Mac 双击压缩包；Windows 右键选择「全部解压缩」。解压后保留文件夹，不要移动或删除。',
  selected.uri?'复制下方地址，粘贴到所选浏览器的地址栏并按回车。浏览器可能阻止网页直接打开内部页面，因此请手动打开。':'打开浏览器菜单，找到扩展或插件管理。请依据该浏览器帮助，不使用其他浏览器的内部地址。',
  '在扩展管理页打开「'+extensionName+'」。Chrome 通常位于右上角，Edge 可能位于左侧；其他浏览器位置以实际版本为准。',
  '开启后点击「'+loadName+'」。不要选 ZIP 文件，也不要点击「打包扩展程序」。',
  '选择 '+folder+'。打开目录可看到 manifest.json；若 ZIP 展开为平铺文件，请先放入一个独立文件夹，再选择这个文件夹。',
  returnDescription+' 检测成功才继续；未检测到时确认已在同一浏览器个人资料启用扩展，再重新加载并刷新。',
 ];
 useEffect(()=>{const mq=matchMedia('(prefers-reduced-motion: reduce)');const change=()=>{if(mq.matches)setPlaying(false)};mq.addEventListener?.('change',change);return()=>mq.removeEventListener?.('change',change)},[]);
 const selectStep=(i:number)=>{setStep(i);setBroken(false);setCopyHint('');setReplay(v=>v+1);setPlaying(!reducedMotion());};
 const replayCurrent=()=>{setBroken(false);setReplay(v=>v+1);setPlaying(true);};
 async function copy(){if(!selected.uri)return;try{await navigator.clipboard.writeText(selected.uri);setCopyHint('已复制，请在浏览器地址栏粘贴。');}catch{setCopyHint('无法自动复制，请手动选择下方地址。');}}
 return <section className="space-y-2" aria-label="安装教程">
  {cannotInstallHere()&&<p role="note" className="rounded-lg bg-gray-50 p-3 text-sm text-gray-600">{cannotInstallHere()}</p>}
  <div className="space-y-2"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold text-gray-900">选择浏览器</h3><span className="text-xs text-gray-500">建议 Chrome 或 Edge（电脑端）</span></div>
  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="浏览器版本">{browsers.map(b=><Button key={b.id} variant={b.id===browser?'primary':'secondary'} className="min-w-0 whitespace-normal" aria-pressed={b.id===browser} onClick={()=>{setBrowser(b.id);setCopyHint('');}}>{b.name}</Button>)}</div>
  <p className="text-xs leading-relaxed text-gray-600">{selected.note}{selected.docs&&<> <a href={selected.docs} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 min-w-11 items-center underline sm:min-h-0">官方帮助</a></>}</p></div>
  <div className="space-y-3">
   <h3 className="font-semibold text-gray-900">首次安装 · 7 个步骤</h3>
   <ol className="wb-capture-steps grid grid-cols-4 gap-1 sm:grid-cols-7 sm:gap-2" aria-label="安装进度">
   {steps.map((entry,i)=><li key={entry[0]} className="min-w-0 rounded-lg border border-gray-200 !p-0"><Button variant="plain" className={'flex min-h-11 w-full items-center justify-center gap-2 px-1 py-2 text-left sm:flex-col sm:gap-1 sm:px-1 '+(i===step?'bg-gray-100 font-semibold text-gray-900':'text-gray-600')} aria-label={'第'+(i+1)+'步 '+entry[1]} aria-current={i===step?'step':undefined} onClick={()=>selectStep(i)}><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-xs tabular-nums">{String(i+1).padStart(2,'0')}</span><span className="hidden min-w-0 break-words text-center text-xs sm:block">{entry[1]}</span></Button></li>)}
   </ol>
  </div>
  <div className="overflow-hidden rounded-xl border border-gray-200">
    <div className="space-y-2 p-3 sm:px-4 sm:py-2">
     <div className="flex flex-wrap items-center justify-between gap-2">
      <h4 className="font-semibold text-gray-900" aria-live="polite">{step+1}. {steps[step][1]} <span className="ml-2 text-xs font-normal tabular-nums text-gray-500">{step+1} / {steps.length}</span></h4>
      <nav className="flex items-center gap-2" aria-label="教程步骤切换"><Button variant="secondary" size="sm" disabled={step===0} onClick={()=>selectStep(step-1)}><ChevronLeft size={15}/>上一步</Button><Button variant="primary" size="sm" disabled={step===steps.length-1} onClick={()=>selectStep(step+1)}>下一步<ChevronRight size={15}/></Button></nav>
     </div>
     <div className="flex flex-wrap items-start gap-2 sm:flex-nowrap sm:items-center">
      <p className="min-w-0 flex-1 basis-full text-sm leading-relaxed text-gray-600 sm:basis-auto">{texts[step]}</p>
      {step===0&&<a className="btn btn-primary shrink-0 text-sm" href={url} download aria-label={downloadLabel}><Download size={16}/>{downloadLabel}</a>}
     </div>
     {step===2&&selected.uri&&<div className="space-y-2"><div className="flex flex-wrap items-center gap-2"><code className="break-all rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm">{selected.uri}</code><Button variant="secondary" onClick={copy}><Copy size={16}/>复制此地址</Button></div>{copyHint&&<p className="text-xs text-gray-600" role="status">{copyHint}</p>}</div>}
     {step===5&&<p className="rounded-lg bg-gray-50 p-3 text-sm font-medium text-gray-700">请选择：{folder}</p>}
    </div>
    <div className="flex flex-wrap items-center gap-2 border-y border-gray-100 px-3 py-2 sm:px-4">
     <Button variant="secondary" size="sm" disabled={broken} onClick={()=>{setPlaying(v=>!v);setReplay(v=>v+1);}}>{playing?<Pause size={14}/>:<Play size={14}/>} {playing?'暂停演示':'播放演示'}</Button>
     <Button variant="text" size="sm" onClick={replayCurrent}><RotateCcw size={14}/>重新播放</Button>
     <a href={assets+base+(playing?'.gif':'.webp')} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm text-sm" aria-label="放大查看当前演示">放大查看</a>
     <span className="ml-auto text-xs text-gray-500">示例：Chrome 桌面浏览器</span>
    </div>
    <div className="relative aspect-video w-full overflow-hidden bg-gray-50 sm:aspect-auto sm:h-[200px]" data-install-media={playing?'playing':'paused'}>
     {!broken?<img key={base+String(playing)+replay} src={assets+base+(playing?'.gif':'.webp')+'?play='+replay} alt={'Chrome 安装示例：'+steps[step][1]} className="h-full w-full object-contain" onError={()=>setBroken(true)}/>:<div className="flex h-full items-center justify-center p-4 text-sm text-gray-500">请按上方文字步骤操作。</div>}
    </div>
  </div>
  {browser==='chrome'&&detectedBrowser()==='chrome'&&<div className="flex flex-wrap items-center gap-2">{management}</div>}
 </section>;
}
