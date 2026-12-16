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
  const search=page.getByRole("searchbox",{name:/搜索客户、保单号/});
  await search.fill("搜索匹配测试");
  await row.locator(".wb-policy-product").first().getByText("搜索匹配测试",{exact:true}).waitFor();
  await search.fill("找不到这样的保单");
  await page.getByText("暂无符合条件的保单",{exact:true}).waitFor();
  await search.clear();
  const expander = row.locator(".wb-policy-expander");
  await expander.focus(); await page.keyboard.press("Enter");
  await row.locator(".policy-mobile-table-wrap").waitFor();
  assert(await row.locator(".policy-mobile-row").count()===3,"展开丢失保单或混入终止保单");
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
  await page.getByRole("button",{name:/^续期提醒/}).first().click();
  const table=page.locator(".wb-renewal-table tbody");
  await table.getByText(sample.policyNumber,{exact:true}).waitFor();
  assert(await table.locator("tr").count()===1,"缴费工作区不应把合同到期当缴费");
  await button("导入记录").click();
  await page.getByText("暂无导入记录",{exact:true}).waitFor();
  await button("全部保单").click();
  await page.locator(".wb-renewal-policy").first().waitFor();
  assert(await page.locator(".wb-renewal-policy").count()===3,"续期管理全部保单数量不一致");
  return {checks,errors};
};
