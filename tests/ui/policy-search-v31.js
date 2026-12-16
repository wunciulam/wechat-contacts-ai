async page => {
  const assert=(ok,message)=>{if(!ok)throw Error(message);};
  const contact = page._follow.contacts[0];
  const sample = {
    id:"v31-policy-search", policyNumber:"0000000000092126", company:"样例公司",
    applicantId:contact.id, insuredId:contact.id, applicant:contact.remarkName, insured:contact.remarkName,
    productName:"保单专用查询示例",
    premium:"23000", status:"正式保单", paymentFrequency:"期交-年", paymentYears:"20年",
    effectiveDate:"2025-11-30", payments:[{date:"2026-11-30",amount:"23000",status:"未缴费"}]
  };
  contact.policies=[sample];
  page._follow.renewal.policies=[sample];
  await page.goto("__BASE_URL__/?view=policies");
  const trigger = page.getByRole("button",{name:"搜索保单",exact:true});
  const field = page.getByRole("searchbox",{name:"搜索保单号、险种",exact:true});
  for(const width of [1304,390]){
    await page.setViewportSize({width,height:844});
    for(const tab of ["全部保单","待续期保单"]){
      await page.getByRole("tab",{name:tab,exact:true}).click();
      assert(!(await field.count()),"默认不应渲染保单搜索输入框");
      await trigger.click();
      await field.waitFor();
      assert(await field.evaluate(el=>el===document.activeElement),"展开检索后未聚焦");
      await field.fill(contact.remarkName);
      await page.getByText(tab==="全部保单"?"暂无符合条件的保单":"暂无符合条件的待续期保单",{exact:true}).waitFor();
      await field.fill(sample.policyNumber);
      await page.getByText(sample.productName,{exact:true}).filter({visible:true}).first().waitFor();
      await page.getByRole("button",{name:"清除保单搜索",exact:true}).click();
      assert(await field.inputValue()==="","清除保单搜索按钮无效");
      await page.keyboard.press("Escape");
      await field.waitFor({state:"hidden"});
      await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "搜索保单");
    }
  }
  await page.setViewportSize({width:1304,height:880});
  return {testedWidths:[1304,390]};
};
