async (page) => {
  const assert = (value, message) => {
    if (!value) throw Error(message);
  };
  const policy = (overrides) => ({
    company: "示例人寿",
    applicant: "示例客户",
    insured: "示例客户",
    applicantId: "c1",
    insuredId: "c1",
    effectiveDate: "2025-12-03",
    status: "正式保单",
    paymentFrequency: "期交-年",
    paymentYears: "20年",
    payments: [],
    ...overrides,
  });
  page._follow.renewal.policies.push(
    policy({
      id: "due-card",
      policyNumber: "DUE-CARD-0001",
      productName: "安心百万医疗保险（家庭版）",
      premium: "12800",
      paymentBank: "招商银行",
      paymentAccount: "6222 8800 1234 5678",
      payments: [{ date: "2026-12-03", amount: "12800", status: "未缴费" }],
    }),
    policy({
      id: "due-sms",
      policyNumber: "DUE-SMS-0002",
      productName: "守护终身重大疾病保险",
      premium: "6800",
      payments: [{ date: "2026-12-01", amount: "6800", status: "未缴费" }],
    }),
    policy({
      id: "due-expiry",
      policyNumber: "DUE-EXPIRY-0003",
      productName: "安心住院医疗保险",
      premium: "3200",
      effectiveDate: "2025-11-15",
      paymentFrequency: "期交-年",
      paymentYears: "1年",
      expiryDate: "2026-11-15",
      payments: [],
    }),
    policy({
      id: "due-card-c2",
      policyNumber: "DUE-CARD-0004",
      applicant: "其他客户",
      insured: "其他客户",
      applicantId: "c2",
      insuredId: "c2",
      productName: "稳享增额终身寿险",
      premium: "50000",
      paymentBank: "工商银行",
      paymentAccount: "6222 0000 8888 1111",
      payments: [{ date: "2026-12-05", amount: "50000", status: "未缴费" }],
    }),
    policy({
      id: "due-sms-c2",
      policyNumber: "DUE-SMS-0005",
      applicant: "其他客户",
      insured: "其他客户",
      applicantId: "c2",
      insuredId: "c2",
      productName: "康健医疗保险",
      premium: "4200",
      payments: [{ date: "2026-12-08", amount: "4200", status: "未缴费" }],
    }),
    policy({
      id: "due-expiry-c2",
      policyNumber: "DUE-EXPIRY-0006",
      applicant: "其他客户",
      insured: "其他客户",
      applicantId: "c2",
      insuredId: "c2",
      productName: "百万医疗续保",
      premium: "3300",
      effectiveDate: "2025-11-20",
      paymentFrequency: "期交-年",
      paymentYears: "1年",
      expiryDate: "2026-11-20",
      payments: [],
    }),
  );

  await page.goto("__BASE_URL__/");
  await page.getByRole("button", { name: /跟进工作台/ }).waitFor();
  await page.evaluate(() => {
    window._copied = [];
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (text) => {
          window._copied.push(text);
        },
      },
    });
  });
  await page.getByRole("button", { name: /跟进工作台/ }).click();
  const panel = page.locator(".followup-renewal");
  await panel.waitFor();
  await panel.getByText("6 份待处理", { exact: true }).waitFor();
  const overview = page.locator(".followup-stats").getByRole("button", {name:/续期提醒/});
  await overview.getByText("6",{exact:true}).waitFor();

  const groups = panel.locator(".followup-renewal-group");
  assert((await groups.count()) === 2, "应把同一客户的保单归纳为两组");
  const firstGroup = groups.filter({ hasText: "示例客户" }).first();
  const secondGroup = groups.filter({ hasText: "其他客户" }).first();
  await firstGroup.getByText("3 份保单", { exact: true }).waitFor();
  await secondGroup.getByText("2 / 3 份保单", { exact: true }).waitFor();
  assert(
    (await panel.locator(".followup-renewal-row").count()) === 5,
    "工作台应只预览最近五份",
  );
  const jump = panel.getByRole("button",{name:/查看全部待续期保单/});
  await jump.click();
  const dueTab = page.getByRole("tab",{name:"待续期保单",exact:true});
  await dueTab.waitFor();
  assert(await dueTab.getAttribute("aria-selected")==="true","查看全部应直接跳到待续期");
  const table = page.locator(".wb-renewal-table tbody");
  await table.getByText("DUE-SMS-0005",{exact:true}).waitFor();
  assert(await table.locator("tr").count()===6,"续期队列须包含工作台未预览的保单");
  assert(await table.locator("tr").first().getByText("DUE-EXPIRY-0003").count()===1,"队列按日期升序");
  await page.goBack();
  await panel.getByText("6 份待处理", { exact: true }).waitFor();

  const workbenchURL=page.url();
  await overview.click();
  await panel.and(page.locator('[data-renewal-scope="all"]')).waitFor();
  assert(await overview.getAttribute("aria-pressed")==="true" && page.url()===workbenchURL,
    "续期概览应在工作台内选中筛选");
  await secondGroup.getByText("3 份保单",{exact:true}).waitFor();
  assert(await panel.locator(".followup-renewal-row").count()===6,"工作台完整筛选不应截断第六份保单");
  assert(await panel.locator(".followup-renewal-list").evaluate(el=>getComputedStyle(el).maxHeight==="none"),"完整筛选不应在小框内滚动");
  await page.screenshot({animations:"disabled",path:"output/ui-regression/workbench-renewals-filtered-desktop.png"});
  await overview.click();
  await panel.and(page.locator('[data-renewal-scope="preview"]')).waitFor();
  assert(await panel.locator(".followup-renewal-row").count()===5,"关闭筛选应恢复五份预览");

  const products = firstGroup.locator("button.followup-renewal-product");
  assert(await products.count() === 3, "应按保单提供三个明细入口");
  assert(await firstGroup.locator(".followup-renewal-pay").count() === 0, "桌面默认收起保费明细");
  await firstGroup.locator(".followup-renewal-row").first().getByText("已到期 8 天", {exact:true}).waitFor();
  for (const product of await products.all()) {
    await product.click();
    assert(await product.getAttribute("aria-expanded") === "true", "展开明细失败");
  }
  const panelText = await panel.innerText();
  assert(panelText.includes("招商银行 尾号 5678"), "银行卡行未显示银行和尾号");
  assert(panelText.includes("短信链接续期"), "无银行卡行未显示短信链接续期");
  assert(panelText.includes("到期日"), "到期类未显示到期日");
  assert(panelText.includes("已到期 8 天"), "逾期到期天数未按自然日计算");
  assert(
    !panelText.includes("6222 8800 1234 5678"),
    "工作台不得显示完整卡号",
  );
  assert(!panelText.includes("示例人寿"), "不应显示产品所属公司");
  await page.screenshot({
    timeout: 30000,
    animations: "disabled",
    path: "output/ui-regression/workbench-renewal-reminders-desktop.png",
  });

  const cardButton = panel.getByRole("button", {
    name: /复制 示例客户 安心百万医疗保险（家庭版） 的续费提醒/,
  });
  await cardButton.click();
  await page.waitForFunction(() => window._copied.length === 1);
  const cardMessage = await page.evaluate(() => window._copied[0]);
  assert(cardMessage.includes("安心百万医疗保险（家庭版）"), "复制内容缺产品名");
  assert(cardMessage.includes("¥ 12,800.00"), "复制内容缺保费");
  assert(cardMessage.includes("招商银行尾号 5678"), "复制内容缺银行和尾号");
  assert(cardMessage.includes("12月3日（周四）前"), "复制内容缺缴费日期");
  assert(
    !cardMessage.includes("6222 8800 1234 5678"),
    "复制内容不得包含完整卡号",
  );
  assert((await cardButton.textContent()).includes("已复制"), "复制后没有成功反馈");

  const smsButton = panel.getByRole("button", {
    name: /复制 示例客户 守护终身重大疾病保险 的续费提醒/,
  });
  await smsButton.click();
  await page.waitForFunction(() => window._copied.length === 2);
  const smsMessage = await page.evaluate(() => window._copied[1]);
  assert(
    smsMessage.includes("这款续期由保险公司发短信通知"),
    "短信续期话术缺失",
  );
  assert(smsMessage.includes("点短信里的链接按提示操作"), "短信续期未提示点链接");
  assert(!smsMessage.includes("尾号"), "无银行卡产品不得出现卡号尾号");

  const expiryButton = panel.getByRole("button", {
    name: /复制 示例客户 安心住院医疗保险 的续费提醒/,
  });
  await expiryButton.click();
  await page.waitForFunction(() => window._copied.length === 3);
  const expiryMessage = await page.evaluate(() => window._copied[2]);
  assert(expiryMessage.includes("已经到期了"), "到期类文案未说明已到期");
  assert(expiryMessage.includes("续期短信"), "到期类未引导查看续期短信");

  const contactButton = panel.getByRole("button", {
    name: /标记 示例客户 守护终身重大疾病保险 已联系/,
  });
  await contactButton.click();
  await page.getByText("已记录联系", { exact: true }).waitFor();
  const contacted = panel.getByRole("button", {
    name: /示例客户 守护终身重大疾病保险 已记录联系/,
  });
  await contacted.waitFor();
  assert(await contacted.isDisabled(), "已联系按钮应进入已记录状态");

  await overview.click();
  await panel.and(page.locator('[data-renewal-scope="all"]')).waitFor();
  const paidButton = panel.getByRole("button", {
    name: /标记 示例客户 安心住院医疗保险 已续费/,
  });
  await paidButton.click();
  await panel.getByText("5 份待处理", { exact: true }).waitFor();
  await overview.getByText("5",{exact:true}).waitFor();
  await panel.getByText("安心住院医疗保险", { exact: true }).waitFor({
    state: "hidden",
  });
  await page.getByText("已记录续费", { exact: true }).waitFor();
  await firstGroup.getByText("2 份保单", { exact: true }).waitFor();
  assert(await panel.locator(".followup-renewal-row").count()===5 && await overview.getAttribute("aria-pressed")==="true",
    "确认续费后当前完整筛选没有同步更新");
  await page.getByRole("button",{name:"返回全部",exact:true}).click();
  await panel.and(page.locator('[data-renewal-scope="preview"]')).waitFor();
  await panel.getByText("5 份待处理",{exact:true}).waitFor();

  await panel
    .getByRole("button", { name: "示例客户", exact: true })
    .first()
    .click();
  const detail = page.getByRole("dialog", { name: "示例客户的客户详情" });
  await detail.waitFor();
  await page.keyboard.press("Escape");
  await detail.waitFor({ state: "hidden" });
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement)
      document.activeElement.blur();
  });

  while ((await page.getByRole("button", { name: "关闭提示" }).count()) > 0)
    await page.getByRole("button", { name: "关闭提示" }).first().click();
  await panel.locator(".followup-renewal-list").evaluate((node) => {
    node.scrollTop = 0;
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await panel.getByText("5 份待处理", { exact: true }).waitFor();
  const mobile = await page.evaluate(() => {
    const heading = document.querySelector(".followup-renewal h3");
    const style = heading ? getComputedStyle(heading) : null;
    return {
      overflow: document.documentElement.scrollWidth > window.innerWidth,
      fontSize: style?.fontSize,
      lineHeight: style?.lineHeight,
      fontWeight: style?.fontWeight,
    };
  });
  assert(await panel.locator(".followup-renewal-list").evaluate(el => el.scrollHeight <= el.clientHeight + 1), "手机续费提醒须跟随页面滚动");
  assert(!mobile.overflow, "手机端出现横向溢出");
  assert(
    mobile.fontSize === "16px" &&
      mobile.lineHeight === "24px" &&
      mobile.fontWeight === "600",
    "手机端模块标题不是 16/24/600",
  );
  const buttonBox = await panel
    .locator(".followup-renewal-action .btn")
    .first()
    .boundingBox();
  assert(buttonBox && buttonBox.height >= 44, "手机端操作按钮不足 44px");
  await page.screenshot({
    timeout: 30000,
    animations: "disabled",
    path: "output/ui-regression/workbench-renewal-reminders-mobile.png",
  });
  await panel.locator(".followup-renewal-row").last().scrollIntoViewIfNeeded();
  await page.screenshot({
    timeout: 30000,
    animations: "disabled",
    path: "output/ui-regression/workbench-renewal-reminders-mobile-rows.png",
  });
  await jump.click();
  await page.locator(".wb-renewal-entry").first().waitFor();
  assert(await page.locator(".wb-renewal-entry:visible").count()===5,"手机跳转后队列数量不一致");
  await page.goBack(); await panel.waitFor();
  return {
    passed: true,
    reminders: 6,
    groups: 2,
    preview: 5, fullQueue: 6, workbenchFilter: true,
    cardChannel: "招商银行 尾号 5678",
    smsChannel: "短信链接续期",
    expiryDays: 8,
    copied: 3,
    contacted: true,
    paidRemoved: true,
    mobileHeading: mobile,
  };
};
