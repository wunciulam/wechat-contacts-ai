async page => {
  const s=page._follow,c=s.contacts[0];
  // Earlier UI cases install fixture-only device keys; this race specifically
  // concerns an account with no device key and an unavailable automatic health
  // check. Reset only the isolated test browser's synthetic provider settings.
  await page.evaluate(()=>{localStorage.removeItem('insurance.ai-settings.v1');localStorage.removeItem('insurance.ai-provider.v1');});
  c.followupAnalysis={stage:'方案确认',blocker:'之前的判断',nextAction:'之前的建议',script:'',explanation:'旧判断',evidence:[],todos:[],revision:'old-fixture',generatedAt:'2026-11-18T00:00:00Z'};
  let hold=false,releaseRead,posts=0,checks=0;
  await page.route(/\/rest\/v1\/app_data/,async r=>{
    const u=new URL(r.request().url());
    if(hold && !releaseRead && r.request().method()==='GET' && u.searchParams.get('data_type')==='eq.renewal_v1' && (u.searchParams.get('select')||'').includes('policies:')) {
      await new Promise(resolve=>releaseRead=resolve);
      hold=false;
    }
    return r.fallback();
  });
  await page.route('**/api/followup-ai',async r=>{
    if(r.request().method()==='GET') {checks++; await new Promise(ok=>setTimeout(ok,200));return r.fulfill({json:{configured:false}});}
    posts++;
    const b=r.request().postDataJSON();const rec=b.contact.progressHistory.find(x=>x.kind!=='task');
    return r.fulfill({json:{analysisVersion:2,stage:'待确认',blocker:rec.content,nextAction:'核对事项',explanation:rec.content,evidence:[{recordId:rec.id,quote:rec.content}],todos:[],script:'',doNotContact:false}});
  });
  await page.goto('__BASE_URL__/?view=contacts');
  await page.getByRole('heading',{name:c.remarkName,exact:true}).click();
  const panel=page.getByRole('dialog',{name:c.remarkName+'的客户详情',exact:true});
  await panel.getByRole('tab',{name:'跟进',exact:true}).click();
  const card=panel.locator('.followup-ai-card'), button=card.getByRole('button',{name:'更新分析',exact:true});
  await card.getByText('历史判断',{exact:true}).waitFor();
  await page.waitForTimeout(500);
  hold=true;
  await panel.getByRole('button',{name:'写跟进',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'写跟进',exact:true});
  const note='合成记录：新的资料已核对。';
  await dialog.locator('textarea').fill(note);await dialog.getByRole('button',{name:'保存结果'}).click();await dialog.waitFor({state:'hidden'});
  for(let n=0;n<40&&!releaseRead;n++)await page.waitForTimeout(100);
  if(!releaseRead)throw Error('test failed to hold policy evidence request');
  await page.waitForTimeout(1500); // automatic request starts and waits on same policy read
  if(!await button.isEnabled())throw Error('manual control disabled while pending context read');
  const startingChecks=checks, startingPosts=posts;
  await button.click();
  releaseRead();
  try {await card.getByText('当前判断',{exact:true}).waitFor({timeout:5000});}
  catch {throw Error('explicit retry joined failed automatic health gate; no current judgement; checks='+checks+' model posts='+posts+' body='+await card.innerText());}
  await page.waitForTimeout(300);
  if(checks-startingChecks!==1||posts-startingPosts!==1||s.contacts[0].followupAnalysis.blocker!==note)throw Error('manual promotion duplicated or lost the model request: health delta='+String(checks-startingChecks)+' model delta='+String(posts-startingPosts)+' current='+s.contacts[0].followupAnalysis.blocker);
  return {passed:true,healthCheck:checks-startingChecks,modelPosts:posts-startingPosts};
}
