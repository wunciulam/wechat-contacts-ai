import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dueItems, expiryRenewalConfirmed, mergePolicies, nextPayment, remainingInstallments, reminderItems} from '../services/renewal.ts';
const asOf='2026-12-29';
const mark={date:'2026-12-08',amount:'1000',status:'已缴费',confirmedAt:'2026-12-29T04:00:00Z',paidAt:'2026-12-29',history:[{at:'2026-12-29T04:00:00Z',from:'待确认',to:'已缴费',source:'人工标记'}]};
const base:any={id:'synthetic-contract',company:'测试保险',policyNumber:'SYNTHETIC-001',productName:'合成年缴计划',status:'正式保单',applicant:'测试甲',insured:'测试甲',applicantId:'test-contact',premium:'1000',effectiveDate:'2025-12-08',paymentFrequency:'期交-年',paymentYears:'20年',payments:[{date:'2025-12-08',status:'已缴费',amount:'1000'}],nextPayDate:'2026-12-08'};
const fwd:any={...base,fwd:{key:'synthetic-fwd',nextPayDate:'2026-12-08',rawCoverage:{paid_to_date:'2026-12-08',issue_date:'2025-12-08'},capturedAt:'2026-12-29T00:00:00Z'}};
const mingya:any={...base,mingya:{mappingVersion:2,key:'synthetic-mingya',nextPayDate:'2026-12-08',nextPremium:'1000',nextPremiumIsReference:true,capturedAt:'2026-12-29T00:00:00Z'}};
test('current imported installment disappears when paid and contractual next year advances',()=>{
 for(const source of [base,fwd,mingya]){
  assert.equal(nextPayment(source,asOf)?.date,'2026-12-08');
  const paid={...source,payments:[...source.payments,mark]};
  assert.equal(nextPayment(paid,asOf)?.date,'2027-12-08');
  assert.equal(remainingInstallments(paid),18);
  assert.equal(dueItems([paid],asOf).length,0);
  assert.equal(reminderItems([paid],'2027-12-01').length,1);
  assert.equal(reminderItems([paid],'2027-12-01')[0].date,'2027-12-08');
  assert.equal(paid.payments[1].status,'已缴费');
 }
});
test('same paid date cannot be resurrected by repeated stale source capture, an independent installment stays visible',()=>{
 for(const source of [base,fwd,mingya]){
  const paid={...source,payments:[...source.payments,mark]};
  const snapshot={...source, id:'import-new-id', payments:[{...mark,status:'未缴费',confirmedAt:undefined,paidAt:undefined,history:[]}]};
  // Reimport can preserve a stale due date but cannot overwrite explicitly confirmed paid history.
  const [reimported]=mergePolicies([paid],[snapshot,snapshot]);
  assert.equal(reimported.payments.find(p=>p.date===mark.date)?.status,'已缴费');
  assert.equal(reimported.payments.find(p=>p.date===mark.date)?.history?.length,1);
  assert.equal(nextPayment(reimported,asOf)?.date,'2027-12-08');
 }
 const future={...fwd,nextPayDate:'2027-12-08',fwd:{...fwd.fwd,rawCoverage:{...fwd.fwd.rawCoverage,paid_to_date:'2027-12-08'}},payments:[...base.payments,mark]};
 assert.equal(nextPayment(future,asOf)?.date,'2027-12-08');
 const unrelated={...base,id:'another'};assert.deepEqual(reminderItems([future,unrelated],asOf).map(x=>x.policy.id),['another']);
 const laterPaid={...base,payments:[...base.payments,{...mark,date:'2027-12-08'}]};
 assert.equal(nextPayment(laterPaid,asOf)?.date,'2026-12-08',"paid next year is not proof of this year's distinct due installment");
});
test('contact and plain remarks are not payment evidence; explicitly reverting this date restores reminder',()=>{
 const contacted={...fwd,remarkInfo:'客户已经续保',payments:[...base.payments,{date:mark.date,amount:mark.amount,status:'未缴费',contactedAt:mark.confirmedAt}]};
 assert.equal(reminderItems([contacted],asOf)[0].date,mark.date);
 const reverted={...fwd,payments:[...base.payments,{...mark,status:'未缴费',paidAt:null,confirmedAt:'2026-12-29T05:00:00Z'}]};
 assert.equal(nextPayment(reverted,asOf)?.status,'未缴费');
 assert.equal(dueItems([reverted],asOf).length,1);
});
test('term boundary and ambiguous schedule never invent another installment or suppress another policy',()=>{
 assert.equal(nextPayment({...base,paymentYears:'2年',payments:[...base.payments,mark]},asOf),undefined);
 assert.equal(nextPayment({...base,paymentYears:undefined,paymentEndDate:undefined,paymentFrequency:undefined,payments:[...base.payments,mark]},asOf),undefined);
 assert.equal(nextPayment({...base,status:'已终止'},asOf),undefined);
 const monthly={...base,effectiveDate:'2026-01-31',paymentYears:'2年',paymentFrequency:'期交-月',nextPayDate:'2026-12-31',payments:[{...mark,date:'2026-12-31'}]};
 assert.equal(nextPayment(monthly,asOf)?.date,'2027-01-31');
});
test('expiry confirmation is scoped to the specific stored expiry even across legacy imports',()=>{
 const expiry={...base,nextPayDate:undefined,expiryDate:'2026-12-30',paymentFrequency:'趸交',paymentYears:'趸交',payments:[],renewed:true};
 assert.equal(expiryRenewalConfirmed(expiry),true);
 assert.equal(reminderItems([expiry],asOf).length,0);
 const [next]=mergePolicies([expiry],[{...expiry,expiryDate:'2027-01-05',renewed:undefined}]);
 assert.equal(next.renewedAtExpiryDate,'2026-12-30');
 assert.equal(expiryRenewalConfirmed(next),false);
 assert.equal(reminderItems([next],asOf)[0].date,'2027-01-05');
 assert.ok(next.renewalHistory?.some(r=>r.date==='2026-12-30'));
 const current={...next,renewed:true,renewedAtExpiryDate:'2027-01-05',renewalConfirmedAt:'2026-12-30T00:00:00Z'};
 assert.equal(reminderItems([current],asOf).length,0);
 const [merged]=mergePolicies([current],[{...expiry,expiryDate:'2027-01-05',renewed:false}]);
 assert.equal(expiryRenewalConfirmed(merged),true);
});
