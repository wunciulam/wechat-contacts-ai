async (page) => {
 const state=page._follow;
 state.contacts[0].progressHistory=[
  {id:'rec-1',date:'2026-11-25',kind:'communication',channel:'wechat',content:'客户发来家庭保障表，说周五要答复。',completed:true},
  {id:'rec-2',date:'2026-11-24',kind:'communication',channel:'phone',content:'电话核对预算，客户希望先看医疗险对比。',completed:true}
 ];
 const requests=[];
 await page.route('**/api/followup-ai',async route=>{
  if(route.request().method()==='GET')return route.fulfill({json:{configured:false}});
  const data=route.request().postDataJSON();
  requests.push(data);
  if(data.mode==='daily')return route.fulfill({json:{summaries:{}}});
  return route.fulfill({json:{
   analysisVersion:2,stage:'需求确认',blocker:'家庭保障表待答复',explanation:'客户已发来保障表并要求答复。',
   nextAction:'回复家庭保障表',
   script:'客户最看重保本，其次才是收益。先用现有保障表确认缺口，再约周五当面解释方案，避免一次发太多内容。'.repeat(8),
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
 // 当前判断与建议行动必须同时保留
 const action=panel.locator('.followup-ai-action');
 if(!(await action.innerText()).includes('建议行动'))throw Error('suggestion label missing');
 if(!(await action.innerText()).includes('回复家庭保障表'))throw Error('suggestion next action missing');
 if(!(await panel.locator('.followup-ai-judgment').innerText()).includes('当前判断'))throw Error('judgement label missing');
 const script=panel.locator('.followup-script .expandable-text');
 await script.waitFor();
 if(await script.evaluate(el=>getComputedStyle(el).webkitLineClamp)!=='5')throw Error('long script is not clamped to 5 lines');
 const scriptToggle=panel.locator('.followup-script .expandable-text-block>.ui-text-button');
 if((await scriptToggle.innerText()).trim()!=='展开全文')throw Error('long script is missing expand control');
 await scriptToggle.click();
 if(await script.getAttribute('data-expanded')!=='true')throw Error('long script did not expand');
 await scriptToggle.click();
 if(await script.getAttribute('data-expanded')!=='false')throw Error('long script did not collapse again');
 await page.screenshot({timeout:30000,path:'output/ui-regression/ai-todos-desktop.png'});
 // 忽略第二条待办
 const second=items.nth(1);
 if(!(await second.innerText()).includes('发送医疗险对比表'))throw Error('second todo missing');
 await second.getByRole('button',{name:'忽略',exact:true}).click();
 await page.waitForTimeout(400);
 const stored=await page.evaluate(()=>localStorage.getItem('insurance-buddy:ignored-todos:c1'));
 if(!stored||!stored.includes('发送医疗险对比表'))throw Error('ignore not persisted: '+stored);
 if(await items.count()!==1)throw Error('ignored todo still listed');
 if((await todos.innerText()).includes('发送医疗险对比表'))throw Error('ignored todo text still visible');
 // 忽略后再次生成分析，请求应带上已忽略待办
 requests.length=0;
 await panel.getByRole('button',{name:'更新分析',exact:true}).click();
 await panel.getByRole('button',{name:'更新分析',exact:true}).waitFor({timeout:30000});
 const sent=requests.at(-1);
 if(!sent||!Array.isArray(sent.contact.ignoredTodos)||!sent.contact.ignoredTodos.includes('发送医疗险对比表'))throw Error('ignored todos not sent to AI: '+JSON.stringify(sent&&sent.contact));
 // 创建待办流程仍可用
 await panel.locator('.followup-ai-todos li').first().getByRole('button',{name:'创建待办',exact:true}).click();
 const schedule=page.getByRole('dialog',{name:'安排跟进',exact:true});
 await schedule.waitFor();
 const actionValue=await schedule.getByLabel('跟进动作',{exact:true}).inputValue();
 if(actionValue!=='回复家庭保障表')throw Error('schedule dialog wrong text, got: '+actionValue);
 await schedule.getByRole('button',{name:'保存待办'}).click();
 await schedule.waitFor({state:'hidden'});
 if(!state.contacts[0].progressHistory.some(r=>r.kind==='task'&&r.content==='回复家庭保障表'))throw Error('todo not created');
 const editTodo=panel.getByRole('button',{name:'编辑待办：回复家庭保障表',exact:true});
 await editTodo.waitFor();
 await editTodo.click();
 const edit=page.getByRole('dialog',{name:'编辑待办',exact:true});
 await edit.waitFor();
 const editText=edit.getByLabel('跟进动作',{exact:true});
 if((await editText.inputValue())!=='回复家庭保障表')throw Error('edit dialog did not load todo text');
 await editText.fill('回复家庭保障表并约周五确认');
 await edit.getByRole('button',{name:'保存修改',exact:true}).click();
 await edit.waitFor({state:'hidden'});
 if(!state.contacts[0].progressHistory.some(r=>r.kind==='task'&&r.content==='回复家庭保障表并约周五确认'))throw Error('edited todo not saved');
 if(await panel.getByRole('button',{name:'编辑待办：回复家庭保障表',exact:true}).count())throw Error('old todo text still shown');
 await page.setViewportSize({width:390,height:844});
 await panel.locator('.followup-ai-todos').scrollIntoViewIfNeeded();
 await page.screenshot({timeout:30000,path:'output/ui-regression/ai-todos-mobile.png'});
 const box=await panel.locator('.followup-ai-todos').boundingBox();
 if(box.x<0||box.x+box.width>390)throw Error('todo list overflow on mobile');
 await panel.locator('.followup-customer-tasks').scrollIntoViewIfNeeded();
 const mobileEdit=panel.getByRole('button',{name:'编辑待办：回复家庭保障表并约周五确认',exact:true});
 const mobileEditBox=await mobileEdit.boundingBox();
 if(!mobileEditBox||mobileEditBox.width<44||mobileEditBox.height<44||mobileEditBox.x<0||mobileEditBox.x+mobileEditBox.width>390)throw Error('mobile todo edit target is not reachable: '+JSON.stringify(mobileEditBox));
 await page.screenshot({timeout:30000,path:'output/ui-regression/ai-todos-tasks-mobile.png'});
 return {passed:true,todoCount:2,ignored:true,suggestionKept:true,created:true,edited:true,scriptCollapsed:true};
};
