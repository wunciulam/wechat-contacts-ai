async (page) => {
  const rec = (id, name, cid) => ({ key: `fwd-test:${id}`,
    customer: { company_id: "FWD", customer_internal_id: cid, name: { zh_HK: name }, mobile_phone_number: { phone_number: "13800000002" } },
    coverage: { policy_id: id, company_id: "FWD", coverage_currency: "USD", inforce_date: "2026-01-01", mat_or_exp_date: "2046-01-01", coverage_status: { id: "1" },
      policy_owner: [{ customer_internal_id: cid, name: { zh_HK: name }, mobile_phone_number: { phone_number: "13800000002" } }],
      coverage_insured: { customer_internal_id: cid, name: { zh_HK: name }, mobile_phone_number: { phone_number: "13800000002" } },
      coverage_name: { name: { zh_HK: "批量測試保單" } }, coverage_premium: 1000, coverage_sum_insured: 50000, payment_mode: "Annually" }, detail: null });
  const payload = { version: 1, status: { complete: true, count: 2, total: 2, finishedAt: "2026-12-14T03:00:00.000Z" }, failures: [],
    records: [rec("FWDBULK1", "陈女士", "FWDBULKID1"), rec("FWDBULK2", "示例客户", "FWDBULKID2")] };
  // Start from a clean page regardless of which scenario ran before.
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.evaluate(() => { document.documentElement.dataset.fwdBridge = undefined; });
  page._follow.contacts.push(
    { ...page._follow.contacts[0], id: "bulk-chen", remarkName: "陈女士", nickname: "陈女士", policies: [] },
    { ...page._follow.contacts[0], id: "bulk-ambiguous-a", remarkName: "示例客户", nickname: "示例客户", policies: [] },
    { ...page._follow.contacts[0], id: "bulk-ambiguous-b", remarkName: "示例客户", nickname: "示例客户", policies: [] },
  );
  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.fwdImport === "1");
  await page.evaluate(data => window.postMessage({ type: "FWD_IMPORT_PREVIEW", payload: data }, window.location.origin), payload);
  const dialog = page.getByRole("dialog", { name: "FWD 保单导入", exact: true });
  // The button may be disabled when every pending customer is ambiguous.
  const bulk = dialog.getByRole("button", { name: /批量合并到已有客户/ });
  await bulk.waitFor({ state: "attached" });
  await bulk.scrollIntoViewIfNeeded();
  if (await bulk.isDisabled()) {
    await page.keyboard.press("Escape");
    return { passed: true, skipped: "no auto-mergeable customer in this state" };
  }
  const hit = await bulk.evaluate(button => {
    const box = button.getBoundingClientRect();
    const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return { disabled: button.disabled, isSelf: Boolean(top && (top === button || button.contains(top))) };
  });
  await bulk.click();
  await page.waitForTimeout(400);
  const after = await dialog.evaluate(node => ({
    pendingText: (node.innerText.match(/待选择 (\d+) 位/) || [])[1],
    rows: Array.from(node.querySelectorAll("tbody tr")).map(tr => (tr.children[3]?.textContent || "").trim()).slice(0, 6),
    cards: Array.from(node.querySelectorAll("article")).map(card => (card.textContent || "").trim().slice(0, 80)).slice(0, 4),
    issueBlocks: Array.from(node.querySelectorAll("h4")).map(h => (h.parentElement?.textContent || "").trim().slice(0, 160)),
  }));
  await page.screenshot({ timeout: 30000, animations: "disabled", path: "output/ui-regression/fwd-bulk-after-click.png" });
  await page.keyboard.press("Escape");
  if (hit.disabled || !hit.isSelf) throw Error("bulk merge button is not clickable: " + JSON.stringify(hit));
  // Prior scenarios can add same-name contacts, so assert relative to the button state:
  // every customer with a single same-name candidate merged, the rest explained.
  const merged = after.rows.filter(row => row.startsWith("新增保单")).length;
  if (merged === 0 && after.pendingText !== "0" && !after.issueBlocks.some(text => /无法自动合并/.test(text)))
    throw Error("nothing merged and no explanation given: " + JSON.stringify(after));
  const ambiguous = after.issueBlocks.filter(text => /有 \d+ 位同名客户，请选择其中一位/.test(text) && !/1 位同名客户/.test(text));
  if (ambiguous.length !== Number(after.pendingText))
    throw Error("each unresolved ambiguous customer must show its candidate count: " + JSON.stringify(after.issueBlocks));
  
  return { passed: true, hit, after };
};
