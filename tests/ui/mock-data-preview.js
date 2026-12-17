async (page) => {
  if (!/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::|\/)/.test("__BASE_URL__"))
    return { skipped: "preview data is only enabled on localhost" };
  const assert = (value, message) => {
    if (!value) throw Error(message);
  };
  await page.clock.setFixedTime(new Date("2026-12-05T04:00:00Z"));
  await page.setViewportSize({ width: 512, height: 750 });
  await page.goto("__BASE_URL__/?previewData=1&view=contacts");
  await page.locator(".contact-card").first().waitFor();

  assert(
    (await page.locator(".contact-card").count()) === 6,
    "full preview did not load all customer fixtures",
  );
  const menuIcon = await page
    .getByRole("button", { name: "筛选与添加", exact: true })
    .locator("svg")
    .getAttribute("class");
  assert(menuIcon?.includes("lucide-menu"), "mobile menu is not a hamburger");
  const navGeometry = await page
    .locator(".mobile-bottom-nav>button")
    .evaluateAll((buttons) =>
      buttons.map((button) => {
        const box = button.getBoundingClientRect();
        const content = [...button.children].map((child) =>
          child.getBoundingClientRect(),
        );
        return {
          width: box.width,
          contentOffsetY:
            (Math.min(...content.map((item) => item.top)) +
              Math.max(...content.map((item) => item.bottom))) /
              2 -
            (box.top + box.height / 2),
        };
      }),
    );
  assert(
    navGeometry.length === 5 &&
      Math.max(...navGeometry.map((item) => item.width)) -
        Math.min(...navGeometry.map((item) => item.width)) <=
        1 &&
      navGeometry.every((item) => Math.abs(item.contentOffsetY) <= 1),
    `bottom navigation content is not centered: ${JSON.stringify(navGeometry)}`,
  );
  await page.screenshot({
    animations: "disabled",
    path: "output/mock-data-preview/01-contacts.png",
  });

  await page.getByRole("button", { name: "工作台", exact: true }).click();
  await page.getByRole("heading", { name: "最近要做的事情", exact: true }).waitFor();
  await page.screenshot({
    animations: "disabled",
    path: "output/mock-data-preview/02-workbench.png",
  });

  await page.getByRole("button", { name: "保单", exact: true }).click();
  await page.getByText("陈女士", { exact: true }).first().waitFor();
  await page.screenshot({
    animations: "disabled",
    path: "output/mock-data-preview/03-policies.png",
  });

  await page
    .getByRole("button", { name: "筛选与添加", exact: true })
    .click();
  await page.locator(".ui-navigation-drawer").waitFor();
  await page.screenshot({
    animations: "disabled",
    path: "output/mock-data-preview/04-filter-drawer.png",
  });

  return {
    passed: true,
    contacts: 6,
    menuIcon: "menu",
    navGeometry,
  };
};
