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
    const renewal = rect(".followup-renewal");
    const side = rect(".wb-sidebar");
    const coords = ({left,right,top,width,height}) => ({left,right,top,width,height});
    return {
      width: innerWidth, side: side.width, firstX: pair.x, start: pair.y, taskWidth: pair.width,
      canvas: getComputedStyle(q(".followup-home-content")).backgroundColor,
      sidebar: getComputedStyle(q(".wb-sidebar .side-surface")).backgroundColor,
      gap: renewal.left - pair.right,
      task: coords(pair), renewal: coords(renewal), leads: leads.map(coords),
      aligned: stats.length === 4 && leads.length === 3 &&
        same(stats,"top") && same(stats,"width") && same(leads,"top") &&
        same([pair,renewal],"top") && same(leads.slice(0,2),"width") &&
        same([stats[0],pair,leads[0],rect(".followup-tabs [role=tab]")],"left") &&
        same([pair,leads[1]],"right") && same([renewal,leads[2]],"left") &&
        same([stats[3],renewal,leads[2]],"right") && same([renewal,leads[2]],"width"),
      singleBorder: getComputedStyle(q(".followup-renewal")).borderTopWidth === "1px" &&
        !q(".followup-renewal > .followup-panel"),
    };
  });
  if (metrics.width !== 1304 || metrics.side !== 196 || metrics.firstX !== 224 ||
      metrics.start !== 169 || Math.abs(metrics.taskWidth - 655)>1 ||
      Math.abs(metrics.gap - 16)>1 || !metrics.aligned || !metrics.singleBorder ||
      metrics.canvas !== "rgb(255, 255, 255)" || metrics.sidebar !== "rgb(247, 249, 252)")
    throw Error("v25 工作台结构、对齐或底色偏离基线：" + JSON.stringify(metrics));
  const overview = home.locator(".followup-stats");
  const renewalCard = overview.getByRole("button",{name:/续期提醒/});
  if (await overview.getByText("今日待办",{exact:true}).count()) throw Error("今日待办概览仍存在");
  await overview.getByRole("button",{name:/逾期待办/}).click();
  const base = page.url();
  await renewalCard.click();
  const full = reminders.and(home.locator('[data-renewal-scope="all"]'));
  await full.waitFor();
  await full.getByText("近30天没有需要处理的续费",{exact:true}).waitFor();
  if (await home.getAttribute("data-queue") !== "renewals" ||
      await renewalCard.getAttribute("aria-pressed") !== "true" ||
      await now.count() || await home.locator(".followup-lead-columns").count() || page.url() !== base)
    throw Error("续期筛选与其他概览不一致");
  await home.getByRole("button",{name:"返回全部",exact:true}).click();
  await now.waitFor();
  const mobileMetrics = [];
  for (const width of [375,390]) {
    await page.setViewportSize({width,height:width===375?812:844});
    await renewalCard.click();
    await full.waitFor();
    if (await renewalCard.getAttribute("aria-pressed") !== "true" || await now.count())
      throw Error("手机续期筛选未生效");
    await renewalCard.click();
    await now.waitFor();
    await now.getByRole("button",{name:"续费提醒",exact:true}).click();
    await page.waitForFunction(()=>document.activeElement?.matches(".followup-renewal"));
    await reminders.getByRole("button",{name:"回到待办"}).click();
    await page.waitForFunction(()=>document.activeElement?.matches(".followup-now"));
    const measurement = await home.evaluate(el=>({
      viewport: innerWidth, width: el.clientWidth, scrollWidth: el.scrollWidth, documentWidth: document.documentElement.scrollWidth,
      columns: getComputedStyle(el.querySelector(".wb-queue-pair")).gridTemplateColumns,
    }));
    if(measurement.scrollWidth>measurement.width+1 || measurement.documentWidth>width ||
        measurement.columns.trim().split(/\s+/).length !== 1) throw Error("手机工作台横向溢出或未堆叠");
    mobileMetrics.push(measurement);
  }
  await page.setViewportSize({width:1304,height:880});
  return {passed:true,metrics,mobileMetrics,zeroRenewalsClears:true};
}
