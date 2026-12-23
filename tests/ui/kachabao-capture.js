async (page) => {
  // Uses the same local fixture stack as the other two provider smoke tests.
  await page.keyboard.press("Escape");
  await page.getByRole("button", {name:/添加 \/ 导入/}).first().click();
  const add=page.getByRole("dialog",{name:"添加 / 导入",exact:true});
  const tab=add.getByRole("button",{name:"咔嚓保采集",exact:true});
  await tab.click();
  if(await tab.getAttribute("aria-pressed")!=="true")throw Error("source was not selected inside the shared add/import dialog");
  await add.getByText("咔嚓保保单",{exact:true}).waitFor();
  await add.getByRole("button",{name:"打开咔嚓保并采集",exact:true}).click();
  const d=page.getByRole("dialog",{name:"咔嚓保保单采集",exact:true});
  await d.getByText("未检测到可用的咔嚓保助手",{exact:true}).waitFor();
  if(await d.locator(".wb-capture-steps>li").count()!==3) throw Error("shared guide missing");
  const a=d.locator(".workspace-dialog-footer").getByRole("link",{name:"下载采集助手",exact:true});
  if(!/^\/downloads\/kachabao-capture-v\d+\.\d+\.\d+\.zip$/.test(await a.getAttribute("href")))throw Error("invalid packaged download");
  await d.getByText("已经有以前导出的文件",{exact:true}).click();
  await d.getByRole("button",{name:"选择官网 CSV",exact:true}).waitFor();
  await page.keyboard.press("Escape");
  return {passed:true};
};
