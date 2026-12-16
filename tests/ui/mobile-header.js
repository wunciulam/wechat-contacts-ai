async (page) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const inspectIconTargets = async (label) => {
    const metrics = await page.locator("button:visible").evaluateAll((buttons) =>
      buttons
        .map((button) => {
          const svg = button.querySelector(":scope > svg");
          if (!svg || button.innerText.trim()) return null;
          const target = button.getBoundingClientRect();
          const icon = svg.getBoundingClientRect();
          return {
            name:
              button.getAttribute("aria-label") ||
              button.getAttribute("title") ||
              button.textContent?.trim() ||
              "(unnamed)",
            width: Math.round(target.width * 10) / 10,
            height: Math.round(target.height * 10) / 10,
            offsetX:
              Math.round(
                ((icon.left + icon.width / 2) -
                  (target.left + target.width / 2)) *
                  10,
              ) / 10,
            offsetY:
              Math.round(
                ((icon.top + icon.height / 2) -
                  (target.top + target.height / 2)) *
                  10,
              ) / 10,
          };
        })
        .filter(Boolean),
    );
    const failures = metrics.filter(
      (item) =>
        item.width < 44 ||
        item.height < 44 ||
        Math.abs(item.offsetX) > 1 ||
        Math.abs(item.offsetY) > 1,
    );
    if (failures.length)
      throw Error(`${label}: icon targets are not centered\n${JSON.stringify(failures)}`);
    return metrics;
  };
  const assertCompactHeader = async (label) => {
    const header = await page.locator(".page-header-compact-mobile:visible").boundingBox();
    if (!header || header.height > 80)
      throw Error(`${label}: mobile secondary header is ${header?.height || 0}px tall`);
    return header;
  };
  const assertInlineSearch = async (label, name) => {
    const search = page.getByRole("searchbox", { name, exact: true });
    await search.waitFor();
    const box = await search.boundingBox();
    if (!box || box.width < 300)
      throw Error(`${label}: inline search row is only ${box?.width || 0}px wide`);
    return box;
  };

  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "联系人", exact: true }).last().click();
  if (await page.locator(".wb-contacts input[type=search]").count())
    throw Error("duplicate search in contact list");
  if (await page.locator(".page-header-compact-mobile .page-header-title:visible").count())
    throw Error("contact module repeats the page title on mobile");
  const contactHeader = await page.locator(".wb-mobile-filters").boundingBox();
  if (!contactHeader || contactHeader.height > 48) throw Error("unexpected contact filter height");
  const contactIconTargets = await inspectIconTargets("contacts");
  await page.screenshot({
    timeout: 30000,
    animations: "disabled",
    path: "output/ui-regression/mobile-contacts-header.png",
  });
  await page.getByRole("button",{name:"筛选与添加",exact:true}).click();
  const drawer = page.locator(".ui-navigation-drawer");
  const contactSearch = await drawer.getByRole("searchbox",{ name:"搜索联系人",exact:true }).locator("..").boundingBox();
  if (!contactSearch || contactSearch.height < 44) throw Error("drawer contact search unavailable");
  await page.screenshot({ timeout: 30000, animations: "disabled", path: "output/ui-regression/mobile-header-search.png" });
  await page.keyboard.press("Escape");
  await drawer.waitFor({state:"hidden"});
  await page.getByRole("button", { name: "保单", exact: true }).last().click();
  await page.getByRole("button", { name: "录入保单", exact: true }).waitFor();
  const policySearch = await assertInlineSearch(
    "policies",
    "搜索客户、保单号、险种",
  );
  if (await page.locator(".page-header-compact-mobile .page-header-title:visible").count())
    throw Error("policy module repeats the page title on mobile");
  const policyHeader = await assertCompactHeader("policies");
  const policyIconTargets = await inspectIconTargets("policies");
  await page.screenshot({ timeout: 30000, animations: "disabled", path: "output/ui-regression/mobile-policy-header.png" });
  await page
    .getByRole("searchbox", { name: "搜索客户、保单号、险种", exact: true })
    .fill("不存在的保单");
  await page.getByText("暂无符合条件的保单", { exact: true }).waitFor();
  await page.screenshot({
    timeout: 30000,
    animations: "disabled",
    path: "output/ui-regression/mobile-policy-no-results.png",
  });
  await page.getByRole("button", { name: "工作台", exact: true }).last().click();
  const title = page.locator(".followup-mobile-title");
  await title.waitFor();
  if (!(await title.isVisible()) || !(await title.innerText()).startsWith("跟进记录 ("))
    throw Error("workbench mobile title is missing");
  if (await page.locator(".page-header-compact-mobile .page-header-title:visible").count())
    throw Error("workbench repeats the page title on mobile");
  const actions = ["AI 设置", "导入录音", "导入聊天", "更新线索"];
  const mobileActions = [];
  for (const name of actions) {
    const button = page.getByRole("button", { name, exact: true });
    await button.waitFor();
    if (!(await button.isVisible())) throw Error(`mobile action is hidden: ${name}`);
    mobileActions.push(await button.boundingBox());
  }
  const headerTitle = await title.boundingBox();
  if (mobileActions.some(box => !box || Math.abs(box.y - mobileActions[0].y) > 2))
    throw Error("workbench actions are not on one row");
  if (mobileActions.at(-1).x + mobileActions.at(-1).width > 390)
    throw Error("workbench actions overflow the mobile viewport");
  if (Math.abs(headerTitle.y + headerTitle.height / 2 - mobileActions[0].y - mobileActions[0].height / 2) > 4)
    throw Error("workbench title is not aligned with the action row");
  const workbenchIconTargets = await inspectIconTargets("workbench");
  await page.screenshot({ timeout: 30000, animations: "disabled", path: "output/ui-regression/mobile-workbench-actions.png" });
  await page._openCustomerBoard();
  await page.getByRole("button", { name: "管理分类", exact: true }).waitFor();
  const categoryIconTargets = await inspectIconTargets("workbench categories");
  await page.screenshot({
    timeout: 30000,
    animations: "disabled",
    path: "output/ui-regression/mobile-workbench-categories.png",
  });
  await page.setViewportSize({ width: 700, height: 844 });
  for (const name of actions) {
    const button = page.getByRole("button", { name, exact: true });
    if (!(await button.isVisible())) throw Error(`tablet action is hidden: ${name}`);
  }
  if (!(await title.isVisible())) throw Error("workbench title is hidden at tablet width");
  const tabletBoxes = await Promise.all(actions.map(name => page.getByRole("button", { name, exact: true }).boundingBox()));
  if (tabletBoxes.some(box => !box || Math.abs(box.y - tabletBoxes[0].y) > 2))
    throw Error("workbench actions wrap at tablet width");
  await page.screenshot({ timeout: 30000, animations: "disabled", path: "output/ui-regression/tablet-workbench-actions.png" });
  await page.setViewportSize({ width: 1304, height: 880 });
  if (!(await page.locator(".page-header-title").isVisible()))
    throw Error("desktop workbench title is hidden");
  if (await page.locator(".followup-mobile-title:visible").count())
    throw Error("desktop workbench shows duplicate mobile title");
  const desktopBoxes = await Promise.all(actions.map(name => page.getByRole("button", { name, exact: true }).boundingBox()));
  if (desktopBoxes.some(box => !box || Math.abs(box.y - desktopBoxes[0].y) > 2))
    throw Error("desktop workbench actions wrap or are hidden");
  await page.screenshot({ timeout: 30000, animations: "disabled", path: "output/ui-regression/desktop-workbench-actions.png" });

  await page.setViewportSize({ width: 375, height: 812 });
  page._follow.contacts = [];
  page._follow.renewal.policies = [];
  await page.goto("__BASE_URL__/?view=contacts");
  await page.getByText("暂无联系人", { exact: true }).waitFor();
  if (await page.locator(".contact-list-empty-header:visible").count())
    throw Error("empty contacts still render a secondary toolbar");
  await page.screenshot({
    timeout: 30000,
    animations: "disabled",
    path: "output/ui-regression/mobile-empty-contacts.png",
  });

  await page.goto("__BASE_URL__/?view=policies");
  await page.getByText("暂无符合条件的保单", { exact: true }).waitFor();
  if (await page.locator(".policy-dashboard-page-header-empty:visible").count())
    throw Error("empty policy page still renders a separate action row");
  await page.locator(".mobile-header-policy-add").waitFor();
  if (
    (await page
      .locator(".page-header-compact-mobile")
      .getByRole("button", { name: "选择全部", exact: true })
      .count()) ||
    (await page
      .locator(".page-header-compact-mobile")
      .getByRole("button", { name: "搜索", exact: true })
      .count())
  )
    throw Error("empty policy header still renders selection or search");
  await page.getByRole("button", { name: "录入保单", exact: true }).waitFor();
  const emptyPolicyIconTargets = await inspectIconTargets("empty policies");
  await page.screenshot({
    timeout: 30000,
    animations: "disabled",
    path: "output/ui-regression/mobile-empty-policies.png",
  });

  return {
    passed: true,
    mobileSearchToggle: true,
    policyActionsRight: true,
    workbenchTitleAndFourActionsInline: true,
    compactHeaders: {
      contacts: contactHeader.height,
      policies: policyHeader.height,
      emptyPolicies: 0,
    },
    drawerContactSearch: contactSearch.width,
    inlineSearch: {
      policies: policySearch.width,
    },
    centeredTargets: {
      contacts: contactIconTargets.length,
      policies: policyIconTargets.length,
      workbench: workbenchIconTargets.length,
      categories: categoryIconTargets.length,
      emptyPolicies: emptyPolicyIconTargets.length,
    },
    emptyStateHeadersRemoved: true,
    tabletWidth: 700,
    desktopWidth: 1304,
  };
};
