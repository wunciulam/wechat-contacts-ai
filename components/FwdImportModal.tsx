import {WorkbenchAvatar} from "./WorkbenchAvatar";
import Button, {IconButton} from './ui/Button';
import Field from './ui/Field';
import Input, {SearchInput} from './ui/Input';
import Select from './ui/Select';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Upload, Check, AlertCircle, ChevronDown, ChevronRight} from 'lucide-react';
import type {ContactImportSnapshot} from '../services/supabaseService';
import {parseFwdPayload, planFwdImport, resolveImportIssues, type FwdPayload, type Resolutions, type MergeMode, type ImportPlan} from '../services/fwdImport';
import WorkspaceDialog, {WorkspaceDialogFooter} from './WorkspaceDialog';
import {formatMoney, policyCurrency} from './PolicyPaymentSummary';
interface Props {
  open:boolean; initialPayload:unknown; onClose:()=>void;
  onLoad:()=>Promise<ContactImportSnapshot>;
  onApply:(snapshot:ContactImportSnapshot,plan:ImportPlan,payload:FwdPayload)=>Promise<void>;
}
const labels:Record<string,string>={policyNumber:'保单号',applicationNumber:'投保单号',productName:'产品名称',company:'保险公司',premium:'保费',insuranceLevy:'保险征费',effectiveDate:'生效日期',status:'状态',applicant:'投保人',insured:'被保人',paymentYears:'缴费期间',nextPayDate:'下次缴费',insuranceType:'险种',coverage:'保额',coveragePeriod:'保障期间',expiryDate:'保障到期日',paymentFrequency:'缴费方式'};
// Basic fields always visible; the rest are revealed when a row expands.
const basicFields = ['policyNumber','productName','company','effectiveDate','status','applicant','insured','premium'] as const;
const fullFields = ['applicationNumber','paymentYears','paymentFrequency','insuranceLevy','nextPayDate','paymentEndDate','coveragePeriod','expiryDate','insuranceType','coverage'] as const;
const moneyFields = new Set(['premium','insuranceLevy','coverage']);
function FieldValue({policy,field}:{policy:any;field:string}) {
  const value = policy?.[field];
  if (value === undefined || value === null || String(value).trim() === '') return <span className="text-gray-300">—</span>;
  return <span className="break-words">{moneyFields.has(field) ? formatMoney(value, policyCurrency(policy)) : String(value)}</span>;
}
const phoneTail = (phone: string) => String(phone || '').replace(/\D/g, '').slice(-4);
function PolicyDetails({policy}:{policy:any}) {
  return <>
    <p className="text-xs font-medium text-gray-500">基础信息</p>
    <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">{basicFields.map(f=><div key={f}><dt className="text-xs text-gray-400">{labels[f]}</dt><dd className="mt-0.5 text-sm"><FieldValue policy={policy} field={f}/></dd></div>)}</dl>
    <p className="mt-4 text-xs font-medium text-gray-500">全部字段</p>
    <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">{fullFields.map(f=><div key={f}><dt className="text-xs text-gray-400">{labels[f]}</dt><dd className="mt-0.5 text-sm"><FieldValue policy={policy} field={f}/></dd></div>)}{policy?.fwd?.currency?<div><dt className="text-xs text-gray-400">币种</dt><dd className="mt-0.5 text-sm">{policy.fwd.currency}</dd></div>:null}{policy?.fwd?.rawStatus?<div><dt className="text-xs text-gray-400">来源状态</dt><dd className="mt-0.5 text-sm">{policy.fwd.rawStatus}</dd></div>:null}{policy?.fwd?.applicant?.customerInternalId?<div><dt className="text-xs text-gray-400">FWD 客户 ID</dt><dd className="mt-0.5 text-sm">{policy.fwd.applicant.customerInternalId}</dd></div>:null}</dl>
  </>;
}
export default function FwdImportModal({open,initialPayload,onClose,onLoad,onApply}:Props){
  const [payload,setPayload]=useState<FwdPayload|null>(null),[snapshot,setSnapshot]=useState<ContactImportSnapshot|null>(null);
  const [resolutions,setResolutions]=useState<Resolutions>({});
  const mode:MergeMode='fill';
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[done,setDone]=useState(false),[query,setQuery]=useState(''),[onlyPending,setOnlyPending]=useState(false);
  const [appliedPlan,setAppliedPlan]=useState<ImportPlan|null>(null);
  const [expanded,setExpanded]=useState<Set<string>>(new Set());
  const input=useRef<HTMLInputElement>(null),loadRef=useRef(onLoad);loadRef.current=onLoad;
  useEffect(()=>{
    if(!open)return;
    let active=true;
    setPayload(null);setSnapshot(null);setResolutions({});setError('');setDone(false);setQuery('');setExpanded(new Set());setBusy(true);setAppliedPlan(null);
    loadRef.current().then(data=>{if(active)setSnapshot(data);}).catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setBusy(false);});
    if(initialPayload){try{setPayload(parseFwdPayload(initialPayload));}catch(e){setError((e as Error).message);}}
    return()=>{active=false;};
  },[open,initialPayload]);
  const result=useMemo(()=>{
    if(!payload||!snapshot)return {plan:null,error:''};
    try{return {plan:planFwdImport(snapshot.contacts,payload,resolutions,mode),error:''};}catch(e){return {plan:null,error:'文件包含无法识别的字段，请重新采集并导出。'};}
  },[payload,snapshot,resolutions,mode]);
  const plan=result.plan;
  const rows=plan?.rows.filter(r=>!onlyPending||r.action==='待核对').filter(r=>!query||`${r.name} ${r.number} ${r.product} ${r.contact}`.toLowerCase().includes(query.toLowerCase()))||[];
  const unresolved = !!plan && plan.issues.some(i => !resolutions[i.key]);
  const bulkMergeTargets = plan?.issues.filter(i => !resolutions[i.key]) || [];
  const unresolvedCount = plan?.issues.filter(i => !resolutions[i.key]).length || 0;
  const resolvedCount = (plan?.issues.length || 0) - unresolvedCount;
  const pendingRows = plan?.rows.filter(r => r.action === '待核对').length || 0;
  const mergeAllCandidates = () => {
    if (!plan) return;
    setResolutions(resolveImportIssues(plan, resolutions, false));
  };
  const bulkAutoCount = plan?.issues.filter(i => !resolutions[i.key] && i.candidates.length === 1 && i.allowNew).length || 0;
  const bulkConflictCount = plan?.issues.filter(i => !resolutions[i.key] && !i.allowNew).length || 0;
  const bulkAmbiguousCount = bulkMergeTargets.length - bulkAutoCount - bulkConflictCount;
  const bulkManualCount = bulkMergeTargets.length - bulkAutoCount;
  const toggle=(key:string)=>setExpanded(prev=>{const next=new Set(prev);next.has(key)?next.delete(key):next.add(key);return next;});
  if(!open)return null;
  async function choose(file?:File){if(!file)return;setError('');setDone(false);setResolutions({});setExpanded(new Set());try{if(file.size>64*1024*1024)throw new Error('文件超过 64 MB，请分批导出。');setPayload(parseFwdPayload(JSON.parse(await file.text())));}catch(e){setError((e as Error).message);}if(input.current)input.current.value='';}
  async function apply(){if(!plan||!snapshot||unresolved)return;setBusy(true);setError('');try{await onApply(snapshot,plan,payload!);setDone(true);}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
  async function applySkippingUnresolved(){
    if(!plan||!snapshot||!payload||unresolvedCount===0)return;
    // Auto-merge single candidates first, then skip only the genuinely ambiguous ones.
    const next=resolveImportIssues(plan,resolutions,true);
    setBusy(true);setError('');
    try{
      const nextPlan=planFwdImport(snapshot.contacts,payload,next,mode);
      if(!nextPlan.addedPolicies&&!nextPlan.updatedPolicies&&!nextPlan.updatedContacts){
        setResolutions(next);
        setError('本次没有可保存的变更：请先为待核对客户选择归属，或确认这份采集是否已经导入过。');
        return;
      }
      await onApply(snapshot,nextPlan,payload);
      setAppliedPlan(nextPlan);
      setResolutions(next);setDone(true);
    }catch(e){setError((e as Error).message);}
    finally{setBusy(false);}
  }
  return <WorkspaceDialog title="FWD 保单导入" accessibleTitle="FWD 保单导入" size="import" closeDisabled={busy} className="fwd-dialog" onClose={()=>{if(!busy)onClose();}}
    headerContent={!done&&payload?<div className="flex min-w-0 items-center gap-3">
      <h2 className="truncate text-base font-semibold">FWD 保单导入</h2>
      <IconButton aria-label="更换文件" title="更换文件" className="shrink-0 rounded-md text-gray-500 hover:bg-gray-100" disabled={busy} onClick={()=>input.current?.click()}><Upload size={18} aria-hidden="true"/></IconButton>
    </div>:undefined}>
    <div className="space-y-4 text-sm">
      {(error||result.error)&&<p className="flex items-start gap-2 text-danger-600" role="alert"><AlertCircle size={16} className="mt-0.5 shrink-0"/>{error||result.error}</p>}
      {done ? <div className="space-y-2" role="status">
        <h3 className="flex items-center gap-2 font-semibold"><Check size={18}/>已导入保宝</h3>
        <p className="text-gray-600">新增 {(appliedPlan||plan)?.addedPolicies} 份，补充或更新 {(appliedPlan||plan)?.updatedPolicies} 份保单。</p>
      </div> : <>
        {busy&&!plan&&<p role="status" className="text-gray-500">正在读取当前客户…</p>}
        {!payload ? <div className="space-y-4">
          <p className="text-gray-600">选择 FWD 插件导出的 JSON 文件，或从插件点「导入保宝」。</p>
          <Button className="" disabled={busy||!snapshot} onClick={()=>input.current?.click()} variant="primary"><Upload size={16}/>选择文件</Button>
        </div> : plan&&<>
          <p className="text-xs text-gray-500">预览，尚未保存。</p>
          {plan.filteredPolicies>0&&<p className="text-xs text-gray-500">已过滤 {plan.filteredPolicies} 份非正式保单。</p>}
          {!payload.status.complete&&<p className="text-sm text-gray-600">这是部分采集结果，仅合并已取得的信息。</p>}
          <dl className="wb-policy-import-totals grid grid-cols-2 sm:grid-cols-4">
            {([['新增客户',plan.addedContacts],['补充客户',plan.updatedContacts],['新增保单',plan.addedPolicies],['更新保单',plan.updatedPolicies]] as const).map(([k,v])=><div key={k}><dt className="text-xs text-gray-500">{k}</dt><dd className="text-lg font-semibold">{v}</dd></div>)}
          </dl>
          <p className="text-xs leading-relaxed text-gray-500">已有保单默认保留你填过的内容，只补 FWD 有、系统里空着的字段；新保单照常新增。</p>
          <details className="border-t border-gray-100 pt-4"><summary className="cursor-pointer text-gray-600">合并规则</summary><p className="mt-3 text-xs leading-relaxed text-gray-500">客户按投保人归属，姓名繁体与系统简体匹配去重；保留微信备注、标签和跟进记录。同号续保按生效日期区分。新增保单缺少的字段用 FWD 字段补充。</p></details>
          {plan.issues.length>0&&<section className="space-y-4 border-t border-gray-100 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold">需要核对的客户（{plan.issues.length}）</h3>
                <p className="mt-1 text-xs leading-relaxed text-gray-500">已选择 {resolvedCount} 位，待选择 {unresolvedCount} 位。不处理则这些客户本次不会导入。</p>
              </div>
              {bulkMergeTargets.length>0&&<Button disabled={busy||bulkAutoCount===0} onClick={mergeAllCandidates} variant="secondary">批量合并到已有客户（{bulkAutoCount}）</Button>}
                            {bulkAutoCount>0&&<p className="text-xs leading-relaxed text-gray-500">点击后合并 {bulkAutoCount} 位只有一个同名候选的客户。</p>}
              {bulkConflictCount+bulkAmbiguousCount>0&&<p className="text-xs leading-relaxed text-amber-700">{bulkAutoCount===0?"这些客户无法自动合并，请逐个选择归属。":"其余 "}{bulkAutoCount>0?`${bulkConflictCount+bulkAmbiguousCount} 位`:null}需逐个处理：{[bulkAmbiguousCount>0?`${bulkAmbiguousCount} 位有多个同名客户`:null,bulkConflictCount>0?`${bulkConflictCount} 位的保单号与已有保单冲突`:null].filter(Boolean).join("，")}。</p>}
            </div>
            {plan.issues.map(issue=><div key={issue.key} className="grid items-start gap-x-6 gap-y-3 border-b border-gray-100 pb-4 sm:grid-cols-2">
              <div><h4 className="wb-policy-import-name">{issue.name && <WorkbenchAvatar name={issue.name} size={25}/>}{issue.name||'未提供姓名'}</h4><p className="mt-1.5 text-xs leading-relaxed text-gray-500">{issue.reason}</p>{!issue.allowNew&&issue.candidates.length===1?<p className="mt-1 text-xs leading-relaxed text-amber-700">这份保单已记录在「{issue.candidates[0].name}」名下，但保险公司不同。确认后选择合并到该客户，或本次跳过。</p>:issue.candidates.length>1?<p className="mt-1 text-xs leading-relaxed text-gray-500">有 {issue.candidates.length} 位同名客户，请选择其中一位。</p>:null}</div>
              <label className="min-w-0"><span className="sr-only">{issue.name}的归属</span><Select className="" disabled={busy} value={resolutions[issue.key]||''} onValueChange={selectedValue => setResolutions({...resolutions,[issue.key]:selectedValue})}>
                <option value="">请选择处理方式</option>{issue.candidates.map(c=><option key={c.id} value={c.id}>合并到 {c.name}{phoneTail(c.phone)?`（手机尾号 ${phoneTail(c.phone)}）`:''}</option>)}{issue.allowNew&&<option value="new">建立独立客户</option>}<option value="skip">本次跳过</option>
              </Select></label>
            </div>)}
          </section>}
          <details className="border-t border-gray-100 pt-4" open><summary className="cursor-pointer">保单明细（{plan.rows.length}）{pendingRows?`，其中待核对 ${pendingRows} 份`:''}{plan.duplicateRows?`，已忽略 ${plan.duplicateRows} 条重复`:''}</summary>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <SearchInput className="min-w-0 flex-1" aria-label="搜索导入保单" placeholder="搜索客户、保单号或产品" value={query} onChange={e=>setQuery(e.target.value)}/>
              <Button aria-pressed={onlyPending} disabled={!pendingRows} onClick={()=>setOnlyPending(value=>!value)} variant={onlyPending?'primary':'secondary'} size="sm">只看待核对（{pendingRows}）</Button>
            </div>
            <div className="mt-4 hidden rounded-lg border border-gray-200 sm:block">
              <table className="w-full text-left">
                <thead className="table-header sticky top-0"><tr>{['','投保人','保单','处理结果','归属客户'].map((h,i)=><th key={i} className="px-4 py-3 font-medium whitespace-nowrap">{h||''}</th>)}</tr></thead>
                <tbody>{rows.map(r=>{const p=r.policy;const isOpen=expanded.has(r.key);return <React.Fragment key={r.key}><tr className="table-row"><td className="table-cell px-2"><IconButton aria-expanded={isOpen} aria-label={isOpen?'收起':'展开'} className="rounded p-1 text-gray-500 hover:bg-gray-100" onClick={()=>toggle(r.key)}>{isOpen?<ChevronDown size={16}/>:<ChevronRight size={16}/>}</IconButton></td><td className="table-cell whitespace-nowrap">{r.name}</td><td className="table-cell min-w-48"><span>{r.product}</span><small className="mt-1 block text-xs text-gray-500 whitespace-nowrap">{r.number}</small></td><td className="table-cell min-w-40"><span className="whitespace-nowrap">{r.action}</span>{r.reason?<small className="mt-1 block text-xs text-gray-500">{r.reason}</small>:null}</td><td className="table-cell whitespace-nowrap">{r.contact||'—'}</td></tr>{isOpen&&<tr className="table-row bg-gray-50"><td colSpan={5} className="table-cell p-4"><PolicyDetails policy={p}/></td></tr>}</React.Fragment>;})}</tbody>
              </table>
            </div>
            <div className="mt-4 space-y-3 sm:hidden">{rows.map(r=>{const p=r.policy,isOpen=expanded.has(r.key);return <article key={r.key} className="rounded-xl border border-gray-200"><Button variant="plain" className="flex min-h-11 w-full items-start gap-3 px-4 py-3 text-left" aria-expanded={isOpen} aria-label={(isOpen?'收起':'展开')+' '+r.number} onClick={()=>toggle(r.key)}>{isOpen?<ChevronDown size={18} className="mt-0.5 shrink-0"/>:<ChevronRight size={18} className="mt-0.5 shrink-0"/>}<span className="min-w-0"><strong className="block break-words">{r.product}</strong><span className="mt-1 block text-xs text-gray-500">{r.name}</span><small className="mt-0.5 block break-words text-xs text-gray-500">{r.number}</small><span className="mt-1 block text-xs text-gray-600">{r.action}{r.contact?' · '+r.contact:''}</span>{r.reason?<span className="mt-0.5 block text-xs text-amber-700">{r.reason}</span>:null}</span></Button>{isOpen&&<div className="border-t border-gray-100 p-4"><PolicyDetails policy={p}/></div>}</article>;})}</div>
          </details>
          {plan.fieldConflicts>0&&<details className="border-t border-gray-100 pt-4"><summary className="cursor-pointer">已有字段差异（{plan.fieldConflicts}）</summary><div className="mt-4 hidden max-h-80 overflow-auto rounded-lg border border-gray-200 sm:block"><table className="w-full text-left"><thead className="table-header sticky top-0"><tr>{['保单号','字段','当前值','FWD 本次值'].map(h=><th key={h} className="px-4 py-3 font-medium whitespace-nowrap">{h}</th>)}</tr></thead><tbody>{plan.conflicts.map((c,i)=><tr key={i} className="table-row"><td className="table-cell whitespace-nowrap">{c.number}</td><td className="table-cell whitespace-nowrap">{labels[c.field]||c.field}</td><td className="table-cell min-w-32">{c.existing}</td><td className="table-cell min-w-32">{c.incoming}</td></tr>)}</tbody></table></div><div className="mt-4 space-y-3 sm:hidden">{plan.conflicts.map((c,i)=><article key={i} className="rounded-xl border border-gray-200 p-4"><strong className="block">{c.number}</strong><dl className="mt-3 grid grid-cols-2 gap-3"><div><dt className="text-xs text-gray-500">{labels[c.field]||c.field} · 当前值</dt><dd className="mt-1 break-words">{c.existing}</dd></div><div><dt className="text-xs text-gray-500">FWD 本次值</dt><dd className="mt-1 break-words">{c.incoming}</dd></div></dl></article>)}</div></details>}
          {(plan.unchangedPolicies>0||!plan.issues.length&&plan.skippedPolicies>0)&&<p className="text-xs text-gray-500">{[plan.unchangedPolicies>0?`${plan.unchangedPolicies} 份无变化`:null,!plan.issues.length&&plan.skippedPolicies>0?`${plan.skippedPolicies} 份本次跳过`:null].filter(Boolean).join('，')}。</p>}
        </>}
      </>}
      {unresolvedCount>0&&!done&&<p role="status" className="border-t border-gray-100 px-5 py-3 text-xs leading-relaxed text-amber-700">还有 {unresolvedCount} 位客户未选择归属；跳过则这些客户本次不导入、保单不保存。</p>}
      <input hidden ref={input} type="file" accept=".json,application/json" onChange={e=>choose(e.target.files?.[0])}/>
    </div>
    <WorkspaceDialogFooter className="fwd-import-footer">
      {done ? <Button className="" onClick={onClose} variant="primary">查看客户保单</Button> : <>
        <Button className="" disabled={busy} onClick={onClose} variant="secondary">取消</Button>
        {payload&&<>
          {unresolvedCount>0&&<Button className="" disabled={busy} onClick={applySkippingUnresolved} variant="secondary"><span className="fwd-skip-short">跳过并导入（{unresolvedCount}）</span><span className="fwd-skip-long">跳过未选客户并导入（{unresolvedCount}）</span></Button>}
          <Button className="" disabled={busy||!plan||unresolved||!plan.addedPolicies&&!plan.updatedPolicies&&!plan.updatedContacts} onClick={apply} variant="primary" validate>{busy?'正在保存…':'确认合并导入'}</Button></>}
      </>}
    </WorkspaceDialogFooter>
  </WorkspaceDialog>;
}
