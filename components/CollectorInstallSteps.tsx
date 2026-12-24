import {useEffect,useState,type ReactNode} from 'react';
import {ChevronLeft,ChevronRight,Copy,Download,Globe2,Pause,Play,RotateCcw} from 'lucide-react';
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
 ['01-download','下载插件'],['02-unzip','解压文件'],['03-open-extensions','打开扩展管理'],['04-developer-mode','开启开发者模式'],['05-load-unpacked','加载解压扩展'],['06-select-folder','选择插件文件夹'],['07-detect','回保宝检测']
] as const;
function cannotInstallHere(){
 const ua=navigator.userAgent;
 if(/Android|iPhone|iPad|iPod|Mobile/i.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1))return '手机只能查看教程，请在电脑 Chrome 或 Edge 安装。';
 if(/Firefox\//i.test(ua)||(/Safari\//.test(ua)&&!/Chrome\/|Chromium\/|Edg\//.test(ua)))return '当前 Safari 或 Firefox 无法安装，请使用电脑 Chrome 或 Edge。';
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
export function CollectorInstallSteps({url,assistantName,downloadLabel,returnDescription,management,detail}:{url:string;assistantName:string;downloadLabel:string;returnDescription:string;management:ReactNode;detail?:string}){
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
 const shortTexts=[
  '下载 ZIP 安装包。',
  'Mac 双击 ZIP；Windows 右键 → 全部解压缩。',
  selected.uri?'复制地址到浏览器地址栏，按回车。':'在浏览器菜单中打开扩展管理。',
  '打开「'+extensionName+'」。',
  '点击「'+loadName+'」。',
  '请选择：'+folder,
  '返回保宝，点击安装好了并检测。',
 ];
 return <section className="space-y-2" aria-label="安装教程">
  {cannotInstallHere()&&<p role="note" className="rounded-lg bg-gray-50 px-2 py-1.5 text-xs text-gray-600">{cannotInstallHere()}</p>}
  <div className="flex items-center gap-2">
   <div className="grid min-w-0 flex-1 grid-cols-4 gap-1" role="group" aria-label="浏览器版本">{browsers.map(b=><Button key={b.id} variant="secondary" size="sm" className={'!min-h-11 min-w-0 !px-1 sm:!min-h-10 whitespace-nowrap '+(b.id===browser?'!border-gray-900 !bg-white !text-gray-900 !ring-1 !ring-inset !ring-gray-900':'!bg-white')} aria-label={b.name} aria-pressed={b.id===browser} onClick={()=>{setBrowser(b.id);setCopyHint('');}}>{b.id==='other'?<Globe2 size={16} className="shrink-0" aria-hidden="true"/>:<img className="h-4 w-4 shrink-0 object-contain" src={assets+'brands/'+b.id+'.png'} alt=""/>}{b.id==='360'?<><span className="sm:hidden">360</span><span className="hidden sm:inline">360安全浏览器</span></>:b.id==='other'?'其他':b.name}</Button>)}</div>
  </div>
  {browser==='360'&&<p className="text-xs text-gray-600">请切换到极速模式，是否支持保宝以实际检测为准。</p>}
  {browser==='other'&&<p className="text-xs text-gray-600">需支持解压扩展；不支持请换 Chrome 或 Edge。</p>}
  <div className="overflow-hidden rounded-xl border border-gray-200">
    <ol className="wb-capture-steps grid grid-cols-4 gap-1 px-2 pt-2 sm:grid-cols-7 sm:px-3" aria-label="安装进度">
      {steps.map((entry,i)=><li key={entry[0]} className="min-w-0 !p-0"><Button variant="plain" className={'flex w-full min-w-0 !h-[72px] !min-h-[72px] sm:!h-14 sm:!min-h-14 !px-1 !py-1.5 !flex-col !items-center !justify-start gap-1 rounded-lg border border-transparent text-xs tabular-nums '+(i===step?'!bg-gray-100 !border !border-gray-900 font-semibold text-gray-900':'!bg-white text-gray-600 hover:!bg-gray-100')} aria-label={'第'+(i+1)+'步 '+entry[1]} aria-current={i===step?'step':undefined} onClick={()=>selectStep(i)}><span className={'flex h-6 w-6 shrink-0 self-center items-center justify-center rounded-full text-xs '+(i===step?'bg-gray-900 text-white':'bg-gray-100 text-gray-500')}>{String(i+1).padStart(2,'0')}</span><span className="w-full min-h-[30px] whitespace-normal break-words text-center text-xs leading-tight sm:min-h-0 sm:whitespace-nowrap">{entry[1]}</span></Button></li>)}
    </ol>
    <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-2 pt-1 sm:px-4">
     <p className="min-w-0 flex-1 text-xs leading-relaxed text-gray-600">{shortTexts[step]}</p>
     {step===0&&<a className="btn btn-primary btn-sm shrink-0 text-sm" href={url} download aria-label={downloadLabel}><Download size={14}/>{downloadLabel}</a>}
     {step===2&&selected.uri&&<div className="flex flex-wrap items-center gap-2"><code className="break-all rounded-lg border border-gray-200 bg-gray-50 px-2 py-1 text-xs">{selected.uri}</code><Button variant="secondary" size="sm" onClick={copy}><Copy size={14}/>复制地址</Button>{copyHint&&<span className="text-xs text-gray-600" role="status">{copyHint}</span>}</div>}
    </div>
    <div className="relative w-full overflow-hidden bg-gray-50 aspect-[1080/624] sm:aspect-auto sm:h-[345px]" data-install-media={playing?'playing':'paused'}>
     {!broken?<img key={base+String(playing)+replay} src={assets+base+(playing?'.gif':'.webp')+'?play='+replay} alt={'Chrome 安装示例：'+steps[step][1]} className="h-full w-full object-contain" onError={()=>setBroken(true)}/>:<div className="flex h-full items-center justify-center p-4 text-sm text-gray-500">请按上方步骤操作。</div>}
    </div>
    <div className="flex flex-wrap items-center justify-between gap-1 px-3 py-2 sm:px-4">
     <div className="flex flex-wrap items-center gap-1">
      <Button variant="text" size="sm" className="!min-w-11 sm:!min-w-7" disabled={broken} aria-label={playing?'暂停演示':'播放演示'} onClick={()=>{setPlaying(v=>!v);setReplay(v=>v+1);}}>{playing?<Pause size={14}/>:<Play size={14}/>}</Button>
      <Button variant="text" size="sm" className="!min-w-11 sm:!min-w-7" aria-label="重新播放" onClick={replayCurrent}><RotateCcw size={14}/></Button>
      <a href={assets+base+(playing?'.gif':'.webp')} target="_blank" rel="noopener noreferrer" className="btn btn-text btn-sm text-xs" aria-label="放大查看当前演示">放大</a>
      <span className="text-xs text-gray-400">{browser==='chrome'?'Chrome 示例':'演示为 Chrome'}</span>
     </div>
     <nav className="flex items-center gap-1" aria-label="教程步骤切换"><Button variant="secondary" size="sm" disabled={step===0} onClick={()=>selectStep(step-1)}><ChevronLeft size={15}/>上一步</Button><Button variant="primary" size="sm" disabled={step===steps.length-1} onClick={()=>selectStep(step+1)}>下一步<ChevronRight size={15}/></Button></nav>
    </div>
  </div>
  <details className="border-t border-gray-100 pt-2"><summary className="cursor-pointer text-xs text-gray-500">安装遇到问题？</summary><div className="space-y-2 pt-2 text-xs leading-relaxed text-gray-600"><p>{selected.note} {selected.docs&&<a href={selected.docs} target="_blank" rel="noopener noreferrer" className="underline">官方帮助</a>}</p><p>{texts[step]}</p>{detail&&<p>{detail}</p>}{browser==='chrome'&&detectedBrowser()==='chrome'&&management}</div></details>
 </section>;
}
