async (page) => {
  const assert = (ok, message) => { if (!ok) throw Error(message); };
  const geometry = async (scope) =>
    page.evaluate((scope) => {
      // 手机与桌面可能同时渲染任务行，取实际可见的那一行
      const root = Array.from(document.querySelectorAll(".followup-task-row")).find(
        (row) => row.getBoundingClientRect().width > 0,
      );
      if (!root) return null;
      const rect = (sel) => root.querySelector(sel)?.getBoundingClientRect();
      const opacity = (sel) => {
        const el = root.querySelector(sel);
        return el ? Number(getComputedStyle(el).opacity) : null;
      };
      const overlaps = (a, b) =>
        Boolean(a && b && !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top));
      const date = rect(".followup-task-date time");
      const icon = rect(".followup-date-icon");
      const edit = rect(".followup-task-edit");
      const del = rect(".followup-task-delete");
      return {
        date, icon, edit, del,
        editOpacity: opacity(".followup-task-edit"),
        deleteOpacity: opacity(".followup-task-delete"),
        iconOpacity: opacity(".followup-date-icon"),
        overlaps: {
          editDate: overlaps(date, edit),
          iconDate: overlaps(date, icon),
          deleteEdit: overlaps(del, edit),
        },
        sizes: {
          editW: edit?.width ?? 0,
          delW: del?.width ?? 0,
        },
      };
    }, scope);

  const fixture = page._follow;
  fixture.contacts[0].progressHistory = [
    { id: "t-overlap", kind: "task", date: "2026-11-23", content: "核对保障表并回复保障缺口", completed: false },
  ];
  await page.setViewportSize({ width: 1304, height: 880 });
  await page.reload();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /跟进工作台/ }).first().click();
  await page.getByRole("tab", { name: "跟进线索", exact: true }).click();
  await page.locator(".followup-task-row").first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(500);

  const rest = await geometry("desktop");
  assert(rest, "workbench task row missing");
  assert(
    !rest.overlaps.editDate && !rest.overlaps.iconDate && !rest.overlaps.deleteEdit,
    "task row actions overlap the date text: " + JSON.stringify(rest.overlaps),
  );
  assert(rest.editOpacity === 0 && rest.deleteOpacity === 0, "hover-only task actions are visible at rest");
  await page.screenshot({
    animations: "disabled",
    path: "output/ui-regression/task-actions-rest.png",
  });

  const row = page.locator(".followup-task-row").first();
  await row.hover();
  await page.waitForTimeout(250);
  const hovered = await page.evaluate(() => {
    const row = document.querySelector(".followup-task-row");
    const edit = row?.querySelector(".followup-task-edit");
    const icon = row?.querySelector(".followup-date-icon");
    return {
      edit: edit ? Number(getComputedStyle(edit).opacity) : null,
      icon: icon ? Number(getComputedStyle(icon).opacity) : null,
    };
  });
  assert(hovered.edit === 1, "task edit action did not appear on hover");
  assert(hovered.icon === 1, "日期改期入口未在 hover 时出现");
  await page.screenshot({
    animations: "disabled",
    path: "output/ui-regression/task-actions-hover.png",
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: "工作台", exact: true }).last().click();
  await page.waitForTimeout(700);
  const mobile = await page.evaluate(() => {
    const row = Array.from(document.querySelectorAll(".followup-task-row")).find(
      (item) => item.getBoundingClientRect().width > 0,
    );
    if (!row) return null;
    const rect = (sel) => row.querySelector(sel)?.getBoundingClientRect();
    const date = rect(".followup-task-mobile-date");
    const more = rect(".followup-task-more");
    const actions = row.querySelector(".followup-task-actions");
    const overlaps = (a, b) =>
      Boolean(a && b && !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top));
    return {
      actionsHidden: actions ? getComputedStyle(actions).display === "none" : false,
      dateVisible: Boolean(date && date.width > 0),
      moreSize: more ? { w: more.width, h: more.height } : null,
      overlaps: overlaps(date, more),
    };
  });
  assert(mobile, "mobile task row missing");
  assert(mobile.actionsHidden, "mobile task row should use the compact more-menu, not inline actions");
  assert(mobile.dateVisible, "mobile task date is hidden");
  assert(mobile.moreSize && mobile.moreSize.w >= 44 && mobile.moreSize.h >= 44, "mobile task more button below 44px");
  assert(!mobile.overlaps, "mobile task date overlaps the more button");
  await page.screenshot({
    animations: "disabled",
    path: "output/ui-regression/task-actions-mobile.png",
  });
  await page.setViewportSize({ width: 1304, height: 880 });
  await page.goto("__BASE_URL__/");
  await page.waitForTimeout(800);
  return { taskRowActions: "ok" };
};
