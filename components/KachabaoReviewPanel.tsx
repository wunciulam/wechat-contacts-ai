import {Fragment,useMemo,useRef,useState} from 'react';
import {ChevronDown,ChevronRight} from 'lucide-react';
import type {Contact} from '../types';
import type {KachaData,KachaRow} from '../services/kachabaoCsv.mjs';
import type {KachaImportPlan,KachaPlanItem} from '../services/kachabaoPlan';
import Button,{IconButton} from './ui/Button';
import {SearchInput} from './ui/Input';
import Select from './ui/Select';
import {WorkbenchAvatar} from './WorkbenchAvatar';
import {PolicyImportReviewRow,PolicyImportTotals} from './PolicyImportReviewUI';

type Props={
  packet:KachaData;plan:KachaImportPlan;page:number;setPage:(page:number)=>void;
  choices:Record<string,string>;onChoose:(key:string,value:string)=>void;
  busy?:boolean;baseContacts?:Contact[];
};
const PAGE_SIZE=15;
const keyOf=(r:Pick<KachaRow,'orderId'|'policyNumber'|'effectiveDate'>)=>JSON.stringify([r.orderId.trim(),r.policyNumber.trim().toUpperCase(),r.effectiveDate.trim()]);
const pending=(r:KachaPlanItem)=>r.action==='待核对'||r.action==='冲突';
const contactName=(c:Contact|undefined)=>c?.remarkName||c?.nickname||c?.wxid||'';
const DetailFields:[keyof KachaRow,string][]=[['orderId','订单号'],['applicant','投保人'],['insured','被保人'],['status','订单状态'],['policyNumber','保单号'],['productName','产品名称'],['premium','保费'],['coverage','保额'],['effectiveDate','保险起期'],['expiryDate','保险止期'],['paymentYears','缴费期限'],['coveragePeriod','保障时间']];

