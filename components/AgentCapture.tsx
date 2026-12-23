import React, { useEffect, useRef, useState } from 'react';
import { CalendarDays, Copy, RefreshCw } from 'lucide-react';
import WorkspaceDialog,{WorkspaceDialogFooter} from './WorkspaceDialog';
import Button from './ui/Button';
import Input from './ui/Input';
import Checkbox from './ui/Checkbox';
import { notify } from '../services/notifications';
import './agent-connection.css';
import { supabase } from '../services/supabaseService';
import type { Contact } from '../types';

type Scope='read'|'detail'|'capture'|'act';
const scopes: {value:Scope;title:string;description:string}[]=[
 {value:'read',title:'查询',description:'查看客户、保单、待办、日程、标签和工作台摘要。'},
 {value:'detail',title:'客户记录详情',description:'按指定客户查看跟进内容与分析依据，可能涉及个人信息。'},
 {value:'capture',title:'记录语音',description:'将明确的跟进、日程和待办归档到保宝。'},
 {value:'act',title:'执行日常操作',description:'按明确指令新增或更新常用业务记录，不含删除、缴费和不续期。'},
];
type Grant={id:string;label:string;expiresAt:string;revoked:boolean;lastUsedAt?:string;scopes?:Scope[]};
const grantScopes=(g:Grant)=>Array.isArray(g.scopes)?g.scopes:['capture'];
type Appointment={id:string;title:string;startsAt:string;contactId?:string};
const hex=(arr:Uint8Array)=>Array.from(arr,b=>b.toString(16).padStart(2,'0')).join('');
const fmt=(value:string)=>new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(value));
async function call<T>(op:string,args:Record<string,unknown>={}):Promise<T>{
 const {data,error}=await supabase.rpc('bb_agent_keys_v1',{p_op:op,p_args:args});
 if(error)throw new Error('暂时无法访问，请确认已登录并稍后重试。');return data as T;
}
const maskedSecret='••••••••••••••••';
const IDE_MASK='在此填写保宝密钥';
const workBuddyDocs='https://www.workbuddy.cn/docs/workbuddy/From-Beginner-to-Expert-Guide/Function-Description/Connector';
const codeBuddyDocs='https://www.codebuddy.cn/docs/ide/User-guide/MCP';
type Issued={id:string;label:string;scopes:Scope[]};
type AgentClient='workbuddy'|'generic';
type WizardStep=1|2|3;
const clientName=(c:AgentClient)=>c==='workbuddy'?'WorkBuddy':'其他 MCP 客户端';
const defaultLabel=(c:AgentClient)=>c==='workbuddy'?'我的 WorkBuddy':'我的 MCP 助手';
function makeConnectionConfig(endpoint:string,secret:string){
 return JSON.stringify({mcpServers:{baobao:{type:'streamableHttp',url:endpoint,headers:{Authorization:'Bearer '+secret}}}},null,2);
}
type Probe={kind:'idle'|'checking'|'ok'|'error';message?:string};
function StepHeading({number,children}:{number:WizardStep;children:React.ReactNode}){
 return <div className="space-y-1"><p className="text-sm text-gray-600">第 {number} 步 / 共 3 步</p><h3 className="font-semibold text-lg">{children}</h3></div>;
}
export function AgentConnections({onClose}:{onClose:()=>void}){
 const [rows,setRows]=useState<Grant[]>([]),[label,setLabel]=useState(defaultLabel('workbuddy')),[selected,setSelected]=useState<Scope[]>(['read']);
 const [issued,setIssued]=useState<Issued|null>(null),[msg,setMsg]=useState(''),[busy,setBusy]=useState(false),[rev,setRev]=useState<string|null>(null),[client,setClient]=useState<AgentClient>('workbuddy'),[mode,setMode]=useState<'wizard'|'manage'>('wizard'),[step,setStep]=useState<WizardStep>(1),[showPermissions,setShowPermissions]=useState(false),[showTech,setShowTech]=useState(false),[showHelp,setShowHelp]=useState(false),[showIde,setShowIde]=useState(false),[probe,setProbe]=useState<Probe>({kind:'idle'});
 // Keep the bearer out of React-rendered data, persistent storage, URLs and logs.
 const secret=useRef<string|null>(null), live=useRef(true), busyLock=useRef(false), probeAbort=useRef<AbortController|null>(null),bodyRef=useRef<HTMLDivElement>(null);
 const legacyHost=window.location.hostname==='insurance-rose-seven.vercel.app';
 const endpoint=window.location.origin+'/api/mcp';
 async function reload(){const result=await call<Grant[]>('list');if(live.current)setRows(result);}
 function clearIssued(){secret.current=null;probeAbort.current?.abort();setIssued(null);setProbe({kind:'idle'});}
 useEffect(()=>{
  live.current=true;
  if(!legacyHost)reload().catch(()=>live.current&&setMsg('授权列表暂时无法加载。'));
  return ()=>{live.current=false;secret.current=null;probeAbort.current?.abort();};
 },[]);
 useEffect(()=>{if(bodyRef.current)bodyRef.current.scrollTop=0;},[mode,step]);
 async function act(fn:()=>Promise<void>){
  if(busyLock.current)return;
  busyLock.current=true;setBusy(true);setMsg('');
  try{await fn();}catch{if(live.current)setMsg('操作未完成，请稍后重试。');}
  finally{busyLock.current=false;if(live.current)setBusy(false);}
 }
 function forgetIfIssued(){
  if(issued){clearIssued();setMsg('已修改授权设置，请创建新授权；原授权仍有效，可在管理中撤销。');}
 }
 function chooseClient(next:AgentClient){if(next===client)return;forgetIfIssued();if(label===defaultLabel(client))setLabel(defaultLabel(next));setClient(next);setShowTech(false);setShowIde(false);}
 function changeLabel(next:string){if(next!==label)forgetIfIssued();setLabel(next);}
 function toggleScope(scope:Scope){
  if(scope==='detail'&&!selected.includes('read'))return;
  forgetIfIssued();
  setSelected(current=>current.includes(scope)?current.filter(x=>x!==scope&&(scope!=='read'||x!=='detail')):[...current,scope]);
 }
 function navigateStep(next:WizardStep){if(next===3&&!issued)return;setMsg('');setShowHelp(false);setStep(next);}
 function switchMode(next:'wizard'|'manage'){
  if(next===mode)return;
  // Leaving onboarding makes its one-time bearer unrecoverable, never revokes the issued grant.
  clearIssued();setMsg('');setRev(null);setStep(1);setShowTech(false);setShowHelp(false);setShowIde(false);setMode(next);
  if(next==='manage')reload().catch(()=>live.current&&setMsg('授权列表暂时无法加载。'));
 }
 async function create(){
  const token='bbcap_'+hex(crypto.getRandomValues(new Uint8Array(32)));
  const hash=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))));
  const name=label.trim(),scopeSet=[...selected];
  const grant=await call<{id:string}>('create',{label:name,hash,scopes:scopeSet});
  if(live.current){if(typeof grant?.id!=='string'||!grant.id)throw Error('Invalid grant');secret.current=token;setIssued({id:grant.id,label:name,scopes:scopeSet});setProbe({kind:'idle'});setMsg('新授权已创建；旧授权仍有效。');}
  await reload();
 }
 async function copy(text:string){try{await navigator.clipboard.writeText(text);if(live.current){setMsg('已复制');notify('已复制');}}catch{if(live.current){setMsg('复制失败，请检查浏览器剪贴板权限。');notify('复制失败，请检查剪贴板权限。');}}}
 function copyIssued(format:'token'|'authorization'|'config'){
  const token=secret.current;if(!token)return;
  const value=format==='config'?makeConnectionConfig(endpoint,token):format==='authorization'?'Bearer '+token:token;
  void copy(value);
 }
 async function checkConnection(){
  const token=secret.current;if(!token||probeAbort.current||busyLock.current)return;
  const controller=new AbortController();probeAbort.current=controller;setProbe({kind:'checking'});
  const timer=window.setTimeout(()=>controller.abort(),12000);
  try{
   // Fixed same-origin, discovery only. Never call a business tool or follow redirects.
   const response=await fetch('/api/mcp',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream',Authorization:'Bearer '+token,'MCP-Protocol-Version':'2025-11-25'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list',params:{}}),credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',signal:controller.signal});
   if(!live.current||secret.current!==token)return;
   if(response.status===401||response.status===403){setProbe({kind:'error',message:'授权已过期、撤销或无效。请创建新授权。'});return;}
   if(response.status===429){setProbe({kind:'error',message:'检查过于频繁，请稍后重试。'});return;}
   if(!response.ok)throw Error('unavailable');
   const data=await response.json();
   const tools=data?.result?.tools;
   if(data?.jsonrpc!=='2.0'||data?.id!==1||data?.error||!Array.isArray(tools)||tools.length<1||tools.length>100||!tools.every((t:unknown)=>typeof t==='object'&&t!==null&&'name' in t&&typeof t.name==='string'))throw Error('invalid response');
   if(live.current&&secret.current===token)setProbe({kind:'ok',message:`保宝授权可用 · ${tools.length} 项可用工具`});
  }catch{if(live.current&&secret.current===token)setProbe({kind:'error',message:'暂时无法检查保宝服务，请稍后重试。'});}
  finally{window.clearTimeout(timer);if(probeAbort.current===controller)probeAbort.current=null;}
 }
 const locked=busy||probe.kind==='checking';
 const selectedNames=scopes.filter(s=>selected.includes(s.value)).map(s=>s.title).join('、');
 if(legacyHost)return <WorkspaceDialog title="Agent 连接" subtitle="请使用保宝官网" onClose={onClose} size="import"><div className="p-5 space-y-3"><p className="text-sm text-gray-600">当前地址是旧版入口，不能在此配置 MCP。请在保宝官网登录、创建授权并检查连接。</p><a className="underline font-medium" href="https://baobao-46d.pages.dev/">在保宝官网连接 Agent</a></div></WorkspaceDialog>;
 const scopeOption=(scope:typeof scopes[number])=><label key={scope.value} className="flex items-start gap-2 p-3 rounded-lg border border-gray-200"><span className="shrink-0"><Checkbox aria-label={scope.title} checked={selected.includes(scope.value)} disabled={locked||(scope.value==='detail'&&!selected.includes('read'))} onChange={()=>toggleScope(scope.value)}/></span><span className="min-w-0"><span className="block text-sm font-medium">{scope.title}</span><span className="block text-sm text-gray-600">{scope.description}</span></span></label>;
 return <WorkspaceDialog title="Agent 连接" onClose={onClose} closeDisabled={busy} size="import" bodyRef={bodyRef} className="agent-wizard" bodyClassName="min-h-0 overflow-y-auto p-4 sm:p-5">
 <div className="agent-wizard-content">
  <div className="agent-wizard-nav flex items-center justify-between gap-2">
   <div className="flex items-center gap-2"><Button size="sm" variant="text" className="agent-wizard-nav-item" aria-pressed={mode==='wizard'} disabled={locked} onClick={()=>switchMode('wizard')}>连接新助手</Button><Button size="sm" variant="text" className="agent-wizard-nav-item" aria-pressed={mode==='manage'} disabled={locked} onClick={()=>switchMode('manage')}>已授权管理</Button></div>
   {mode==='wizard'&&<span className="agent-wizard-progress text-sm text-gray-600" aria-label={`连接进度 ${step}/3`}><span className={step>=1?'is-current':''}/><span className={step>=2?'is-current':''}/><span className={step>=3?'is-current':''}/></span>}
  </div>
  {msg&&<p className="text-sm text-gray-600" role="status">{msg}</p>}
  {mode==='manage'?<section className="space-y-3" aria-label="已授权管理">
   <h3 className="font-semibold text-lg">已授权工具</h3><p className="text-sm text-gray-600">查看现有授权及到期时间。已发出的密钥不再显示；撤销会立即停止该助手访问保宝。</p>
   {!rows.length&&<div className="p-4 border border-gray-200 rounded-lg text-sm text-gray-600">暂无授权</div>}
   {rows.map(k=><div key={k.id} className="flex justify-between gap-3 items-center border-t border-gray-200 py-3"><div className="min-w-0 break-words"><strong>{k.label}</strong><p className="text-sm text-gray-600">{scopes.filter(s=>grantScopes(k).includes(s.value)).map(s=>s.title).join('、')||'无可用权限'}</p><p className="text-sm text-gray-600">{k.revoked?'已撤销':new Date(k.expiresAt)<=new Date()?'已过期':fmt(k.expiresAt)+' 到期'}</p></div>
    {!k.revoked&&(rev===k.id?<div className="flex shrink-0 gap-1"><Button size="sm" disabled={locked} onClick={()=>act(async()=>{await call('revoke',{id:k.id});setRev(null);await reload();})}>确认撤销</Button><Button size="sm" variant="text" onClick={()=>setRev(null)}>取消</Button></div>:<Button size="sm" variant="text" disabled={locked} onClick={()=>setRev(k.id)}>撤销</Button>)}</div>)}
  </section>:step===1?<section className="space-y-4" aria-label="第一步 选择助手">
   <StepHeading number={1}>选择要连接的助手</StepHeading>
   <div className="grid grid-cols-2 gap-2">
    <Button className="agent-client-choice" variant="plain" aria-pressed={client==='workbuddy'} disabled={locked} onClick={()=>chooseClient('workbuddy')}><span className="font-semibold">WorkBuddy</span><span className="text-sm text-gray-600">通过自定义连接器</span></Button>
    <Button className="agent-client-choice" variant="plain" aria-pressed={client==='generic'} disabled={locked} onClick={()=>chooseClient('generic')}><span className="font-semibold">其他 MCP 客户端</span><span className="text-sm text-gray-600">远程服务连接</span></Button>
   </div>
   <div className="space-y-1"><label className="text-sm font-medium" htmlFor="agent-tool-label">授权名称</label><Input id="agent-tool-label" className="w-full" aria-label="工具名称" maxLength={60} value={label} onChange={e=>changeLabel(e.target.value)}/></div>
   <fieldset className="agent-scope-options space-y-2"><legend className="text-sm font-medium mb-1">允许的操作</legend>
    {scopeOption(scopes[0])}
    <Button variant="text" className="text-sm" aria-expanded={showPermissions} onClick={()=>setShowPermissions(x=>!x)}>{showPermissions?'收起':'展开'}更多权限</Button>
    {showPermissions&&<div className="grid grid-cols-1 sm:grid-cols-2 gap-2">{scopes.slice(1).map(scopeOption)}</div>}
    {!showPermissions&&selected.some(s=>s!=='read')&&<p className="text-sm text-gray-600">已选：{selectedNames}</p>}
   </fieldset>
   <p className="text-sm text-gray-600">每个助手单独授权，有效期 30 天；可随时撤销。建议先只开启查询。</p>
  </section>:step===2?<section className="space-y-3" aria-label="第二步 创建授权">
   <StepHeading number={2}>取得连接信息</StepHeading>
   <div className="space-y-1 rounded-lg border border-gray-200 p-3">
    <p className="font-semibold">{clientName(client)}</p><p className="text-sm text-gray-600">授权名称：{label.trim()}</p><p className="text-sm text-gray-600">权限：{selectedNames} · 30 天</p>
   </div>
   {!issued?<div className="space-y-2"><p className="text-sm text-gray-600">点击下方「创建授权」，保宝会生成该助手专用的密钥。新建不会变更任何旧授权。</p><p className="text-sm font-medium">密钥只在这次连接期间可复制。</p></div>:<div className="space-y-3">
    {client==='workbuddy'&&<div className="space-y-2 rounded-lg border border-gray-200 p-3"><p className="font-semibold">推荐：复制完整配置</p><p className="text-sm text-gray-600">看到 JSON 配置框时，粘贴整段配置。若已有连接器，只合并 baobao 条目，不覆盖其他配置。</p><Button variant="secondary" onClick={()=>copyIssued('config')}><Copy size={14}/>复制完整配置</Button></div>}
    {(client==='generic'||showTech)&&<>
     <div className="space-y-1"><p className="text-sm font-medium">连接地址 · Server URL</p><div className="flex items-center gap-2"><Input className="min-w-0 flex-1" aria-label="MCP 地址" readOnly value={endpoint}/><Button className="shrink-0 whitespace-nowrap" size="sm" onClick={()=>void copy(endpoint)}><Copy size={14}/>复制地址</Button></div></div>
     <div className="space-y-1"><p className="text-sm font-medium">授权密钥 · Token</p><div className="flex items-center gap-2"><Input className="min-w-0 flex-1" aria-label="新建的密钥" readOnly value={maskedSecret}/><Button className="shrink-0 whitespace-nowrap" size="sm" onClick={()=>copyIssued('token')}>复制密钥</Button></div></div>
     <p className="text-sm text-gray-600">传输方式 · Streamable HTTP</p>
    </>}
    <p className="text-sm text-gray-600">离开引导、关闭或刷新后，密钥不可恢复。只粘贴到助手的可信配置界面。</p>
    <Button variant="text" className="text-sm" aria-expanded={showTech} onClick={()=>setShowTech(v=>!v)}>{showTech?'收起':client==='workbuddy'?'分项表单 / 查看':'查看'}高级连接参数</Button>
    {showTech&&<div className="space-y-2 rounded-lg border border-gray-200 p-3 text-sm">
     <p className="font-medium">自定义请求头 · Header</p><div className="flex flex-wrap items-center gap-2"><code className="text-sm break-all">Authorization: Bearer {maskedSecret}</code><Button size="sm" className="shrink-0" onClick={()=>copyIssued('authorization')}>复制 Bearer 值</Button></div>
     {client==='workbuddy'&&<><Button variant="text" className="text-sm" aria-expanded={showIde} onClick={()=>setShowIde(x=>!x)}>{showIde?'收起':'查看'} WorkBuddy Code IDE 5+ 配置方式</Button>{showIde&&<div className="space-y-2"><p>这是 Code IDE 的配置，不代表 WorkBuddy 工作台表单。打开「配置 MCP」，将 baobao 条目合并到自己的 <code className="break-all">~/.codebuddy/mcp.json</code> 中已有的 mcpServers；不要覆盖其他连接器。</p><pre aria-label="IDE 脱敏配置预览" className="p-3 rounded-lg bg-gray-50 text-xs overflow-x-auto whitespace-pre-wrap break-all">{makeConnectionConfig(endpoint,IDE_MASK)}</pre><div className="flex flex-wrap gap-2 items-center"><Button size="sm" onClick={()=>copyIssued('config')}>复制完整 IDE 配置</Button><a className="underline text-gray-700" href={codeBuddyDocs} target="_blank" rel="noopener noreferrer">IDE 官方 MCP 指引</a></div></div>}</>}
    </div>}
   </div>}
  </section>:<section className="space-y-3" aria-label="第三步 连接与检查">
   <StepHeading number={3}>在助手中完成连接</StepHeading>
   <div className="space-y-2 text-sm">
    {client==='workbuddy'?<>
     <div className="rounded-lg border border-gray-200 p-3 space-y-3">
      <ol className="agent-wizard-list">
       <li>打开 WorkBuddy。</li>
       <li>进入「专家·技能·连接器 › 连接器 › 自定义连接器」。</li>
       <li className="space-y-2"><p>看到 JSON 配置框时，粘贴完整配置并保存。</p><Button variant="secondary" disabled={!issued} onClick={()=>copyIssued('config')}><Copy size={14}/>复制完整配置</Button></li>
      </ol>
      <p className="text-gray-600">若已有配置，只合并 baobao 条目。</p>
     </div>
    </>:<><p className="font-medium">Remote MCP · Streamable HTTP</p><p>添加远程服务，填写下方地址和密钥后保存。</p><div className="flex flex-wrap gap-2"><Button size="sm" onClick={()=>void copy(endpoint)}><Copy size={14}/>复制地址</Button><Button size="sm" disabled={!issued} onClick={()=>copyIssued('token')}><Copy size={14}/>复制密钥</Button></div></>}
    <p className="text-gray-600">只粘贴到可信客户端的配置，不发到聊天。</p>
    <Button variant="text" aria-expanded={showHelp} className="text-sm" onClick={()=>setShowHelp(v=>!v)}>{showHelp?'收起连接帮助':client==='workbuddy'?'如果是分项表单，展开按字段填写':'找不到对应字段？'}</Button>
    {showHelp&&<div className="rounded-lg border border-gray-200 p-3 space-y-2"><p>远程 MCP 传输方式选 Streamable HTTP。有 Token / Bearer 栏时复制密钥；若使用 Headers，填入 Authorization 请求头，值为 Bearer 加密钥。</p><div className="flex flex-wrap gap-2">{client==='workbuddy'&&<><Button size="sm" onClick={()=>void copy(endpoint)}>复制地址</Button><Button size="sm" disabled={!issued} onClick={()=>copyIssued('token')}>复制密钥</Button></>}<Button size="sm" disabled={!issued} onClick={()=>copyIssued('authorization')}>复制 Bearer 值</Button></div><p>仅支持 OAuth 或不能自定义请求头的客户端暂不能直接接入。</p>{client==='workbuddy'&&<p><a className="underline text-gray-700" href={workBuddyDocs} target="_blank" rel="noopener noreferrer">WorkBuddy 官方连接器指引</a>（具体入口以实际版本为准）</p>}</div>}
   </div>
   <div className="space-y-2 rounded-lg border border-gray-200 p-3"><div className="flex flex-wrap items-center justify-between gap-2"><p className="font-semibold">检查保宝授权</p><span className="text-sm text-gray-600" role="status">{probe.message|| (probe.kind==='checking'?'正在检查…':'未检查')}</span></div><Button variant="secondary" size="sm" disabled={!issued||locked} onClick={()=>void checkConnection()}><RefreshCw size={14}/>{probe.kind==='checking'?'正在检查…':'检查保宝连接'}</Button>
   <p className="text-sm text-gray-600">仅查询工具列表，不改业务记录。助手是否连上，以客户端状态为准。</p></div>
   {issued?.scopes.includes('read')?<div className="space-y-1"><p className="text-sm font-medium">试着在助手里问一句（只读）</p><div className="flex items-center justify-between gap-2 rounded-lg border border-gray-200 p-3"><p className="text-sm">保宝里有多少位联系人？</p><Button size="sm" className="shrink-0" onClick={()=>void copy('保宝里有多少位联系人？')}>复制示例</Button></div></div>:<p className="text-sm text-gray-600">这次未授予查询权限。若要查看保宝资料，请另建包含查询权限的授权。</p>}
  </section>}
 </div>
 <WorkspaceDialogFooter className="agent-wizard-footer">
  {mode==='manage'?<Button variant="primary" disabled={busy} onClick={onClose}>完成</Button>:<>
   {step===1?<Button variant="secondary" disabled={busy} onClick={onClose}>取消</Button>:<Button variant="secondary" disabled={locked} onClick={()=>navigateStep((step-1) as WizardStep)}>上一步</Button>}
   {step===1?<Button variant="primary" disabled={locked||!label.trim()||!selected.length} onClick={()=>navigateStep(2)}>下一步</Button>:step===2?(issued?<Button variant="primary" disabled={locked} onClick={()=>navigateStep(3)}>下一步</Button>:<Button variant="primary" disabled={locked} onClick={()=>act(create)}>创建授权</Button>):<Button variant="primary" disabled={locked} onClick={onClose}>完成</Button>}
  </>}
 </WorkspaceDialogFooter></WorkspaceDialog>;
}
export function AgentAgenda({onClose,onPerson,contacts}:{onClose:()=>void;onPerson:(id:string)=>void;contacts:Contact[]}){
 const [rows,setRows]=useState<Appointment[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(true),[reload,setReload]=useState(0),[past,setPast]=useState(false),[page,setPage]=useState(0);
 useEffect(()=>{let active=true;setBusy(true);setError('');call<Appointment[]>('agenda',{past,offset:page*50}).then(v=>active&&setRows(v)).catch(()=>active&&setError('日程未能加载，请重试。')).finally(()=>active&&setBusy(false));return()=>{active=false;};},[reload,past,page]);
 return <WorkspaceDialog title="我的日程" subtitle="语音约好的时间 · 北京时间" onClose={onClose} size="import"><div className="p-5 space-y-4">
 <div className="flex gap-2"><Button size="sm" variant={past?'secondary':'primary'} onClick={()=>{setPage(0);setPast(false);}}>即将到来</Button><Button size="sm" variant={past?'primary':'secondary'} onClick={()=>{setPage(0);setPast(true);}}>历史日程</Button><Button size="sm" variant="text" onClick={()=>setReload(x=>x+1)}><RefreshCw size={14}/>刷新</Button></div>
 {busy?<p role="status">正在加载…</p>:error?<p role="alert">{error}</p>:!rows.length?<p className="flex gap-2 items-center text-sm text-gray-600"><CalendarDays size={18}/>{past?'暂无历史日程':'暂无即将到来的日程'}</p>:
 rows.slice(0,50).map(r=>{const c=contacts.find(v=>v.id===r.contactId);return <div key={r.id} className="border-t py-3 space-y-1"><time className="text-sm text-gray-600" dateTime={r.startsAt}>{fmt(r.startsAt)}</time><p className="font-semibold">{r.title}</p>{c?<Button size="sm" variant="text" onClick={()=>{onClose();onPerson(c.id);}}>查看客户 · {c.remarkName||c.nickname}</Button>:<span className="text-sm text-gray-600">{r.contactId?'客户已不在通讯录':'个人日程'}</span>}</div>})}
 {!busy&&!error&&(page>0||rows.length>50)&&<div className="flex gap-2"><Button size="sm" disabled={!page} onClick={()=>setPage(v=>v-1)}>上一页</Button><Button size="sm" disabled={rows.length<=50} onClick={()=>setPage(v=>v+1)}>下一页</Button></div>}
 </div></WorkspaceDialog>;
}