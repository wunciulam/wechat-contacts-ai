import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mergePolicies,
  latestPayment,
  dueItems,
  parseWorkbook,
  candidates,
  correctStoredFwdPolicy,
} from "../services/renewal.ts";
import * as XLSX from "xlsx";
const p: any = {
  id: "p",
  company: "A",
  policyNumber: "001",
  productName: "产品",
  status: "正式保单",
  applicant: "甲",
  insured: "乙",
  payments: [],
};
test("reimport keeps identity and overwrites one installment, retaining audit", () => {
  const a = {
    ...p,
    payments: [
      { date: "2026-11-01", amount: "20", status: "已缴费" },
      { date: "2025-11-01", amount: "20", status: "已缴费" },
    ],
  };
  const b = {
    ...p,
    id: "other",
    payments: [{ date: "2026-11-01", amount: "20", status: "未缴费" }],
  };
  const [r] = mergePolicies([a], [b, b]);
  assert.equal(r.id, "p");
  assert.equal(r.payments.length, 2);
  assert.equal(latestPayment(r)?.date, "2026-11-01");
  assert.equal(r.payments[1].history?.length, 1);
});
test("only latest unpaid installment; thirty-day window and inactive exclusions", () => {
  const a = {
    ...p,
    payments: [
      { date: "2025-11-01", amount: "20", status: "未缴费" },
      { date: "2026-11-01", amount: "20", status: "未缴费" },
    ],
  };
  assert.equal(dueItems([a], "2026-10-22").length, 1);
  assert.equal(dueItems([a], "2026-01-01").length, 0);
  assert.equal(dueItems([{ ...a, status: "撤单" }], "2026-10-22").length, 0);
});
test("duplicate status headers use policy status, not business category", () => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      ["保单号", " 保单状态 ", " 保单状态 ", "应缴费时间", "缴费状态"],
      ["001", "个寿", "正式保单", "2026-11-01", "未缴费"],
    ]),
    "表",
  );
  const [r] = parseWorkbook(
    XLSX.write(wb, { type: "array", bookType: "xlsx" }),
    "test",
  );
  assert.equal(r.status, "正式保单");
  assert.equal(r.payments[0].status, "未缴费");
});
test("name alone never auto-merges; contradictory identifiers rejected", () => {
  const c: any = {
    id: "a",
    remarkName: "甲",
    phoneNumber: "13812345678",
    idCard: "123456789012345678",
  };
  assert.equal(candidates("甲", undefined, undefined, [c])[0].strong, false);
  assert.equal(
    candidates("甲", "138****5678", "***1111", [c])[0].strong,
    false,
  );
  assert.equal(candidates("甲", "138****5678", "***5678", [c])[0].strong, true);
});

test("paid latest installment does not resurrect old unpaid history", () => {
  assert.equal(
    latestPayment({
      ...p,
      payments: [
        { date: "2025-11-01", amount: "20", status: "未缴费" },
        { date: "2026-11-01", amount: "20", status: "已缴费" },
      ],
    }),
    undefined,
  );
});

import {
  nextPayment,
  addMonths,
  projectContacts,
  normalizedFrequency,
  migrate,
  seedFirstFwdPayment,
} from "../services/renewal.ts";
test("annual next payment is estimated and stops at payment term", () => {
  const a = {
    ...p,
    effectiveDate: "2024-02-29",
    paymentFrequency: "期交-年",
    paymentYears: "3年",
    payments: [{ date: "2025-02-28", amount: "100", status: "已缴费" }],
  };
  assert.equal(nextPayment(a)?.date, "2026-02-28");
  assert.equal(nextPayment(a)?.estimated, true);
  assert.equal(
    nextPayment({
      ...a,
      payments: [{ date: "2026-02-28", amount: "100", status: "已缴费" }],
    }),
    undefined,
  );
});
test("month end uses original anchor; explicit due dates win", () => {
  assert.equal(addMonths("2026-01-31", 1), "2026-02-28");
  assert.equal(addMonths("2026-01-31", 2), "2026-03-31");
  const a = {
    ...p,
    effectiveDate: "2026-01-31",
    paymentFrequency: "期交-月",
    paymentYears: "1年",
    payments: [{ date: "2026-02-28", amount: "10", status: "已缴费" }],
  };
  assert.equal(nextPayment(a)?.date, "2026-03-31");
  assert.equal(
    nextPayment({
      ...a,
      payments: [{ date: "2026-03-20", amount: "12", status: "未缴费" }],
    })?.date,
    "2026-03-20",
  );
});
test("single payment and incomplete term do not invent next date", () => {
  assert.equal(nextPayment({ ...p, paymentFrequency: "趸交" }), undefined);
  assert.equal(
    nextPayment({
      ...p,
      paymentFrequency: "期交-年",
      effectiveDate: "2024-01-01",
    }),
    undefined,
  );
});
test("both customer roles project same policy identity", () => {
  const cs: any = [
    { id: "a", policies: [] },
    { id: "b", policies: [] },
  ];
  const projected = projectContacts(
    cs,
    [{ ...p, applicantId: "a", insuredId: "b" }],
    true,
  );
  assert.equal(projected[0].policies?.[0], projected[1].policies?.[0]);
});

