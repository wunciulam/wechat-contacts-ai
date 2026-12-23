import assert from 'node:assert/strict';
import test from 'node:test';
import type { Contact, Policy } from '../types.ts';
import type { ManagedPolicy, RenewalData } from '../services/renewal.ts';
import type { KachaRow } from '../services/kachabaoCsv.mjs';
import { planKachaImport } from '../services/kachabaoPlan.ts';

const base: KachaRow={orderId:'K001',policyNumber:'000P001',productName:'示例保障',status:'投保完成',applicant:'示例甲',insured:'示例甲',premium:'123.45',coverage:'10000',effectiveDate:'2026-12-01',expiryDate:'2027-11-30',paymentYears:'缴1年',coveragePeriod:'保1年',personGroup:'a'};
const row=(x:Partial<KachaRow>={})=>({...base,...x});
const person=(id:string,name='示例甲'):Contact=>({id,nickname:name,remarkName:name,remarkInfo:'用户备注',wxid:'',tags:[],addedAt:1,dealProducts:[],intentProducts:[]});
const renewal=(policies:ManagedPolicy[]=[]):RenewalData=>({policies,settings:{email:'',time:'09:00',enabled:false},imports:[]});
const plan=(c:Contact[],d:RenewalData,r:KachaRow[],resolution:Record<string,string>={})=>planKachaImport(c,d,r,resolution,0);
const key=(r:KachaRow)=>JSON.stringify([r.orderId,r.policyNumber.toUpperCase(),r.effectiveDate]);
const mkPolicy=(x:Partial<ManagedPolicy>={}):ManagedPolicy=>({id:'existing',policyNumber:base.policyNumber,productName:'archived product',company:'旧保险公司',premium:'999',effectiveDate:base.effectiveDate,status:'保单生效',applicant:base.applicant,insured:base.insured,payments:[{date:'2026-12-01',amount:'999',status:'已缴'}],applicantId:'c1',source:'明亚',...x});

