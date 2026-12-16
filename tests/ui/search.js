async (page) => {
  await page.setViewportSize({ width: 1304, height: 880 });
  const initial = page.locator("dialog:modal").first();
  if (await initial.isVisible()) {
    await page.keyboard.press("Escape");
    await initial.waitFor({state:"hidden"});
  }
  const inputs = page.locator(".ui-input-shell:visible");
  if (!(await inputs.count())) throw Error("missing shared search");
  const metrics = await inputs.evaluateAll((nodes) =>
    nodes.map((e) => {
      const icon = e.querySelector("svg").getBoundingClientRect(),
        input = e.querySelector("input").getBoundingClientRect();
      return {
        gap: input.left - icon.right,
        height: e.getBoundingClientRect().height,
        expectedHeight: e.classList.contains("input-sm") ? 32 : 38,
      };
    }),
  );
  if (metrics.some((x) => x.gap < 8 || x.height !== x.expectedHeight))
    throw Error("search geometry " + JSON.stringify(metrics));
  const search = page.getByRole("searchbox",{name:"搜索联系人",exact:true});
  await search.fill("不存在的客户");
  if (
    await page.getByRole("heading", { name: "示例客户", exact: true }).count()
  )
    throw Error("search did not filter");
  await search.fill("");
  await page.screenshot({timeout:30000,
    animations: "disabled",
    path: "output/ui-regression/contact-search-desktop.png",
  });
  return { passed: true, metrics };
};
