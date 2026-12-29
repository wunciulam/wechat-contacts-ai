async page=>{
  // Only synthetic fixture data and mocked model responses. No third-party network.
  const s=page._follow,c=s.contacts[0], savedBefore='old-analysis';
  c.followupAnalysis={stage:'方案确认',blocker:'之前的判断',nextAction:'之前的建议',script:'',explanation:'旧判断',evidence:[],todos:[],revision:savedBefore,generatedAt:'2026-11-18T00:00:00Z'};
  let failRead=true,failModel=false,hold=false,release,posts=[],writes=[];
  await page.route(/\/rest\/v1\/app_data/,async r=>{
    const u=new URL(r.request().url());
    if(failRead && u.searchParams.get('data_type')==='eq.renewal_v1' && r.request().method()==='GET')
      return r.fulfill({status:403,json:{code:'42501',message:'fixture denied'}});
    return r.fallback();
  });
  await page.route('**/rpc/save_followup_bundle_v1',async r=>{
    const b=r.request().postDataJSON();if(b.p_bundle.analysis)writes.push(b.p_bundle.analysis.revision);
    return r.fallback();
  });
  await page.route('**/api/followup-ai',async r=>{
    if(r.request().method()==='GET')return r.fulfill({json:{configured:true}});
    const b=r.request().postDataJSON();posts.push(b);
    if(failModel)return r.fulfill({status:503,json:{message:'分析服务暂不可用，请稍后重试。'}});
    if(hold){hold=false;await new Promise(ok=>release=ok);}
    const rec=b.contact.progressHistory.find(x=>x.kind!=='task');
    return r.fulfill({json:{analysisVersion:2,stage:'待确认',blocker:rec.content,nextAction:'核对事项',explanation:rec.content,evidence:[{recordId:rec.id,quote:rec.content}],todos:[],script:'',doNotContact:false}});
  });
  const wait=async(pred,msg)=>{for(let n=0;n<100;n++){if(pred())return;await page.waitForTimeout(100);}throw Error(msg);};
  await page.goto('__BASE_URL__/?view=contacts');
  await page.getByRole('heading',{name:c.remarkName,exact:true}).click();
  const panel=page.getByRole('dialog',{name:c.remarkName+'的客户详情',exact:true});
  await panel.getByRole('tab',{name:'跟进',exact:true}).click();
  const card=panel.locator('.followup-ai-card'), button=card.getByRole('button',{name:'更新分析',exact:true});
  await card.getByText('历史判断',{exact:true}).waitFor();
  if(!await button.isEnabled())throw Error('reproduced: stale analysis cannot be retried after policy read fails');
  await button.click();
  await panel.getByRole('alert').filter({hasText:'无权读取保单'}).waitFor();
  if(posts.length || writes.length)throw Error('context unavailable but confidential model data sent or saved');
  failRead=false; failModel=true;
  delete s.renewal.settings; delete s.renewal.imports; // pre-existing policies need neither for analysis
  await button.click();
  await panel.getByRole('alert').filter({hasText:'分析服务暂不可用'}).waitFor();
  if(s.contacts[0].followupAnalysis.revision!==savedBefore || !await button.isEnabled())throw Error('failed response lost history or disabled retry');
  failModel=false;
  await button.click();
  await card.getByText('当前判断',{exact:true}).waitFor();
  const firstRev=s.contacts[0].followupAnalysis.revision;
  await page.waitForTimeout(1800);
  const oldPostCount=posts.length;
  const note='合成记录：新的保单已经承保。',edited='合成记录：确认承保并约定保单回访。';
  hold=true;
  await panel.getByRole('button',{name:'写跟进',exact:true}).click();
  const add=page.getByRole('dialog',{name:'写跟进',exact:true});
  await add.locator('textarea').fill(note);
  await add.getByRole('button',{name:'保存结果'}).click();await add.waitFor({state:'hidden'});
  await wait(()=>!!release,'new follow-up did not automatically submit');
  const staleRev=posts.at(-1).revision;
  if(staleRev===firstRev || posts.length!==oldPostCount+1)throw Error('new note not distinct or duplicated');
  const row=panel.locator('[id^="history-"]').filter({hasText:note}).first();
  await row.hover();await row.getByRole('button',{name:/编辑跟进记录/}).click();
  const edit=page.getByRole('dialog',{name:'编辑跟进记录',exact:true});await edit.locator('textarea').first().fill(edited);
  await edit.getByRole('button',{name:'保存修改'}).click();await edit.waitFor({state:'hidden'});
  await wait(()=>posts.some(b=>b.contact.progressHistory.some(p=>p.content===edited)),'edit did not trigger newer analysis while old reply outstanding');
  const finalRev=posts.at(-1).revision;await wait(()=>s.contacts[0].followupAnalysis.revision===finalRev,'latest evidence not saved');
  release();await page.waitForTimeout(2100);
  if(writes.includes(staleRev) || s.contacts[0].followupAnalysis.revision!==finalRev || posts.length!==oldPostCount+2 || writes.filter(r=>r===finalRev).length!==1)throw Error('late response overwrote latest or duplicated model/save');
  for(const [width,height] of [[1304,880],[390,844]]){
    await page.setViewportSize({width,height});await card.scrollIntoViewIfNeeded();
    await card.getByText('当前判断',{exact:true}).waitFor();
    if(await panel.evaluate(e=>e.scrollWidth>e.clientWidth+1))throw Error('horizontal overflow');
    await page.screenshot({path:'output/ui-regression/analysis-refresh-'+width+'.png'});
  }
  // Once a save was confirmed, closing the detail view must not cancel the
  // automatic refresh. No real model and no writes to another customer's data.
  await page.setViewportSize({width:1304,height:880});
  await panel.getByRole('button',{name:'写跟进',exact:true}).click();
  const afterClose='合成记录：已寄出保单文件。';
  await add.locator('textarea').fill(afterClose); await add.getByRole('button',{name:'保存结果'}).click();await add.waitFor({state:'hidden'});
  await page.keyboard.press('Escape');await panel.waitFor({state:'hidden'});
  await wait(()=>s.contacts[0].followupAnalysis.blocker===afterClose,'closing the detail view dropped a confirmed edit');
  if(posts.some(b=>b.contact.id!==c.id) || s.contacts.slice(1).some(x=>x.followupAnalysis))throw Error('updated another customer');
  return {passed:true,closedDetail:true,unrelatedCustomersUntouched:true,legacyPolicySnapshot:true,retryAfterReadFailure:true,noModelOnDeniedRead:true,providerRetry:true,newRecord:true,edit:true,noDuplicate:true,lateReplyDiscarded:true,desktop:true,mobile:true};
};