test("policy numbers with leading zero merge into the existing record", () => {
  const [merged] = mergePolicies([{...p, policyNumber:"2211805182135", id:"old"}], [{...p, policyNumber:"002211805182135", id:"export", paymentFrequency:"期交-年", payments:[{date:"2026-11-01", amount:"100", status:"未缴费"}]}]);
  assert.equal(merged.id,"old");
  assert.equal(merged.payments.length,1);
  assert.equal(merged.paymentFrequency,"期交-年");
});

import { remainingInstallments } from '../services/renewal.ts';
test('remaining installments include current due and stop at payment end', () => {
  const a = {...p, effectiveDate:'2024-02-29', paymentFrequency:'期交-年', paymentYears:'3年', payments:[{date:'2025-02-28',amount:'100',status:'未缴费'}]};
  assert.equal(remainingInstallments(a),2);
  assert.equal(remainingInstallments({...a,payments:[{date:'2025-02-28',amount:'100',status:'已缴费'}]}),1);
  assert.equal(remainingInstallments({...a,payments:[{date:'2026-02-28',amount:'100',status:'已缴费'}]}),0);
  assert.equal(remainingInstallments({...a,paymentYears:''}),undefined);
});


test("conflicting paid due date requires reconciliation instead of guessing its installment", () => {
  const policy = { ...p, effectiveDate: "2024-06-01", paymentFrequency: "期交-年", paymentYears: "10年", payments: [
    { date: "2025-06-01", amount: "2400", status: "已缴费" },
    { date: "2026-05-31", amount: "2400", status: "已缴费" },
  ] };
  assert.equal(nextPayment(policy), undefined);
});


test("actual confirmation date never moves the contractual next date", () => {
  const policy = { ...p, effectiveDate: "2024-06-01", paymentFrequency: "期交-年", paymentYears: "10年", payments: [
    { date: "2026-06-01", confirmedAt: "2026-05-20", amount: "2400", status: "已缴费" },
  ] };
  assert.equal(nextPayment(policy)?.date, "2027-06-01");
  assert.equal(nextPayment({ ...policy, payments: [{ ...policy.payments[0], confirmedAt: "2026-07-10" }] })?.date, "2027-06-01");
});

test('Mingya source identity preserves separate annual terms and old payment history', () => {
  const history={...p, effectiveDate:'2025-01-01', payments:[{date:'2026-01-01',amount:'20',status:'已缴费'}]};
  const source={...history, mingya:{key:'index:2025'},payments:[]};
  const newer={...p,id:'new',effectiveDate:'2026-01-01',mingya:{key:'index:2026'},payments:[]};
  const merged=mergePolicies([history],[source,newer] as any);
  assert.equal(merged.length,2);
  assert.equal(merged[0].payments.length,1);
  assert.equal(mergePolicies(merged,[source,newer] as any).length,2);
  const excel={...p,id:'random-excel-id',effectiveDate:'2026-01-01',payments:[]};
  assert.equal(mergePolicies(merged,[excel]).length,2);
});

test('unrecognized Mingya states do not create renewal alerts',()=>{
  assert.equal(dueItems([{...p,status:'明亚状态（23）',expiryDate:'2026-11-01',payments:[]}], '2026-11-01').length,0);
});

