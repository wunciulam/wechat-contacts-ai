async (page) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const assert = (value, message) => {
    if (!value) throw Error(message);
  };
  const inviteCode = "MC-ABCDEF123456";
  const historyCode = "MC-654321FEDCBA";

  await page.route("**/rest/v1/rpc/can_invite_friends", (route) =>
    route.fulfill({ json: true }),
  );
  await page.route("**/rest/v1/rpc/create_invite_code", (route) =>
    route.fulfill({ json: inviteCode }),
  );
  await page.route("**/rest/v1/rpc/list_invite_codes", (route) =>
    route.fulfill({
      json: [
        {
          code: inviteCode,
          created_at: "2026-12-04T06:00:00Z",
          used_at: null,
          used_email: null,
        },
        {
          code: historyCode,
          created_at: "2026-12-03T06:00:00Z",
          used_at: "2026-12-03T07:30:00Z",
          used_email: "friend@example.test",
        },
      ],
    }),
  );

  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("__BASE_URL__/?view=contacts");
  await page.locator(".contact-card").first().waitFor();

  const contactSpacing = await page.evaluate(() => {
    const scroller = document.querySelector(".contact-list-scroll");
    const cards = Array.from(document.querySelectorAll(".contact-card"));
    const first = cards[0]?.getBoundingClientRect();
    const second = cards[1]?.getBoundingClientRect();
    return {
      gutter: parseFloat(getComputedStyle(scroller).paddingLeft),
      cardGap: first && second ? second.top - first.bottom : null,
    };
  });
  assert(contactSpacing.gutter === 16, "contact list gutter is not 16px");
  assert(
    contactSpacing.cardGap !== null &&
      Math.abs(contactSpacing.cardGap - 12) < 0.5,
    "contact cards do not use a 12px rhythm",
  );

  assert(
    (await page.locator(".contact-card-select:visible").count()) === 0,
    "contact checkboxes are visible before selection mode",
  );
  await page.screenshot({
    animations: "disabled",
    path: "output/mobile-redesign-final/01-contacts.png",
  });
  await page
    .getByRole("button", { name: "批量选择", exact: true })
    .click();
  await page.locator(".contact-batch-mobile").waitFor();
  const batch = await page.locator(".contact-batch-mobile").boundingBox();
  const firstCard = await page.locator(".contact-card").first().boundingBox();
  assert(
    batch &&
      firstCard &&
      batch.y + batch.height <= firstCard.y,
    "contact batch actions are not above the list",
  );
  const select = page.locator(".contact-card-select:visible").first();
  const selectBox = await select.boundingBox();
  const visualBox = await select.evaluate((element) => {
    const input = element.querySelector("input[type=checkbox]") || element;
    const box = input.getBoundingClientRect();
    return { width: `${Math.round(box.width)}px`, height: `${Math.round(box.height)}px` };
  });
  assert(
    selectBox && selectBox.width >= 44 && selectBox.height >= 44,
    "contact selection target is below 44px",
  );
  assert(
    visualBox.width === "16px" && visualBox.height === "16px",
    "contact selection box is visually oversized",
  );
  await page
    .getByRole("button", { name: "退出批量选择", exact: true })
    .click();

  await page.locator(".contact-card h3").first().click();
  const detail = page.getByRole("dialog", {
    name: "示例客户的客户详情",
    exact: true,
  });
  await detail.waitFor();
  const back = await detail.getByRole("button", { name: "返回" }).boundingBox();
  const name = await detail
    .getByRole("heading", { name: "示例客户", exact: true })
    .first()
    .boundingBox();
  assert(
    back && name && name.x >= back.x + back.width,
    "mobile customer title is not aligned after the back button",
  );
  await detail.getByRole("tab", { name: "跟进", exact: true }).click();
  const stage = detail.locator(".followup-stage-mobile");
  assert(
    (await stage.innerText()).includes("下一阶段\n待确认"),
    "unknown stage is not labelled as pending confirmation",
  );
  assert(
    !(await stage.innerText()).includes("已完成"),
    "unknown stage was incorrectly shown as completed",
  );
  await page.screenshot({
    animations: "disabled",
    path: "output/mobile-redesign-final/02-customer-followup.png",
  });

  await detail.getByRole("tab", { name: "保单", exact: true }).click();
  await detail.getByText(/共 3 份保单/).waitFor();
  const policyMetrics = await detail.evaluate((dialog) => {
    const view = dialog.querySelector(".customer-policy-view");
    const content = dialog.querySelector(".customer-policy-view .custom-scrollbar");
    const cards = dialog.querySelector(".policy-mobile-cards");
    const desktopTable = dialog.querySelector(".policy-mobile-table-wrap");
    return {
      viewHeight: getComputedStyle(view).height,
      viewOverflow: getComputedStyle(view).overflow,
      contentOverflow: getComputedStyle(content).overflow,
      cardCount: cards?.querySelectorAll(".policy-mobile-card").length || 0,
      width: cards?.clientWidth || 0,
      total: cards?.scrollWidth || 0,
      desktopTableDisplay: desktopTable
        ? getComputedStyle(desktopTable).display
        : null,
    };
  });
  assert(
    policyMetrics.viewOverflow === "visible" &&
      policyMetrics.contentOverflow === "visible" &&
      policyMetrics.cardCount === 3 &&
      policyMetrics.desktopTableDisplay === "none" &&
      policyMetrics.total <= policyMetrics.width + 1,
    "mobile policy cards still use an inner scroller",
  );
  await page.screenshot({
    animations: "disabled",
    path: "output/mobile-redesign-final/03-policies-top.png",
  });
  const policyBody = detail.locator("[data-dialog-body]");
  await policyBody.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await page.screenshot({
    animations: "disabled",
    path: "output/mobile-redesign-final/04-policies-bottom.png",
  });

  await detail.getByRole("tab", { name: "资料", exact: true }).click();
  await detail.getByText("自动保存", { exact: true }).waitFor();
  const autosave = await detail
    .getByText("自动保存", { exact: true })
    .boundingBox();
  assert(autosave && autosave.y + autosave.height <= 812, "autosave status is not visible");
  await page.screenshot({
    animations: "disabled",
    path: "output/mobile-redesign-final/05-profile.png",
  });

  await detail.getByRole("button", { name: "返回" }).click();
  await detail.waitFor({ state: "hidden" });
  await page.getByRole("button", { name: "工作台", exact: true }).click();
  await page.locator(".followup-stats").waitFor();
  assert(
    (await page.locator(".followup-panel-empty-mobile:visible").count()) === 0,
    "empty follow-up panels still duplicate the zero metrics",
  );
  await page.screenshot({
    animations: "disabled",
    path: "output/mobile-redesign-final/06-workbench.png",
  });

  await page.getByRole("button", { name: "我的", exact: true }).click();
  const accountPage = page.locator(".mobile-account-page");
  await accountPage.waitFor();
  assert(
    await page.locator(".mobile-bottom-nav").isVisible(),
    "mobile account page lost the bottom navigation",
  );
  assert(
    !(await page.getByRole("dialog", { name: "我的", exact: true }).count()),
    "mobile account page still opens as a fullscreen dialog",
  );
  assert(
    !(await page
      .locator('.mobile-app-header button[aria-label="返回"]:visible')
      .count()),
    "mobile account page still shows a back button",
  );
  await page.getByRole("button", { name: "邀请朋友", exact: true }).click();
  const invite = page.getByRole("dialog", {
    name: "邀请朋友",
    exact: true,
  });
  await invite.getByRole("button", { name: "生成邀请码", exact: true }).waitFor();
  assert(
    (await invite.locator(".invite-flow").evaluate((e) => getComputedStyle(e).display)) ===
      "none",
    "mobile invite flow repeats the step graphic",
  );
  await invite.getByRole("button", { name: "生成邀请码", exact: true }).click();
  await invite.getByLabel("邀请码", { exact: true }).waitFor();
  assert(
    (await invite.getByLabel("邀请码", { exact: true }).inputValue()) === inviteCode,
    "invite code was not generated",
  );
  const inviteLink = await invite
    .getByLabel("邀请链接", { exact: true })
    .inputValue();
  assert(
    inviteLink === "https://baobao-46d.pages.dev/#invite=" + inviteCode,
    "invite link does not match the generated code",
  );
  const inputFont = await invite
    .getByLabel("邀请链接", { exact: true })
    .evaluate((element) => getComputedStyle(element).fontSize);
  assert(Number.parseFloat(inputFont) >= 16, "invite input text is below 16px");
  await page.screenshot({
    animations: "disabled",
    path: "output/mobile-redesign-final/07-invite.png",
  });

  await invite.getByRole("button", { name: "历史记录", exact: true }).click();
  await invite.getByText(historyCode, { exact: true }).waitFor();
  const historyText = await invite.innerText();
  assert(historyText.includes("已使用"), "used invite status is missing from history");
  assert(
    historyText.includes("friend@example.test"),
    "used invite account is missing from history",
  );
  await page.screenshot({
    animations: "disabled",
    path: "output/mobile-redesign-final/08-invite-history.png",
  });

  const overflow = await page.evaluate(() => ({
    width: innerWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
  }));
  assert(
    overflow.document <= overflow.width && overflow.body <= overflow.width,
    "mobile page has horizontal overflow",
  );
  assert(errors.length === 0, errors.join("\n"));
  return {
    passed: true,
    mobile: true,
    contactTarget: selectBox,
    contactVisual: visualBox,
    stage: "待确认",
    policyCards: policyMetrics,
    contactSpacing,
    autosave: true,
    inviteCode,
    inviteLink,
    history: true,
    horizontalOverflow: 0,
  };
};
