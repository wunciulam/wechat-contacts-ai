const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');const ts=require('typescript');const crypto=require('node:crypto').webcrypto;
const moduleCache={};function localRequire(name){name=name.replace(/\.ts$/,'');if(moduleCache[name])return moduleCache[name];if(!['./policyIdentity','./policyImportRules','./fwdImport'].includes(name))throw Error(name);const exp={};moduleCache[name]=exp;vm.runInNewContext(ts.transpileModule(fs.readFileSync('services/'+name.slice(2)+'.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:exp,require:localRequire,structuredClone});return exp;}
const exportsObject={};vm.runInNewContext(ts.transpileModule(fs.readFileSync('services/fwdImport.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:exportsObject,crypto,structuredClone,console,require:localRequire});
const {planFwdImport,resolveImportIssues,ensureImportedPolicies,parseFwdPayload,canonicalContactData,currencyCode,paymentTermLabel,paymentFrequencyLabel}=exportsObject;
const fixture=JSON.parse(fs.readFileSync(__dirname+'/fixtures/fwd_fixture.json','utf8'));
const rec=fixture.records[0];
const record=()=>JSON.parse(JSON.stringify({key:rec.key,customer:rec.customer,coverage:rec.coverage,detail:rec.detail}));
const payload=(records)=>({version:1,status:{complete:true,count:records.length,total:records.length,finishedAt:'2026-12-07'},records});
const contact=(extra={})=>({id:'c1',wxid:'wechat',nickname:'客户甲',remarkName:'客户甲',remarkInfo:'手动备注',tags:['重点'],addedAt:1,dealProducts:[],intentProducts:['养老'],progressHistory:[{id:'h',date:'2026-01-01',content:'保留跟进'}],policies:[],...extra});

test('adds a FWD in-force policy as a new contact and stays idempotent',()=>{
  const p=payload([record()]);
  const first=planFwdImport([],p);
  assert.equal(first.addedPolicies,1);assert.equal(first.addedContacts,1);
  const policy=first.contacts[0].policies[0];
  assert.equal(policy.company,'FWD');assert.equal(policy.policyNumber,rec.coverage.policy_id);assert.equal(policy.status,'正式保单');
  const again=planFwdImport(first.contacts,p);
  assert.equal(again.addedPolicies,0);assert.equal(again.unchangedPolicies,1);
});
test('repeated import never duplicates or wipes manual info',()=>{
  const p=payload([record()]);
  const withIssue=planFwdImport([contact({nickname:'程伟康',remarkName:'程伟康'})],p);
  assert.equal(withIssue.issues.length,1);
  const first=planFwdImport([contact({nickname:'程伟康',remarkName:'程伟康'})],p,{[withIssue.issues[0].key]:'c1'});
  assert.equal(first.addedPolicies,1);assert.equal(first.addedContacts,0);
  assert.equal(first.contacts[0].wxid,'wechat');assert.equal(first.contacts[0].progressHistory[0].content,'保留跟进');
});
test('same applicant name alone needs confirmation',()=>{
  const p=payload([record()]);
  const plan=planFwdImport([contact({nickname:'程伟康',remarkName:'程伟康'})],p);
  assert.equal(plan.issues.length,1);assert.equal(plan.addedPolicies,0);
});
test('traditional Chinese applicant is recognized as the same person, not a new duplicate',()=>{
  const p=payload([record()]);
  const plan=planFwdImport([contact({nickname:'程偉康',remarkName:'程偉康'})],p);
  assert.equal(plan.issues.length,1);
  assert.equal(plan.addedContacts,0); // never silently creates a second 程伟康
  const accepted=planFwdImport([contact({nickname:'程偉康',remarkName:'程偉康'})],p,{[plan.issues[0].key]:'c1'});
  assert.equal(accepted.addedContacts,0);assert.equal(accepted.addedPolicies,1);
});
test('input duplicates collapse and malformed payload is rejected',()=>{
  const p=payload([record(),record()]);
  const plan=planFwdImport([],p);
  assert.equal(plan.duplicateRows,1);assert.equal(plan.addedPolicies,1);
  assert.throws(()=>parseFwdPayload({records:[]}));
});
test('canonical order does not change data comparison',()=>{
  assert.equal(canonicalContactData([{id:'1',tags:['a']}]),canonicalContactData([{tags:['a'],id:'1'}]));
});

test('same-name applicant offers merge candidate and new-owner options',()=>{
  const p=payload([record()]);
  const plan=planFwdImport([contact({nickname:'程伟康',remarkName:'程伟康'})],p);
  assert.equal(plan.issues.length,1);
  const issue=plan.issues[0];
  assert.equal(issue.candidates.length,1);
  assert.equal(issue.allowNew,true);
  const merged=planFwdImport([contact({nickname:'程伟康',remarkName:'程伟康'})],p,{[issue.key]:issue.candidates[0].id});
  assert.equal(merged.addedPolicies,1);assert.equal(merged.addedContacts,0);
  const created=planFwdImport([contact({nickname:'程伟康',remarkName:'程伟康'})],p,{[issue.key]:'new'});
  assert.equal(created.addedPolicies,1);assert.equal(created.addedContacts,1);
});
test('detail.info fills premium, payment frequency and expiry date',()=>{
  const rich=record();
  delete rich.coverage.coverage_premium; delete rich.coverage.modal_premium; delete rich.coverage.total_modal_premium_with_levy; delete rich.coverage.payment_mode;
  rich.detail={info:{currency:'USD',payment_mode:'Quarterly',premium:1234,mat_or_exp_date:'2050-05-06',coverage_period:'至 80 岁'}};
  const p=payload([rich]);
  const plan=planFwdImport([],p);
  const policy=plan.contacts[0].policies[0];
  assert.equal(policy.premium,'1234');
  assert.equal(policy.paymentFrequency,'期交-季');
  assert.equal(policy.expiryDate,'2050-05-06');
});


test('normalises payment term and frequency so English and Chinese share one field',()=>{
  const rich=record();
  rich.coverage.coverage_currency='US$';
  rich.coverage.payment_mode='Annually';
  rich.coverage.payment_term='5 Pay';
  rich.coverage.coverage_name={name:{zh_HK:'盈聚‧天下壽險計劃 – 5年供',en_US:'MaxFocus Legacy Insurance Plan - 5 Pay'},category:{name:{zh_HK:'終身壽險'}}};
  const policy=planFwdImport([],payload([rich])).contacts[0].policies[0];
  assert.equal(policy.fwd.currency,'USD');
  assert.equal(policy.paymentFrequency,'期交-年');
  assert.equal(policy.paymentYears,'5年');
  assert.equal(policy.insuranceLevy,'9');
});
test('reads levy and payment term from nested detail sections and detail currency',()=>{
  const rich=record();
  delete rich.coverage.coverage_currency;
  delete rich.coverage.total_modal_premium_with_levy;
  delete rich.coverage.payment_mode;
  delete rich.coverage.coverage_premium;
  rich.coverage.coverage_name={name:{zh_HK:'測試計劃'}};
  rich.detail={info:{currency:'HKD'}, premiumInfo:{insurance_levy:'12.5', modal_premium:'1000'}, policyInfo:{payment_term:'10 years'}};
  const policy=planFwdImport([],payload([rich])).contacts[0].policies[0];
  assert.equal(policy.fwd.currency,'HKD');
  assert.equal(policy.insuranceLevy,'12.5');
  assert.equal(policy.paymentYears,'10年');
  assert.equal(policy.paymentFrequency,'');
  assert.equal(policy.premium,'1000');
});
test('payment and currency helpers treat English and Chinese variants as equivalent',()=>{
  assert.equal(paymentTermLabel('5 Pay'),'5年');
  assert.equal(paymentTermLabel('5年供'),'5年');
  assert.equal(paymentTermLabel('10 years'),'10年');
  assert.equal(paymentTermLabel('五年供'),'5年');
  assert.equal(paymentFrequencyLabel('Semi-Annually'),'期交-半年');
  assert.equal(paymentFrequencyLabel('年繳'),'期交-年');
  assert.equal(paymentFrequencyLabel('趸交'),'趸交');
  assert.equal(currencyCode('US$'),'USD');
  assert.equal(currencyCode('港幣'),'HKD');
});
test('repeated import keeps extracted levy and payment term',()=>{
  const p=payload([record()]);
  const first=planFwdImport([],p);
  const policy=first.contacts[0].policies[0];
  assert.equal(policy.insuranceLevy,'9');
  assert.equal(policy.paymentYears,'5年');
  const again=planFwdImport(first.contacts,p);
  assert.equal(again.unchangedPolicies,1);
});


test('reads 當前保費徵費 and payment term from labelled detail rows',()=>{
  const rich=record();
  delete rich.coverage.total_modal_premium_with_levy;
  rich.coverage.coverage_name={name:{zh_HK:'測試計劃'}};
  rich.detail={info:{currency:'USD'}, premiumDetails:[
    {label:'當前保費徵費', value:'9.5'},
    {label:{zh_HK:'繳費年期'}, value:'6年供'}
  ]};
  const policy=planFwdImport([],payload([rich])).contacts[0].policies[0];
  assert.equal(policy.insuranceLevy,'9.5');
  assert.equal(policy.paymentYears,'6年');
  assert.equal(policy.fwd.currency,'USD');
});


test('re-import replaces English frequency with the Chinese equivalent and clears the wrong end date',()=>{
  const p=payload([record()]);
  const incoming=planFwdImport([],p).contacts[0].policies[0];
  const existing=contact({nickname:'程伟康',remarkName:'程伟康',policies:[{
    ...incoming,
    paymentFrequency:'Annually',
    paymentEndDate:'2027-11-13',
    fwd:{...incoming.fwd,rawCoverage:{...incoming.fwd.rawCoverage,paid_to_date:'2027-11-13'}}
  }]});
  const plan=planFwdImport([existing],p);
  const merged=plan.contacts[0].policies[0];
  assert.equal(merged.paymentFrequency,'期交-年');
  assert.equal(merged.paymentEndDate,'2030-11-13');
  assert.equal(merged.nextPayDate,'2027-11-13');
});
test('missing coverage period falls back to the expiry date and application number is imported',()=>{
  const rich=record();
  rich.detail={info:{currency:'USD',application_number:'APP-7788'}};
  const policy=planFwdImport([],payload([rich])).contacts[0].policies[0];
  assert.equal(policy.coveragePeriod,'至 2130-11-13');
  assert.equal(policy.applicationNumber,'APP-7788');
});


test('pending rows still carry the incoming policy for preview details',()=>{
  const p=payload([record()]);
  const plan=planFwdImport([contact({nickname:'程伟康',remarkName:'程伟康',phoneNumber:'13900000000'})],p);
  const row=plan.rows.find(x=>x.number==='86313005');
  assert.equal(row.action,'待核对');
  assert.equal(row.policy.policyNumber,'86313005');
  assert.equal(row.policy.premium,'10000');
  assert.equal(row.policy.paymentFrequency,'期交-年');
});


test('bulk skip auto-merges a single same-name candidate before skipping the rest',()=>{
  const p=payload([record()]);
  const contact={id:'c1',wxid:'',nickname:'程伟康',remarkName:'程伟康',remarkInfo:'',tags:[],addedAt:1,dealProducts:[],intentProducts:[],policies:[],followUpStatus:'idle',progressHistory:[]};
  const plan=planFwdImport([contact],p);
  assert.equal(plan.issues.length,1);
  const resolved=resolveImportIssues(plan,{},true);
  assert.equal(resolved[plan.issues[0].key],'c1');
  const merged=planFwdImport([contact],p,resolved);
  assert.equal(merged.addedPolicies,1);
});


test('multiple policies for one same-name applicant all merge into the chosen contact',()=>{
  const base=record();
  const numbers=['86482513','86482449','86482492'];
  const records=numbers.map((number,index)=>{
    const rich=JSON.parse(JSON.stringify(base));
    rich.key=`41714395:${number}`;
    rich.coverage.policy_id=number;
    rich.coverage.coverage_number=index+1;
    const same={customer_internal_id:'41714395',name:{zh_HK:'高搏',en_US:'GAO BO'}};
    rich.customer={...rich.customer,customer_internal_id:'41714395',name:same.name};
    rich.coverage.policy_owner=[same];
    rich.coverage.coverage_insured=same;
    return rich;
  });
  const contact={id:'c-high',wxid:'',nickname:'高搏',remarkName:'高搏',remarkInfo:'',tags:[],addedAt:1,dealProducts:[],intentProducts:[],policies:[
    {id:'old-1',policyNumber:'IH1100633138208143',company:'众民保',productName:'医疗',premium:'2952',effectiveDate:'2023-05-18',status:'正式保单',applicant:'高搏',insured:'高搏'},
    {id:'old-2',policyNumber:'991006930730',company:'中荷',productName:'护理',premium:'2400',effectiveDate:'2023-05-18',status:'正式保单',applicant:'高搏',insured:'高搏'},
    {id:'old-3',policyNumber:'610E0116537',company:'中英',productName:'两全',premium:'12000',effectiveDate:'2023-05-18',status:'正式保单',applicant:'高搏',insured:'高搏'},
    {id:'old-4',policyNumber:'old-4',company:'其他',productName:'其他',premium:'1',effectiveDate:'2023-05-18',status:'正式保单',applicant:'高搏',insured:'高搏'}
  ],followUpStatus:'idle',progressHistory:[]};
  const p=payload(records);
  const first=planFwdImport([contact],p);
  assert.equal(first.issues.length,1);
  const resolved=resolveImportIssues(first,{},true);
  const plan=planFwdImport([contact],p,resolved);
  assert.equal(plan.addedPolicies,3);
  assert.equal(plan.contacts.find(c=>c.id==='c-high').policies.length,7);
});


test('imported policies are re-attached when projection drops them',()=>{
  const planned={id:'c1',nickname:'高搏',remarkName:'高搏',policies:[{id:'fwd-x',policyNumber:'86482513',company:'FWD',productName:'x',premium:'1',effectiveDate:'2026-07-06',status:'正式保单',applicant:'高搏',insured:'高搏',fwd:{key:'fwd-86482513'}}]};
  const dropped={id:'c1',nickname:'高搏',remarkName:'高搏',policies:[]};
  const attached=ensureImportedPolicies([dropped],[planned],new Set(['fwd-86482513']),planned.policies);
  assert.equal(attached,1);
  assert.equal(dropped.policies.length,1);
});


test('bulk merge resolves a sole same-name candidate even when the ID card differs',()=>{
  const p=payload([record()]);
  const existing=contact({nickname:'程伟康',remarkName:'程伟康',idCard:'REAL-ID-123',phoneNumber:'13900000000'});
  const first=planFwdImport([existing],p);
  assert.equal(first.issues.length,1);
  const resolved=resolveImportIssues(first,{},false);
  assert.equal(resolved[first.issues[0].key],'c1');
  const plan=planFwdImport([existing],p,resolved);
  assert.equal(plan.issues.length,0);
  assert.equal(plan.addedPolicies,1);
});

test('an explicit ownership choice wins over a differing ID card',()=>{
  const p=payload([record()]);
  const existing=contact({nickname:'程伟康',remarkName:'程伟康',idCard:'REAL-ID-123',phoneNumber:'13900000000'});
  const first=planFwdImport([existing],p);
  assert.equal(first.issues.length,1);
  const selected=planFwdImport([existing],p,{[first.issues[0].key]:'c1'});
  assert.equal(selected.issues.length,0);
  assert.equal(selected.addedPolicies,1);
  assert.equal(selected.contacts.find(c=>c.id==='c1').policies.length,1);
});


test('payment end date is derived from the effective date and payment term',()=>{
  const policy=planFwdImport([],payload([record()])).contacts[0].policies[0];
  assert.equal(policy.paymentYears,'5年');
  assert.equal(policy.paymentEndDate,'2030-11-13');
});


test('FWD issue_date is the coverage effective date and inforce_date is the signing date',()=>{
  const rich=record();
  rich.detail=null;
  rich.coverage.issue_date='2025-12-24';
  rich.coverage.coverage_issue_date='2025-12-24';
  rich.coverage.inforce_date='2026-03-27';
  rich.coverage.paid_to_date='2026-12-24';
  rich.coverage.next_policy_anniversary_date='2027-12-24';
  rich.coverage.coverage_name={name:{zh_HK:'危疾應援保 - 20年繳款'}};
  const policy=planFwdImport([],payload([rich])).contacts[0].policies[0];
  assert.equal(policy.effectiveDate,'2025-12-24');
  assert.equal(policy.nextPayDate,'2026-12-24');
  assert.equal(policy.paymentEndDate,'2045-12-24');
});
test('detail issue_date and paid_to_date override the list payload',()=>{
  const rich=record();
  rich.coverage.issue_date='2026-03-27';
  rich.coverage.inforce_date='2026-03-27';
  rich.coverage.paid_to_date='';
  rich.detail={info:{currency:'USD',issue_date:'2025-12-24',inforce_date:'2026-03-27',paid_to_date:'2026-12-24'}};
  const policy=planFwdImport([],payload([rich])).contacts[0].policies[0];
  assert.equal(policy.effectiveDate,'2025-12-24');
  assert.equal(policy.nextPayDate,'2026-12-24');
});
test('re-import corrects dates previously mapped from inforce_date',()=>{
  const rich=record();
  rich.detail=null;
  rich.coverage.issue_date='2025-12-24';
  rich.coverage.coverage_issue_date='2025-12-24';
  rich.coverage.inforce_date='2026-03-27';
  rich.coverage.paid_to_date='2026-12-24';
  rich.coverage.coverage_name={name:{zh_HK:'危疾應援保 - 20年繳款'}};
  const p=payload([rich]);
  const incoming=planFwdImport([],p).contacts[0].policies[0];
  const existing=contact({nickname:'程伟康',remarkName:'程伟康',policies:[{...incoming,effectiveDate:'2026-03-27',nextPayDate:'2027-12-24',paymentEndDate:'2046-03-27'}]});
  const plan=planFwdImport([existing],p);
  const merged=plan.contacts[0].policies[0];
  assert.equal(merged.effectiveDate,'2025-12-24');
  assert.equal(merged.nextPayDate,'2026-12-24');
  assert.equal(merged.paymentEndDate,'2045-12-24');
});
