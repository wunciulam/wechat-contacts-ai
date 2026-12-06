const fs = require("node:fs");
const path = require("node:path");

module.exports = async (page, context) => {
  await page.addInitScript(() => {
    const isolateOpenDialog = () => {
      const open = Array.from(document.querySelectorAll("dialog[open]")).at(-1);
      if (!open) return;
      document
        .querySelectorAll(
          'button,a[href],summary,[role="button"],[role="tab"],[role="combobox"]',
        )
        .forEach((element) => {
          if (!open.contains(element)) element.style.display = "none";
        });
    };
    const start = () => {
      new MutationObserver(isolateOpenDialog).observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["open"],
      });
      isolateOpenDialog();
    };
    if (document.readyState === "loading")
      document.addEventListener("DOMContentLoaded", start, { once: true });
    else start();
  });
  const source = fs
    .readFileSync(path.join(__dirname, "setup.js"), "utf8")
    .replaceAll("__BASE_URL__", process.env.AUDIT_MOBILE_BASE_URL || "http://0.0.0.0:4179")
    .trim()
    .replace(/;$/, "");
  const setup = Function(`return (${source});`)();
  await setup(page, context);
  await page.setViewportSize({ width: 375, height: 812 });
};
