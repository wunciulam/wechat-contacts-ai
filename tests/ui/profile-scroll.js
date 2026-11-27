async (page) => {
  const state = page._follow;
  state.contacts[0].remarkInfo = "资料滚动回归".repeat(120);
  state.contacts[0].progressHistory.push({
    id: "long-history",
    date: "2026-11-21",
    content:
      "这是一条很长的沟通记录。" +
      "客户说明了家庭情况、已有保障、预算顾虑和下次沟通安排。".repeat(24),
    completed: true,
  });
  await page.reload();
  await page.getByRole("heading", { name: "示例客户", exact: true }).click();
  const detail = page.getByRole("dialog", {
    name: "示例客户的客户详情",
    exact: true,
  });
  await detail.getByRole("tab", { name: "资料", exact: true }).click();
  await detail.getByLabel("详细描述", { exact: true }).waitFor();
  const body = detail.locator("[data-dialog-body]");
  const read = () =>
    detail.evaluate((dialog) => {
      const nodes = [
        ...(dialog.querySelectorAll(
          "[data-dialog-body], [data-contact-scroll], fieldset, .customer-inline-profile",
        ) || []),
      ];
      return nodes.map((element) => {
        const style = getComputedStyle(element);
        return {
          className: element.className,
          clientHeight: element.clientHeight,
          scrollHeight: element.scrollHeight,
          scrollTop: element.scrollTop,
          overflowY: style.overflowY,
        };
      });
    });
  const before = await read();
  const scrollable = before.find(
    (item) => item.scrollHeight > item.clientHeight + 1,
  );
  if (!scrollable) throw Error("profile has no constrained scroll area");
  const box = await body.boundingBox();
  if (!box) throw Error("profile body missing");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 900);
  await page.waitForTimeout(250);
  const afterWheel = await read();
  if (!afterWheel.some((item) => item.scrollTop > 0))
    throw Error(
      "profile wheel did not scroll " +
        JSON.stringify({ before, afterWheel, box }),
    );
  await body.evaluate((element) => {
    const target = [
      element,
      ...element.querySelectorAll("[data-contact-scroll], .customer-inline-profile"),
    ].find((item) => item.scrollHeight > item.clientHeight + 1);
    if (target) target.scrollTop = target.scrollHeight;
  });
  const description = await detail
    .getByLabel("详细描述", { exact: true })
    .boundingBox();
  const dialogBox = await detail.boundingBox();
  if (
    !description ||
    !dialogBox ||
    description.y + description.height > dialogBox.y + dialogBox.height
  )
    throw Error("profile bottom content is not reachable");
  await detail.getByRole("tab", { name: "跟进", exact: true }).click();
  const longRecord = detail.locator("#history-long-history");
  await longRecord.waitFor();
  const expand = longRecord.getByRole("button", {
    name: "展开全文",
    exact: true,
  });
  await expand.waitFor();
  const collapsed = await longRecord.evaluate((element) => {
    const text = element.querySelector(".expandable-text");
    return {
      clientHeight: text?.clientHeight || 0,
      scrollHeight: text?.scrollHeight || 0,
    };
  });
  if (collapsed.clientHeight >= collapsed.scrollHeight)
    throw Error("long history is not collapsed");
  await expand.click();
  const collapse = longRecord.getByRole("button", {
    name: "收起",
    exact: true,
  });
  await collapse.waitFor();
  const expanded = await longRecord.evaluate((element) => {
    const text = element.querySelector(".expandable-text");
    return {
      clientHeight: text?.clientHeight || 0,
      scrollHeight: text?.scrollHeight || 0,
    };
  });
  if (expanded.clientHeight < expanded.scrollHeight - 1)
    throw Error("long history did not expand");
  await collapse.click();
  await expand.waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await detail.getByRole("tab", { name: "资料", exact: true }).click();
  await detail.getByLabel("详细描述", { exact: true }).scrollIntoViewIfNeeded();
  const mobileDescription = await detail
    .getByLabel("详细描述", { exact: true })
    .boundingBox();
  if (
    !mobileDescription ||
    mobileDescription.x < 0 ||
    mobileDescription.x + mobileDescription.width > 390
  )
    throw Error("mobile profile overflows horizontally");
  return {
    wheelScrolled: true,
    profileBottomReachable: true,
    collapsibleHistory: true,
    mobile: true,
  };
};
