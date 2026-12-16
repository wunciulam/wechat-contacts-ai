async (page) => {
  const state = page._follow;
  state.contacts[0].progressHistory = [{
    id: 'rec-1', date: '2026-11-12', kind: 'communication', channel: 'wechat',
    content: '客户发来家庭保障表，说周五要答复。', completed: true,
  }];
  state.delay = 350;
  const writes = [];
  const track = request => {
    if (request.url().endsWith('/rpc/save_followup_bundle_v1')) {
      const rows = request.postDataJSON().p_bundle.writes;
      if (rows.some(w => w.record.kind === 'task')) writes.push(rows);
    }
  };
  page.on('request', track);
  await page.route('**/api/followup-ai', async route => {
    if (route.request().method() === 'GET') return route.fulfill({json:{configured:false}});
    return route.fulfill({json:{
      stage:'需求确认', blocker:'家庭保障表待答复', explanation:'客户已发来保障表并要求答复。',
      nextAction:'回复家庭保障表', script:'周五一起核对保障表。',
      evidence:[{recordId:'rec-1',quote:'周五要答复'}],
      opportunity:{type:'follow',trigger:'question',reason:'家庭保障表待答复',evidenceIds:['rec-1']},
      doNotContact:false,
    }});
  });
  const button = (scope, name) => scope.getByRole('button', {name, exact:true});
  const dialog = name => page.getByRole('dialog', {name, exact:true});
  const tasks = () => state.contacts[0].progressHistory.filter(r => r.kind === 'task');
  await page.goto('__BASE_URL__/?view=followups');
  await button(page,'更新线索').click();
  const lead = page.locator('.followup-lead').filter({hasText:'示例客户'});
  await button(lead, '安排跟进').waitFor();
  await button(lead, '自定义待办').click();
  const custom = dialog('自定义待办');
  if (await custom.getByLabel('跟进动作').inputValue()) throw Error('custom action should start blank');
  await button(custom, '取消').click();
  await button(lead, '安排跟进').click();
  const form = dialog('安排跟进');
  const suggestion = '回复家庭保障表';
  if (await form.getByLabel('跟进动作').inputValue() !== suggestion) throw Error('AI prefill lost');
  await button(form,'再加一条').click();
  const save = button(form, '保存 2 条待办');
  if (await save.isEnabled()) throw Error('blank action was allowed');
  const second = form.getByLabel('待办 2', {exact:true});
  await second.fill(' ' + suggestion);
  await save.click();
  await form.getByRole('alert').filter({hasText:'相同待办'}).waitFor();
  if (writes.length) throw Error('duplicate submitted');
  await second.fill('另发一份医疗保障对比');
  await button(form,'暂不设日期').nth(1).click();
  await page.screenshot({path:'output/ui-regression/lead-tasks-desktop.png'});
  state.fail = true;
  await save.click();
  await form.getByRole('alert').waitFor();
  if (tasks().length || !await second.inputValue()) throw Error('failed save lost drafts or saved partially');
  state.fail = false;
  await save.dblclick();
  await form.waitFor({state:'hidden'});
  if (writes.length !== 2 || writes[0].length !== 2 || JSON.stringify(writes[0]) !== JSON.stringify(writes[1]))
    throw Error('double submit or retried with a different payload');
  if (tasks().length !== 2 || tasks().some(t => t.sourceRecordId !== 'rec-1' || t.completed) ||
      !tasks().some(t => t.date === '') || !tasks().some(t => t.date === '2026-11-23'))
    throw Error('same-lead tasks not saved independently');
  await page.setViewportSize({width:390,height:844});
  await page.reload();
  const row = page.locator('.followup-task-row').filter({hasText:suggestion});
  await row.locator('.followup-task-customer').click();
  const panel = dialog('示例客户的客户详情');
  await panel.getByRole('tab',{name:'跟进',exact:true}).click();
  await button(panel, '自定义待办').click();
  await custom.getByLabel('跟进动作').fill('电话确认家庭保障缺口');
  await button(custom, '再加一条').click();
  await custom.getByLabel('待办 2',{exact:true}).fill(suggestion);
  await button(custom, '暂不设日期').nth(1).click();
  await button(custom, '再加一条').click();
  await button(custom, '移除待办 3').click();
  if (await custom.evaluate(el => el.scrollWidth > el.clientWidth + 1)) throw Error('mobile editor overflow');
  await page.screenshot({path:'output/ui-regression/lead-tasks-mobile.png'});
  await button(custom, '保存 2 条待办').click();
  await custom.waitFor({state:'hidden'});
  if (tasks().length !== 4 || tasks().some(t => t.sourceRecordId !== 'rec-1') || new Set(tasks().map(t => t.id)).size !== 4)
    throw Error('existing lead did not retain all four independent tasks');
  page.off('request', track);
  await page.goto('__BASE_URL__/?view=followups');
  await row.locator('.followup-task-customer').first().click();
  await panel.getByRole('tab',{name:'跟进',exact:true}).click();
  if (await panel.locator('.followup-customer-task').count() !== 4) throw Error('tasks lost on reload');
  return {passed:true, count:tasks().length, retry:true, duplicatePrevention:true, mobile:true};
};
