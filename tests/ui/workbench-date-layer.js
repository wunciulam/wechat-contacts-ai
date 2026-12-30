async (page) => {
  const assert = (ok, msg) => { if (!ok) throw Error(msg); };
  const taskName = "检查模拟日期弹层";
  const c = page._follow.contacts[0], other = page._follow.contacts[1];
  c.progressHistory.push({ id: "date-layer-task", date: "", content: taskName, kind: "task", completed: false });
  for (let i = 0; i < 8; i++) page._follow.renewal.policies.push({
    id: "calendar-renew-" + i, policyNumber: "FIXTURE-DATE-" + i,
    company: "示例公司", productName: "测试续期提醒" + i, premium: "100",
    applicant: (i % 2 ? other : c).remarkName, insured: (i % 2 ? other : c).remarkName,
    applicantId: (i % 2 ? other : c).id, insuredId: (i % 2 ? other : c).id,
    effectiveDate: "2025-12-03", status: "正式保单", paymentFrequency: "期交-年", paymentYears: "20年",
    payments: [{date: "2026-12-03", amount: "100", status: "未缴费"}],
  });
  const cal = page.getByRole("dialog", {name:"选择日期", exact:true});
  const trigger = page.getByRole("button", {name:"改期：" + taskName, exact:true});
  const entry = "__BASE_URL__/?view=followups";
  const open = async () => {
    await page.goto(entry);
    await page.locator(".followup-renewal-group").first().waitFor();
    await trigger.click();
    await cal.getByRole("gridcell").last().waitFor();
    await page.waitForFunction(() => {
      const el = document.querySelector(".ui-calendar"), r = el?.getBoundingClientRect();
      return r && r.top >= 0 && r.bottom <= innerHeight + 1;
    });
  };
  const measure = async () => await cal.evaluate(el => {
    const r = el.getBoundingClientRect(), box = document.querySelector(".followup-renewal").getBoundingClientRect();
    const cells = [...el.querySelectorAll("[data-date]")];
    let overlap = 0, blocked = 0, visible = 0;
    for (const cell of cells) {
      const b = cell.getBoundingClientRect(), x = b.left + b.width/2, y = b.top + b.height/2;
      if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
      visible++;
      if (x > box.left && x < box.right && y > box.top && y < box.bottom) overlap++;
      if (!cell.contains(document.elementFromPoint(x, y))) blocked++;
    }
    return {total:cells.length, visible, overlap, blocked, x:r.x, y:r.y, right:r.right, bottom:r.bottom,
      width:r.width,height:r.height, viewport:[innerWidth,innerHeight], side:el.dataset.side};
  });
  const check = (m, full = true) => {
    assert(m.total === 42 && (full ? m.visible === 42 : m.visible > 0) && m.blocked === 0,
      "Calendar dates clipped or covered: " + JSON.stringify(m));
    assert(m.x >= 0 && m.y >= 0 && m.right <= m.viewport[0]+1 && m.bottom <= m.viewport[1]+1,
      "Calendar outside viewport: " + JSON.stringify(m));
  };
  await page.setViewportSize({width:1304,height:880});
  await open();
  const desktop = await measure();
  assert(desktop.overlap > 0, "Fixture must overlap the sticky renewal card");
  check(desktop);
  await page.screenshot({path:"output/ui-regression/workbench-date-layer-desktop.png",animations:"disabled"});
  await page.keyboard.press("Escape");
  await cal.waitFor({state:"hidden"});
  await page.waitForFunction(() => document.activeElement?.getAttribute("aria-expanded") === "false");

  await page.setViewportSize({width:820,height:440});
  await open();
  const short = await measure(); check(short,false);
  assert(short.side === "top" && short.right <= 820-15, "Did not flip away from lower/right edges");
  const scroller = page.locator(".followup-home-content");
  const before = await trigger.boundingBox();
  await scroller.evaluate(el => el.scrollBy(0, 54));
  await page.waitForFunction(y => {
    const btn = document.querySelector(".ui-date-control button[aria-expanded=true]");
    const cal = document.querySelector(".ui-calendar");
    if (!btn || !cal) return false;
    const a = btn.getBoundingClientRect(), b = cal.getBoundingClientRect();
    const gap = cal.dataset.side === "top" ? a.top-b.bottom : b.top-a.bottom;
    return a.top < y-10 && Math.abs(gap-6) < 2;
  },before.y);
  check(await measure(),false);
  await page.setViewportSize({width:820,height:300});
  // Keep the trigger in view while reducing available space to less than a whole calendar.
  await trigger.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => {
    const el = document.querySelector(".ui-calendar");
    if (!el) return false;
    const b = el.getBoundingClientRect();
    return b.top >= 0 && b.bottom <= innerHeight+1 && el.scrollHeight > el.clientHeight;
  });
  const landscape = await measure(); check(landscape,false);
  const lastDate = cal.getByRole("gridcell").last();
  const chosen = await lastDate.getAttribute("data-date");
  await lastDate.click();
  await cal.waitFor({state:"hidden"});
  await page.getByRole("region",{name:"待办",exact:true}).getByRole("checkbox",{name:"完成待办："+taskName,exact:true}).waitFor();
  assert(c.progressHistory.find(r => r.id === "date-layer-task").date === chosen, "Date not saved");

  await page.setViewportSize({width:390,height:844});
  await page.goto(entry);
  await page.getByRole("button",{name:taskName+"的更多操作",exact:true}).click();
  const menu = page.getByRole("dialog",{name:"待办操作",exact:true});
  await menu.getByRole("button",{name:/选择调整日期/}).click();
  await cal.getByRole("gridcell").last().waitFor();
  const mobile = await measure(); check(mobile);
  assert(await cal.evaluate(el => !!el.closest("dialog[open]")), "Calendar must stay in its owning modal");
  await page.screenshot({path:"output/ui-regression/workbench-date-layer-mobile.png",animations:"disabled"});
  await page.keyboard.press("Escape");
  await cal.waitFor({state:"hidden"}); assert(await menu.isVisible(),"Escape closed the owning dialog");
  await menu.getByRole("button",{name:/选择调整日期/}).click();
  const next = cal.getByRole("gridcell",{name:"2026-12-17",exact:true});
  await next.click();
  await menu.getByRole("button",{name:"保存日期",exact:true}).click();
  await menu.waitFor({state:"hidden"});
  assert(c.progressHistory.find(r => r.id === "date-layer-task").date === "2026-12-17","Mobile date not saved");
  return {passed:true,desktop,short,landscape,mobile};
};