test('detail paid date resolves the old unpaid installment and shows the official next date as a reference',()=>{
  const policy:any={...p,effectiveDate:'2025-11-18',paymentFrequency:'期交-年',paymentYears:'10年',paymentEndDate:'2035-11-18',
    payments:[{date:'2026-11-18',amount:'12000.0000',status:'未缴费',history:[]}],
    mingya:{mappingVersion:2,capturedAt:'2026-11-21T03:35:47Z',nextPayDate:'2027-11-18',nextPremium:'12000',nextPremiumIsReference:true,lastPaidDate:'2026-11-18',lastPaidPremium:'12000'}};
  const next=nextPayment(policy)!;assert.equal(next.date,'2027-11-18');assert.equal(next.amount,'12000');assert.equal(next.amountReference,true);assert.equal(next.estimated,undefined);
  assert.equal(dueItems([policy],'2026-11-21').length,0);
  const merged=mergePolicies([policy],[policy]);assert.equal(merged[0].payments[0].status,'已缴费');assert.equal(merged[0].payments[0].paidAt,'2026-11-18');
  assert.equal(mergePolicies(merged,[merged[0]])[0].payments[0].history!.length,1);
});
test('manual payment changes after capture take priority over the old detail snapshot',()=>{
  const policy:any={...p,effectiveDate:'2025-11-18',paymentFrequency:'期交-年',paymentYears:'10年',
    payments:[{date:'2026-11-18',amount:'12000',status:'未缴费',history:[{at:'2026-11-21T05:00:00Z',source:'手动标记',from:'已缴费',to:'未缴费'}]}],
    mingya:{mappingVersion:2,capturedAt:'2026-11-21T03:35:47Z',nextPayDate:'2027-11-18',nextPremium:'12000',lastPaidDate:'2026-11-18',lastPaidPremium:'12000'}};
  assert.equal(nextPayment(policy)!.date,'2026-11-18');assert.equal(mergePolicies([policy],[policy])[0].payments[0].status,'未缴费');
});
test('merging a detail-paid installment preserves its source audit rather than turning it into a manual change',()=>{
 const old:any={...p,payments:[{date:'2026-11-18',amount:'12000',status:'未缴费',history:[]}]};
 const detail:any={...old,mingya:{mappingVersion:2,key:'sample',capturedAt:'2026-11-21T03:35:47Z'},payments:[{date:'2026-11-18',amount:'12000',status:'已缴费',source:'明亚保单详情',history:[{at:'2026-11-21T03:35:47Z',from:'未缴费',to:'已缴费',source:'明亚保单详情·上期实缴'}]}]};
 const result=mergePolicies([old],[detail]);assert.equal(result[0].payments[0].history!.length,1);assert.match(result[0].payments[0].history![0].source,/^明亚/);
});

test('policy workbook filters terminal and cancellation rows before checking identifiers',()=>{
 const book=XLSX.utils.book_new();XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([
  ['保单号','保单状态'],['A','正式保单'],['','撤单'],['END','终止保单'],['PENDING','撤单中'],['SUSPEND','中止保单'],
 ]),'保单');
 const result=parseWorkbook(XLSX.write(book,{type:'array',bookType:'xlsx'}),'filter.xlsx');
 assert.deepEqual(result.map(p=>p.policyNumber),['A','PENDING','SUSPEND']);
});
test('Mingya workbook status codes use the verified cancellation mapping',()=>{
 const book=XLSX.utils.book_new();XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([
  ['保单号','保单状态代码'],['A',16],['END',17],['CANCEL',22],['PENDING',21],
 ]),'保单');
 assert.deepEqual(parseWorkbook(XLSX.write(book,{type:'array',bookType:'xlsx'}),'codes.xlsx').map(p=>p.policyNumber),['A','PENDING']);
});
test('expired payment term with no billing history cannot invent an overdue first installment',()=>{const old={...p,effectiveDate:'2009-05-19',paymentEndDate:'2023-05-19',paymentYears:'15年',paymentFrequency:'期交-年',payments:[]};assert.equal(nextPayment(old,'2026-11-23'),undefined);assert.equal(dueItems([old],'2026-11-23').length,0);assert.equal(nextPayment({...old,paymentEndDate:''},'2026-11-23'),undefined);});
test('term end does not erase a real unpaid historical installment',()=>{const old={...p,effectiveDate:'2009-05-19',paymentEndDate:'2023-05-19',paymentYears:'15年',paymentFrequency:'期交-年',payments:[{date:'2022-05-19',amount:'4491',status:'未缴费'}]};assert.equal(nextPayment(old,'2026-11-23')?.date,'2022-05-19');assert.equal(nextPayment({...old,payments:[{...old.payments[0],date:'2023-05-19'}]},'2026-11-23'),undefined);});
test('missing billing history is not proof of an unpaid first premium in an ongoing term',()=>{const current={...p,effectiveDate:'2024-01-01',paymentFrequency:'期交-年',paymentYears:'20年',payments:[]};assert.equal(nextPayment(current,'2026-11-23'),undefined);});

test('imported English frequency and FWD next due date still produce the next payment', () => {
  const policy: any = {...p, effectiveDate: '2026-07-06', paymentFrequency: 'Annually', paymentYears: '20年', nextPayDate: '2027-07-06', payments: []};
  assert.equal(normalizedFrequency('Annually'), '期交-年');
  assert.equal(normalizedFrequency('Quarterly'), '期交-季');
  assert.equal(nextPayment(policy, '2026-09-01')?.date, '2027-07-06');
  const legacy: any = {...p, effectiveDate: '2026-07-06', paymentFrequency: 'Annually', paymentYears: '20年', payments: [], fwd: {nextPayDate: '2027-07-06'}};
  assert.equal(nextPayment(legacy, '2026-09-01')?.date, '2027-07-06');
});

