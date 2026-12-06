async (page) => {
  if (!/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::|\/)/.test("__BASE_URL__"))
    return { skipped: "preview data is only enabled on localhost" };
  const assert = (value, message) => {
    if (!value) throw Error(message);
  };
  const readMetrics = (viewport) =>
    page.evaluate((label) => {
      const button = document.querySelector(".followup-future-toggle");
      const title = button?.querySelector(":scope > span");
      const summary = button?.querySelector(":scope > small");
      const section = button?.closest(".followup-future");
      const heading = section?.querySelector(":scope > div > h4");
      const icons = button
        ? [
            button.querySelector(":scope > svg:first-child"),
            button.querySelector(":scope > svg:last-child"),
          ]
        : [];
      const pick = (element) => {
        if (!element) return null;
        const box = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return {
          width: box.width,
          height: box.height,
          fontSize: style.fontSize,
          lineHeight: style.lineHeight,
          fontWeight: style.fontWeight,
          color: style.color,
        };
      };
      return {
        viewport: label,
        expanded: button?.getAttribute("aria-expanded"),
        button: pick(button),
        title: pick(title),
        summary: pick(summary),
        heading: pick(heading),
        icons: icons.map(pick),
        pageWidth: innerWidth,
        documentWidth: document.documentElement.scrollWidth,
      };
    }, viewport);
  const readModuleHeadings = () =>
    page.evaluate(() =>
      [...document.querySelectorAll(".followup-module-heading")].map((node) => {
        const title = node.querySelector("h3");
        const summary = node.querySelector(":scope > span");
        const icon = node.querySelector(":scope > svg");
        const pick = (element) => {
          if (!element) return null;
          const style = getComputedStyle(element);
          const box = element.getBoundingClientRect();
          return {
            text: element.textContent?.trim() || "",
            visible: box.width > 0 && box.height > 0,
            width: box.width,
            height: box.height,
            cssWidth: style.width,
            cssHeight: style.height,
            fontSize: style.fontSize,
            lineHeight: style.lineHeight,
            fontWeight: style.fontWeight,
          };
        };
        return {
          title: pick(title),
          summary: pick(summary),
          icon: pick(icon),
        };
      }),
    );

  await page.clock.setFixedTime(new Date("2026-12-05T04:00:00Z"));
  await page.setViewportSize({ width: 538, height: 767 });
  await page.goto("__BASE_URL__/?previewData=1&view=followups");
  await page.getByRole("heading", { name: "现在要处理", exact: true }).waitFor();

  const metrics = [];
  for (const viewport of [
    { width: 538, height: 767, name: "538x767" },
    { width: 375, height: 812, name: "375x812" },
  ]) {
    await page.setViewportSize({
      width: viewport.width,
      height: viewport.height,
    });
    await page.reload();
    await page.getByRole("heading", { name: "现在要处理", exact: true }).waitFor();
    const future = page.getByRole("button", { name: /之后有安排/ });
    await future.waitFor();
    assert(
      (await future.getAttribute("aria-expanded")) === "true",
      `${viewport.name}: future section is not initially expanded`,
    );
    await page.getByText("周五电话确认方案", { exact: true }).waitFor();

    const result = await readMetrics(viewport.name);
    assert(result.button?.height >= 44, `${viewport.name}: toggle target is below 44px`);
    assert(result.title?.fontSize === "16px", `${viewport.name}: title is not 16px`);
    assert(result.title?.lineHeight === "24px", `${viewport.name}: title line-height is not 24px`);
    assert(result.title?.fontWeight === "600", `${viewport.name}: title weight is not 600`);
    assert(result.summary?.fontSize === "14px", `${viewport.name}: summary is not 14px`);
    assert(result.summary?.lineHeight === "20px", `${viewport.name}: summary line-height is not 20px`);
    assert(result.heading?.fontSize === "14px", `${viewport.name}: group heading is not 14px`);
    assert(
      result.icons.length === 2 &&
        result.icons.every(
          (icon) => icon?.width === 20 && icon?.height === 20,
        ),
      `${viewport.name}: future icons are not 20x20px`,
    );
    assert(
      result.documentWidth <= result.pageWidth,
      `${viewport.name}: mobile page has horizontal overflow`,
    );
    const moduleHeadings = await readModuleHeadings();
    assert(
      moduleHeadings.length === 4 &&
        moduleHeadings.filter((heading) => heading.title?.visible).length >= 2,
      `${viewport.name}: workbench module headings are missing`,
    );
    for (const heading of moduleHeadings) {
      assert(
        heading.title?.fontSize === "16px" &&
          heading.title?.lineHeight === "24px" &&
          heading.title?.fontWeight === "600",
        `${viewport.name}: module title hierarchy differs at ${heading.title?.text}`,
      );
      assert(
        heading.icon?.cssWidth === "20px" &&
          heading.icon?.cssHeight === "20px",
        `${viewport.name}: module icon is not 20x20px at ${heading.title?.text}`,
      );
      if (heading.summary) {
        assert(
          heading.summary.fontSize === "14px" &&
            heading.summary.lineHeight === "20px",
          `${viewport.name}: module summary is not 14/20px at ${heading.title?.text}`,
        );
      }
    }
    metrics.push(result);
    await page.evaluate(() => {
      const scroller = document.querySelector(".followup-home-content");
      const section = document.querySelector(".followup-future");
      if (!scroller || !section) return;
      scroller.scrollTop +=
        section.getBoundingClientRect().top -
        scroller.getBoundingClientRect().top -
        8;
    });
    await page.screenshot({
      animations: "disabled",
      path: `output/ui-regression/workbench-future-expanded-${viewport.width}.png`,
    });
    const lastVisibleModule = page
      .locator(".followup-module-heading:visible")
      .last();
    await lastVisibleModule.scrollIntoViewIfNeeded();
    await page.screenshot({
      animations: "disabled",
      path: `output/ui-regression/workbench-module-headings-${viewport.width}.png`,
    });
  }

  return {
    passed: true,
    mobileInitiallyExpanded: true,
    firstUpcomingTaskVisible: true,
    moduleHeadings: true,
    metrics,
  };
};
