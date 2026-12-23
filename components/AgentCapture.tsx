import React, { useEffect, useRef, useState } from 'react';
import { CalendarDays, Copy, RefreshCw } from 'lucide-react';
import WorkspaceDialog from './WorkspaceDialog';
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
function makeIdeConfig(endpoint:string,secret:string){
 return JSON.stringify({mcpServers:{baobao:{type:'streamableHttp',url:endpoint,headers:{Authorization:'Bearer '+secret}}}},null,2);
}
type Probe={kind:'idle'|'checking'|'ok'|'error';message?:string};
function StepHeading({number,children}:{number:number;children:React.ReactNode}){
 return <h3 className="font-semibold flex items-center gap-2"><span className="flex shrink-0 items-center justify-center w-6 h-6 rounded-full bg-gray-100 text-sm">{number}</span>{children}</h3>;
}
export function AgentConnections({onClose}:{onClose:()=>void}){
 const [rows,setRows]=useState<Grant[]>([]),[label,setLabel]=useState('我的 Agent'),[selected,setSelected]=useState<Scope[]>(['read']);
 const [issued,setIssued]=useState<Issued|null>(null),[msg,setMsg]=useState(''),[busy,setBusy]=useState(false),[rev,setRev]=useState<string|null>(null),[client,setClient]=useState<'workbuddy'|'generic'>('workbuddy'),[showIde,setShowIde]=useState(false),[probe,setProbe]=useState<Probe>({kind:'idle'});
 // Keep the bearer out of React-rendered data, persistent storage, URLs and logs.
 const secret=useRef<string|null>(null), live=useRef(true), busyLock=useRef(false), probeAbort=useRef<AbortController|null>(null);
 const legacyHost=window.location.hostname==='insurance-rose-seven.vercel.app';
 const endpoint=window.location.origin+'/api/mcp';
 async function reload(){const result=await call<Grant[]>('list');if(live.current)setRows(result);}
 function clearIssued(){secret.current=null;setIssued(null);setProbe({kind:'idle'});}
 useEffect(()=>{
  live.current=true;
  if(!legacyHost)reload().catch(()=>live.current&&setMsg('授权列表暂时无法加载。'));
  return ()=>{live.current=false;secret.current=null;probeAbort.current?.abort();};
 },[]);
 async function act(fn:()=>Promise<void>){
  if(busyLock.current)return;
  busyLock.current=true;setBusy(true);setMsg('');
  try{await fn();}catch{if(live.current)setMsg('操作未完成，请稍后重试。');}
  finally{busyLock.current=false;if(live.current)setBusy(false);}
 }
 function toggleScope(scope:Scope){setSelected(current=>{
  if(scope==='detail'&&!current.includes('read'))return current;
  if(current.includes(scope))return current.filter(x=>x!==scope&&(scope!=='read'||x!=='detail'));
  return [...current,scope];
 });}
 async function create(){
  const token='bbcap_'+hex(crypto.getRandomValues(new Uint8Array(32)));
  const hash=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))));
  const name=label.trim(),scopeSet=[...selected];
  const grant=await call<{id:string}>('create',{label:name,hash,scopes:scopeSet});
  if(live.current){if(typeof grant?.id!=='string'||!grant.id)throw Error('Invalid grant');secret.current=token;setIssued({id:grant.id,label:name,scopes:scopeSet});setProbe({kind:'idle'});setMsg('新授权已创建；旧授权仍有效。');}
  await reload();
 }
 async function copy(text:string){try{await navigator.clipboard.writeText(text);if(live.current){setMsg('已复制');notify('已复制');}}catch{if(live.current){setMsg('复制失败，请检查浏览器剪贴板权限。');notify('复制失败，请检查剪贴板权限。');}}}
 function copyIssued(format:'token'|'authorization'|'ide'){
  const token=secret.current;if(!token)return;
  const value=format==='ide'?makeIdeConfig(endpoint,token):format==='authorization'?'Bearer '+token:token;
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
   if(live.current&&secret.current===token)setProbe({kind:'ok',message:`保宝服务检查通过 · ${tools.length} 项可用工具`});
  }catch{if(live.current&&secret.current===token)setProbe({kind:'error',message:'暂时无法检查保宝服务，请稍后重试。'});}
  finally{window.clearTimeout(timer);if(probeAbort.current===controller)probeAbort.current=null;}
 }
 const locked=busy||probe.kind==='checking';
 if(legacyHost)return <WorkspaceDialog title="Agent 连接" subtitle="请使用保宝官网" onClose={onClose} size="import"><div className="p-5 space-y-3"><p className="text-sm text-gray-600">当前地址是旧版入口，不能在此配置 MCP。请在保宝官网登录、创建授权并检查连接。</p><a className="underline font-medium" href="https://baobao-46d.pages.dev/">在保宝官网连接 Agent</a></div></WorkspaceDialog>;
 return <WorkspaceDialog title="Agent 连接" subtitle="一次授权，连接你的工作助手" onClose={onClose} size="import">
 <div className="p-4 sm:p-5 space-y-5">
 {msg&&<p className="text-sm text-gray-600" role="status">{msg}</p>}
 <section className="space-y-3" aria-label="第一步 创建授权">
  <StepHeading number={1}>创建授权</StepHeading>
  <p className="text-sm text-gray-600">每个 Agent 单独授权，有效期 30 天。按需要选择权限；建议先开启查询。新建不会变更旧授权。</p>
  <Input className="w-full" aria-label="工具名称" maxLength={60} value={label} onChange={e=>setLabel(e.target.value)}/>
  <fieldset className="agent-scope-options grid grid-cols-1 sm:grid-cols-2 gap-2"><legend className="text-sm font-medium mb-1">允许的操作</legend>
  {scopes.map(scope=><label key={scope.value} className="flex items-start gap-2 p-3 rounded-lg border border-gray-200"><span className="shrink-0"><Checkbox aria-label={scope.title} checked={selected.includes(scope.value)} disabled={locked||(scope.value==='detail'&&!selected.includes('read'))} onChange={()=>toggleScope(scope.value)}/></span><span className="min-w-0"><span className="block text-sm font-medium">{scope.title}</span><span className="block text-sm text-gray-600">{scope.description}</span></span></label>)}
  </fieldset>
  <Button className="w-full" variant="primary" disabled={locked||!label.trim()||!selected.length} onClick={()=>act(create)}>创建授权</Button>
 </section>
 <section className="space-y-3 border-t border-gray-200 pt-4" aria-label="第二步 配置 Agent">
  <StepHeading number={2}>配置 Agent</StepHeading>
  <div className="flex items-center gap-2"><Button size="sm" variant={client==='workbuddy'?'primary':'secondary'} aria-pressed={client==='workbuddy'} onClick={()=>setClient('workbuddy')}>WorkBuddy</Button><Button size="sm" variant={client==='generic'?'primary':'secondary'} aria-pressed={client==='generic'} onClick={()=>setClient('generic')}>其他 MCP 客户端</Button></div>
  {client==='workbuddy'?<div className="space-y-2 text-sm">
   <p>打开 WorkBuddy → 专家·技能·连接器 → 连接器，在右上角选择<span className="font-semibold">自定义连接器</span>。</p>
   <p className="text-gray-600">按客户端实际表单添加远程 MCP。如果有 Token / Bearer 栏，粘贴授权密钥；如果是 Headers 请求头，填入下方 Authorization。不同版本的入口和表单可能不同。</p>
   <p><a className="underline text-gray-700" href={workBuddyDocs} target="_blank" rel="noopener noreferrer">WorkBuddy 官方连接器指引</a></p>
  </div>:<p className="text-sm text-gray-600">在客户端添加 Remote MCP（远程 MCP），使用 Streamable HTTP，并按下方设置 URL 与 Bearer 认证。仅支持 OAuth 或无法设置请求头的客户端暂不能直接接入。</p>}
  <div className="space-y-2 rounded-lg border border-gray-200 p-3">
   <div className="space-y-1"><div className="text-sm font-medium">连接地址 · Server URL</div><div className="flex items-center gap-2"><Input className="min-w-0 flex-1" aria-label="MCP 地址" readOnly value={endpoint}/><Button className="shrink-0 whitespace-nowrap" size="sm" onClick={()=>void copy(endpoint)}><Copy size={14}/>复制地址</Button></div></div>
   <div className="text-sm"><span className="text-gray-600">传输方式 · Transport：</span><span className="font-medium">Streamable HTTP</span></div>
   <div className="space-y-1"><div className="text-sm font-medium">授权密钥 · Token</div>
   {issued?<><div className="flex items-center gap-2"><Input className="min-w-0 flex-1" aria-label="新建的密钥" readOnly value={maskedSecret}/><Button className="shrink-0 whitespace-nowrap" size="sm" onClick={()=>copyIssued('token')}>复制密钥</Button></div><p className="text-sm text-gray-600">当前新授权：{issued.label}。密钥仅在本次页面打开期间可复制，关闭或刷新后不可恢复。</p></>:<p className="text-sm text-gray-600">先完成第 1 步创建新授权。已创建的旧密钥不会再次显示。</p>}
   </div>
   <div className="space-y-1"><div className="text-sm font-medium">自定义请求头 · Header</div><div className="flex flex-wrap items-center gap-2"><code className="text-sm break-all">Authorization: Bearer {maskedSecret}</code><Button size="sm" className="shrink-0" disabled={!issued} onClick={()=>copyIssued('authorization')}>复制 Bearer 值</Button></div></div>
   <p className="text-sm text-gray-600">密钥或完整配置只粘贴到可信客户端自己的配置界面，不发到聊天、不提交代码仓库。</p>
  </div>
  <Button variant="text" className="text-sm" aria-expanded={showIde} onClick={()=>setShowIde(x=>!x)}>{showIde?'收起':'查看'} WorkBuddy Code IDE 5+ 配置方式</Button>
  {showIde&&<div className="space-y-2 text-sm">
   <p>这是 Code IDE 的配置，不代表 WorkBuddy 工作台的表单。打开「配置 MCP」，将 baobao 条目合并到自己的 <code className="break-all">~/.codebuddy/mcp.json</code> 中已有的 mcpServers；不要覆盖其他连接器。保存后在「我的 MCP」查看连接状态。</p>
   <pre aria-label="IDE 脱敏配置预览" className="p-3 rounded-lg bg-gray-50 text-xs overflow-x-auto whitespace-pre-wrap break-all">{makeIdeConfig(endpoint,IDE_MASK)}</pre>
   <div className="flex flex-wrap gap-2 items-center"><Button size="sm" disabled={!issued} onClick={()=>copyIssued('ide')}>复制完整 IDE 配置</Button><a className="underline text-gray-700" href={codeBuddyDocs} target="_blank" rel="noopener noreferrer">IDE 官方 MCP 指引</a></div>
  </div>}
 </section>
 <section className="space-y-2 border-t border-gray-200 pt-4" aria-label="第三步 检查与使用">
  <StepHeading number={3}>检查与使用</StepHeading>
  <p className="text-sm text-gray-600">在保宝先自检密钥及可用工具，仅查询工具列表，不创建测试客户、跟进或保单数据。</p>
  <Button variant="secondary" size="sm" disabled={!issued||locked} onClick={()=>void checkConnection()}><RefreshCw size={14}/>{probe.kind==='checking'?'正在检查…':'检查保宝连接'}</Button>
  {probe.message&&<p role="status" className="text-sm font-medium">{probe.message}</p>}
  <p className="text-sm text-gray-600">这只验证保宝服务端，并不代表 WorkBuddy 或其他客户端已经连接。请在客户端确认连接状态，启用保宝后发送以下只读示例（需查询权限）。</p>
  <div className="flex items-center justify-between gap-2 rounded-lg border border-gray-200 p-3"><p className="text-sm">只查询保宝，告诉我今天待跟进的客户数和待办数，不要修改任何记录。</p><Button size="sm" className="shrink-0" onClick={()=>void copy('只查询保宝，告诉我今天待跟进的客户数和待办数，不要修改任何记录。')}>复制示例</Button></div>
 </section>
 <section className="space-y-2 border-t border-gray-200 pt-4"><h3 className="font-semibold">已授权工具</h3>{!rows.length&&<p className="text-sm text-gray-600">暂无授权</p>}
 {rows.map(k=><div key={k.id} className="flex justify-between gap-3 items-center border-t border-gray-200 py-2"><div className="min-w-0 break-words"><strong>{k.label}</strong><p className="text-sm text-gray-600">{scopes.filter(s=>grantScopes(k).includes(s.value)).map(s=>s.title).join('、')||'无可用权限'}</p><p className="text-sm text-gray-600">{k.revoked?'已撤销':new Date(k.expiresAt)<=new Date()?'已过期':fmt(k.expiresAt)+' 到期'}</p></div>
 {!k.revoked&&(rev===k.id?<div className="flex shrink-0 gap-1"><Button size="sm" disabled={locked} onClick={()=>act(async()=>{await call('revoke',{id:k.id});if(issued?.id===k.id)clearIssued();setRev(null);await reload();})}>确认撤销</Button><Button size="sm" variant="text" onClick={()=>setRev(null)}>取消</Button></div>:<Button size="sm" variant="text" disabled={locked} onClick={()=>setRev(k.id)}>撤销</Button>)}</div>)}</section>
 </div></WorkspaceDialog>;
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