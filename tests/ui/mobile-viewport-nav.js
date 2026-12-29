async (page) => {
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const nav = page.locator(".mobile-bottom-nav");
  const assert = (ok, message) => { if (!ok) throw Error(message); };
  const checked = [];
  for (const size of [{width:360,height:640},{width:390,height:844},{width:412,height:730}]) {
    await page.setViewportSize(size);
    await page.goto("__BASE_URL__/?view=contacts");
    await nav.waitFor();
    // Model mobile browser chrome: legacy 100vh may be taller than the visible
    // viewport (dynamic viewport units still report the visible height).
    await page.addStyleTag({content:"@layer utilities {.h-screen{height:calc(100dvh + 112px)}}" });
    for (const label of ["联系人", "工作台", "保单", "我的"]) {
      const button = nav.getByRole("button", {name:label,exact:true});
      const dimensions = await nav.evaluate(el => {
        const rect = el.getBoundingClientRect(), viewport = window.visualViewport;
        return {top:rect.top,bottom:rect.bottom,height:rect.height,visibleHeight:viewport?.height ?? innerHeight,buttonCount:el.querySelectorAll("button").length};
      });
      assert(dimensions.bottom <= dimensions.visibleHeight + 1 && dimensions.top >= 0 && dimensions.height >= 64 && dimensions.buttonCount === 5,
        "mobile tab bar extends beyond visible viewport: " + JSON.stringify(dimensions));
      const box = await button.boundingBox();
      assert(box && box.y >= 0 && box.y + box.height <= dimensions.visibleHeight + 1, label + " outside visible viewport");
      await button.click();
      assert(await button.getAttribute("aria-current") === "page", label + " not activated");
      checked.push({size,label,...dimensions});
    }
    await nav.getByRole("button",{name:"添加",exact:true}).click();
    const dialog=page.getByRole("dialog");
    await dialog.waitFor();
    await page.keyboard.press("Escape");
    await dialog.waitFor({state:"hidden"});
    await page.setViewportSize({width:size.width,height:size.height-100});
    const rect=await nav.boundingBox();
    assert(rect && rect.y+rect.height <= size.height-100+1, "mobile tab clipped on viewport resize");
  }
  await page.setViewportSize({width:1304,height:880});
  await page.goto("__BASE_URL__/?view=contacts");
  await page.locator(".buddy-app").waitFor();
  assert(!await nav.isVisible(), "desktop unexpectedly shows mobile bottom bar");
  await page.goto("about:blank");
  return {checked,errors};
}
