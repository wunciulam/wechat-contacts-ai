async (page) => {
  const assert = (value, message) => {
    if (!value) throw Error(message);
  };
  const size = async (locator) => locator.boundingBox();
  await page.setViewportSize({ width: 522, height: 750 });
  await page.goto("__BASE_URL__/?view=contacts");
  await page.locator(".contact-card").first().waitFor();

  const menuButton = page.getByRole("button", {
    name: "筛选与添加",
    exact: true,
  });
  assert(
    (await menuButton.locator("svg").getAttribute("class"))?.includes(
      "lucide-menu",
    ),
    "mobile menu does not use a hamburger icon",
  );
  await menuButton.click();
  const drawer = page.locator(".ui-navigation-drawer");
  await drawer.waitFor();
  const categorySection = drawer.locator(".sidebar-category-filters");
  const firstCategory = categorySection.locator(".sidebar-category-filter-row").first();
  const categoryBefore = {
    row: (await size(firstCategory)).height,
    heading: (await size(categorySection.locator(".sidebar-category-filter-heading"))).height,
  };
  const smallTargets = await drawer
    .locator("button:visible, input[type=checkbox]:visible, [role=button]:visible")
    .evaluateAll((elements) =>
      elements
        .map((element) => {
          // 公共 Checkbox 视觉为 16px，命中区由外层 label/行容器撑到 44px
          const target =
            element.matches('input[type=checkbox]')
              ? element.closest('label, .sidebar-tag-row, .sidebar-category-filter-row') || element
              : element;
          const box = target.getBoundingClientRect();
          return {
            name:
              element.getAttribute("aria-label") ||
              element.textContent?.trim() ||
              element.tagName,
            width: box.width,
            height: box.height,
          };
        })
        .filter((item) => item.width < 44 || item.height < 44),
    );
  assert(
    smallTargets.length === 0,
    `drawer has small touch targets: ${JSON.stringify(smallTargets)}`,
  );
  const tagActionOpacity = await drawer
    .locator(".sidebar-tag-actions")
    .first()
    .evaluate((element) => getComputedStyle(element).opacity);
  assert(tagActionOpacity === "1", "touch tag actions are still hover-only");
  assert(
    (await categorySection.getByRole("button", { name: /删除.*分类/ }).count()) === 0,
    "category filters still expose category deletion",
  );
  await firstCategory.click();
  const categoryAfter = {
    row: (await size(firstCategory)).height,
    heading: (await size(categorySection.locator(".sidebar-category-filter-heading"))).height,
  };
  assert(
    Math.abs(categoryBefore.row - categoryAfter.row) <= 1 &&
      Math.abs(categoryBefore.heading - categoryAfter.heading) <= 1,
    `category filter changes height after selection: ${JSON.stringify({ categoryBefore, categoryAfter })}`,
  );
  await page.screenshot({
    animations: "disabled",
    path: "output/ui-regression/mobile-category-filter.png",
  });
  await drawer.getByRole("button", { name: "关闭", exact: true }).click();
  await drawer.waitFor({ state: "hidden" });

  await page.getByRole("button", { name: "我的", exact: true }).last().click();
  const mobileAccount = page.locator(".mobile-account-page");
  await mobileAccount.waitFor();
  const aiButton = mobileAccount.getByRole("button", { name: "AI 设置", exact: true });
  await aiButton.waitFor();
  const aiIcon = aiButton.locator("svg").first();
  assert(
    (await aiIcon.getAttribute("class"))?.includes("lucide-sparkles"),
    "AI settings does not use an AI-specific icon",
  );
  await page.screenshot({
    animations: "disabled",
    path: "output/ui-regression/mobile-ai-icon.png",
  });
  await page.getByRole("button", { name: "工作台", exact: true }).last().click();
  await page.getByRole("button", { name: "添加", exact: true }).first().waitFor();

  const add = page.getByRole("button", { name: "添加", exact: true }).first();
  const addBox = await size(add);
  const navBox = await size(page.locator(".mobile-bottom-nav"));
  const navButtons = await page
    .locator(".mobile-bottom-nav>button")
    .evaluateAll((buttons) =>
      buttons.map((button) => {
        const box = button.getBoundingClientRect();
        const labelGroup = [...button.children]
          .filter((child) => child.tagName === "svg" || child.tagName === "SPAN")
          .map((child) => child.getBoundingClientRect());
        const groupTop = Math.min(...labelGroup.map((item) => item.top));
        const groupBottom = Math.max(...labelGroup.map((item) => item.bottom));
        return {
          name: button.getAttribute("aria-label") || button.textContent?.trim(),
          x: box.x,
          width: box.width,
          height: box.height,
          contentOffsetY:
            (groupTop + groupBottom) / 2 - (box.top + box.height / 2),
        };
      }),
    );
  const navWidths = navButtons.map((button) => button.width);
  assert(
    addBox &&
      navBox &&
      addBox.width >= 48 &&
      addBox.height >= 48 &&
      Math.abs(addBox.x + addBox.width / 2 - (navBox.x + navBox.width / 2)) <= 1,
    "center add button is not centered in the bottom navigation",
  );
  assert(
    navButtons.length === 5 &&
      Math.max(...navWidths) - Math.min(...navWidths) <= 1 &&
      navButtons.every(
        (button) =>
          button.height >= 44 && Math.abs(button.contentOffsetY) <= 1,
      ),
    `bottom navigation hit zones are not evenly distributed: ${JSON.stringify(navButtons)}`,
  );
  await add.click();
  const addSheet = page.getByRole("dialog", { name: "添加", exact: true });
  await addSheet.waitFor();
  const sheetBox = await size(addSheet);
  assert(
    sheetBox && Math.abs(sheetBox.y + sheetBox.height - 750) <= 1,
    "quick-add sheet is not anchored to the viewport bottom",
  );
  await page.screenshot({
    animations: "disabled",
    path: "output/ui-regression/mobile-quick-add.png",
  });
  await addSheet.getByRole("button", { name: "添加客户", exact: true }).click();
  const contactDialog = page.getByRole("dialog", { name: "添加 / 导入", exact: true });
  await contactDialog.waitFor();
  await contactDialog.getByText("备注名", { exact: false }).first().waitFor();
  assert(
    await contactDialog.getByRole("tab", { name: "手动录入", exact: true }).isVisible(),
    "manual customer entry is unavailable",
  );
  await page.screenshot({
    animations: "disabled",
    path: "output/ui-regression/mobile-manual-customer.png",
  });
  await contactDialog.getByRole("button", { name: "返回", exact: true }).click();
  await contactDialog.waitFor({ state: "hidden" });

  await add.click();
  const followupAddSheet = page.getByRole("dialog", { name: "添加", exact: true });
  await followupAddSheet.waitFor();
  await followupAddSheet
    .getByRole("button", { name: "记录跟进", exact: true })
    .click();
  const followupDialog = page.getByRole("dialog", {
    name: "快速记录跟进",
    exact: true,
  });
  await followupDialog.waitFor();
  const followupBox = await size(followupDialog);
  assert(
    followupBox &&
      Math.abs(followupBox.x) <= 1 &&
      Math.abs(followupBox.y) <= 1 &&
      Math.abs(followupBox.width - 522) <= 1 &&
      Math.abs(followupBox.height - 750) <= 1,
    `quick follow-up form is not fullscreen: ${JSON.stringify(followupBox)}`,
  );
  await followupDialog
    .getByRole("combobox", { name: "关联客户", exact: true })
    .click();
  await page.getByRole("option", { name: "示例客户", exact: true }).click();
  const followupText = "移动端快捷添加入口回归记录";
  await followupDialog.getByLabel("沟通结果", { exact: true }).fill(followupText);
  await page.screenshot({
    animations: "disabled",
    path: "output/ui-regression/mobile-quick-followup.png",
  });
  await followupDialog
    .getByRole("button", { name: "保存结果", exact: true })
    .click();
  await followupDialog.waitFor({ state: "hidden" });
  const followupSaved =
    page._follow.contacts
      .find((contact) => contact.id === "c1")
      ?.progressHistory?.some((record) => record.content === followupText) ||
    false;
  assert(followupSaved, "quick follow-up entry was not saved");

  await page.goto("__BASE_URL__/?view=policies");
  await page.locator(".policy-dashboard-page-header").waitFor();
  const topPolicyAdd = page.locator(".mobile-header-policy-add");
  const topBox = await size(topPolicyAdd);
  assert(topBox && topBox.y < 56, "record-policy action was not moved into the top mobile header");
  await topPolicyAdd.click();
  const policyDialog = page.getByRole("dialog", { name: "录入新保单", exact: true });
  await policyDialog.waitFor();
  const footerMetrics = await policyDialog.evaluate((element) => {
    const dialog = element.getBoundingClientRect();
    const child = element.firstElementChild.getBoundingClientRect();
    const footer = element.querySelector(".workspace-dialog-footer").getBoundingClientRect();
    return {
      viewportBottom: innerHeight,
      dialogBottom: dialog.bottom,
      childBottom: child.bottom,
      footerBottom: footer.bottom,
      footerHeight: footer.height,
    };
  });
  assert(
    Math.abs(footerMetrics.footerBottom - footerMetrics.viewportBottom) <= 1 &&
      Math.abs(footerMetrics.childBottom - footerMetrics.dialogBottom) <= 1,
    `policy form footer is not anchored to the bottom: ${JSON.stringify(footerMetrics)}`,
  );
  await page.screenshot({
    animations: "disabled",
    path: "output/ui-regression/mobile-policy-form-bottom.png",
  });
  await policyDialog.getByRole("button", { name: "返回", exact: true }).click();
  await policyDialog.waitFor({ state: "hidden" });

  page._follow.contacts = [];
  page._follow.renewal.policies = [];
  await page.goto("__BASE_URL__/?view=policies");
  await page.getByText("暂无符合条件的保单", { exact: true }).waitFor();
  assert(
    !(await page.locator(".policy-dashboard-page-header-empty").isVisible()),
    "single-action policy toolbar still occupies a separate row",
  );
  assert(
    await page.locator(".mobile-header-policy-add").isVisible(),
    "empty policy page lost its top record-policy action",
  );
  await page.screenshot({
    animations: "disabled",
    path: "output/ui-regression/mobile-empty-policies-top-action.png",
  });

  return {
    passed: true,
    aiIcon: "sparkles",
    categoryFilter: categoryBefore,
    categoryFilterStable: true,
    centerAddButton: addBox,
    bottomNavigation: navButtons,
    quickAddBottom: sheetBox,
    quickFollowup: { fullscreen: followupBox, saved: followupSaved },
    manualCustomer: true,
    policyHeaderActionTop: true,
    footerMetrics,
    singleActionRowRemoved: true,
  };
};
