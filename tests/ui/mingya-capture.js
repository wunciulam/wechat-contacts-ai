async (page) => {
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page._follow.contacts = page._follow.contacts.map(contact => ({
    ...contact,
    tags: (contact.tags || []).filter(tag => tag !== "成交客户")
  }));
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /添加 \/ 导入/ }).click();
  const add = page.getByRole("dialog", { name: "添加 / 导入", exact: true });
  await add.getByRole("button", { name: "明亚采集", exact: true }).click();
  await add.getByRole("button", { name: "打开明亚并采集", exact: true }).click();
  const capture = page.getByRole("dialog", { name: "明亚保单采集", exact: true });
  await capture.getByText("需要安装一次采集助手", { exact: true }).waitFor();
  const downloadLinks = capture.getByRole("link", { name: "下载采集助手", exact: true });
  if (await downloadLinks.count() !== 1 || await capture.locator(".workspace-dialog-footer").getByRole("link", { name: "下载采集助手", exact: true }).count() !== 1) throw Error("install guide must offer one visible fixed download action without repetition");
  const directDownload = downloadLinks.first();
  await directDownload.waitFor();
  const fixedDownload = downloadLinks.last();
  await fixedDownload.waitFor();
  if (!(await directDownload.getAttribute("href"))?.includes("mingya-capture-extension-v1.5.5.zip"))
    throw Error("install guide must download the v1.5.5 package");
  if (await capture.getByRole("listitem").count() !== 7) throw Error("install guide must show seven visible steps");
  await page.keyboard.press("Escape");

  await page.evaluate(() => { document.documentElement.dataset.mingyaBridge = "1"; });
  await page.getByRole("button", { name: /添加 \/ 导入/ }).click();
  const addAgain = page.getByRole("dialog", { name: "添加 / 导入", exact: true });
  await addAgain.getByRole("button", { name: "明亚采集", exact: true }).click();
  await addAgain.getByRole("button", { name: "打开明亚并采集", exact: true }).click();
  const ready = page.getByRole("dialog", { name: "明亚保单采集", exact: true });
  await ready.waitFor();
  await page.evaluate(() => window.postMessage({
    type: "MINGYA_CAPTURE_STATUS",
    status: { phase: "waiting_login", message: "请在明亚工作台完成登录；登录后会自动打开「保单」并采集。" }
  }, window.location.origin));
  await ready.getByText("请在明亚工作台完成登录；登录后会自动打开「保单」并采集。", { exact: true }).waitFor();
  await page.evaluate(() => window.postMessage({
    type: "MINGYA_CAPTURE_STATUS",
    status: { phase: "collecting", message: "正在读取明亚保单和详情…", count: 1, total: 1, detailDone: 1, failed: 0 }
  }, window.location.origin));
  await ready.getByText("正在读取明亚保单", { exact: true }).waitFor();

  const payload = {
    version: 1,
    status: { complete: true, count: 1, total: 1, finishedAt: "2026-12-06T02:00:00.000Z" },
    records: [{
      list: {},
      detail: {
        policyIndexId: "auto-capture-1",
        policyCode: "AUTO-CAPTURE-001",
        insComName: "自动采集测试保险",
        productName: "自动采集测试保单",
        fee: 1000,
        totalFee: 20000,
        effectDate: "2026-01-01",
        policyState: "16",
        appntName: "自动采集客户",
        appnt: { name: "自动采集客户", cardNo: "AUTOID001", mobile: "13800000001" },
        insureds: [],
        beneficiaries: [],
        renewalBankName: "招商银行",
        renewalBankCode: "6225 1234 5678 9012",
        guaranteeEndDate: "2046-01-01",
        riskList: [{ mainRiskFlag: "01", insurancePeriod: 20, insurancePeriodUnit: "Y", payPeriod: 20, payPeriodUnit: "Y", prem: 1000, risk: { riskFlag: "重疾", riskName: "自动采集测试保单" } }]
      }
    }],
    failures: []
  };
  await page.evaluate(data => window.postMessage({ type: "MINGYA_IMPORT_PREVIEW", payload: data }, window.location.origin), payload);
  const preview = page.getByRole("dialog", { name: "明亚保单导入", exact: true });
  await preview.waitFor();
  await preview.getByText(/新增保单/).first().waitFor();
  if (await preview.getByRole("button", { name: "更换文件", exact: true }).count())
    throw Error("automatic capture still asks for a file replacement");
  await preview.getByText(/保单明细/).click();
  await preview.getByText("AUTO-CAPTURE-001", { exact: true }).waitFor();
  await page.screenshot({
    timeout: 30000,
    animations: "disabled",
    path: "output/ui-regression/mingya-capture-preview-desktop.png"
  });
  await page.keyboard.press("Escape");

  await page.evaluate(() => {
    delete document.documentElement.dataset.mingyaBridge;
    sessionStorage.removeItem("baobao-mingya-capture-resume");
  });
  await page.setViewportSize({ width: 375, height: 812 });
  await page
    .getByRole("button", { name: "筛选与添加", exact: true })
    .click();
  await page.getByRole("button", { name: /添加 \/ 导入/ }).click();
  const mobileAdd = page.getByRole("dialog", { name: "添加 / 导入", exact: true });
  await mobileAdd.getByRole("button", { name: "明亚采集", exact: true }).click();
  await mobileAdd.getByRole("button", { name: "打开明亚并采集", exact: true }).click();
  const mobileGuide = page.getByRole("dialog", { name: "明亚保单采集", exact: true });
  await mobileGuide.getByText("需要安装一次采集助手", { exact: true }).waitFor();
  const dialogBox = await mobileGuide.boundingBox();
  if (!dialogBox || Math.abs(dialogBox.x) > 1 || Math.abs(dialogBox.y) > 1 || Math.abs(dialogBox.width - 375) > 1 || Math.abs(dialogBox.height - 812) > 1)
    throw Error("mobile Mingya guide is not a fullscreen sheet");
  const actionBoxes = await mobileGuide
    .locator('button:visible,a[href]:visible,summary:visible')
    .evaluateAll(nodes => nodes.map(node => {
      const box = node.getBoundingClientRect();
      return { text: (node.textContent || node.getAttribute("aria-label") || "").trim(), width: box.width, height: box.height };
    }));
  const smallActions = actionBoxes.filter(item => item.width < 44 || item.height < 44);
  if (smallActions.length) throw Error("mobile touch targets below 44px: " + JSON.stringify(smallActions));
  const refreshBox = await mobileGuide.getByRole("button", { name: "安装好了，刷新并检测", exact: true }).boundingBox();
  const mobileDownloadLinks = mobileGuide.getByRole("link", { name: "下载采集助手", exact: true });
  if (await mobileDownloadLinks.count() !== 1 || await mobileGuide.locator(".workspace-dialog-footer").getByRole("link", { name: "下载采集助手", exact: true }).count() !== 1) throw Error("mobile install guide must keep one fixed download action");
  const directDownloadBox = await mobileDownloadLinks.first().boundingBox();
  const downloadAction = await mobileDownloadLinks.last().boundingBox();
  if (!refreshBox || !directDownloadBox || !downloadAction || downloadAction.y + downloadAction.height > 812)
    throw Error("mobile install actions are not fixed inside the viewport");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (overflow > 1) throw Error("mobile Mingya guide overflows horizontally by " + overflow + "px");
  await page.screenshot({
    timeout: 30000,
    animations: "disabled",
    path: "output/ui-regression/mingya-capture-guide-mobile.png"
  });
  if (errors.length) throw Error(errors.join("\n"));
  return { passed: true, installGuide: true, automaticPreview: true, mobileOverflow: overflow };
};
