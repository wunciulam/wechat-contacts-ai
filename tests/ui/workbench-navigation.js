async (page) => {
  await page.keyboard.press("Escape");
  await page.getByRole("button",{name:/跟进工作台/}).click();
  const home = page.locator(".followup-home-content");
  const now = home.locator(".followup-now");
  const reminders = home.locator(".followup-renewal");
  await reminders.waitFor();
  const left = await now.boundingBox(), right = await reminders.boundingBox();
  if (!left || !right || left.x + left.width > right.x || Math.abs(left.y - right.y)>1)
    throw Error("桌面待办与续费提醒没有并排对齐");
  for (const width of [375,390]) {
    await page.setViewportSize({width,height:width===375?812:844});
    await now.getByRole("button",{name:"续费提醒"}).click();
    await page.waitForFunction(()=>document.activeElement?.matches(".followup-renewal"));
    await reminders.getByRole("button",{name:"回到待办"}).click();
    await page.waitForFunction(()=>document.activeElement?.matches(".followup-now"));
    if(await home.evaluate(el=>el.scrollWidth>el.clientWidth+1)) throw Error("手机工作台横向溢出");
  }
  await page.setViewportSize({width:1304,height:880});
  return {passed:true};
}
