async (page) => {
  await page.keyboard.press("Escape");
  const rail = page.locator(".wb-sidebar");
  const nav = rail.locator(".side-views > button");
  const checkNav = async () => {
    const rows = await nav.evaluateAll(nodes => nodes.map(node => ({
      title: node.querySelector("span")?.textContent,
      top: node.getBoundingClientRect().top, bottom: node.getBoundingClientRect().bottom,
    })));
    if (rows.map(r => r.title).join("/") !== "跟进工作台/全部联系人/保单管理" ||
        rows.slice(1).some((row, i) => row.top - rows[i].bottom < 6))
      throw Error("侧栏顺序变化或悬停区域过近：" + JSON.stringify(rows));
    if (await rail.getByText(/^(跟进分组|客户分类|跟进看板|分组看板)$/).count())
      throw Error("侧栏仍存在客户分类或看板入口");
  };
  const workbench = rail.getByRole("button",{name:/跟进工作台/});
  await workbench.hover();
  await checkNav();
  await workbench.click();
  await rail.getByRole("button",{name:/全部联系人/}).hover();
  await checkNav();
  await page.getByRole("tab",{name:"跟进线索",selected:true}).press("ArrowRight");
  await page.getByRole("tabpanel",{name:"跟进看板"}).waitFor();
  await page.getByRole("tab",{name:"跟进看板",selected:true}).press("ArrowLeft");
  await page.getByRole("tabpanel",{name:"跟进线索"}).waitFor();
  const home = page.locator(".followup-home-content");
  const now = home.locator(".followup-now");
  const reminders = home.locator(".followup-renewal");
  await reminders.waitFor();
  const left = await now.boundingBox(), right = await reminders.boundingBox();
  if (!left || !right || left.x + left.width > right.x || Math.abs(left.y - right.y)>1)
    throw Error("桌面待办与续费提醒没有并排对齐");
  // 1304px v25 comparison: a passing business test cannot certify a visual skin.
  const metrics = await page.evaluate(() => {
    const q = selector => document.querySelector(selector);
    const rect = selector => q(selector).getBoundingClientRect();
    const cards = selector => [...document.querySelectorAll(selector)].map(el => el.getBoundingClientRect());
    const stats = cards(".followup-stats>.followup-stat");
    const leads = cards(".followup-lead-columns>.followup-panel");
    const same = (arr, key) => Math.max(...arr.map(r=>r[key])) - Math.min(...arr.map(r=>r[key])) <= 1;
    const pair = rect(".followup-now");
    const side = rect(".wb-sidebar");
    return {
      width: innerWidth, side: side.width, firstX: pair.x, start: pair.y, taskWidth: pair.width,
      canvas: getComputedStyle(q(".followup-home-content")).backgroundColor,
      sidebar: getComputedStyle(q(".wb-sidebar .side-surface")).backgroundColor,
      gap: rect(".followup-renewal").x - pair.right,
      aligned: stats.length === 4 && leads.length === 3 &&
        same(stats,"top") && same(stats,"width") && same(leads,"top") && same(leads,"width") &&
        same([stats[0],pair,leads[0],rect(".followup-tabs [role=tab]")],"left") &&
        same([stats[3],rect(".followup-renewal"),leads[2]],"right"),
    };
  });
  if (metrics.width !== 1304 || metrics.side !== 196 || metrics.firstX !== 224 ||
      metrics.start !== 169 || Math.abs(metrics.taskWidth - 655)>1 ||
      Math.abs(metrics.gap - 16)>1 || !metrics.aligned ||
      metrics.canvas !== "rgb(255, 255, 255)" || metrics.sidebar !== "rgb(247, 249, 252)")
    throw Error("v25 工作台结构、对齐或底色偏离基线：" + JSON.stringify(metrics));
  for (const width of [375,390]) {
    await page.setViewportSize({width,height:width===375?812:844});
    await now.getByRole("button",{name:"续费提醒"}).click();
    await page.waitForFunction(()=>document.activeElement?.matches(".followup-renewal"));
    await reminders.getByRole("button",{name:"回到待办"}).click();
    await page.waitForFunction(()=>document.activeElement?.matches(".followup-now"));
    if(await home.evaluate(el=>el.scrollWidth>el.clientWidth+1)) throw Error("手机工作台横向溢出");
  }
  await page.setViewportSize({width:1304,height:880});
  return {passed:true,metrics};
}
