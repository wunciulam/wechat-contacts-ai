async page => {
  // setup.js installed a local, synthetic account. Do not contact a provider.
  const errors = [];
  page.on("pageerror", e=>errors.push(e.message));
  const assert = (ok,message) => {if (!ok) throw Error(message)};
  const button = name => page.getByRole("button",{name,exact:true});
  const contact = page._follow.contacts[0];
  const sample = {
    id:"v28-pay", policyNumber:"000000000000000001", company:"样例公司",
    applicantId:contact.id, insuredId:contact.id, applicant:contact.remarkName, insured:contact.remarkName,
    productName:"多年度长期储蓄保险（测试用超长产品名称以检查保单号及右侧操作区）",
    premium:"23000", status:"正式保单", paymentFrequency:"期交-年", paymentYears:"20年",
    effectiveDate:"2025-11-30", payments:[{date:"2026-11-30",amount:"23000",status:"未缴费"}]
  };
  const examples = [
    sample,
    {...sample,id:"v28-end",policyNumber:"000000000000000002",productName:"测试到期保障",expiryDate:"2026-12-01",payments:[]},
    {...sample,id:"v28-text",policyNumber:"000000000000000003",productName:"搜索匹配测试",payments:[]},
    {...sample,id:"v28-closed",policyNumber:"000000000000000004",productName:"终止不显示",status:"终止保单"}
  ];
  contact.policies = examples;
  page._follow.contacts = [contact];
  page._follow.renewal.policies = examples;
  await page.goto("__BASE_URL__/?view=policies");
  if (!(await page.locator(".wb-policy-page").count())) {
    await page.getByRole("button",{name:/保单管理/}).first().click();
  }
  const register=page.locator(".wb-policy-register");
  const summaries=register.locator(".wb-policy-product");
  await summaries.first().waitFor();
  await register.getByText("缴费",{exact:true}).waitFor();
  await register.getByText("到期",{exact:true}).waitFor();
  assert(await summaries.count()===2,"首屏最多展示两份摘要，其余保留在展开明细");
  const row = register.locator(".wb-policy-record").first();
  const avatar = row.locator(".wb-avatar:visible");
  assert(await avatar.count()===1,"首屏只能有一个可见头像");
  const title = await page.locator('.wb-policies-toolbar h2').boundingBox();
  const card = await register.boundingBox();
  assert(title && card && Math.abs(title.x-card.x)<1, "保单页标题未对齐");
  const headerX = await register.locator(".wb-policy-legend>span").first().boundingBox();
  const photo = await avatar.boundingBox();
  assert(headerX&&photo&&Math.abs(headerX.x-photo.x)<1,"保单列头与头像左侧未对齐");
  await summaries.first().click();
  const detail=page.getByRole("dialog",{name:"保单详情",exact:true});
  await detail.getByText(sample.policyNumber,{exact:true}).waitFor();
  await page.keyboard.press("Escape");
  await detail.waitFor({state:"hidden"});
  await button("搜索保单").click();
  const search=page.getByRole("searchbox",{name:"搜索保单号、险种",exact:true});
  await search.fill("搜索匹配测试");
  await row.locator(".wb-policy-product").first().getByText("搜索匹配测试",{exact:true}).waitFor();
  await search.fill("找不到这样的保单");
  await page.getByText("暂无符合条件的保单",{exact:true}).waitFor();
  await search.clear();
  await page.keyboard.press("Escape");
  const expander = row.locator(".wb-policy-expander");
  await expander.focus(); await page.keyboard.press("Enter");
  const expanded = row.getByRole("group", {name:"示例客户的保单明细", exact:true});
  const policyCards = expanded.locator(".policy-mobile-card");
  await policyCards.first().waitFor();
  assert(await expanded.locator("table").count()===0,"客户明细不应再渲染横向滚动表格");
  assert(await policyCards.count()===3,"展开丢失保单或混入终止保单");
  const firstPolicy=policyCards.first();
  await firstPolicy.getByText(sample.policyNumber,{exact:true}).waitFor();
  await firstPolicy.getByText("本期应缴",{exact:true}).waitFor();
  const expiryCard=policyCards.filter({hasText:"测试到期保障"});
  await expiryCard.getByText("到期续保",{exact:true}).waitFor();
  assert(await expiryCard.getByText("本期应缴").count()===0,"合同到期不能标注为本期缴费");
  await firstPolicy.getByRole("button",{name:"查看详情"}).click();
  await detail.getByText(sample.policyNumber,{exact:true}).waitFor();
  await page.keyboard.press("Escape"); await detail.waitFor({state:"hidden"});
  const allPolicies=row.getByRole("checkbox",{name:"全选示例客户的保单"});
  await firstPolicy.getByRole("checkbox").check();
  assert(await allPolicies.evaluate(el=>el.indeterminate),"单份勾选未反映为本组部分选中");
  await allPolicies.check();
  assert(await policyCards.locator("input:checked").count()===3,"未全选当前客户的可见保单");
  await row.getByRole("button",{name:"删除所选"}).click();
  const remove=page.getByRole("dialog",{name:"删除 3 份保单",exact:true});
  await remove.waitFor(); await page.keyboard.press("Escape"); await remove.waitFor({state:"hidden"});
  await row.getByRole("button",{name:"取消选择"}).click();
  assert(await policyCards.locator("input:checked").count()===0,"取消选择后仍有选项");
  for (const width of [1304,1149,980,768,390,375]) {
    await page.setViewportSize({width,height:844});
    const overflow = await expanded.evaluate(el=>[el,...el.querySelectorAll("article,header,footer,dl,dd,button")]
      .some(node=> node.scrollWidth>node.clientWidth+1));
    assert(!overflow,`展开保单卡在 ${width}px 出现横向溢出`);
  }
  const checks=[];
  for (const width of [390,375]) {
    await page.setViewportSize({width,height:844});
    await row.locator(".policy-mobile-card").first().waitFor();
    const metrics=await register.evaluate(el=>({
      visible:el.clientWidth,total:el.scrollWidth,
      avatarCount:Array.from(el.querySelectorAll(".wb-avatar")).filter(a=>a.offsetWidth).length
    }));
    assert(metrics.visible>=width-36 && metrics.total<=metrics.visible+1 && metrics.avatarCount===1,"手机保单卡宽度或头像异常");
    await row.locator(".policy-mobile-card-title").first().click();
    await detail.getByRole("button",{name:"编辑资料",exact:true}).click();
    const save=detail.getByRole("button",{name:"保存保单信息",exact:true});
    await save.waitFor();
    const footer=await save.evaluate(el=>({right:el.getBoundingClientRect().right,w:el.clientWidth,sw:el.scrollWidth}));
    assert(footer.right<=width && footer.w>=110 && footer.w>=footer.sw-1,"保单编辑主按钮截断");
    await detail.getByRole("button",{name:"取消",exact:true}).click();
    await page.keyboard.press("Escape"); await detail.waitFor({state:"hidden"});
    checks.push({width,footer:footer.w});
  }
  await page.setViewportSize({width:1304,height:880});
  const dueTab = page.getByRole("tab",{name:"待续期保单",exact:true});
  const allTab = page.getByRole("tab",{name:"全部保单",exact:true});
  assert(await allTab.getAttribute("aria-selected")==="true","默认应显示按客户聚合的全部保单");
  await allTab.focus(); await page.keyboard.press("ArrowLeft");
  assert(await dueTab.getAttribute("aria-selected")==="true","键盘未切至待续期");
  assert(page.url().includes("policyTab=renewals"),"待续期没有独立链接");
  const table=page.locator(".wb-renewal-table tbody");
  await table.getByText(sample.policyNumber,{exact:true}).waitFor();
  assert(await table.locator("tr").count()===2,"缴费与到期均应进入待续期，终止保单不展示");
  await button("待缴费").click();
  assert(await table.locator("tr").count()===1,"缴费工作区不应把合同到期当缴费");
  await table.getByText(sample.policyNumber,{exact:true}).waitFor();
  await button("到期续保").click();
  const expiry = table.locator('tr[data-kind="renewal"]');
  await expiry.getByText("测试到期保障",{exact:true}).waitFor();
  await expiry.getByText("上期保费",{exact:true}).waitFor();
  assert(await expiry.getByText("确认已缴费").count()===0,"到期续保不可错标为缴费");
  await expiry.getByRole("button",{name:"标记已联系",exact:true}).click();
  await expiry.getByText("已联系",{exact:true}).waitFor();
  const updated = page._follow.renewal.policies.find(p=>p.id==="v28-end");
  assert(!updated.renewed && !updated.payments.length, "标记到期联系不应新增缴费或确认续保");
  await button("全部").click();
  await table.getByText(sample.policyNumber,{exact:true}).waitFor();
  const pay = table.locator('tr[data-kind="payment"]');
  await pay.getByRole("button",{name:"标记已联系"}).click();
  await pay.getByText("已联系",{exact:true}).waitFor();
  assert(page._follow.renewal.policies.find(p=>p.id===sample.id).payments[0].status==="未缴费","联系记录误改缴费状态");
  await pay.getByRole("button",{name:"确认已缴费"}).click();
  const confirm = page.getByRole("dialog",{name:"确认本期已缴费",exact:true});
  await confirm.waitFor(); await page.keyboard.press("Escape"); await confirm.waitFor({state:"hidden"});
  assert(await table.locator("tr").count()===2,"取消确认不应修改待续期列表");
  await button("搜索保单").click();
  await search.fill("V28-不存在");
  await page.getByText("暂无符合条件的待续期保单",{exact:true}).waitFor();
  await search.clear();
  await page.keyboard.press("Escape");
  await button("导入记录").click();
  await page.getByText("暂无导入记录",{exact:true}).waitFor();
  await page.keyboard.press("Escape");
  await allTab.click();
  await policyCards.first().waitFor();
  assert(await register.locator(".wb-policy-record").count()===1,"同一客户应只有一组");
  assert(await policyCards.count()===3,"返回全部保单未保留展开状态或保单不全");
  await row.locator(".policy-mobile-reminder").click();
  await button("示例客户 · 查看所有客户").click();
  await pay.getByText(sample.policyNumber,{exact:true}).waitFor();
  await pay.locator(".wb-renewal-entry-title").click();
  await detail.waitFor(); await page.keyboard.press("Escape"); await detail.waitFor({state:"hidden"});
  assert(await dueTab.getAttribute("aria-selected")==="true","退出详情未回待续期页");
  await page.goto("__BASE_URL__/?view=policies&policyTab=renewals");
  await pay.getByText(sample.policyNumber,{exact:true}).waitFor();
  assert(await dueTab.getAttribute("aria-selected")==="true","直达链接没有还原待续期页");
  for (const width of [980,768,390,375]) {
    await page.setViewportSize({width,height:844});
    const cards=page.locator(".wb-renewal-entry:visible");
    await cards.first().waitFor();
    assert(await cards.count()===2, "窄屏待续期保单缺失");
    const overflow=await page.locator(".wb-policy-page").evaluate(el=>[el,...el.querySelectorAll(".wb-policy-tabs,.wb-renewal-entry,.wb-renewals")].some(x=>x.scrollWidth>x.clientWidth+1));
    assert(!overflow,"续期窄屏水平溢出");
    await cards.first().locator(".wb-renewal-entry-title").click();
    await detail.waitFor();await page.keyboard.press("Escape"); await detail.waitFor({state:"hidden"});
  }
  await page.setViewportSize({width:1304,height:880});
  return {checks,errors};
};
