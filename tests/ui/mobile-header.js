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
  const more = page.getByRole("button", { name: "更多操作", exact: true });
  await more.waitFor();
  await more.click();
  await page.getByRole("button", { name: "AI 设置", exact: true }).waitFor();
  await page.screenshot({ timeout: 30000, animations: "disabled", path: "output/ui-regression/mobile-workbench-actions.png" });
  return { passed: true, mobileSearchToggle: true, policyActionsRight: true, workbenchActionsMenu: true };
};
