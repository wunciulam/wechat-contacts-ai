import type { Contact, Policy } from '../types';
import type { ManagedPolicy, RenewalData } from './renewal';
import type { KachaRow } from './kachabaoCsv.mjs';

type Action = '新增' | '补充' | '无变化' | '待核对' | '冲突' | '跳过';
export type KachaPlanItem = {
  key: string; applicant: string; policyNumber: string; productName: string;
  action: Action; reason?: string; candidates?: {id:string;name:string}[]; allowNew?: boolean;
};
export type KachaImportPlan = { contacts: Contact[]; renewalData: RenewalData; items: KachaPlanItem[]; changed: number; unresolved: number };
const clean = (s: unknown) => typeof s === 'string' ? s.trim() : '';
const person = (s: unknown) => clean(s).replace(/\s/g,'').toLowerCase();
const exactNo = (s: unknown) => clean(s).toUpperCase();
const maybeNo = (s: unknown) => exactNo(s).replace(/[^0-9A-Z]/g,'').replace(/^0+(?=[0-9A-Z])/,'');
const label = (c: Contact) => clean(c.remarkName || c.nickname || c.wxid) || '未命名联系人';
const named = (c: Contact, n: string) => [c.remarkName,c.nickname].some(x=>person(x) === person(n));
const dateValid = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s+'T00:00:00Z')) && new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const keyOf = (r: Pick<KachaRow,'orderId'|'policyNumber'|'effectiveDate'>) => JSON.stringify([clean(r.orderId),exactNo(r.policyNumber),clean(r.effectiveDate)]);
// Deterministic, opaque IDs avoid random IDs changing while preview is recalculated.
// These IDs are not credentials. The collision check below refuses ambiguous IDs.
function stableId(value: string): string {
  const digest = (seed: number) => { let n=seed>>>0; for(let i=0;i<value.length;i++){ n=Math.imul(n^value.charCodeAt(i),16777619); n^=n>>>13; } return (n>>>0).toString(16).padStart(8,'0'); };
  const h=[0x811c9dc5,0x6a09e667,0xbb67ae85,0x3c6ef372].map(digest).join('');
  return h.slice(0,8)+'-'+h.slice(8,12)+'-5'+h.slice(13,16)+'-a'+h.slice(17,20)+'-'+h.slice(20);
}
function fingerprint(r: KachaRow) {
  return JSON.stringify([r.orderId,r.policyNumber,r.productName,r.status,r.applicant,r.insured,r.premium,r.coverage,r.effectiveDate,r.expiryDate,r.paymentYears,r.coveragePeriod,r.personGroup].map(clean));
}
function valid(r: KachaRow) {
  if (clean(r.status)!=='投保完成') return '订单不是投保完成';
  if (![r.orderId,r.policyNumber,r.productName,r.applicant,r.insured].every(v=>clean(v))) return '订单缺少必要字段，请重新导出';
  if (!dateValid(clean(r.effectiveDate))) return '保单起期不完整或不合法';
  if (clean(r.expiryDate) && (!dateValid(clean(r.expiryDate)) || clean(r.expiryDate)<clean(r.effectiveDate))) return '保单止期不合法';
  return '';
}
type Indexed = { policy: ManagedPolicy; owners: Set<string>; contactCopies: Map<string,Policy>; inconsistent: boolean };
function buildIndex(contacts: Contact[], data: RenewalData) {
  const byId = new Map<string,Indexed>();
  const entry = (p: ManagedPolicy) => {
    let e=byId.get(p.id);
    if (!e) { e={policy:p,owners:new Set(),contactCopies:new Map(),inconsistent:false}; byId.set(p.id,e); }
    return e;
  };
  for (const p of data.policies||[]) {
    const dup=byId.has(p.id), e=entry(p);
    if(dup)e.inconsistent=true;
    if(p.applicantId)e.owners.add(p.applicantId);
  }
  for (const c of contacts) for (const p of c.policies||[]) {
    const cp=p as ManagedPolicy;
    const e=entry({...cp,payments:cp.payments||[]});
    if (e.contactCopies.has(c.id))e.inconsistent=true;
    e.contactCopies.set(c.id,p); e.owners.add(c.id);
    if(cp.applicantId)e.owners.add(cp.applicantId);
    if (exactNo(e.policy.policyNumber)!==exactNo(p.policyNumber) || (clean(e.policy.effectiveDate)&&clean(p.effectiveDate)&&clean(e.policy.effectiveDate)!==clean(p.effectiveDate))) e.inconsistent=true;
  }
  return byId;
}
const compatiblePerson = (a: unknown,b: unknown) => !person(a)||!person(b)||person(a)===person(b);
function applyMissing(p: ManagedPolicy, from: Partial<Policy>): ManagedPolicy {
  const next={...p};
  for (const k of ['productName','applicant','insured','premium','coverage','effectiveDate','expiryDate','paymentYears','coveragePeriod','applicationNumber'] as const) {
    if(!clean(next[k]) && clean(from[k])) next[k]=clean(from[k]);
  }
  return next;
}
export function planKachaImport(contacts: Contact[], renewalData: RenewalData, rows: KachaRow[], resolutions: Record<string,string> = {}, now=Date.now()): KachaImportPlan {
  const nextContacts=contacts.map(c=>({...c,...(c.policies?{policies:[...c.policies]}:{})}));
  let nextPolicies=[...(renewalData.policies||[])];
  const byId=buildIndex(nextContacts,renewalData);
  const items: KachaPlanItem[]=[];
  const seen=new Map<string,string>(), ambiguousKeys=new Set<string>(), groupNames=new Map<string,Set<string>>();
  const groupOwner=new Map<string,string>();
  const group=(r: KachaRow)=>clean(r.personGroup)?JSON.stringify([clean(r.personGroup),person(r.applicant)]):'';
  // Conflicting copies of the same contract in one export must not produce a partial
  // arbitrary import based on whichever happened to occur first.
  for(const r of rows){
    const k=keyOf(r), f=fingerprint(r), prior=seen.get(k);
    if(prior&&prior!==f)ambiguousKeys.add(k);
    if(!prior)seen.set(k,f);
    const g=clean(r.personGroup);
    if(g){const s=groupNames.get(g)||new Set();s.add(person(r.applicant));groupNames.set(g,s);}
  }
  const emitted=new Set<string>();
  let changed=0;
  for(const r of rows){
    const key=keyOf(r), item:KachaPlanItem={key,applicant:clean(r.applicant),policyNumber:clean(r.policyNumber),productName:clean(r.productName),action:'待核对'};
    if(emitted.has(key))continue;
    emitted.add(key); items.push(item);
    const choice=resolutions[key];
    if(choice==='skip'){item.action='跳过';continue;}
    const conflict=(reason:string)=>{item.action='冲突';item.reason=reason;item.allowNew=false;};
    const review=(reason:string,candidates:Contact[],allowNew:boolean)=>{item.action='待核对';item.reason=reason;item.allowNew=allowNew;item.candidates=candidates.map(c=>({id:c.id,name:label(c)}));};
    const error=valid(r);
    if(error){conflict(error);continue;}
    if(ambiguousKeys.has(key)){conflict('相同订单和保单存在不同内容，请重新核对来源');continue;}
    if(clean(r.personGroup)&&groupNames.get(clean(r.personGroup))!.size>1){conflict('同一来源身份关联多个姓名，请核对');continue;}
    const g=group(r), groupId=g?groupOwner.get(g):undefined;
    const possible=[...byId.values()].filter(e=>exactNo(e.policy.policyNumber)===exactNo(r.policyNumber) || (maybeNo(r.policyNumber)&&maybeNo(e.policy.policyNumber)===maybeNo(r.policyNumber)));
    const sameOrder=[...byId.values()].filter(e=>e.policy.kachabao?.orderId===clean(r.orderId)&&exactNo(e.policy.policyNumber)===exactNo(r.policyNumber));
    const matches=possible.filter(e=>exactNo(e.policy.policyNumber)===exactNo(r.policyNumber)&&clean(e.policy.effectiveDate)===clean(r.effectiveDate));
    const fuzzy=possible.filter(e=>exactNo(e.policy.policyNumber)!==exactNo(r.policyNumber)||!clean(e.policy.effectiveDate));
    if(sameOrder.some(e=>!matches.includes(e))||fuzzy.length||matches.length>1){conflict('保单号、订单号或保障期间存在冲突，请手动核对');continue;}
    const existing=matches[0];
    let owner: Contact | undefined;
    if(existing){
      const p=existing.policy;
      const oldMeta=p.kachabao;
      if(existing.inconsistent||existing.owners.size!==1||(oldMeta&&oldMeta.orderId!==clean(r.orderId))||!compatiblePerson(p.applicant,r.applicant)||!compatiblePerson(p.insured,r.insured)||[...existing.contactCopies.values()].some(cp=>!compatiblePerson(cp.applicant,r.applicant)||!compatiblePerson(cp.insured,r.insured))){
        conflict('该保单已有不一致的客户归属或来源，请先核对');continue;
      }
      owner=nextContacts.find(c=>c.id===[...existing.owners][0]);
      if(!owner){conflict('该保单关联的联系人不存在，请先修复归属');continue;}
      if(groupId&&groupId!==owner.id){conflict('同一来源身份对应多个联系人，请核对');continue;}
      if(choice&&choice!==owner.id){conflict('不能将现有保单转移给另一联系人');continue;}
      if(!oldMeta&&!choice){review('发现已有同号同起期保单，需确认原归属后补充来源', [owner], false);continue;}
    }else{
      const priorOwners=new Set(possible.flatMap(e=>compatiblePerson(e.policy.applicant,r.applicant)?[...e.owners]:[]));
      const candidates=nextContacts.filter(c=>named(c,r.applicant)||priorOwners.has(c.id));
      if(groupId){
        if(choice&&choice!=='new'&&choice!==groupId){conflict('同一来源身份已指定其他联系人');continue;}
        owner=nextContacts.find(c=>c.id===groupId);
      }else if(choice==='new'||(!choice&&!candidates.length)){
        const id=stableId('kachabao-contact:'+key);
        if(byId.has(stableId('kachabao-policy:'+key))){conflict('新增保单的编号冲突');continue;}
        if(nextContacts.some(c=>c.id===id)){conflict('新增联系人的编号冲突');continue;}
        owner={id,wxid:'',nickname:clean(r.applicant),remarkName:clean(r.applicant),remarkInfo:'',tags:[],addedAt:now,dealProducts:[],intentProducts:[],policies:[]};
        nextContacts.push(owner);
      }else if(choice){
        owner=nextContacts.find(c=>c.id===choice);
        if(!owner||!candidates.includes(owner)){conflict('所选联系人不在同名候选中，请重新选择');continue;}
      }else{review('有同名联系人，请选择已有联系人或新建',candidates,true);continue;}
      if(!owner){conflict('所选联系人不存在');continue;}
    }
    if(g)groupOwner.set(g,owner.id);
    const fields:Partial<Policy>={policyNumber:clean(r.policyNumber),productName:clean(r.productName),applicant:clean(r.applicant),insured:clean(r.insured),premium:clean(r.premium),coverage:clean(r.coverage),effectiveDate:clean(r.effectiveDate),expiryDate:clean(r.expiryDate),paymentYears:clean(r.paymentYears),coveragePeriod:clean(r.coveragePeriod)};
    const meta={orderId:clean(r.orderId),rawStatus:'投保完成'};
    if(existing){
      const canonical=existing.policy;
      const previousContact=existing.contactCopies.get(owner.id);
      // Preserve user edits in each copy; no replacement of paid, non-renewal or reminder state.
      const next=applyMissing(canonical,fields);
      next.kachabao=canonical.kachabao||meta;
      next.source=canonical.source||'咔嚓保';
      next.applicantId=owner.id;
      // If the policy existed only on the contact, preserve this and populate the
      // managed list. If managed only, populate that same contact's copy.
      const currentOwnerPolicy=previousContact ? applyMissing({...previousContact,payments:(previousContact as ManagedPolicy).payments||canonical.payments||[]},fields) : {...next};
      currentOwnerPolicy.kachabao=previousContact?.kachabao||next.kachabao;
      currentOwnerPolicy.applicantId=owner.id;
      currentOwnerPolicy.source=(previousContact as ManagedPolicy|undefined)?.source||next.source;
      const hasManaged=nextPolicies.some(p=>p.id===next.id);
      const contactChanged=!previousContact||Object.entries(fields).some(([k,v])=>!!clean(v)&&!clean((previousContact as unknown as Record<string,unknown>)[k]))||!previousContact.kachabao||!(previousContact as ManagedPolicy).source;
      const managedChanged=!hasManaged||JSON.stringify(next)!==JSON.stringify(canonical);
      if(managedChanged){
        nextPolicies=hasManaged?nextPolicies.map(p=>p.id===next.id?next:p):[...nextPolicies,next];
        existing.policy=next;
      }
      if(contactChanged){
        const cp={...previousContact,...currentOwnerPolicy};
        owner.policies=previousContact?owner.policies!.map(p=>p.id===cp.id?cp:p):[...(owner.policies||[]),cp];
        existing.contactCopies.set(owner.id,cp);
      }
      if(managedChanged||contactChanged){changed++;item.action='补充';}else{item.action='无变化';}
    }else{
      const id=stableId('kachabao-policy:'+key);
      if(byId.has(id)){conflict('新增保单的编号冲突');continue;}
      const p:ManagedPolicy={id,...fields,policyNumber:clean(r.policyNumber),productName:clean(r.productName),company:'',premium:clean(r.premium),effectiveDate:clean(r.effectiveDate),status:'投保完成',applicant:clean(r.applicant),insured:clean(r.insured),payments:[],source:'咔嚓保',kachabao:meta,applicantId:owner.id};
      nextPolicies.push(p);owner.policies=[...(owner.policies||[]),p];
      byId.set(id,{policy:p,owners:new Set([owner.id]),contactCopies:new Map([[owner.id,p]]),inconsistent:false});
      changed++;item.action='新增';
    }
  }
  return {contacts:nextContacts,renewalData:{...renewalData,policies:nextPolicies,imports:changed?[...(renewalData.imports||[]),{at:new Date(now).toISOString(),files:['咔嚓保'],count:changed}]:(renewalData.imports||[])},items,changed,unresolved:items.filter(i=>i.action==='待核对'||i.action==='冲突').length};
}
