async (page) => {
  // Simulate a page that loaded an older cached copy while the cloud copy has moved
  // on (for example another tab changed a tag). The import must adopt the cloud
  // contacts and continue instead of blocking with a mismatch error.
  const cloudTag = "云端新标签";
  const first = page._follow.contacts[0];
  first.tags = [...(first.tags || []), cloudTag];
  const payload = {
    version: 1,
    status: { complete: true, count: 1, total: 1, finishedAt: "2026-12-08T03:00:00.000Z" },
    records: [{
      key: "fwd-test:FWDMISMATCH1",
      customer: { company_id: "FWD", customer_internal_id: "FWDMISMATCHID1", name: { zh_HK: "測試客戶" }, mobile_phone_number: { phone_number: "13800000002" } },
      coverage: {
        policy_id: "FWDMISMATCH1", company_id: "FWD", coverage_currency: "USD",
        issue_date: "2026-01-01", inforce_date: "2026-01-01", paid_to_date: "2027-01-01",
        mat_or_exp_date: "2046-01-01", coverage_status: { id: "1" },
        policy_owner: [{ customer_internal_id: "FWDMISMATCHID1", name: { zh_HK: "測試客戶" }, mobile_phone_number: { phone_number: "13800000002" } }],
        coverage_insured: { customer_internal_id: "FWDMISMATCHID1", name: { zh_HK: "測試客戶" }, mobile_phone_number: { phone_number: "13800000002" } },
        coverage_name: { name: { zh_HK: "雲端不一致測試保單" } },
        coverage_premium: 1000, coverage_sum_insured: 50000, payment_mode: "Annually"
      },
      detail: { info: { currency: "USD" } }
    }],
    failures: []
  };
  await page.evaluate(() => { delete document.documentElement.fwdBridge; });
  await page.waitForFunction(() => document.documentElement.dataset.fwdImport === "1");
  await page.evaluate(data => window.postMessage({ type: "FWD_IMPORT_PREVIEW", payload: data }, window.location.origin), payload);
  const dialog = page.getByRole("dialog", { name: "FWD 保单导入", exact: true });
  await dialog.waitFor();
  await dialog.getByText(/新增保单/).first().waitFor();
  if (await dialog.getByText("云端与当前页面的客户资料不同", { exact: false }).count())
    throw Error("stale page must adopt cloud contacts instead of blocking the import");
  const adopted = await page.evaluate(() => {
    const list = JSON.parse(localStorage.getItem("wechat-contacts") || "[]");
    return (list[0]?.tags || []).includes("云端新标签");
  });
  if (!adopted) throw Error("cloud contacts were not adopted into the page");
  await page.keyboard.press("Escape");
  return { passed: true, adoptedCloudTag: true };
};
