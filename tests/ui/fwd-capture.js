async (page) => {
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const payload = {
    version: 1,
    status: { complete: true, count: 1, total: 1, finishedAt: "2026-12-08T03:00:00.000Z" },
    records: [{
      key: "fwd-test:FWDTEST001",
      customer: {
        company_id: "FWD",
        customer_internal_id: "FWDID001",
        name: { zh_HK: "測試客戶" },
        mobile_phone_number: { phone_number: "13800000002" },
        date_of_birth: "1990-01-01",
        gender: "M"
      },
      coverage: {
        policy_id: "FWDTEST001",
        company_id: "FWD",
        coverage_currency: "USD",
        inforce_date: "2026-01-01",
        mat_or_exp_date: "2046-01-01",
        coverage_status: { id: "1" },
        policy_owner: [{ customer_internal_id: "FWDID001", name: { zh_HK: "測試客戶" }, mobile_phone_number: { phone_number: "13800000002" } }],
        coverage_insured: { customer_internal_id: "FWDID001", name: { zh_HK: "測試客戶" }, mobile_phone_number: { phone_number: "13800000002" } },
        coverage_name: { name: { zh_HK: "自動采集測試保單" }, category: { name: { zh_HK: "壽險" } } },
        coverage_premium: 1000,
        coverage_sum_insured: 50000,
        payment_mode: "Annually"
      },
      detail: { info: { currency: "USD" }, premiumInfo: { insurance_levy: "1.2" }, policyInfo: { payment_term: "5 Pay" } }
    }],
    failures: []
  };
  await page.keyboard.press("Escape");
  await page.evaluate(() => { delete document.documentElement.dataset.fwdBridge; });
  await page.getByRole("button", { name: /添加 \/ 导入/ }).click();
  const add = page.getByRole("dialog", { name: "添加 / 导入", exact: true });
  if (await add.getByRole("button", { name: "Excel导入", exact: true }).count()) throw Error("Excel import entry must be removed");
  if (await add.getByRole("button", { name: "截图识别", exact: true }).count()) throw Error("image import entry must be removed");
  await add.getByRole("button", { name: "手动录入", exact: true }).waitFor();
  await add.getByRole("button", { name: "FWD 采集", exact: true }).click();
  await add.getByRole("button", { name: "打开 FWD 并采集", exact: true }).click();
  const guide = page.getByRole("dialog", { name: "FWD 保单采集", exact: true });
  await guide.getByText("未检测到 FWD 采集助手", { exact: true }).waitFor();
  const downloadLinks = guide.getByRole("link", { name: /下载.*采集助手/, exact: false });
  if (await guide.locator(".workspace-dialog-footer").getByRole("link", { name: "下载采集助手", exact: true }).count() !== 1) throw Error("FWD guide must offer the fixed direct download action");
  for (let i = 0; i < await downloadLinks.count(); i++) {
    if (!(await downloadLinks.nth(i).getAttribute("href"))?.includes("fwd-capture-extension-v1.1.6.zip")) throw Error("FWD download must use v1.1.6");
  }
  if (await guide.getByRole("listitem").count() !== 7) throw Error("FWD guide must show seven installation steps");
  if (await guide.getByRole("button", { name: "复制扩展管理地址", exact: true }).count()) throw Error("copy-address button must be removed");
  await guide.getByText("安装遇到问题？", { exact: true }).click();
  const extensionsButton = guide.getByRole("button", { name: "打开扩展管理页", exact: true });
  await extensionsButton.waitFor();
  await extensionsButton.click();
  await guide.getByText(/Chrome 不允许网页直接打开扩展管理页|已在新标签页打开扩展管理页/, { exact: false }).waitFor();
  await page.evaluate(() => { window.__fwdDialogKept = true; });
  await guide.getByRole("button", { name: "安装好了，重新检测", exact: true }).click();
  await Promise.race([
    guide.getByText("未检测到 FWD 采集助手", { exact: true }).waitFor(),
    guide.getByText("采集已准备", { exact: true }).waitFor()
  ]);
  if (!(await page.evaluate(() => window.__fwdDialogKept))) throw Error("recheck must not reload the whole page");
  await page.keyboard.press("Escape");

  // A leftover marker from a removed extension must not count as installed.
  await page.evaluate(() => {
    window.__testBridgeRespond = false;
    document.documentElement.dataset.fwdBridge = "1";
    window.addEventListener("message", event => {
      if (event.source !== window || event.origin !== window.location.origin || !window.__testBridgeRespond) return;
      if (event.data?.type === "FWD_BRIDGE_PING") window.postMessage({type: "FWD_BRIDGE_PONG"}, window.location.origin);
      if (event.data?.type === "FWD_CAPTURE_REQUEST" || event.data?.type === "FWD_CAPTURE_RETRY") {
        window.postMessage({type: "FWD_CAPTURE_STATUS", status: {phase: "waiting_login", message: "请在 FWD 完成登录"}}, window.location.origin);
        window.setTimeout(() => window.postMessage({type: "FWD_CAPTURE_STATUS", status: {phase: "collecting", message: "读取完成", count: 1, total: 1, detailDone: 1, failed: 0}}, window.location.origin), 300);
      }
      if (event.data?.type === "FWD_EXPORT_NOW") window.__testForcedExport = true;
    });
  });
  await page.getByRole("button", { name: /添加 \/ 导入/ }).click();
  const bridgeAdd = page.getByRole("dialog", { name: "添加 / 导入", exact: true });
  await bridgeAdd.getByRole("button", { name: "FWD 采集", exact: true }).click();
  await bridgeAdd.getByRole("button", { name: "打开 FWD 并采集", exact: true }).click();
  const stale = page.getByRole("dialog", { name: "FWD 保单采集", exact: true });
  await stale.getByText("未检测到 FWD 采集助手", { exact: true }).waitFor();
  if (await stale.getByText("采集已准备", { exact: true }).count()) throw Error("stale bridge marker must not count as installed");
  await page.evaluate(() => { window.__testBridgeRespond = true; });
  await stale.getByRole("button", { name: "安装好了，重新检测", exact: true }).click();
  await stale.getByText("采集已准备", { exact: true }).waitFor();
  await page.waitForFunction(() => window.__testForcedExport === true, { timeout: 10000 });
  if (await stale.getByText("未检测到 FWD 采集助手", { exact: true }).count()) throw Error("installed bridge must not show the install guide");
  await page.keyboard.press("Escape");

  await page.evaluate(data => window.postMessage({ type: "FWD_IMPORT_PREVIEW", payload: data }, window.location.origin), payload);
  const preview = page.getByRole("dialog", { name: "FWD 保单导入", exact: true });
  await preview.waitFor();
  await preview.getByText(/新增保单/).first().waitFor();
  await preview.locator("table").getByText("FWDTEST001", { exact: true }).waitFor();
  await preview.locator("table").getByRole("button", { name: "展开", exact: true }).first().click();
  const detailTable = preview.locator("table");
  await detailTable.getByText("保险征费", { exact: true }).waitFor();
  await detailTable.getByText(/US\$ 1,000\.00/).waitFor();
  await detailTable.getByText(/US\$ 1\.20/).waitFor();
  await detailTable.getByText("5年", { exact: true }).waitFor();
  await page.screenshot({ timeout: 30000, animations: "disabled", path: "output/ui-regression/fwd-capture-preview-desktop.png" });

  page._follow.contacts.push({
    ...page._follow.contacts[0],
    id: "same-name-chen",
    remarkName: "陈女士",
    nickname: "陈女士",
    phoneNumber: "138 0013 8000",
    policies: [],
  });
  await page.reload();
  await page.getByRole("button", { name: /添加 \/ 导入/ }).waitFor();
  const sameNamePayload = {
    ...payload,
    status: { ...payload.status, count: 1, total: 1 },
    records: [{
      ...payload.records[0],
      key: "fwd-test:FWDTEST002",
      customer: { ...payload.records[0].customer, customer_internal_id: "FWDID002", name: { zh_HK: "陈女士" } },
      coverage: {
        ...payload.records[0].coverage,
        policy_id: "FWDTEST002",
        coverage_number: 2,
        policy_owner: [{ ...payload.records[0].coverage.policy_owner[0], customer_internal_id: "FWDID002", name: { zh_HK: "陈女士" } }],
        coverage_insured: { ...payload.records[0].coverage.coverage_insured, customer_internal_id: "FWDID002", name: { zh_HK: "陈女士" } }
      }
    }]
  };
  await page.waitForFunction(() => document.documentElement.dataset.fwdImport === "1");
  await page.evaluate(data => window.postMessage({ type: "FWD_IMPORT_PREVIEW", payload: data }, window.location.origin), sameNamePayload);
  const issuePreview = page.getByRole("dialog", { name: "FWD 保单导入", exact: true });
  await issuePreview.getByText("同名联系人已存在，请确认归属", { exact: true }).first().waitFor();
  await issuePreview.getByText(/还有 1 位客户未选择归属/).waitFor();
  const footerRow = await issuePreview.locator(".fwd-import-footer").evaluate(node => {
    const buttons = Array.from(node.querySelectorAll("button")).map(button => {
      const box = button.getBoundingClientRect();
      return {top: Math.round(box.top), clipped: button.scrollWidth > button.clientWidth + 1};
    });
    return {count: buttons.length, rows: new Set(buttons.map(item => item.top)).size, clipped: buttons.some(item => item.clipped)};
  });
  if (footerRow.rows !== 1 || footerRow.clipped) throw Error("import footer actions must stay on one line without clipping: " + JSON.stringify(footerRow));
  // Replacing the file is a secondary action and lives in the title bar, not the footer.
  await issuePreview.getByRole("button", { name: "更换文件", exact: true }).waitFor();
  if (await issuePreview.locator(".fwd-import-footer").getByRole("button", { name: "更换文件", exact: true }).count()) throw Error("replace-file action must not be in the footer");
  const bulk = issuePreview.getByRole("button", { name: /批量合并到已有客户/, exact: false });
  await bulk.waitFor();
  await bulk.click();
  await page.waitForFunction(() => {
    const button = Array.from(document.querySelectorAll("button")).find(node => node.textContent?.includes("确认合并导入"));
    return Boolean(button && !button.disabled);
  });
  await page.keyboard.press("Escape");

  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole("button", { name: "筛选与添加", exact: true }).click();
  await page.getByRole("button", { name: /添加 \/ 导入/ }).click();
  const mobileAdd = page.getByRole("dialog", { name: "添加 / 导入", exact: true });
  if (await mobileAdd.getByRole("button", { name: "Excel导入", exact: true }).count()) throw Error("mobile Excel import entry must be removed");
  if (await mobileAdd.getByRole("button", { name: "截图识别", exact: true }).count()) throw Error("mobile image import entry must be removed");
  await mobileAdd.getByRole("button", { name: "FWD 采集", exact: true }).click();
  await mobileAdd.getByRole("button", { name: "打开 FWD 并采集", exact: true }).click();
  const mobileGuide = page.getByRole("dialog", { name: "FWD 保单采集", exact: true });
  await mobileGuide.getByText("未检测到 FWD 采集助手", { exact: true }).waitFor();
  const box = await mobileGuide.boundingBox();
  if (!box || Math.abs(box.x) > 1 || Math.abs(box.y) > 1 || Math.abs(box.width - 375) > 1 || Math.abs(box.height - 812) > 1)
    throw Error("mobile FWD guide is not a fullscreen sheet");
  const actions = await mobileGuide.locator('button:visible,a[href]:visible,summary:visible').evaluateAll(nodes => nodes.map(node => {
    const box = node.getBoundingClientRect();
    return { text: (node.textContent || node.getAttribute("aria-label") || "").trim(), width: box.width, height: box.height };
  }));
  const small = actions.filter(item => item.width < 44 || item.height < 44);
  if (small.length) throw Error("mobile FWD touch targets below 44px: " + JSON.stringify(small));
  const fixedDownload = mobileGuide.locator('.fwd-capture-footer a[download]').last();
  const downloadBox = await fixedDownload.boundingBox();
  if (!downloadBox || downloadBox.y + downloadBox.height > 812) throw Error("mobile FWD download action is outside viewport");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (overflow > 1) throw Error("mobile FWD guide overflows horizontally by " + overflow + "px");
  await page.screenshot({ timeout: 30000, animations: "disabled", path: "output/ui-regression/fwd-capture-guide-mobile.png" });
  await page.keyboard.press("Escape");
  await page.evaluate(data => window.postMessage({ type: "FWD_IMPORT_PREVIEW", payload: data }, window.location.origin), payload);
  const mobilePreview = page.getByRole("dialog", { name: "FWD 保单导入", exact: true });
  await mobilePreview.locator("article").getByText("FWDTEST001", { exact: true }).waitFor();
  const visibleTables = await mobilePreview.locator("table").evaluateAll(nodes => nodes.filter(node => node.offsetParent !== null).length);
  if (visibleTables) throw Error("mobile FWD preview must use cards instead of a visible table");
  const previewOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (previewOverflow > 1) throw Error("mobile FWD preview overflows horizontally by " + previewOverflow + "px");
  await page.screenshot({ timeout: 30000, animations: "disabled", path: "output/ui-regression/fwd-capture-preview-mobile.png" });
  if (errors.length) throw Error(errors.join("\n"));
  return { passed: true, installGuide: true, directDownload: true, importPreview: true, mobilePreviewCards: true, mobileOverflow: overflow };
};
