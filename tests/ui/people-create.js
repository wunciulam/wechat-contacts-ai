async page => {
  const s = page._follow;
  const btn = name => page.getByRole('button', {name, exact: true});
  const dialog = name => page.getByRole('dialog', {name, exact: true});
  const search = page.getByRole('searchbox', {name: '搜索选项', exact: true});
  const create = name => btn('新增联系人「' + name + '」');
  const count = name => s.contacts.filter(c => c.remarkName === name).length;
  const checkSelected = async (trigger, name) => {
    await search.waitFor({state:'hidden'});
    if (await trigger.innerText() !== name || count(name) !== 1)
      throw Error('expected one selected new contact: ' + name);
  };
  const add = async (trigger, name) => {
    await trigger.click();
    await search.fill(name);
    await create(name).click();
    await checkSelected(trigger, name);
  };
  await page.getByRole('tab',{name:'保单', exact:true}).click();
  await btn('详情').first().click();
  const detail = dialog('保单详情');
  await detail.getByRole('button',{name:'编辑资料',exact:true}).click();
  await detail.getByLabel(/^产品名称/).fill('详情中未保存的产品名');
  await add(detail.getByLabel(/^被保人/), '详情新客户');
  if(await detail.getByLabel(/^产品名称/).inputValue() !== '详情中未保存的产品名')
    throw Error('lost policy edit');
  await page.goto('__BASE_URL__/?view=followups');
  await page.route('**/api/chat-vision', route => route.fulfill({json:{messages:[
    {text:'客户问能否安排下周见面',speaker:'customer',date:'2026-11-20',dateLabel:'2026年11月20日',time:'09:00',image:0,box:[100,50,850,150],reviewRequired:false}
  ]}}));
  await btn('导入聊天').click();
  const chat = dialog('导入聊天记录');
  const customer = chat.locator('.intake-customer [role=combobox]');
  await chat.locator('input[type=file]').setInputFiles('tests/fixtures/chat-vision-multiline.png');
  await chat.locator('[data-chat-message]').first().waitFor();
  await customer.click();
  await search.fill('  ');
  if (await page.locator('.ui-select-create').count()) throw Error('whitespace creation');
  await search.fill('发');
  await create('发').waitFor();
  if (count('发')) throw Error('created on typing');
  await page.screenshot({animations:'disabled', path:'output/ui-regression/create-chat-customer.png'});
  s.profileFail = true;
  await create('发').click();
  await page.locator('.ui-select-options [role=alert]').waitFor();
  if (count('发') || await search.inputValue() !== '发' || await customer.innerText() !== '选择客户')
    throw Error('failed creation affected selection or lost query');
  s.profileFail = false;
  await create('发').click();
  await checkSelected(customer, '发');
  await chat.getByRole('button',{name:'查看截图 chat-vision-multiline.png',exact:true}).waitFor();
  await chat.locator('[data-chat-message]').first().waitFor();
  if (await chat.getByRole('button', {name:'生成每日梗概',exact:true}).isDisabled())
    throw Error('cannot proceed with selected new contact');
  await customer.click();
  await search.fill(' 示 例客户 ');
  const existing = page.getByRole('option',{name:'示例客户',exact:true});
  await existing.waitFor();
  if (await page.locator('.ui-select-create').count()) throw Error('offered duplicate exact name');
  await existing.click();
  if (await customer.innerText() !== '示例客户') throw Error('could not switch to an existing person');
  await page.setViewportSize({width:390,height:844});
  await page.goto('__BASE_URL__/?view=followups');
  await btn('导入录音').click();
  const audio = dialog('导入录音记录');
  await audio.getByLabel('录音原文',{exact:true}).fill('保留录音草稿');
  await add(audio.locator('.intake-customer [role=combobox]'),'录音新客户');
  if (await audio.getByLabel('录音原文',{exact:true}).inputValue() !== '保留录音草稿')
    throw Error('lost transcript');
  await page.screenshot({animations:'disabled', path:'output/ui-regression/create-audio-mobile.png'});
  await page.goto('__BASE_URL__/?view=policies');
  await btn('录入保单').click();
  const manual = dialog('录入新保单');
  const product = manual.getByLabel(/^产品名称/);
  const applicant = manual.getByLabel(/^投保人/);
  const insured = manual.getByLabel(/^被保人/);
  await product.fill('保单草稿');
  await add(applicant, '测试投保人');
  await checkSelected(insured, '测试投保人');
  await add(insured, '测试被保人');
  await checkSelected(applicant, '测试投保人');
  if (await product.inputValue() !== '保单草稿') throw Error('lost policy draft');
  await page.setViewportSize({width:1304,height:880});
  await page.goto('__BASE_URL__/?view=contacts');
  await page.locator('.global-search input').fill('通讯录新增客户');
  await create('通讯录新增客户').click();
  await dialog('通讯录新增客户的客户详情').waitFor();
  await page.goto('__BASE_URL__/?view=followups');
  await page._openCustomerBoard();
  await btn('添加联系人到未分类').click();
  const lane = page.locator('.wb-lane-add').getByRole('searchbox',{name:'搜索联系人',exact:true});
  await lane.fill('通讯录新增客户');
  if (await create('通讯录新增客户').count()) throw Error('offered second customer in same column');
  await page.route('**/rpc/save_contact_category_v1', route => {
    const body = route.request().postDataJSON();
    if (body.p_target !== '__uncategorized__' || body.p_name !== '看板分栏客户' || body.p_contact_id)
      return route.fulfill({status:400, json:{message:'incorrect category or name'}});
    const c = {...s.contacts[0], id:'lane-new', nickname:body.p_name, remarkName:body.p_name,
      categoryIds:[], policies:[], progressHistory:[], followUpStatus:'following'};
    s.contacts.push(c);
    return route.fulfill({json:c});
  });
  await lane.fill('看板分栏客户');
  await create('看板分栏客户').click();
  await lane.waitFor({state:'hidden'});
  await page.locator('[data-category-id="__uncategorized__"]').getByText('看板分栏客户',{exact:true}).first().waitFor();
  await page.locator('.global-search input').fill('看板新增客户');
  await create('看板新增客户').click();
  await dialog('看板新增客户的客户详情').waitFor();
  if(count('看板新增客户') !== 1 || count('通讯录新增客户') !== 1) throw Error('search fallback missing saved profile');
  return {passed:true};
}
