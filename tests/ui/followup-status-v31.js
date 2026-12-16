async page => {
  const [base] = page._follow.contacts;
  page._follow.contacts = [
    base,
    {...base, id:"legacy-followup-state", nickname:"历史联系人", remarkName:"历史联系人", followUpStatus:"contacted"},
    {...base, id:"idle-followup-state", nickname:"新建未跟进", remarkName:"新建未跟进", followUpStatus:undefined},
  ];
  await page.goto("__BASE_URL__/?view=contacts");
  const filters = page.getByRole("group",{name:"按跟进状态筛选"});
  await filters.waitFor();
  const labels = await filters.getByRole("button").allTextContents();
  if (labels.map(label=>label.trim()).join("|") !== "全部|跟进中|暂未跟进")
    throw Error("联系人状态筛选仍有多余分类: " + labels.join("|"));
  await filters.getByRole("button",{name:"暂未跟进",exact:true}).click();
  await page.getByText("历史联系人",{exact:true}).waitFor();
  await page.getByText("新建未跟进",{exact:true}).waitFor();
  if (await page.getByText(base.remarkName,{exact:true}).isVisible())
    throw Error("跟进中联系人误入暂未跟进");
  await page.getByText("历史联系人",{exact:true}).click();
  await page.getByRole("tab",{name:"跟进",exact:true}).click();
  const control = page.getByRole("combobox",{name:"跟进状态"});
  await control.waitFor();
  if ((await control.innerText()).trim() !== "暂未跟进")
    throw Error("旧数据没有对应在用状态");
  await control.click();
  if (await page.getByRole("option").count() !== 2)
    throw Error("联系人详情还可写入已停用状态");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await filters.getByRole("button",{name:"跟进中",exact:true}).click();
  await page.getByText(base.remarkName,{exact:true}).waitFor();
  if (await page.getByText("历史联系人",{exact:true}).count())
    throw Error("历史联系人混入跟进中");
  return {labels};
};
