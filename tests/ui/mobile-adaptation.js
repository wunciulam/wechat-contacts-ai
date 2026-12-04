async (page) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));

  // 用 CDP 模拟触屏（hover:none / pointer:coarse），确保 hover 降级样式生效
  try {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setEmulatedMedia", {
      media: "screen",
      features: [
        { name: "hover", value: "none" },
        { name: "pointer", value: "coarse" },
      ],
    });
  } catch (e) {}

  const measure = () =>
    page.evaluate(() => {
      const vw = innerWidth;
      const vh = innerHeight;
      const visible = (el) => {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return (
          r.width > 1 &&
          r.height > 1 &&
          cs.visibility !== "hidden" &&
          cs.display !== "none"
        );
      };
      const describe = (el) => {
        const r = el.getBoundingClientRect();
        return {
          tag: el.tagName.toLowerCase(),
          cls: (typeof el.className === "string" ? el.className : "").slice(0, 80),
          label: (el.getAttribute("aria-label") || el.innerText || el.value || "")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 24),
          w: Math.round(r.width),
          h: Math.round(r.height),
        };
      };
      const clickSel =
        'a[href],button,[role="button"],[role="tab"],[role="menuitem"],[role="option"],[role="switch"],input[type="checkbox"],input[type="radio"],select,[role="combobox"],[tabindex]:not([tabindex="-1"])';
      const all = [...document.querySelectorAll(clickSel)].filter(visible);
      const small = all.map(describe).filter((x) => x.w < 44 || x.h < 44);
      const inputs = [
        ...document.querySelectorAll(
          'input:not([type="checkbox"]):not([type="radio"]):not([type="hidden"]),textarea,select',
        ),
      ]
        .filter(visible)
        .map((el) => ({ ...describe(el), fontSize: parseFloat(getComputedStyle(el).fontSize) }));
      const smallFonts = inputs.filter((x) => x.fontSize < 16);
      const hScroll = [...document.querySelectorAll("*")]
        .filter((el) => {
          const cs = getComputedStyle(el);
          return (
            (cs.overflowX === "auto" || cs.overflowX === "scroll") &&
            el.scrollWidth - el.clientWidth > 2 &&
            el.clientWidth > 0
          );
        })
        .map(describe);
      const hoverOnly = all
        .filter((el) => {
          let n = el;
          for (let i = 0; i < 4 && n; i++, n = n.parentElement) {
            if (parseFloat(getComputedStyle(n).opacity) === 0) return true;
          }
          return false;
        })
        .map(describe);
      return {
        vw,
        vh,
        overflow: document.documentElement.scrollWidth - vw,
        small,
        smallFonts,
        hScroll,
        hoverOnly,
        tables: [...document.querySelectorAll("table")].filter(visible).length,
      };
    });

  const assertClean = async (name) => {
    const m = await measure();
    if (m.overflow > 0) throw Error(name + " 横向溢出 " + m.overflow + "px");
    if (m.hScroll.length)
      throw Error(name + " 存在横向滚动容器：" + m.hScroll.map((x) => x.cls || x.tag).join(" | "));
    if (m.tables > 0) throw Error(name + " 仍有表格（应改卡片）");
    if (m.small.length)
      throw Error(
        name + " 可点击元素小于 44×44：" +
          m.small.map((x) => x.tag + ":" + x.label + "(" + x.w + "×" + x.h + ")").join(" | "),
      );
    if (m.smallFonts.length)
      throw Error(
        name + " 输入框字号小于 16px：" +
          m.smallFonts.map((x) => x.label + "(" + x.fontSize + "px)").join(" | "),
      );
    if (m.hoverOnly.length)
      throw Error(
        name + " 存在 hover 才可见的可点击元素：" +
          m.hoverOnly.map((x) => x.tag + ":" + x.label).join(" | "),
      );
    return m;
  };
  const shot = (name) =>
    page.screenshot({ timeout: 30000, animations: "disabled", path: "output/ui-regression/" + name + ".png" });

  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("__BASE_URL__/");
  await page.getByRole("heading", { name: "示例客户", exact: true }).waitFor();
  page._follow.categories = [
    { id: "a", name: "重点跟进", color: "#f59e0b" },
    { id: "b", name: "老客户", color: "#16a34a" },
  ];
  page._follow.contacts[0].categoryIds = ["a"];
  page._follow.contacts[1].categoryIds = ["b"];
  await page.reload();
  await page.getByRole("heading", { name: "示例客户", exact: true }).waitFor();
  await page.waitForTimeout(600);

  // 联系人：单列卡片、无截断、无横向溢出
  await assertClean("联系人");
  const cardGrid = await page.locator(".contact-card-grid").evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(" ").length);
  if (cardGrid !== 1) throw Error("联系人卡片手机未单列：" + cardGrid);
  const nameClipped = await page.getByRole("heading", { name: "示例客户", exact: true }).evaluate((e) => e.scrollWidth > e.clientWidth + 1);
  if (nameClipped) throw Error("联系人主信息被截断");
  await shot("mobile-adaptation-contacts");

  // 筛选：外层只有搜索 + 筛选按钮；条件在底部弹层；已选渲染为可移除 Tag
  const filterButton = page.getByRole("button", { name: /^筛选/ }).first();
  await filterButton.click();
  const sheet = page.getByRole("dialog", { name: "筛选条件", exact: true });
  await sheet.waitFor();
  const sheetBox = await sheet.evaluate((e) => {
    const r = e.getBoundingClientRect();
    return { bottom: r.bottom, vh: innerHeight, w: r.width, vw: innerWidth };
  });
  if (Math.abs(sheetBox.bottom - sheetBox.vh) > 1 || Math.abs(sheetBox.w - sheetBox.vw) > 1)
    throw Error("筛选弹层未贴底铺满");
  await assertClean("筛选弹层");
  await sheet.getByLabel("筛选标签：成交客户", { exact: true }).check();
  await sheet.getByLabel("筛选分类：老客户", { exact: true }).check();
  await shot("mobile-adaptation-filter-sheet");
  await sheet.getByRole("button", { name: /^完成/ }).click();
  await sheet.waitFor({ state: "hidden" });
  const chips = await page.locator(".mobile-filter-chips .ui-tag-remove").count();
  if (chips !== 2) throw Error("已选条件未渲染为可移除标签：" + chips);
  await shot("mobile-adaptation-filter-chips");
  await page.locator(".mobile-filter-chips .ui-tag-remove").first().click();
  await page.waitForTimeout(200);
  if ((await page.locator(".mobile-filter-chips .ui-tag-remove").count()) !== 1)
    throw Error("标签移除未生效");
  await page.getByRole("button", { name: /^清除筛选/ }).count();
  // 移除剩余筛选，避免影响后续断言
  await page.locator(".mobile-filter-chips .ui-tag-remove").first().click();
  await page.waitForTimeout(300);

  // 抽屉：默认收起，点击滑出，含工作台导航
  const menu = page.getByRole("button", { name: "打开菜单", exact: true });
  await menu.click();
  const drawer = page.getByRole("dialog", { name: "工作区导航", exact: true });
  await drawer.waitFor();
  if ((await drawer.evaluate((e) => e.getBoundingClientRect().width)) !== 256)
    throw Error("抽屉宽度异常");
  if (!(await drawer.getByRole("button", { name: /跟进工作台/ }).count()))
    throw Error("抽屉内缺少工作台导航");
  await shot("mobile-adaptation-drawer");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);

  // 弹窗表单：全屏、字段单列、底部操作栏贴底
  await menu.click();
  await page.getByRole("button", { name: /添加 \/ 导入/ }).click();
  const addDialog = page.getByRole("dialog", { name: "添加 / 导入", exact: true });
  await addDialog.waitFor();
  const addBox = await addDialog.evaluate((e) => {
    const r = e.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height, vw: innerWidth, vh: innerHeight };
  });
  if (addBox.x !== 0 || addBox.y !== 0 || Math.abs(addBox.w - addBox.vw) > 1 || Math.abs(addBox.h - addBox.vh) > 1)
    throw Error("弹窗未全屏：" + JSON.stringify(addBox));
  const tabsScroll = await addDialog.locator(".mobile-import-tabs").evaluate((e) => e.scrollWidth - e.clientWidth);
  if (tabsScroll > 2) throw Error("导入方式入口出现横向滚动：" + tabsScroll);
  await assertClean("添加/导入弹窗");
  await shot("mobile-adaptation-add-dialog");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);

  // 客户详情：全屏、字段单列、输入框 16px
  await page.getByRole("heading", { name: "示例客户", exact: true }).click();
  const detail = page.getByRole("dialog", { name: "示例客户的客户详情", exact: true });
  await detail.waitFor();
  await page.waitForTimeout(400);
  const detailBox = await detail.evaluate((e) => {
    const r = e.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height, vw: innerWidth, vh: innerHeight };
  });
  if (detailBox.x !== 0 || detailBox.y !== 0 || Math.abs(detailBox.w - detailBox.vw) > 1)
    throw Error("客户详情未全屏：" + JSON.stringify(detailBox));
  const fields = await detail.evaluate((e) =>
    [...e.querySelectorAll('input:not([type="checkbox"]),textarea')]
      .map((i) => {
        const r = i.getBoundingClientRect();
        const cs = getComputedStyle(i);
        return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), vis: cs.display !== "none" && cs.visibility !== "hidden" };
      })
      .filter((f) => f.vis && f.w > 1 && f.h > 1),
  );
  // 单列判定：宽度较大的字段不得并排（同一行出现两个宽字段即视为多列）
  const wideRows = {};
  for (const f of fields.filter((f) => f.w > 200)) wideRows[f.y] = (wideRows[f.y] || 0) + 1;
  if (Object.values(wideRows).some((n) => n > 1)) throw Error("客户详情字段未单列");
  await assertClean("客户详情");
  await shot("mobile-adaptation-customer-detail");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);

  // 跟进工作台与保单：无横向溢出、无小热区
  await page.getByRole("button", { name: "工作台", exact: true }).click();
  await page.waitForTimeout(700);
  await assertClean("跟进工作台");
  await shot("mobile-adaptation-followups");
  await page.getByRole("button", { name: "保单", exact: true }).click();
  await page.waitForTimeout(800);
  await assertClean("保单管理");
  await shot("mobile-adaptation-policies");

  if (errors.length) throw Error(errors.join("\n"));
  return {
    passed: true,
    cardsSingleColumn: true,
    filterSheetBottom: sheetBox.bottom === sheetBox.vh,
    removableChips: chips,
    drawer: 256,
    fullscreenDialogs: true,
    inputFont16: true,
    noHorizontalOverflow: true,
  };
};