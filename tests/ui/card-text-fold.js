async (page) => {
 const s=page._follow;
 const long='核心结论是：客户希望把教育金和养老分开规划，先确认家庭现有保障与预算安排，再比较两档方案。'.repeat(4);
 s.contacts[0].progressHistory=[
  {id:'c-long',date:'2026-12-01',kind:'communication',channel:'wechat',content:long,completed:true}
 ];
 s.contacts[0].categoryIds=['cat-gold'];
 s.categories=[{id:'cat-gold',name:'本月重点跟进',color:'#F59E0B',icon:'Star',order:0,createdAt:1,updatedAt:1}];
 await page.reload();
 await page.keyboard.press('Escape');
 await page.getByRole('button',{name:/跟进工作台/}).click();
 await page.getByRole('tab',{name:'客户分类',exact:true}).click();
 await page.locator('[data-category-id]').first().waitFor({timeout:20000});
 const card=page.locator('[data-contact-id="'+s.contacts[0].id+'"]');
 await card.waitFor({timeout:20000});
 const read=async()=>card.evaluate(el=>{
   const p=el.querySelector('.expandable-text');
   const btn=el.querySelector('.expandable-text-block>.ui-text-button');
   return {scrollH:p?.scrollHeight||0,clientH:p?.clientHeight||0,folded:!!btn,btnText:btn?.textContent?.trim()||'',dataExpanded:p?.getAttribute('data-expanded')};
 });
 const before=await read();
 if(!before.folded)throw Error('card latest record must be folded when it overflows');
 if(before.clientH>=before.scrollH)throw Error('card record not visually clamped');
 if(before.btnText!=='展开全文')throw Error('card missing expand label');
 const cardHeight=await card.evaluate(el=>el.getBoundingClientRect().height);
 if(cardHeight>260)throw Error('folded card still too tall: '+cardHeight);
 await page.screenshot({timeout:30000,path:'output/ui-regression/card-text-fold-desktop.png'});
 await card.getByRole('button',{name:'展开全文',exact:true}).click();
 const after=await read();
 if(after.dataExpanded!=='true')throw Error('card record did not expand');
 if(after.clientH<after.scrollH-1)throw Error('expanded card record still clipped');
 await card.getByRole('button',{name:'收起',exact:true}).click();
 const back=await read();
 if(back.dataExpanded!=='false'||back.clientH>=back.scrollH)throw Error('card record did not collapse back');
 // 同一视图里任务行：长标题与最近记录都要折叠；桌面默认收起未来安排，点击图标按需查看最近记录
 s.contacts[0].progressHistory.push(
  {id:'t-fold',kind:'task',date:'2026-11-20',content:long,completed:false},
  {id:'t-future',kind:'task',date:'2026-11-24',content:'未来安排',completed:false}
 );
 await page.reload();
 await page.keyboard.press('Escape');
 await page.getByRole('button',{name:/跟进工作台/}).click();
 await page.getByRole('tab',{name:'跟进线索',exact:true}).click();
 const taskRow=page.locator('.followup-task-row').first();
 await taskRow.waitFor({timeout:20000});
 const futureToggle=page.getByRole('button',{name:/之后有安排/});
 if(await futureToggle.getAttribute('aria-expanded')!=='false')throw Error('desktop schedule must start collapsed');
 await futureToggle.click();
 await page.getByText('未来安排',{exact:true}).waitFor();
 if(await futureToggle.getAttribute('aria-expanded')!=='true')throw Error('future schedule failed to expand');
 await taskRow.getByRole('button',{name:/^查看最近沟通：/}).click();
 await taskRow.locator('.wb-task-note').waitFor();
 const taskFold=await taskRow.evaluate(el=>[...el.querySelectorAll('.expandable-text-block')].map(block=>{
   const p=block.querySelector('.expandable-text');
   const btn=block.querySelector('.ui-text-button');
   return {folded:!!btn,scrollH:p?.scrollHeight||0,clientH:p?.clientHeight||0,text:p?.textContent||''};
 }));
 if(taskFold.length!==2||taskFold.some(item=>!item.folded))throw Error('task row title and latest record must both fold');
 if(taskFold.some(item=>item.clientH>=item.scrollH))throw Error('task row text not clamped');
 await page.screenshot({timeout:30000,path:'output/ui-regression/card-text-fold-task-desktop.png'});
 await page.getByRole('tab',{name:'客户分类',exact:true}).click();
 await card.waitFor({timeout:20000});
 await page.setViewportSize({width:390,height:844});
 await card.scrollIntoViewIfNeeded();
 const mobile=await read();
 if(!mobile.folded)throw Error('mobile card record must fold');
 await page.screenshot({timeout:30000,path:'output/ui-regression/card-text-fold-mobile.png'});
 const box=await card.boundingBox();
 if(box.x<0||box.x+box.width>390)throw Error('card overflows on mobile');
 await page.getByRole('tab',{name:'跟进线索',exact:true}).click();
 const mobileTaskRow=page.locator('.followup-task-row').first();
 await mobileTaskRow.waitFor({timeout:20000});
 const mobileTaskFold=await mobileTaskRow.evaluate(el=>[...el.querySelectorAll('.expandable-text-block')].map(block=>{
   const p=block.querySelector('.expandable-text');
   const btn=block.querySelector('.ui-text-button');
   return {folded:!!btn,scrollH:p?.scrollHeight||0,clientH:p?.clientHeight||0};
 }));
 if(mobileTaskFold.length!==2||mobileTaskFold.some(item=>!item.folded))throw Error('mobile task row title and latest record must both fold');
 if(mobileTaskFold.some(item=>item.clientH>=item.scrollH))throw Error('mobile task row text not clamped');
 await page.screenshot({timeout:30000,path:'output/ui-regression/card-text-fold-task-mobile.png'});
 return {passed:true,folded:true,expanded:true,collapsedBack:true,cardHeight:Math.round(cardHeight),desktopFutureExpanded:true,mobileTaskFold:true};
};