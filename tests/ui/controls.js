async (page) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.keyboard.press("Escape");
  await page.getByRole("button",{name:/添加 \/ 导入/}).click();
  await page.getByRole("dialog",{name:"添加 / 导入",exact:true}).getByRole("button",{name:"手动录入",exact:true}).click();
  const d = page.getByRole("dialog", { name: "添加 / 导入", exact: true });
  await d.getByRole("button", { name: "添加保单", exact: true }).click();
  const date = d.getByLabel("生效日期", { exact: true });
  await date.waitFor();
  const popup = d.getByRole("button", { name: "选择生效日期", exact: true });
  await popup.click();
  const calendar = page.getByRole("dialog", { name: "选择日期", exact: true });
  await calendar.waitFor();
  await calendar
    .getByRole("gridcell", { name: "2026-11-23", exact: true })
    .click();
  if ((await date.inputValue()) !== "2026-11-23")
    throw Error(
      "calendar did not commit real value " + (await date.inputValue()),
    );
  await popup.click();
  await page.keyboard.press("Escape");
  if ((await calendar.count()) || !(await d.isVisible()))
    throw Error("Escape closed parent or left calendar");
  await page.waitForTimeout(150);
  const status = d.getByRole("combobox", { name: "状态", exact: true });
  await status.click();
  await page.getByRole("option", { name: "待生效", exact: true }).click();
  if ((await status.innerText()) !== "待生效") throw Error("select value");
  // A real click dismisses any closing select popover before the keyboard opens the calendar.
  await date.click();
  await page.keyboard.press("ArrowDown");
  const keyboardCalendar = page.getByRole("dialog", {
    name: "选择日期",
    exact: true,
  });
  await keyboardCalendar.waitFor();
  await page.waitForFunction(
    () =>
      document
        .querySelector(".ui-calendar [data-active='true']")
        ?.getAttribute("data-date") === "2026-11-23",
  );
  await page.keyboard.press("ArrowRight");
  await page.waitForFunction(
    () =>
      document
        .querySelector(".ui-calendar [data-active='true']")
        ?.getAttribute("data-date") === "2026-11-24",
  );
  const keyboardState = await page.evaluate(() => ({
    tag: document.activeElement?.tagName,
    id: document.activeElement?.id,
    label: document.activeElement?.getAttribute("aria-label"),
    focused: document.activeElement?.getAttribute("data-date"),
    active: document.querySelector(".ui-calendar [data-active='true']")?.getAttribute("data-date"),
  }));
  await page.keyboard.press("Enter");
  let committed = "";
  for (let attempt = 0; attempt < 40; attempt++) {
    committed = await date.inputValue();
    if (committed === "2026-11-24") break;
    await page.waitForTimeout(25);
  }
  if (committed !== "2026-11-24")
    throw Error(
      "calendar keyboard did not commit: " +
        JSON.stringify({ value: committed, keyboardState }),
    );
  await popup.click();
  await page.getByRole("button", { name: "选择年月", exact: true }).click();
  await page
    .getByRole("spinbutton", { name: "年份", exact: true })
    .fill("2009");
  await page.getByRole("button", { name: "5月", exact: true }).click();
  await page.getByRole("gridcell", { name: "2009-05-19", exact: true }).click();
  if ((await date.inputValue()) !== "2009-05-19")
    throw Error("historical year selection");
  const sizes = {
    date: await date
      .locator("..")
      .evaluate((e) => e.getBoundingClientRect().height),
    select: await status.evaluate((e) => e.getBoundingClientRect().height),
  };
  if (sizes.date !== 38 || sizes.select !== 38)
    throw Error("control height drift");
  await popup.click();
  const bounds = await calendar.boundingBox();
  if (
    bounds.x < 0 ||
    bounds.y < 0 ||
    bounds.x + bounds.width > 1304 ||
    bounds.y + bounds.height > 880
  )
    throw Error(
      "calendar clipping: " +
        JSON.stringify({
          bounds,
          viewport: await page.evaluate(() => ({
            width: innerWidth,
            height: innerHeight,
          })),
        }),
    );
  await page.screenshot({timeout:30000,
    animations: "disabled",
    path: "output/ui-regression/calendar-desktop.png",
  });
  await page.keyboard.press("Escape");
  if(page._dialogs.length)throw Error("unexpected confirmation: "+page._dialogs.join(","));
  return {
    value: await date.inputValue(),
    status: await status.innerText(),
    sizes,
    calendarInsideViewport: true,
    errors,
  };
};
