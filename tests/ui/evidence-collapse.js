async (page) => {
 const s=page._follow;
 s.contacts[0].progressHistory=[
  {id:'ev-1',date:'2026-11-25',kind:'communication',channel:'wechat',content:'客户说明家庭保障需求，希望我整理现有保障与缺口。',completed:true}
 ];
 const longQuote='客户希望我先把家庭现有保障整理清楚，再一起讨论缺口和预算安排。'.repeat(12);
 s.contacts[0].followupAnalysis={
  stage:'需求确认',blocker:'现有保障待整理',explanation:'客户要求整理现有保障。',
  nextAction:'整理现有保障',script:'',
  evidence:[{recordId:'ev-1',quote:longQuote}],
  generatedAt:'2026-11-25T08:00:00Z',revision:'fixture',todos:[]
 };
 await page.reload();
 await page.getByRole('heading',{name:'示例客户',exact:true}).click();
 const panel=page.getByRole('dialog',{name:'示例客户的客户详情',exact:true});
 await panel.getByRole('tab',{name:'跟进',exact:true}).click();
 await panel.getByRole('button',{name:'判断依据',exact:true}).click();
 const quote=panel.locator('.followup-ai-evidence blockquote .expandable-text');
 await quote.waitFor({timeout:20000});
 const collapsed=await quote.evaluate(el=>getComputedStyle(el).webkitLineClamp);
 if(collapsed!=='5')throw Error('evidence quote not clamped to 5 lines, got: '+collapsed);
 const toggle=panel.locator('.followup-ai-evidence blockquote .expandable-text-block>.ui-text-button');
 await toggle.waitFor();
 if((await toggle.innerText()).trim()!=='展开全文')throw Error('missing expand button');
 await page.screenshot({timeout:30000,path:'output/ui-regression/evidence-collapsed-desktop.png'});
 await toggle.click();
 const expanded=await quote.evaluate(el=>el.getAttribute('data-expanded'));
 if(expanded!=='true')throw Error('evidence quote did not expand');
 await page.screenshot({timeout:30000,path:'output/ui-regression/evidence-expanded-desktop.png'});
 await page.setViewportSize({width:390,height:844});
 await quote.scrollIntoViewIfNeeded();
 await page.screenshot({timeout:30000,path:'output/ui-regression/evidence-expanded-mobile.png'});
 const box=await panel.locator('.followup-ai-evidence').boundingBox();
 if(box.x<0||box.x+box.width>390)throw Error('evidence overflows on mobile');
 return {passed:true,collapsedLines:5,expanded:true};
};
