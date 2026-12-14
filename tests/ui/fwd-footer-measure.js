async (page) => {
  const record = (id, name) => ({ key: `fwd-test:${id}`, customer: { company_id: "FWD", customer_internal_id: `ID${id}`, name: { zh_HK: name }, mobile_phone_number: { phone_number: "13800000002" } },
    coverage: { policy_id: id, company_id: "FWD", coverage_currency: "USD", inforce_date: "2026-01-01", mat_or_exp_date: "2046-01-01", coverage_status: { id: "1" },
      policy_owner: [{ customer_internal_id: `ID${id}`, name: { zh_HK: name }, mobile_phone_number: { phone_number: "13800000002" } }],
      coverage_insured: { customer_internal_id: `ID${id}`, name: { zh_HK: name }, mobile_phone_number: { phone_number: "13800000002" } },
      coverage_name: { name: { zh_HK: "頁腳測試保單" } }, coverage_premium: 1000, coverage_sum_insured: 50000, payment_mode: "Annually" }, detail: null });
  const records = [record("FWDFOOTER1", "陈女士"), record("FWDFOOTER2", "陈女士"), record("FWDFOOTER3", "示例客户")];
  const payload = { version: 1, status: { complete: true, count: records.length, total: records.length, finishedAt: "2026-12-14T03:00:00.000Z" }, records, failures: [] };
  const measure = async (label) => {
    const dialog = page.getByRole("dialog", { name: "FWD 保单导入", exact: true });
    await dialog.waitFor();
    const result = await dialog.evaluate(node => {
      const footer = node.querySelector(".fwd-import-footer");
      const body = node.querySelector("[data-dialog-body]") || node;
      const buttons = Array.from(footer.querySelectorAll("button")).map(button => {
        const box = button.getBoundingClientRect();
        return { text: (button.textContent || "").trim(), left: Math.round(box.left), right: Math.round(box.right), top: Math.round(box.top), height: Math.round(box.height), scrollWidth: button.scrollWidth, clientWidth: button.clientWidth, scrollHeight: button.scrollHeight, clientHeight: button.clientHeight };
      });
      const footerBox = footer.getBoundingClientRect(), bodyBox = body.getBoundingClientRect();
      const bulk = Array.from(body.querySelectorAll("button")).find(button => /批量合并到已有客户/.test(button.textContent || ""));
      const bulkBox = bulk?.getBoundingClientRect();
      return { buttons, rows: new Set(buttons.map(button => button.top)).size, bodyBottom: Math.round(bodyBox.bottom), footerTop: Math.round(footerBox.top), footerBottom: Math.round(footerBox.bottom),
        viewportHeight: window.innerHeight, viewportWidth: window.innerWidth, overflowX: document.documentElement.scrollWidth - window.innerWidth,
        bulkVisible: Boolean(bulk && bulkBox.width > 0 && bulkBox.height > 0), bulkText: (bulk?.textContent || "").trim(), bulkHeight: bulkBox ? Math.round(bulkBox.height) : 0,
        replaceInHeader: Boolean(node.querySelector("header button[aria-label=\"更换文件\"]")), replaceInFooter: buttons.some(button => button.text === "更换文件") };
    });
    return { label, ...result };
  };
  const results = [];
  for (const [label, viewport] of [["desktop-pending", { width: 1304, height: 880 }], ["mobile-pending", { width: 390, height: 844 }]]) {
    await page.setViewportSize(viewport);
    await page.evaluate(data => window.postMessage({ type: "FWD_IMPORT_PREVIEW", payload: data }, window.location.origin), payload);
    results.push(await measure(label));
    await page.screenshot({ timeout: 30000, animations: "disabled", path: `output/ui-regression/fwd-import-footer-${label}.png` });
    await page.keyboard.press("Escape");
  }
  const problems = results.flatMap(item => {
    const found = [];
    if (item.rows !== 1) found.push(item.label + ': footer rows=' + item.rows);
    if (item.overflowX > 1) found.push(item.label + ': overflowX=' + item.overflowX);
    const clipped = item.buttons.filter(button => button.scrollWidth > button.clientWidth + 1 || button.scrollHeight > button.clientHeight + 1);
    if (clipped.length) found.push(item.label + ': clipped ' + JSON.stringify(clipped));
    if (!item.replaceInHeader) found.push(item.label + ': replace-file action missing from header');
    if (item.replaceInFooter) found.push(item.label + ': replace-file action still in footer');
    return found;
  });
  await page.setViewportSize({ width: 1304, height: 880 });
  if (problems.length) throw Error(problems.join(' | '));
  return { passed: true, results };
};
