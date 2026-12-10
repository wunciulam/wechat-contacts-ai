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
            compactRow: Boolean(button.closest(".followup-header-row")),
          };
        })
        .filter(Boolean),
    );
    const failures = metrics.filter(
      (item) =>
        item.width < (item.compactRow ? 36 : 44) ||
        item.height < (item.compactRow ? 36 : 44) ||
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
  const contactSearch = await assertInlineSearch("contacts", "搜索联系人");
  if (await page.locator(".page-header-compact-mobile .page-header-title:visible").count())
    throw Error("contact module repeats the page title on mobile");
  const contactHeader = await assertCompactHeader("contacts");
  const contactIconTargets = await inspectIconTargets("contacts");
  await page.screenshot({
    timeout: 30000,
    animations: "disabled",
    path: "output/ui-regression/mobile-contacts-header.png",
  });
  await page.screenshot({ timeout: 30000, animations: "disabled", path: "output/ui-regression/mobile-header-search.png" });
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
  const headerRow = page.locator(".followup-header-row");
  await headerRow.waitFor();
  if (!(await page.getByRole("tab", { name: "跟进线索", exact: true }).isVisible()))
    throw Error("workbench mobile primary tab is missing");
  if (await page.locator(".followup-mobile-title").count())
    throw Error("workbench mobile title should be removed");
  if (await page.getByRole("button", { name: "AI 设置", exact: true }).count())
    throw Error("AI settings must not stay in the workbench header");
  const mobileActionsRow = page.locator(".followup-mobile-actions");
  const mobileActionNames = ["提醒规则", "导入录音", "导入聊天", "更新线索"];
  const mobileBoxes = [];
  const mobileBtn = (name) => page.locator(`.followup-mobile-actions button[aria-label="${name}"]:visible`).first();
  for (const name of mobileActionNames) {
    const button = mobileBtn(name);
    await button.waitFor();
    mobileBoxes.push(await button.boundingBox());
  }
  if (mobileBoxes.some(box => !box || Math.abs(box.y - mobileBoxes[0].y) > 2))
    throw Error("workbench mobile actions are not on one row");
  if (mobileBoxes.at(-1).x + mobileBoxes.at(-1).width > 390)
    throw Error("workbench mobile actions overflow the viewport");
  const workbenchIconTargets = await inspectIconTargets("workbench");
  await page.screenshot({ timeout: 30000, animations: "disabled", path: "output/ui-regression/mobile-workbench-actions.png" });
  await page.getByRole("tab", { name: "客户分类", exact: true }).click();
  await page.getByRole("button", { name: "管理分类", exact: true }).waitFor();
  const categoryIconTargets = await inspectIconTargets("workbench categories");
  await page.screenshot({
    timeout: 30000,
    animations: "disabled",
    path: "output/ui-regression/mobile-workbench-categories.png",
  });
  await page.getByRole("tab", { name: "跟进线索", exact: true }).click();
  await page.getByRole("button", { name: "提醒规则", exact: true }).first().waitFor();
  await page.setViewportSize({ width: 700, height: 844 });
  if (!(await page.getByRole("tab", { name: "跟进线索", exact: true }).isVisible()))
    throw Error("workbench tabs are hidden at tablet width");
  for (const name of mobileActionNames) {
    const button = mobileBtn(name);
    if (!(await button.count())) throw Error(`tablet action is hidden: ${name}`);
  }
  const tabletBoxes = await Promise.all(mobileActionNames.map(name => mobileBtn(name).boundingBox()));
  if (tabletBoxes.some(box => !box || Math.abs(box.y - tabletBoxes[0].y) > 2))
    throw Error("workbench actions wrap at tablet width");
  await page.screenshot({ timeout: 30000, animations: "disabled", path: "output/ui-regression/tablet-workbench-actions.png" });
  await page.setViewportSize({ width: 1304, height: 880 });
  if (!(await page.getByRole("tab", { name: "跟进线索", exact: true }).isVisible()))
    throw Error("desktop workbench primary tab is hidden");
  if (await page.locator(".followup-mobile-title:visible").count())
    throw Error("desktop workbench shows duplicate mobile title");
  if (!(await page.locator(".followup-header-actions").getByRole("button", { name: "更新线索", exact: true }).isVisible()))
    throw Error("desktop workbench primary action is hidden");
  if (!(await page.locator(".followup-rules-action").isVisible()))
    throw Error("desktop workbench settings action is hidden");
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
    inlineSearch: {
      contacts: contactSearch.width,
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
