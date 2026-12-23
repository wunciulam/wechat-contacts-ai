import React, { useEffect, useRef, useState } from 'react';
import { CalendarDays, Cable, Copy, RefreshCw } from 'lucide-react';
import WorkspaceDialog from './WorkspaceDialog';
import Button from './ui/Button';
import Input from './ui/Input';
import Checkbox from './ui/Checkbox';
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
export function AgentConnections({onClose}:{onClose:()=>void}){
 const [rows,setRows]=useState<Grant[]>([]),[label,setLabel]=useState('我的 Agent'),[selected,setSelected]=useState<Scope[]>(['read']),[secret,setSecret]=useState(''),[msg,setMsg]=useState(''),[busy,setBusy]=useState(false),[rev,setRev]=useState<string|null>(null);
 const live=useRef(true);
 async function reload(){setRows(await call<Grant[]>('list'));}
 useEffect(()=>{live.current=true;call<Grant[]>('list').then(v=>live.current&&setRows(v)).catch(()=>live.current&&setMsg('授权列表暂时无法加载。'));return ()=>{live.current=false;};},[]);
 async function act(fn:()=>Promise<void>){if(busy)return;setBusy(true);setMsg('');try{await fn();}catch(e){if(live.current)setMsg(e instanceof Error?e.message:'操作失败，请重试。');}finally{if(live.current)setBusy(false);}}
 function toggleScope(scope:Scope){setSelected(current=>{
  if(scope==='detail'&&!current.includes('read'))return current;
  if(current.includes(scope))return current.filter(x=>x!==scope&&(scope!=='read'||x!=='detail'));
  return [...current,scope];
 });}
 async function create(){const token='bbcap_'+hex(crypto.getRandomValues(new Uint8Array(32)));const hash=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))));await call('create',{label:label.trim(),hash,scopes:selected});if(live.current)setSecret(token);await reload();}
 const endpoint=window.location.origin+'/api/mcp';
 async function copy(text:string){await act(async()=>{await navigator.clipboard.writeText(text);setMsg('已复制');});}
 return <WorkspaceDialog title="Agent 连接" subtitle="连接查询、记录与日常操作" onClose={onClose} size="import">
 <div className="p-5 space-y-5"><section className="space-y-2"><h3 className="font-semibold flex items-center gap-2"><Cable size={17}/>连接地址</h3>
 <div className="flex items-center gap-2"><Input className="min-w-0 flex-1" aria-label="MCP 地址" readOnly value={endpoint}/><Button className="shrink-0 whitespace-nowrap" size="sm" onClick={()=>copy(endpoint)}><Copy size={14}/>复制</Button></div>
 <p className="text-sm text-gray-600">在支持 Streamable HTTP 与 Bearer 认证的 Agent 中配置地址和授权密钥，一次连接，可持续使用至过期或撤销。不同 Agent 请分别创建授权；不要把密钥贴进聊天。</p></section>
 <section className="space-y-2"><h3 className="font-semibold">授权一个工具</h3><p className="text-sm text-gray-600">按实际需要勾选权限，有效期 30 天，可随时撤销。已有授权不会自动增加权限。</p>
 <div className="space-y-2"><Input className="w-full" aria-label="工具名称" maxLength={60} value={label} onChange={e=>setLabel(e.target.value)}/>
 <fieldset className="space-y-1"><legend className="text-sm font-medium">允许的操作</legend>
 {scopes.map(scope=><label key={scope.value} className="flex items-start gap-2 p-2 rounded-md hover:bg-gray-50"><span className="shrink-0"><Checkbox aria-label={scope.title} checked={selected.includes(scope.value)} disabled={busy||(scope.value==='detail'&&!selected.includes('read'))} onChange={()=>toggleScope(scope.value)}/></span><span className="min-w-0"><span className="block text-sm font-medium">{scope.title}</span><span className="block text-sm text-gray-600">{scope.description}</span></span></label>)}
 </fieldset>
 <Button className="w-full" variant="primary" disabled={busy||!label.trim()||!selected.length} onClick={()=>act(create)}>创建授权</Button></div>
 {secret&&<div className="space-y-2 border rounded-lg p-3"><strong>密钥仅显示一次</strong><Input aria-label="新建的密钥" type="password" readOnly value={secret} autoComplete="off"/><Button size="sm" onClick={()=>copy(secret)}>复制密钥</Button></div>}</section>
 <section className="space-y-2"><h3 className="font-semibold">已授权工具</h3>{!rows.length&&<p className="text-sm text-gray-600">暂无授权</p>}
 {rows.map(k=><div key={k.id} className="flex justify-between gap-3 items-center border-t py-2"><div className="min-w-0 break-words"><strong>{k.label}</strong><p className="text-sm text-gray-600">{scopes.filter(s=>grantScopes(k).includes(s.value)).map(s=>s.title).join("、")||"无可用权限"}</p><p className="text-sm text-gray-600">{k.revoked?'已撤销':new Date(k.expiresAt)<=new Date()?'已过期':fmt(k.expiresAt)+' 到期'}</p></div>
 {!k.revoked&&(rev===k.id?<div className="flex gap-1"><Button size="sm" disabled={busy} onClick={()=>act(async()=>{await call('revoke',{id:k.id});setSecret('');setRev(null);await reload();})}>确认撤销</Button><Button size="sm" variant="text" onClick={()=>setRev(null)}>取消</Button></div>:<Button size="sm" variant="text" onClick={()=>setRev(k.id)}>撤销</Button>)}</div>)}</section>
 <p className="text-sm text-gray-600" role="status">{msg}</p></div></WorkspaceDialog>;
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