function ReviewDetails({row}:{row:KachaRow|undefined}) {
  if(!row)return <p className="text-gray-500">本条订单详情不可用。</p>;
  return <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
    {DetailFields.map(([key,label])=><div key={key}><dt className="text-xs text-gray-400">{label}</dt><dd className="mt-0.5 break-words text-sm">{row[key]||'—'}</dd></div>)}
  </dl>;
}
export default function KachabaoReviewPanel({packet,plan,page,setPage,choices,onChoose,busy=false,baseContacts}:Props) {
  const [query,setQuery]=useState(''),[onlyPending,setOnlyPending]=useState(false),[expanded,setExpanded]=useState<Set<string>>(new Set());
  // A resolved issue may lose candidate data in a recalculated plan. Preserve its
  // original choices within this payload so the operator can change their mind before saving.
  const cachedIssues=useRef<{packet:KachaData;rows:Map<string,KachaPlanItem>}>({packet,rows:new Map()});
  if(cachedIssues.current.packet!==packet)cachedIssues.current={packet,rows:new Map()};
  for(const item of plan.items)if(pending(item))cachedIssues.current.rows.set(item.key,item);
  const issues=plan.items.filter(item=>pending(item)||!!choices[item.key]);
  const pendingCount=plan.unresolved;
  const added=plan.items.filter(item=>item.action==='新增').length,updated=plan.items.filter(item=>item.action==='补充').length;
  const unchanged=plan.items.filter(item=>item.action==='无变化').length,skipped=plan.items.filter(item=>item.action==='跳过').length;
  const stats=useMemo(()=>{
    if(!baseContacts)return [['新增保单',added],['更新保单',updated],['无变化',unchanged],['待核对',pendingCount]] as const;
    const ids=new Map(baseContacts.map(c=>[c.id,c])),existing=plan.contacts.filter(c=>ids.has(c.id)&&JSON.stringify(ids.get(c.id))!==JSON.stringify(c));
    return [['新增客户',plan.contacts.filter(c=>!ids.has(c.id)).length],['补充客户',existing.length],['新增保单',added],['更新保单',updated]] as const;
  },[baseContacts,plan.contacts,added,updated,unchanged,pendingCount]);
  const incoming=useMemo(()=>new Map(packet.rows.map(row=>[keyOf(row),row])),[packet]);
  const contacts=useMemo(()=>new Map(plan.contacts.map(contact=>[contact.id,contact])),[plan.contacts]);
  const owners=useMemo(()=>new Map(plan.renewalData.policies.filter(p=>p.kachabao&&p.applicantId).map(p=>[JSON.stringify([p.kachabao!.orderId.trim(),p.policyNumber.trim().toUpperCase(),p.effectiveDate.trim()]),p.applicantId!])),[plan.renewalData.policies]);
  const rows=plan.items.filter(item=>(!onlyPending||pending(item))&&(!query||[item.applicant,item.productName,item.policyNumber,contactName(contacts.get(owners.get(item.key)||''))].join(' ').toLowerCase().includes(query.trim().toLowerCase())));
  const pages=Math.max(1,Math.ceil(rows.length/PAGE_SIZE)),current=Math.min(Math.max(0,page),pages-1),shown=rows.slice(current*PAGE_SIZE,(current+1)*PAGE_SIZE);
  const toggle=(key:string)=>setExpanded(prev=>{const copy=new Set(prev);copy.has(key)?copy.delete(key):copy.add(key);return copy;});
  return <div className="space-y-4 text-sm">
    <p className="text-xs text-gray-500">预览，尚未保存。</p>
    {packet.exportTotal!==undefined&&packet.exportOnly!==undefined?<div className="space-y-1 text-xs text-gray-500">
      <p>官网订单列表 {packet.total} 条，官方导出 {packet.exportTotal} 条</p>
      {packet.exportOnly>0&&<p>{packet.exportOnly} 条仅存在于导出、未列入本次导入。</p>}
    </div>:<div className="space-y-1 text-xs text-gray-500"><p>读取 {packet.total} 条 · 投保完成 {packet.rows.length} 条 · 过滤其他状态 {packet.filtered} 条</p><p>手动 CSV 未与当前官网列表对账。</p></div>}
    <PolicyImportTotals items={stats}/>
    <p className="text-xs leading-relaxed text-gray-500">{plan.changed} 份待保存 · {pendingCount} 条待核对。不会覆盖现有的缴费记录或不续期决定。</p>
    <details className="border-t border-gray-100 pt-4"><summary className="cursor-pointer text-gray-600">合并规则</summary><p className="mt-3 text-xs leading-relaxed text-gray-500">客户按投保人归属；同名须确认。同号不同保险起期的订单分别管理。只补齐系统中空白的字段，保留微信备注、标签、跟进及已有缴费记录。</p></details>
    {issues.length>0&&<section className="space-y-4 border-t border-gray-100 pt-4">
      <div><h3 className="font-semibold">需要核对的客户（{issues.length}）</h3><p className="mt-1 text-xs leading-relaxed text-gray-500">已选择 {issues.length-pendingCount} 条，待选择 {pendingCount} 条。未处理前不能保存。</p></div>
      {issues.map(item=>{
        const original=cachedIssues.current.rows.get(item.key)||item;
        return <PolicyImportReviewRow key={item.key}>
          <div><h4 className="wb-policy-import-name">{item.applicant&&<WorkbenchAvatar name={item.applicant} size={25}/>} {item.applicant||'未提供姓名'}</h4>
            <p className="mt-1.5 break-words text-xs leading-relaxed text-gray-500">{item.reason||original.reason} · {item.productName} · {item.policyNumber}</p></div>
          <label className="min-w-0">
            <span className="sr-only">{item.applicant}的归属</span>
            <Select aria-label={'核对 '+item.policyNumber} disabled={busy} value={choices[item.key]||''} onValueChange={value=>onChoose(item.key,value)}>
              <option value="">请选择处理方式</option>
              {original.candidates?.map(c=><option key={c.id} value={c.id}>合并到 {c.name}</option>)}
              {original.allowNew&&<option value="new">建立独立客户</option>}
              <option value="skip">本次跳过</option>
            </Select>
          </label>
        </PolicyImportReviewRow>;
      })}
    </section>}
    <details className="border-t border-gray-100 pt-4" open>
      <summary className="cursor-pointer">保单明细（{plan.items.length}）{pendingCount? `，其中待核对 ${pendingCount} 份`:''}</summary>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <SearchInput aria-label="搜索导入保单" placeholder="搜索客户、保单号或产品" className="min-w-0 flex-1" value={query} onChange={e=>{setQuery(e.target.value);setPage(0);}}/>
        <Button variant={onlyPending?'primary':'secondary'} size="sm" aria-pressed={onlyPending} disabled={!pendingCount&&!onlyPending} onClick={()=>{setOnlyPending(value=>!value);setPage(0);}}>只看待核对（{pendingCount}）</Button>
      </div>
      <div className="wb-mingya-preview mt-4 max-h-80 overflow-auto rounded-lg border border-gray-200">
        <table className="w-full text-left">
          <thead className="table-header sticky top-0"><tr>{['','投保人','保单','处理结果','归属客户'].map((label,index)=><th key={index} className="px-4 py-3 font-medium whitespace-nowrap">{label}</th>)}</tr></thead>
          <tbody>{shown.map(item=>{
            const isOpen=expanded.has(item.key),owner=item.action==='跳过'||pending(item)?'':contactName(contacts.get(owners.get(item.key)||''));
            return <Fragment key={item.key}><tr className="table-row">
              <td data-label="" className="table-cell px-2"><IconButton aria-expanded={isOpen} aria-label={(isOpen?'收起':'展开')+' '+item.policyNumber} className="rounded p-1 text-gray-500 hover:bg-gray-100" onClick={()=>toggle(item.key)}>{isOpen?<ChevronDown size={16}/>:<ChevronRight size={16}/>}</IconButton></td>
              <td data-label="投保人" className="table-cell whitespace-nowrap">{item.applicant}</td>
              <td data-label="保单" className="table-cell min-w-48"><span>{item.productName}</span><small className="mt-1 block text-xs text-gray-500 whitespace-nowrap">{item.policyNumber}</small></td>
              <td data-label="处理结果" className="table-cell min-w-40"><span className={pending(item)?'whitespace-nowrap text-amber-700':'whitespace-nowrap'}>{item.action}</span>{item.reason&&<small className="mt-1 block text-xs text-gray-500">{item.reason}</small>}</td>
              <td data-label="归属客户" className="table-cell whitespace-nowrap">{owner||'—'}</td>
            </tr>{isOpen&&<tr className="table-row bg-gray-50"><td data-label="订单详情" colSpan={5} className="table-cell p-4"><ReviewDetails row={incoming.get(item.key)}/></td></tr>}</Fragment>;
          })}</tbody>
        </table>
        {!shown.length&&<p className="p-4 text-gray-500">{plan.items.length?'没有符合筛选条件的保单。':'没有投保完成的订单。'}</p>}
      </div>
      {pages>1&&<nav aria-label="导入保单分页" className="mt-3 flex flex-wrap items-center justify-end gap-2"><Button variant="secondary" size="sm" disabled={current===0} onClick={()=>setPage(current-1)}>上一页</Button><span className="text-xs tabular-nums text-gray-500">{current+1} / {pages} · 共 {rows.length} 条</span><Button variant="secondary" size="sm" disabled={current+1>=pages} onClick={()=>setPage(current+1)}>下一页</Button></nav>}
    </details>
    {(unchanged>0||skipped>0)&&<p className="text-xs text-gray-500">{[unchanged? `${unchanged} 份无变化`:null,skipped? `${skipped} 份本次跳过`:null].filter(Boolean).join('，')}。</p>}
    {pendingCount>0&&<p role="status" className="border-t border-gray-100 pt-3 text-xs leading-relaxed text-amber-700">还有 {pendingCount} 条订单待确认归属或跳过。</p>}
  </div>;
}
