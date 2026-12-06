const fs = require("node:fs");
const path = require("node:path");

module.exports = async (page, context) => {
  const base = process.env.AUDIT_BASE_URL || "http://127.0.0.1:4174";
  const setup = fs
    .readFileSync(path.resolve("tests/ui/setup.js"), "utf8")
    .trim()
      .replace(/;\s*$/, "")
    .replaceAll("__BASE_URL__", base);
  const loadFixture = new Function("page", "context", `return (${setup})(page, context);`);
  await loadFixture(page, context);
  await page.setViewportSize({ width: 375, height: 812 });

  await page.route("**/rest/v1/rpc/can_invite_friends", (route) =>
    route.fulfill({ json: true }),
  );
  await page.route("**/rest/v1/rpc/create_invite_code", (route) =>
    route.fulfill({ json: "MC-ABCDEF123456" }),
  );
  await page.route("**/rest/v1/rpc/list_invite_codes", (route) =>
    route.fulfill({
      json: [
        {
          code: "MC-ABCDEF123456",
          created_at: "2026-12-04T06:00:00Z",
          used_at: null,
          used_email: null,
        },
        {
          code: "MC-654321FEDCBA",
          created_at: "2026-12-03T06:00:00Z",
          used_at: "2026-12-03T07:30:00Z",
          used_email: "friend@example.test",
        },
      ],
    }),
  );
};
