async page => {
  // All customer records and provider replies in this test are synthetic; never invoke a real model.
  const s=page._follow, c=s.contacts[0];
  const older={id:'old-remittance',date:'2026-11-08',kind:'communication',channel:'wechat',content:'客户反馈汇款遇到问题，需要帮忙查询。',completed:true};
  const latest={id:'new-application',date:'2026-11-12',kind:'communication',channel:'phone',content:'已经完成储蓄险和重疾险投保，下次安排服务时发起转介绍邀约。',completed:true};
  c.progressHistory=[older,latest];
  c.followupAnalysis={stage:'方案确认',blocker:'旧汇款问题仍待处理',nextAction:'重新跟进汇款',script:'陈先生，麻烦处理汇款',explanation:'旧记录分析',evidence:[{recordId:older.id,quote:'汇款遇到问题'}],todos:[{content:'重启旧汇款任务',evidence:[{recordId:older.id,quote:'汇款遇到问题'}]}],revision:'old-revision',generatedAt:'2026-11-13T00:00:00Z'};
  const active={...s.renewal.policies[0],id:'active-linked',productName:'测试储蓄险',status:'正式保单',effectiveDate:'2026-11-12',applicantId:c.id,insuredId:'c2',applicant:c.remarkName,insured:'其他客户',policyNumber:'SECRET_NO_1',paymentBank:'SECRET_BANK',paymentAccount:'SECRET_ACCOUNT',premium:'SECRET_AMOUNT'};
  const pending={...active,id:'pending-linked',productName:'测试重疾险',status:'投保中',effectiveDate:'',applicantId:'c2',insuredId:c.id,applicant:'其他客户',insured:c.remarkName,policyNumber:'SECRET_NO_2'};
  const unrelated={...active,id:'unrelated',productName:'绝不可进入分析的独立寿险',applicantId:'c2',insuredId:'c2',applicant:'其他客户',insured:'其他客户'};
  c.policies=[active]; // The insured-only policy exists only in the authoritative shared renewal snapshot.
  s.contacts[1].policies=[pending,unrelated];
  s.renewal.policies=[active,pending,unrelated];
  const posts=[];
  let configured=false, outdatedEndpoint=true;
  const result=()=>({
    analysisVersion:2,stage:'待确认',blocker:'投保已完成，仍需确认重疾险承保状态',
    explanation:'近期记录确认已投保，不能根据此前汇款问题判断仍未付款。现有保单状态不一致，需分别核对。',nextAction:'核实重疾险承保状态，再安排服务及转介绍',
    script:'您好，待核实承保结果后，我们再安排保障服务及转介绍沟通。',
    evidence:[{recordId:latest.id,quote:'已经完成储蓄险和重疾险投保'}],
    todos:[{content:'核实重疾险承保状态',evidence:[{recordId:latest.id,quote:'已经完成储蓄险和重疾险投保'}]}],doNotContact:false
  });
  await page.route('**/api/followup-ai',async route=>{
    if(route.request().method()==='GET')return route.fulfill({json:{configured}});
    posts.push(route.request().postDataJSON());
    // Keep this test specifically on the UI/persistence contract. Model prediction itself has separate offline tests.
    const response=result();
    if(outdatedEndpoint)delete response.analysisVersion;
    return route.fulfill({json:response});
  });
  await page.goto('__BASE_URL__/?view=contacts');
  await page.getByRole('heading',{name:c.remarkName,exact:true}).click();
  const panel=page.getByRole('dialog',{name:c.remarkName+'的客户详情',exact:true});
  await panel.getByRole('tab',{name:'跟进',exact:true}).click();
  const card=panel.locator('.followup-ai-card');
  await card.getByText('历史判断',{exact:true}).waitFor();
  if(await card.getByRole('button',{name:'创建待办',exact:true}).count()) {
    if(await card.getByRole('button',{name:'创建待办',exact:true}).first().isEnabled())throw Error('stale analysis can create tasks');
  }
  if(await panel.getByRole('button',{name:'安排跟进',exact:true}).isEnabled())throw Error('stale suggested follow-up still enabled');
  const staleCopy=card.getByRole('button',{name:'复制参考话术',exact:true});
  if(await staleCopy.count() && await staleCopy.isEnabled())throw Error('stale script can be copied');
  await page.screenshot({timeout:30000,path:'output/ui-regression/followup-evidence-v2-stale.png'});
  await card.getByRole('button',{name:'更新分析',exact:true}).click();
  await panel.getByRole('alert').filter({hasText:'分析服务正在升级'}).waitFor();
  if(s.contacts[0].followupAnalysis.revision!=='old-revision')throw Error('old endpoint reply incorrectly stamped as current');
  outdatedEndpoint=false;
  posts.length=0;
  await card.getByRole('button',{name:'更新分析',exact:true}).click();
  await card.getByText('当前判断',{exact:true}).waitFor();
  if(posts.length!==1)throw Error('manual refresh submitted '+posts.length+' requests');
  const body=posts[0];
  if(!body.revision.startsWith('v2:') || !body.contact.displayName || body.contact.displayName!==c.remarkName)throw Error('analysis identity/revision missing');
  if(!Array.isArray(body.contact.policyEvidence) || body.contact.policyEvidence.length!==2)throw Error('expected exactly two linked policies, received '+JSON.stringify(body.contact.policyEvidence));
  const policies=body.contact.policyEvidence;
  if(!policies.some(p=>p.productName===active.productName && p.status===active.status && p.relationship==='applicant') ||
     !policies.some(p=>p.productName===pending.productName && p.status===pending.status && p.relationship==='insured'))throw Error('incorrect policy evidence scope or role '+JSON.stringify(policies));
  if(/SECRET_|绝不可进入分析的独立寿险|其他客户/.test(JSON.stringify(body.contact)))throw Error('unnecessary private material or unrelated policy included');
  await card.getByRole('button',{name:'判断依据',exact:true}).click();
  await card.getByText('已经完成储蓄险和重疾险投保',{exact:true}).waitFor();
  await card.getByText('2026-11-12 · 跟进记录',{exact:true}).waitFor();
  await card.getByText('纳入分析的关联保单',{exact:true}).waitFor();
  await card.getByText(/测试储蓄险 · 投保人 · 正式保单/).waitFor();
  await card.getByText(/测试重疾险 · 被保人 · 投保中/).waitFor();
  if(!s.contacts[0].followupAnalysis.revision.startsWith('v2:'))throw Error('new analysis was not persisted with updated context revision');
  await page.screenshot({timeout:30000,path:'output/ui-regression/followup-evidence-v2-desktop.png'});
  await page.setViewportSize({width:390,height:844});
  await card.scrollIntoViewIfNeeded();
  if(await panel.evaluate(e=>e.scrollWidth>e.clientWidth+1))throw Error('mobile panel overflows horizontally');
  await page.screenshot({timeout:30000,path:'output/ui-regression/followup-evidence-v2-mobile.png'});
  const lastEvidence=card.getByText(/测试重疾险 · 被保人 · 投保中/);
  await lastEvidence.scrollIntoViewIfNeeded();
  const finalBox=await lastEvidence.boundingBox();
  const footer=await panel.getByRole('button',{name:'安排跟进',exact:true}).boundingBox();
  if(!finalBox || !footer || finalBox.y+finalBox.height>footer.y+1)throw Error('mobile policy evidence hidden by action bar');
  await page.screenshot({timeout:30000,path:'output/ui-regression/followup-evidence-v2-mobile-evidence.png'});

  // Server data changes for the linked insured-only policy, history does not change.
  const revision=s.contacts[0].followupAnalysis.revision;
  s.renewal.policies=s.renewal.policies.map(p=>p.id===pending.id?{...p,status:'正式保单',effectiveDate:'2026-11-21'}:p);
  s.contacts[1].policies=s.contacts[1].policies.map(p=>p.id===pending.id?{...p,status:'正式保单',effectiveDate:'2026-11-21'}:p);
  await page.goto('__BASE_URL__/?view=contacts');
  await page.getByRole('heading',{name:c.remarkName,exact:true}).click();
  await panel.getByRole('tab',{name:'跟进',exact:true}).click();
  await card.getByText('历史判断',{exact:true}).waitFor();
  await card.getByRole('button',{name:'更新分析',exact:true}).click();
  await card.getByText('当前判断',{exact:true}).waitFor();
  if(posts.length!==2 || posts[1].revision===revision)throw Error('policy-only change did not invalidate old analysis');
  const updated=posts[1].contact.policyEvidence.find(p=>p.productName===pending.productName);
  if(updated?.status!=='正式保单')throw Error('new state not reflected in actual manual refresh request');
  if(s.contacts[0].followupAnalysis.revision!==posts[1].revision)throw Error('updated analysis did not persist the new revision');
  // The workbench also refreshes a changed revision once, even on the same day.
  s.contacts.slice(1).forEach(contact=>{contact.progressHistory=[];});
  // The other contacts still own policies; isolate the auto test by detaching these fixture-only rows.
  s.contacts[1].policies=[];
  s.contacts[2].policies=[];
  const autoPolicy={...active,status:'有效',insuredId:c.id,insured:c.remarkName};
  s.renewal.policies=[autoPolicy];
  s.contacts[0].policies=[autoPolicy];
  const autoBefore=s.contacts[0].followupAnalysis.revision;
  configured=true;
  await page.setViewportSize({width:1304,height:880});
  await page.goto('__BASE_URL__/?view=followups');
  await page.getByRole('button',{name:'更新线索',exact:true}).waitFor();
  for(let i=0;i<60 && s.contacts[0].followupAnalysis.revision===autoBefore;i++)await page.waitForTimeout(250);
  const autoPosts=posts.filter((p,i)=>i>=2&&p.contact.id===c.id);
  if(autoPosts.length!==1 || autoPosts[0].revision===autoBefore)throw Error('automatic changed revision refresh was not performed once');
  await page.waitForTimeout(4500);
  if(posts.filter((p,i)=>i>=2&&p.contact.id===c.id).length!==1)throw Error('automatic refresh submitted duplicate revision after save');
  return {passed:true,manualRefresh:true,identity:true,minimalLinkedPolicyEvidence:true,staleActionsDisabled:true,policyOnlyInvalidated:true,oldEndpointRejected:true,sourceVisible:true,autoChangedRevisionOnce:true,desktop:true,mobile:true};
};
