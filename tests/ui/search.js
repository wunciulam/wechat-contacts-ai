async (page) => {
  await page.setViewportSize({ width: 1304, height: 880 });
  const initial = page.locator("dialog:modal").first();
  if (await initial.isVisible()) {
    await page.keyboard.press("Escape");
    await initial.waitFor({state:"hidden"});
  }
  // The preceding mobile case leaves the drawer closed; wait for matchMedia to mount the rail.
  await page.locator(".wb-sidebar .global-search input").waitFor();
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
  const btn = name => page.getByRole("button", {name,exact:true});
  const search = page.getByRole("searchbox", {name:"搜索联系人",exact:true});
  const card = name => page.getByRole("dialog", {name:name+"的客户详情",exact:true});
  const option = name => page.getByRole("option", {name:new RegExp(name)});
  const assert = (ok,message) => { if (!ok) throw Error(message); };
  const shot = name => page.screenshot({animations:"disabled",path:"output/ui-regression/contact-search-"+name+".png"});
  page._follow.contacts[0].tags = ["示例专属"];
  Object.assign(page._follow.contacts[1], {phoneNumber:"138 1234 5678", wxid:"otherID", tags:["转介绍"]});
  await page.goto("__BASE_URL__/?view=contacts");
  const filtered = page.getByRole("checkbox",{name:"筛选标签：示例专属",exact:true});
  await filtered.check();
  assert(!await page.getByRole("heading",{name:"其他客户",exact:true}).count(),"tag did not filter");
  await search.fill("  ");
  assert(!await page.locator(".global-results").count(),"offered to create a blank name");
  await search.fill("不存在的客户");
  await btn("新增联系人「不存在的客户」").waitFor();
  assert(page._follow.contacts.length === 3, "created a contact on typing");
  await search.press("Escape");
  assert(!await search.inputValue(), "Escape did not clear global query");
  await search.fill("其 他");
  await option("其他客户").waitFor();
  await search.press("ArrowDown");
  await shot("desktop");
  await search.press("Enter");
  await card("其他客户").waitFor();
  await page.keyboard.press("Escape");
  await card("其他客户").waitFor({state:"hidden"});
  assert(await filtered.isChecked(), "opening an unrelated profile cleared active filters");
  await btn("收起侧栏").click();
  await btn("搜索联系人").click();
  await search.waitFor();
  assert(await search.evaluate(el=>el===document.activeElement), "collapsed sidebar did not focus global search");
  await btn("跟进工作台").click();
  await page._openCustomerBoard();
  assert(!await page.locator(".wb-board input[type=search]").count(), "duplicate board search");
  await btn("紧凑显示").click();
  await page.locator('.wb-board[data-compact=true]').waitFor();
  await search.fill("OTHERid");
  await option("其他客户").click();
  await card("其他客户").waitFor();
  await page.keyboard.press("Escape");
  await card("其他客户").waitFor({state:"hidden"});
  await btn("保单管理").click();
  await search.fill("13812345678");
  await option("其他客户").click();
  await card("其他客户").waitFor();
  await page.keyboard.press("Escape");
  await card("其他客户").waitFor({state:"hidden"});
  await btn("收起侧栏").click();
  await page.setViewportSize({width:390,height:844});
  await btn("筛选与添加").click();
  await search.fill("示 例");
  await option("示例客户").waitFor();
  await shot("mobile");
  await option("示例客户").click();
  await card("示例客户").waitFor();
  await page.keyboard.press("Escape");
  await card("示例客户").waitFor({state:"hidden"});
  assert(!await page.locator(".ui-navigation-drawer").count(), "mobile returned to the drawer");
  await page.locator(".mobile-bottom-nav button[aria-current=page]").getByText("保单",{exact:true}).waitFor();
  await page.setViewportSize({width:1304,height:880});
  await btn("搜索联系人").waitFor();
  await btn("展开侧栏").click();
  await search.waitFor();
  return { passed:true, metrics, unfilteredLookup:true, noDuplicate:true, mobileBack:true };
};
