async (page) => {
  const s = page._follow,
    c = s.contacts[0];
  c.progressHistory[0] = {
    ...c.progressHistory[0],
    channel: "wechat",
    kind: "communication",
    chat: {
      transcript: "客户 09:00：原始问题",
      messages: [
        {
          id: "raw-1",
          date: "2026-11-20",
          time: "09:00",
          speaker: "customer",
          text: "原始问题",
        },
      ],
    },
  };
  await page.reload();
  await page.getByRole("heading", { name: "示例客户", exact: true }).click();
  const customer = page.getByRole("dialog", {
    name: "示例客户的客户详情",
    exact: true,
  });
  await customer.getByRole("tab", { name: "跟进", exact: true }).click();
  const year = await customer
    .getByRole("heading", { name: "2026", exact: true })
    .evaluate((e) => ({
      color: getComputedStyle(e).color,
      weight: getComputedStyle(e).fontWeight,
    }));
  if (year.color !== "rgb(15, 15, 15)" || year.weight !== "600")
    throw Error("year annotation");
  const row = customer.locator("#history-r0");
  const padding = await row.evaluate((e) => ({
    top: getComputedStyle(e).paddingTop,
    bottom: getComputedStyle(e).paddingBottom,
  }));
  // v25 pairs the full date with its channel, then one 22px gap between events.
  if (padding.top !== "0px" || padding.bottom !== "22px")
    throw Error("v25 timeline item spacing: " + JSON.stringify(padding));
  await row.hover();
  await row
    .getByRole("button", { name: "编辑跟进记录：原有记录", exact: true })
    .click();
  const edit = page.getByRole("dialog", { name: "编辑跟进记录", exact: true });
  await edit
    .getByLabel("每日梗概", { exact: true })
    .fill("客户确认预算，周五发送方案比较表。");
  await edit.getByLabel("沟通日期", { exact: true }).fill("2026-11-19");
  await edit.getByRole("combobox", { name: "沟通渠道", exact: true }).click();
  await page.getByRole("option", { name: "电话", exact: true }).click();
  s.fail = true;
  await edit.getByRole("button", { name: "保存修改", exact: true }).click();
  await edit.getByRole("alert").waitFor();
  if (
    (await edit.getByLabel("每日梗概").inputValue()) !==
    "客户确认预算，周五发送方案比较表。"
  )
    throw Error("history edit lost draft");
  s.fail = false;
  await edit.getByRole("button", { name: "保存修改", exact: true }).click();
  await edit.waitFor({ state: "hidden" });
  await row
    .getByText("客户确认预算，周五发送方案比较表。", { exact: true })
    .waitFor();
  if (
    s.contacts[0].progressHistory[0].chat.messages[0].text !== "原始问题" ||
    s.contacts[0].progressHistory[0].chat.messages[0].date !== "2026-11-19"
  )
    throw Error("edit changed raw words or failed to regroup date");
  await row.hover();
  await page.screenshot({
    timeout: 30000,
    path: "output/ui-regression/history-record-actions-desktop.png",
  });
  await row.getByRole("button", { name: /删除跟进记录：/ }).click();
  const remove = page.getByRole("dialog", {
    name: "删除跟进记录",
    exact: true,
  });
  await remove
    .getByText("删除这条跟进概要及其聊天原话？", { exact: true })
    .waitFor();
  s.fail = true;
  await remove.getByRole("button", { name: "删除", exact: true }).click();
  await remove.getByRole("alert").waitFor();
  if (!(await row.isVisible())) throw Error("failed delete removed row");
  s.fail = false;
  await remove.getByRole("button", { name: "删除", exact: true }).click();
  await remove.waitFor({ state: "hidden" });
  await row.waitFor({ state: "hidden" });
  if (
    s.contacts[0].policies.length !== 6 ||
    !s.contacts[0].progressDeletedIds.includes("r0")
  )
    throw Error("delete affected policies or lacked tombstone");
  await page.reload();
  await page.getByRole("heading", { name: "示例客户", exact: true }).click();
  await customer.getByRole("tab", { name: "跟进", exact: true }).click();
  if (await customer.locator("#history-r0").count())
    throw Error("deleted history returned after reload");
  await page.keyboard.press("Escape");
  s.contacts[0].progressHistory.push({
    id: "past-task",
    date: "2026-11-22",
    kind: "task",
    content: "测试改期",
    completed: false,
  });
  await page.reload();
  await page.getByRole("button", { name: /跟进工作台/ }).click();
  const task = page
    .locator(".followup-task-row")
    .filter({ hasText: "测试改期" });
  await task.waitFor();
  if (await task.getByText(/^逾期/).count())
    throw Error("workspace overdue days remain");
  await task.getByRole("button", { name: "改期：测试改期" }).click();
  await page.getByRole("gridcell", { name: "2026-11-23", exact: true }).click();
  const visibleTaskDate = task.locator(".followup-task-actions time:visible");
  await visibleTaskDate.filter({ hasText: "2026-11-23" }).waitFor();
  if (
    await visibleTaskDate.evaluate((e) =>
      e.classList.contains("text-danger-600"),
    )
  )
    throw Error("today task red");
  await page
    .getByRole("button", { name: "示例客户", exact: true })
    .first()
    .click();
  await customer.getByRole("button", { name: "导入聊天", exact: true }).click();
  const d = page.getByRole("dialog", { name: "导入聊天记录", exact: true });
  let calls = 0;
  const daily = [];
  await page.route("**/api/chat-vision", (r) => {
    calls++;
    return r.fulfill({
      json: {
        messages: [
          {
            text: "客户尚未核对的多行原话\n第二行",
            speaker: "customer",
            reviewRequired: true,
          },
          {
            text: "我的回复，保持为一条消息",
            speaker: "self",
            reviewRequired: false,
          },
          { text: "还要商量预算", speaker: "customer", reviewRequired: false },
          {
            text: "缺少日期的消息",
            speaker: "self",
            reviewRequired: false,
            date: "",
            dateLabel: "日期不明",
          },
        ].map((m, i) => ({
          image: 0,
          box: [100, 50 + i * 180, 850, 150 + i * 180],
          date: "2026-11-20",
          dateLabel: "2026年11月20日",
          time: "09:0" + i,
          ...m,
        })),
      },
    });
  });
  await page.route("**/api/followup-ai", async (r) => {
    if (r.request().method() === "GET")
      return r.fulfill({ json: { configured: false } });
    const body = r.request().postDataJSON();
    // The connected workbench also issues customer-analysis POSTs at this endpoint.
    // Keep the existing fixture response for those; inspect only daily-summary input.
    if (body.mode !== "daily") return r.fallback();
    daily.push(body);
    return r.fulfill({
      json: {
        summaries: {
          "2026-11-20": "客户表达需求并提到需要商量预算，我作了回应。",
        },
      },
    });
  });
  await d
    .locator("input[type=file]")
    .setInputFiles("tests/fixtures/chat-vision-multiline.png");
  await d.locator("[data-chat-message]").first().waitFor();
  if (
    await d
      .getByRole("button", { name: "生成每日梗概", exact: true })
      .isDisabled()
  )
    throw Error("partial draft blocked");
  await d
    .getByText("1 条缺少日期或说话人，暂不处理", { exact: true })
    .waitFor();
  await d.getByRole("button", { name: /查看截图 / }).click();
  const viewer = page.getByRole("dialog", { name: "查看截图", exact: true });
  await viewer.locator("img").waitFor();
  await viewer.getByRole("button", { name: "原始大小", exact: true }).click();
  await viewer.getByRole("button", { name: "放大截图", exact: true }).click();
  const view = viewer.locator(".chat-screenshot-viewport"),
    vb = await view.boundingBox();
  await page.mouse.move(vb.x + 150, vb.y + 180);
  await page.mouse.down();
  await page.mouse.move(vb.x + 100, vb.y + 80, { steps: 5 });
  await page.mouse.up();
  if ((await view.evaluate((e) => e.scrollTop)) <= 0)
    throw Error("zoom image cannot pan");
  await page.screenshot({
    timeout: 30000,
    path: "output/ui-regression/chat-image-zoom-desktop.png",
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await viewer.getByRole("button", { name: "适应宽度", exact: true }).click();
  const zoomControls = await viewer.getByRole("group", { name: "截图缩放" }).evaluate(el => ({
    rows: new Set(Array.from(el.querySelectorAll("button"), b => b.offsetTop)).size,
    overflow: el.scrollWidth - el.clientWidth,
  }));
  if (zoomControls.rows !== 1 || zoomControls.overflow > 1)
    throw Error("mobile zoom controls should fit on one line");
  await page.screenshot({
    timeout: 30000,
    path: "output/ui-regression/chat-image-zoom-mobile.png",
  });
  await page.keyboard.press("Escape");
  await viewer.waitFor({ state: "hidden" });
  if (calls !== 1) throw Error("zoom re-ran recognition");
  await page.setViewportSize({ width: 1304, height: 880 });
  const review = d.locator(".chat-review");
  await review.evaluate((e) => (e.scrollTop = 0));
  const bubbles = review.locator("[data-chat-message] .chat-bubble");
  const a = await bubbles.nth(0).boundingBox(),
    b = await bubbles.nth(1).boundingBox(),
    host = await review.boundingBox();
  async function drag() {
    await page.mouse.move(host.x + 5, a.y - 3);
    await page.mouse.down();
    await page.mouse.move(host.x + host.width - 6, b.y + b.height + 3, {
      steps: 10,
    });
    await page.mouse.up();
  }
  await drag();
  if ((await d.locator("[data-chat-message] input:checked").count()) !== 2)
    throw Error("marquee cancel did not hit first two bubbles");
  if (await d.getByLabel("消息原文", { exact: true }).count())
    throw Error("drag opened text editor");
  await drag();
  if ((await d.locator("[data-chat-message] input:checked").count()) !== 4)
    throw Error("marquee retain failed");
  await page.screenshot({
    timeout: 30000,
    path: "output/ui-regression/chat-partial-draft-selection.png",
  });
  await d.getByRole("button", { name: "生成每日梗概", exact: true }).click();
  await d.getByLabel("2026-11-20每日梗概").waitFor();
  if (
    daily.length !== 1 ||
    daily[0].messages.length !== 3 ||
    !daily[0].messages.some((m) => m.reviewRequired) ||
    daily[0].messages.some((m) => !m.date)
  )
    throw Error("partial summary used wrong input");
  await d.getByRole("button", { name: "保存 1 天梗概" }).click();
  await d.waitFor({ state: "hidden" });
  const archived = s.contacts[0].progressHistory.find((r) => r.chat);
  if (
    archived.chat.messages.length !== 3 ||
    !archived.chat.messages[0].reviewRequired ||
    archived.chat.transcript.includes("缺少日期的消息")
  )
    throw Error("partial archive guessed a date or lost review status");
  await customer.getByText("查看原话", { exact: true }).click();
  await page
    .getByRole("dialog", { name: "聊天原话", exact: true })
    .getByText("原文待核对", { exact: true })
    .waitFor();
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 390, height: 844 });
  await customer.locator("article").scrollIntoViewIfNeeded();
  await page.screenshot({
    timeout: 30000,
    path: "output/ui-regression/history-actions-mobile.png",
  });
  return {
    passed: true,
    editFailureRetained: true,
    rawWordsPreserved: true,
    deleteFailureRetained: true,
    deletePersisted: true,
    year,
    compactHistory: true,
    workspaceTodayNeutral: true,
    noOverdueDays: true,
    imageZoomPan: true,
    marqueeRetainCancel: true,
    noAccidentalEditing: true,
    partialUnreviewedDraft: true,
    unknownDatesNotArchived: true,
    recognitionCalls: calls,
  };
};
