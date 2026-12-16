async (page) => {
  await page.setViewportSize({ width: 1304, height: 880 });
  const detail = page.getByRole("dialog", {
    name: "示例客户的客户详情",
    exact: true,
  });
  await detail.waitFor();
  await page.screenshot({
    animations: "disabled",
    path: "output/mobile-redesign-final/desktop-customer.png",
  });
  await page.keyboard.press("Escape");
  await detail.waitFor({ state: "hidden" });

  await page.goto("__BASE_URL__/?view=contacts");
  await page.locator(".contact-card").first().waitFor();
  await page.screenshot({
    animations: "disabled",
    path: "output/mobile-redesign-final/desktop-contacts.png",
  });
  const grid = await page
    .locator(".contact-card-grid")
    .evaluate((element) => getComputedStyle(element).gridTemplateColumns);
  if (grid.split(" ").length < 2) throw Error("desktop contacts collapsed to one column");

  await page.getByRole("heading", { name: "示例客户", exact: true }).click();
  await detail.waitFor();
  await detail.getByRole("tab", { name: "保单", exact: true }).click();
  await detail.locator("table").waitFor();
  await page.screenshot({
    animations: "disabled",
    path: "output/mobile-redesign-final/desktop-policies.png",
  });
  const table = await detail.locator("table").evaluate((element) => ({
    display: getComputedStyle(element).display,
    head: getComputedStyle(element.querySelector("thead")).display,
  }));
  if (table.display !== "table" || table.head !== "table-header-group")
    throw Error("desktop policy table was converted to cards");
  await page.keyboard.press("Escape");
  await detail.waitFor({ state: "hidden" });
  await page.getByRole("button", { name: /跟进工作台/ }).click();
  await page.getByRole("tab", { name: "客户分类", exact: true }).click();
  await page.getByRole("button", { name: "管理分类", exact: true }).waitFor();
  const categoryBoard = await page.locator(".category-board-columns").evaluate((board) => {
    const columns = Array.from(board.querySelectorAll(":scope > .category-sortable-column > [data-category-id], :scope > [data-category-id]"));
    return {
      layout: getComputedStyle(board).display,
      tracks: getComputedStyle(board).gridTemplateColumns.split(' ').length,
      gap: parseFloat(getComputedStyle(board).columnGap),
      clipped: board.scrollWidth > board.clientWidth + 1,
      firstRow: columns.slice(0, 3).map(column => column.getBoundingClientRect().top),
      width: board.getBoundingClientRect().width,
      columnWidths: columns.map((column) => column.getBoundingClientRect().width),
    };
  });
  if (
    categoryBoard.layout !== "grid" ||
    categoryBoard.tracks !== 3 ||
    categoryBoard.gap !== 16 ||
    categoryBoard.clipped ||
    categoryBoard.firstRow.some(top => Math.abs(top - categoryBoard.firstRow[0]) > 1) ||
    !categoryBoard.columnWidths.length ||
    categoryBoard.columnWidths.some(width =>
      Math.abs(width - (categoryBoard.width - 2 * categoryBoard.gap) / 3) > 1)
  )
    throw Error(`desktop category board changed: ${JSON.stringify(categoryBoard)}`);
  await page.screenshot({
    animations: "disabled",
    path: "output/mobile-redesign-final/desktop-categories.png",
  });
  return {
    passed: true,
    desktop: true,
    contactColumns: grid,
    policyTable: table,
    categoryBoard,
  };
};
