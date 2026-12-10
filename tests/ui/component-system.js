async (page) => {
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.reload();
  await page.getByRole("heading", { name: "示例客户", exact: true }).click();

  const detail = page.getByRole("dialog", {
    name: "示例客户的客户详情",
    exact: true,
  });
  await detail.waitFor();
  await detail.getByRole("tab", { name: "跟进", exact: true }).click();

  const status = detail.getByRole("combobox", {
    name: "跟进状态",
    exact: true,
  });
  await status.click();
  const select = page.locator(".ui-select-options");
  await select.waitFor();
  const selectBox = await select.boundingBox();
  const triggerBox = await status.boundingBox();
  if (
    !selectBox ||
    !triggerBox ||
    Math.abs(selectBox.x - triggerBox.x) > 8 ||
    selectBox.y < triggerBox.y + triggerBox.height - 1 ||
    selectBox.y > triggerBox.y + triggerBox.height + 12
  )
    throw Error("mobile dialog select is not anchored to its trigger: " + JSON.stringify({ selectBox, triggerBox }));
  await page.screenshot({
    timeout: 30000,
    path: "output/ui-regression/component-select-mobile.png",
  });
  await page.keyboard.press("Escape");
  await select.waitFor({ state: "hidden" });
  if (!(await status.evaluate((element) => element === document.activeElement)))
    throw Error("select did not restore focus to its trigger");

  await detail.getByRole("tab", { name: "资料", exact: true }).click();
  const dateTrigger = detail.getByRole("button", {
    name: "选择生日",
    exact: true,
  });
  await dateTrigger.click();
  const calendar = page.locator(".ui-calendar");
  await calendar.waitFor();
  const calendarBox = await calendar.boundingBox();
  if (
    !calendarBox ||
    Math.abs(calendarBox.x - 12) > 1 ||
    Math.abs(calendarBox.x + calendarBox.width - 363) > 1 ||
    Math.abs(calendarBox.y + calendarBox.height - 800) > 1
  )
    throw Error("mobile date picker is not a stable bottom sheet: " + JSON.stringify(calendarBox));
  await page.screenshot({
    timeout: 30000,
    path: "output/ui-regression/component-date-mobile.png",
  });
  await page.keyboard.press("Escape");
  await calendar.waitFor({ state: "hidden" });

  await page.keyboard.press("Escape");
  await detail.waitFor({ state: "hidden" });
  await page.setViewportSize({ width: 1304, height: 880 });
  return {
    passed: true,
    selectBottomSheet: selectBox,
    dateBottomSheet: calendarBox,
  };
};
