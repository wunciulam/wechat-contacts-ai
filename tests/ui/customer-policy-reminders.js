async page => {
  const state=page._follow;
  const applicant = state.contacts[0];
  const add = (id, contact, productName, amount) => {
    const policy = {
      id, policyNumber:"fixture-" + id, productName, company:"示例公司", premium:amount,
      status:"正式保单", applicant:contact.remarkName, applicantId:contact.id,
      insured:applicant.remarkName, insuredId:applicant.id, effectiveDate:"2025-12-02",
      paymentFrequency:"期交-年", paymentYears:"20年",
      payments:[{date:"2026-12-02",amount,status:"未缴费"}],
    };
    contact.policies.push(policy);
    state.renewal.policies.push(policy);
  };
  add("caseA", applicant, "测试医疗保险", "2900");
  add("caseB", applicant, "测试重疾保险", "6800");
  add("caseC", state.contacts[1], "仅被保人关联", "3600");
  await page.reload();
  await page.getByRole("heading",{name:"示例客户",exact:true}).click();
  const dialog=page.getByRole("dialog",{name:"示例客户的客户详情",exact:true});
  await dialog.getByRole("tab",{name:"保单",exact:true}).click();
  const panel=dialog.getByRole("region",{name:"近期缴费及续保"});
  const options=panel.locator(".case-policy-option");
  await panel.waitFor();
  if(await options.count() !== 2 || (await panel.innerText()).includes("仅被保人关联"))
    throw Error("Unrelated policy reminder entered the applicant queue");
  const text=panel.getByLabel("提醒文案");
  await options.filter({hasText:"测试重疾保险"}).click();
  if(!(await text.inputValue()).includes("6,800.00"))throw Error("Reminder did not follow selection");
  await text.fill("自定义续期提示");
  await page.evaluate(() => Object.defineProperty(navigator,"clipboard",{
    configurable:true, value:{writeText:async value=>{window._caseCopy=value;}}
  }));
  await panel.getByRole("button",{name:"复制提醒",exact:true}).click();
  if(await page.evaluate(()=>window._caseCopy)!=="自定义续期提示")throw Error("Edited reminder was not copied");
  await panel.getByRole("button",{name:"标记已联系",exact:true}).click();
  await panel.getByRole("button",{name:"已联系",exact:true}).waitFor();
  const payment=state.renewal.policies.find(p=>p.id==="caseB").payments[0];
  if(!payment.contactedAt || payment.status!=="未缴费")throw Error("Contact and payment marks were conflated");
  await panel.getByRole("button",{name:"确认已缴费",exact:true}).click();
  await page.getByRole("dialog",{name:"确认本期已缴费"}).waitFor();
  await page.keyboard.press("Escape");
  if(await options.count()!==2)throw Error("Dismissed confirmation changed policy status");
  await page.setViewportSize({width:375,height:812});
  if(await dialog.evaluate(d=>d.querySelector("[data-dialog-body]").scrollWidth>d.clientWidth+1))
    throw Error("Customer reminder overflowed on mobile");
  return {passed:true,applicantOnly:true,distinctMarks:true,copyDraft:true};
}
