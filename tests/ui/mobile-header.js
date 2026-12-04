async (page) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "联系人", exact: true }).last().click();
  const search = page.getByRole("button", { name: "搜索", exact: true });
  await search.waitFor();
  if (await page.locator(".page-header-compact-mobile .page-header-title:visible").count())
    throw Error("contact module repeats the page title on mobile");
  await search.click();
  await page.getByRole("searchbox", { name: "搜索联系人", exact: true }).waitFor();
  await page.screenshot({ timeout: 30000, animations: "disabled", path: "output/ui-regression/mobile-header-search.png" });
  await page.getByRole("button", { name: "保单", exact: true }).last().click();
  await page.getByRole("button", { name: "录入保单", exact: true }).waitFor();
  if (await page.locator(".page-header-compact-mobile .page-header-title:visible").count())
    throw Error("policy module repeats the page title on mobile");
  await page.screenshot({ timeout: 30000, animations: "disabled", path: "output/ui-regression/mobile-policy-header.png" });
  await page.getByRole("button", { name: "工作台", exact: true }).last().click();
  const title = page.locator(".followup-mobile-title");
  await title.waitFor();
  if (!(await title.isVisible()) || !(await title.innerText()).startsWith("跟进记录 ("))
    throw Error("workbench mobile title is missing");
  if (await page.locator(".page-header-compact-mobile .page-header-title:visible").count())
    throw Error("workbench repeats the page title on mobile");
  // 手机断点：只保留高频操作（导入录音、导入聊天），其余进「更多操作」；
  // 桌面断点仍是原来的四项文字操作。
  const mobileActionNames = ["导入录音", "导入聊天", "更多操作"];
  const desktopActionNames = ["AI 设置", "导入录音", "导入聊天", "更新线索"];
  const actions = mobileActionNames;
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
  // 更多操作：AI 设置与更新线索收进底部弹层
  await page.getByRole("button", { name: "更多操作", exact: true }).click();
  const more = page.getByRole("dialog", { name: "更多操作", exact: true });
  await more.waitFor();
  for (const name of ["AI 设置", "更新线索"]) {
    if (!(await more.getByRole("button", { name, exact: true }).isVisible()))
      throw Error("more actions missing: " + name);
  }
  await page.screenshot({ timeout: 30000, animations: "disabled", path: "output/ui-regression/mobile-adaptation-more-actions.png" });
  await page.keyboard.press("Escape");
  await more.waitFor({ state: "hidden" });
  await page.screenshot({ timeout: 30000, animations: "disabled", path: "output/ui-regression/mobile-workbench-actions.png" });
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
  const desktopChecks = desktopActionNames;
  if (!(await page.locator(".page-header-title").isVisible()))
    throw Error("desktop workbench title is hidden");
  if (await page.locator(".followup-mobile-title:visible").count())
    throw Error("desktop workbench shows duplicate mobile title");
  const desktopBoxes = await Promise.all(desktopChecks.map(name => page.getByRole("button", { name, exact: true }).boundingBox()));
  if (desktopBoxes.some(box => !box || Math.abs(box.y - desktopBoxes[0].y) > 2))
    throw Error("desktop workbench actions wrap or are hidden");
  await page.screenshot({ timeout: 30000, animations: "disabled", path: "output/ui-regression/desktop-workbench-actions.png" });
  return { passed: true, mobileSearchToggle: true, policyActionsRight: true, workbenchTitleAndPrimaryActionsInline: true, mobileMoreSheet: true, tabletWidth: 700, desktopWidth: 1304 };
};