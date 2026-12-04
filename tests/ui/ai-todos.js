async (page) => {
 const state=page._follow;
 state.contacts[0].progressHistory=[
  {id:'rec-1',date:'2026-11-25',kind:'communication',channel:'wechat',content:'客户发来家庭保障表，说周五要答复。',completed:true},
  {id:'rec-2',date:'2026-11-24',kind:'communication',channel:'phone',content:'电话核对预算，客户希望先看医疗险对比。',completed:true}
 ];
 await page.route('**/api/followup-ai',async route=>{
  if(route.request().method()==='GET')return route.fulfill({json:{configured:false}});
  const data=route.request().postDataJSON();
  if(data.mode==='daily')return route.fulfill({json:{summaries:{}}});
  return route.fulfill({json:{
   stage:'需求确认',blocker:'家庭保障表待答复',explanation:'客户已发来保障表并要求答复。',
   nextAction:'回复家庭保障表',script:'方便发我现有保障表吗？',
   evidence:[{recordId:'rec-1',quote:'周五要答复'}],
   todos:[
    {content:'回复家庭保障表',dueDate:'2026-11-27',evidence:[{recordId:'rec-1',quote:'周五要答复'}]},
    {content:'发送医疗险对比表',dueDate:'',evidence:[{recordId:'rec-2',quote:'先看医疗险对比'}]}
   ],
   opportunity:{type:'follow',trigger:'question',reason:'家庭保障表待答复',evidenceIds:['rec-1']},
   doNotContact:false
  }});
 });
 await page.reload();
 await page.getByRole('heading',{name:'示例客户',exact:true}).click();
 const panel=page.getByRole('dialog',{name:'示例客户的客户详情',exact:true});
 await panel.getByRole('tab',{name:'跟进',exact:true}).click();
 await panel.getByRole('button',{name:'生成分析',exact:true}).click();
 const todos=panel.locator('.followup-ai-todos');
 await todos.waitFor({timeout:30000});
 const items=todos.locator('li');
 const count=await items.count();
 if(count!==2)throw Error('expected 2 AI todos, got '+count);
 const text=await todos.innerText();
 if(!text.includes('回复家庭保障表'))throw Error('todo content missing');
 if(!text.includes('2026-11-27'))throw Error('todo due date missing');
 await page.screenshot({timeout:30000,path:'output/ui-regression/ai-todos-desktop.png'});
 await items.first().getByRole('button',{name:'创建待办',exact:true}).click();
 const schedule=page.getByRole('dialog',{name:'安排跟进',exact:true});
 await schedule.waitFor();
 const actionValue=await schedule.getByLabel('跟进动作',{exact:true}).inputValue();
 if(actionValue!=='回复家庭保障表')throw Error('schedule dialog missing todo text, got: '+actionValue);
 await schedule.getByRole('button',{name:'保存待办'}).click();
 await schedule.waitFor({state:'hidden'});
 if(!state.contacts[0].progressHistory.some(r=>r.kind==='task'&&r.content==='回复家庭保障表'))throw Error('todo not created');
 await panel.getByRole('button',{name:'更新分析',exact:true}).click();
 await panel.locator('.followup-ai-todos li').first().getByRole('button',{name:'查看已安排',exact:true}).waitFor({timeout:30000});
 await page.setViewportSize({width:390,height:844});
 await panel.locator('.followup-ai-todos').scrollIntoViewIfNeeded();
 await page.screenshot({timeout:30000,path:'output/ui-regression/ai-todos-mobile.png'});
 const box=await panel.locator('.followup-ai-todos').boundingBox();
 if(box.x<0||box.x+box.width>390)throw Error('todo list overflow on mobile');
 return {passed:true,todoCount:2,created:true,dueDateShown:true,mobileOverflow:false};
};