test('a new FWD policy merged into an existing contact survives the save projection', () => {
  const fwd: any = {id: 'fwd-87040455', policyNumber: '87040455', company: 'FWD', productName: '危疾應援保 - 20年繳款', premium: '1637', effectiveDate: '2026-07-06', status: '正式保单', applicant: '高搏', insured: '李佳澍', paymentYears: '20年', paymentFrequency: '期交-年'};
  const contact: any = {id: 'c-high', wxid: '', nickname: '高搏', remarkName: '高搏', remarkInfo: '', tags: [], addedAt: 1, dealProducts: [], intentProducts: [], followUpStatus: 'idle', progressHistory: [], policies: [{...fwd, id: 'old-1', policyNumber: '87000000'}]};
  const planContacts = [{...contact, policies: [...contact.policies, fwd]}];
  const renewalPolicies = mergePolicies([], migrate(planContacts));
  assert.equal(renewalPolicies.length, 2);
  const projected = projectContacts(planContacts, renewalPolicies);
  assert.equal(projected[0].policies.length, 2);
  assert.ok(projected[0].policies.some(p => p.policyNumber === '87040455'));
});

test('FWD policies without payment history get the first premium recorded as paid', () => {
  const policy: any = {...p, effectiveDate: '2026-02-16', premium: '1536', payments: [], fwd: {key: 'fwd-1'}};
  const [seeded] = seedFirstFwdPayment([policy]);
  assert.equal(seeded.payments.length, 1);
  assert.deepEqual(seeded.payments[0], {date: '2026-02-16', amount: '1536', status: '已缴费', source: 'FWD 首期'});
});

test('a corrected FWD effective date moves the auto-seeded first installment', () => {
  const policy: any = {...p, effectiveDate: '2025-12-24', premium: '1536', payments: [{date: '2026-03-27', amount: '1536', status: '已缴费', source: 'FWD 首期'}, {date: '2026-12-24', amount: '1536', status: '未缴费'}], fwd: {key: 'fwd-1'}};
  const [seeded] = seedFirstFwdPayment([policy]);
  assert.equal(seeded.payments[0].date, '2025-12-24');
  assert.equal(seeded.payments[0].source, 'FWD 首期');
  assert.equal(seeded.payments[1].date, '2026-12-24');
});

test('stored FWD policies are corrected from raw issue/paid dates on load', () => {
  const old: any = {
    ...p,
    id: 'fwd-old',
    company: 'FWD',
    policyNumber: '86482449',
    effectiveDate: '2026-03-27',
    nextPayDate: '2027-12-24',
    paymentEndDate: '2046-03-27',
    paymentYears: '20年',
    premium: '1536',
    payments: [{date: '2026-03-27', amount: '1536', status: '已缴费', source: 'FWD 首期'}],
    fwd: {
      key: '41948639:86482449',
      effectiveDate: '2026-03-27', nextPayDate: '2027-12-24', expiryDate: '2092-12-24',
      rawCoverage: {issue_date: '2025-12-24', coverage_issue_date: '2025-12-24', inforce_date: '2026-03-27', paid_to_date: '2026-12-24', mat_or_exp_date: '2092-12-24'},
      rawDetail: {info: {issue_date: '2025-12-24', inforce_date: '2026-03-27', paid_to_date: '2026-12-24'}},
    },
  };
  const [fixed] = mergePolicies([old], []);
  assert.equal(fixed.effectiveDate, '2025-12-24');
  assert.equal(fixed.nextPayDate, '2026-12-24');
  assert.equal(fixed.paymentEndDate, '2045-12-24');
  assert.equal(fixed.payments[0].date, '2025-12-24');
  assert.equal(fixed.fwd?.effectiveDate, '2025-12-24');
  assert.equal(correctStoredFwdPolicy(fixed).effectiveDate, '2025-12-24');
});

test('duplicate auto-seeded first installments collapse to one on the effective date', () => {
  const dup: any = {
    ...p, company: 'FWD', policyNumber: '86482513', effectiveDate: '2026-02-16', paymentYears: '20年', premium: '1536',
    payments: [
      {date: '2025-12-08', amount: '1536', status: '已缴费', source: 'FWD 首期'},
      {date: '2026-02-16', amount: '1536', status: '已缴费', source: 'FWD 首期'},
    ],
    fwd: {key: 'k', effectiveDate: '2026-02-16', nextPayDate: '2027-12-08', expiryDate: '2122-12-08', rawCoverage: {issue_date: '2025-12-08', inforce_date: '2026-02-16', paid_to_date: '2026-12-08'}, rawDetail: null},
  };
  const [fixed] = mergePolicies([dup], []);
  assert.equal(fixed.payments.length, 1);
  assert.equal(fixed.payments[0].date, '2025-12-08');
  assert.equal(fixed.effectiveDate, '2025-12-08');
});