test('new order imports only controlled fields, source and exact identifiers',()=>{
 const p=plan([],renewal(),[row()]);
 assert.equal(p.changed,1);assert.equal(p.unresolved,0);
 assert.equal(p.contacts.length,1);assert.equal(p.renewalData.policies[0].policyNumber,'000P001');
 const pol=p.renewalData.policies[0];
 assert.equal(pol.kachabao?.orderId,'K001');assert.equal(pol.source,'咔嚓保');
 assert.equal(pol.status,'投保完成');assert.equal(pol.company,'');assert.deepEqual(pol.payments,[]);
 assert.equal(pol.nextPayDate,undefined);assert.equal(pol.applicantId,p.contacts[0].id);
 assert.equal(p.contacts[0].policies![0].id,pol.id);
 assert.equal(JSON.stringify(p).includes('personGroup'),false);
 assert.equal(p.renewalData.imports[0].count,1);
});
test('exact re-import is idempotent and preserves payment and unrelated user fields',()=>{
 const p=plan([],renewal(),[row()]);const pol=p.renewalData.policies[0];
 const updated={...pol,productName:'我的产品名称',premium:'500',payments:[{date:'2026-12-01',amount:'500',status:'已缴'}],reminderContacted:{date:'2026-12-01',at:'2026-12-01'}};
 const c=[{...p.contacts[0],remarkInfo:'保持',policies:[updated]}];
 const again=plan(c,{...p.renewalData,policies:[updated]},[row({personGroup:'new-file'})]);
 assert.equal(again.items[0].action,'无变化');assert.equal(again.changed,0);assert.equal(again.renewalData.policies[0],updated);
 assert.equal(again.contacts[0].remarkInfo,'保持');assert.equal(again.renewalData.imports.length,1);
});
test('same names never auto merge; candidate can be explicitly selected',()=>{
 const c=[person('c1'),person('c2')];
 const p=plan(c,renewal(),[row()]);
 assert.equal(p.changed,0);assert.equal(p.unresolved,1);assert.deepEqual(p.items[0].candidates?.map(x=>x.id),['c1','c2']);
 const chosen=plan(c,renewal(),[row()],{[key(base)]:'c2'});
 assert.equal(chosen.unresolved,0);assert.equal(chosen.renewalData.policies[0].applicantId,'c2');
 const separate=plan(c,renewal(),[row()],{[key(base)]:'new'});
 assert.equal(separate.contacts.length,3);
 const skipped=plan(c,renewal(),[row()],{[key(base)]:'skip'});
 assert.equal(skipped.items[0].action,'跳过');assert.equal(skipped.changed,0);assert.equal(skipped.unresolved,0);
 assert.deepEqual(c,[person('c1'),person('c2')]);
});
test('same verified per-file person groups may share new owner, but not same names without a group',()=>{
 const r2=row({orderId:'K002',policyNumber:'P002'});
 const p=plan([],renewal(),[row(),r2]);
 assert.equal(p.changed,2);assert.equal(p.contacts.length,1);assert.equal(p.contacts[0].policies?.length,2);
 const unresolved=plan([],renewal(),[row({personGroup:''}),{...r2,personGroup:''}]);
 assert.equal(unresolved.changed,1);assert.equal(unresolved.unresolved,1);
 const different=plan([],renewal(),[row(),{...r2,personGroup:'b'}]);
 assert.equal(different.changed,1);assert.equal(different.unresolved,1);
});
test('cross-source policy requires explicit owner confirmation; no ownership reassignment or paid state overwrite',()=>{
 const old=mkPolicy();const c=[{...person('c1'),policies:[old]},person('c2')];
 const p=plan(c,renewal([old]),[row()]);
 assert.equal(p.items[0].action,'待核对');assert.equal(p.items[0].allowNew,false);
 assert.equal(plan(c,renewal([old]),[row()],{[key(base)]:'c2'}).items[0].action,'冲突');
 const next=plan(c,renewal([old]),[row()],{[key(base)]:'c1'});
 assert.equal(next.changed,1);assert.equal(next.renewalData.policies.length,1);
 const out=next.renewalData.policies[0];assert.equal(out.id,'existing');assert.equal(out.source,'明亚');assert.equal(out.premium,'999');assert.equal(out.status,'保单生效');assert.deepEqual(out.payments,old.payments);assert.ok(out.kachabao);
});
test('missing/stale ownership blocks existing policy; contradictory contact links block',()=>{
 const old=mkPolicy();
 assert.equal(plan([person('c2')],renewal([old]),[row()]).unresolved,1);
 assert.equal(plan([person('c1'),{...person('c2'),policies:[old]}],renewal([old]),[row()]).items[0].action,'冲突');
});
test('term identity allows distinct contracts but rejects inconsistent term for same order',()=>{
 const a=plan([],renewal(),[row()]);
 const other=row({orderId:'K002',effectiveDate:'2027-12-01',expiryDate:'2028-11-30'});
 const next=plan(a.contacts,a.renewalData,[other],{[key(other)]:a.contacts[0].id});
 assert.equal(next.changed,1);assert.equal(next.renewalData.policies.length,2);
 const corrected={...other,orderId:base.orderId};
 assert.equal(plan(a.contacts,a.renewalData,[corrected]).items[0].action,'冲突');
 const ambiguous=row({policyNumber:'P001',orderId:'K3'});
 assert.equal(plan(a.contacts,a.renewalData,[ambiguous]).items[0].action,'冲突');
});
test('non-completed, missing, invalid, and conflicting duplicate rows fail closed',()=>{
 for (const invalid of [row({status:'已退款'}),row({status:'待生效'}),row({policyNumber:''}),row({effectiveDate:'2026-02-30'}),row({expiryDate:'2026-11-30'})]){
  const p=plan([],renewal(),[invalid]);assert.equal(p.changed,0);assert.equal(p.unresolved,1);
 }
 const d=plan([],renewal(),[row(),row()]);assert.equal(d.changed,1);assert.equal(d.items.length,1);
 const conflict=plan([],renewal(),[row(),row({premium:'999'})]);assert.equal(conflict.changed,0);assert.equal(conflict.unresolved,1);
 const mismatch=plan([],renewal(),[row(),row({orderId:'K2',policyNumber:'P2',applicant:'示例乙'})]);assert.equal(mismatch.changed,0);assert.equal(mismatch.unresolved,2);
});

test('contact-only policy remains paid and preserves ownership metadata; stale contact applicant is blocked',()=>{
 const old=mkPolicy();const contactOnly=[{...person('c1'),policies:[old]}];
 const p=plan(contactOnly,renewal(),[row()],{[key(base)]:'c1'});
 assert.equal(p.changed,1);assert.deepEqual(p.renewalData.policies[0].payments,old.payments);
 const stale={...old,applicantId:'c2'};
 const staleContact=[{...person('c1'),policies:[stale]},person('c2')];
 assert.equal(plan(staleContact,renewal([old]),[row()]).items[0].action,'冲突');
});
