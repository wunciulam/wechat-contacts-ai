async (page) => {
  if (!/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::|\/)/.test("__BASE_URL__"))
    return { skipped: "preview data is only enabled on localhost" };
  await page.clock.setFixedTime(new Date("2026-12-05T04:00:00Z"));
  const metrics = [];
  for (const viewport of [{ width: 538, height: 767 }, { width: 375, height: 812 }]) {
    await page.setViewportSize(viewport);
    await page.goto("__BASE_URL__/?previewData=1&view=followups");
    const dated = page.getByRole("region", { name: "待办", exact: true });
    await dated.getByText("周五电话确认方案", { exact: true }).waitFor();
    await page.getByRole("region", { name: "自定义待办", exact: true }).waitFor();
    if (await page.getByText("之后有安排",{exact:true}).count()) throw Error("dated tasks still split");
    const geometry = await page.evaluate(() => {
      const root = document.querySelector(".wb-task-heading");
      const title = root.querySelector("h3");
      const create = root.querySelector(".wb-custom-add").getBoundingClientRect();
      const titleStyle = getComputedStyle(title);
      return {
        fontSize: titleStyle.fontSize, lineHeight: titleStyle.lineHeight,
        weight: titleStyle.fontWeight, create: [create.x, create.width, create.height],
        viewport: innerWidth, document: document.documentElement.scrollWidth,
        headings: [...document.querySelectorAll(".wb-task-group-heading h4")].map(el => el.textContent),
      };
    });
    if (geometry.create[2] < 44 || geometry.create[0] + geometry.create[1] > viewport.width ||
        geometry.document > geometry.viewport || geometry.fontSize !== "16px" || geometry.lineHeight !== "24px" ||
        geometry.weight !== "600" || geometry.headings.join("/") !== "待办/自定义待办") {
      throw Error(JSON.stringify({viewport, geometry}));
    }
    metrics.push(geometry);
    await page.screenshot({animations:"disabled",path:`output/ui-regression/workbench-task-groups-${viewport.width}.png`});
  }
  return {passed: true, metrics};
};
