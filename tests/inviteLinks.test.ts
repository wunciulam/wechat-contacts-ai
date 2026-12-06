import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  buildInviteLink,
  isInviteCode,
  normalizeInviteCode,
  parseInviteCode,
  REGISTRATION_URL,
} from "../services/inviteLinks.ts";
const code = "MC-A1B2C3D4E5F6";
const OFFICIAL_HOST = "baobao-46d.pages.dev";

test("注册地址与当前发布域名一致，源码不得残留旧站点", () => {
  assert.equal(REGISTRATION_URL, `https://${OFFICIAL_HOST}/`);
  const files = [
    "services/inviteLinks.ts",
    "api/renewal-email.ts",
    "tools/mingya-export-extension/popup.js",
    "tools/mingya-export-extension/manifest.json",
  ];
  for (const file of files) {
    const content = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
    assert.equal(content.includes("insurance-rose-seven"), false, `${file} 不得指向旧站点`);
  }
});
test("邀请链接包含正式注册地址，邀请码仅在片段中传递", () => {
  const url = new URL(buildInviteLink(code));
  assert.equal(url.origin, "https://baobao-46d.pages.dev");
  assert.equal(url.pathname, "/");
  assert.equal(url.search, "");
  assert.equal(parseInviteCode(url.href), code);
});
test("邀请码大小写归一，兼容旧版10位码并拒绝无效内容", () => {
  assert.equal(normalizeInviteCode(" mc-a1b2c3d4 "), "MC-A1B2C3D4");
  assert.equal(isInviteCode("mc-a1b2c3d4"), true);
  assert.equal(isInviteCode(code), true);
  assert.equal(isInviteCode(code + "\n"), true);
  for (const invalid of ["", "MC-123", "a".repeat(64), "MC-ABCDE_FGHIJ", "<script>"]) {
    assert.equal(isInviteCode(invalid), false);
    assert.throws(() => buildInviteLink(invalid));
  }
});
test("普通入口不包含邀请资格，查询参数中的值不能冒充分享链接", () => {
  assert.equal(parseInviteCode("https://example.com/"), null);
  assert.equal(parseInviteCode("https://example.com/?invite=" + code), null);
  assert.equal(parseInviteCode("https://example.com/#type=recovery"), null);
});
test("畸形和重复的邀请参数不能被当作有效邀请码", () => {
  for (const hash of ["invite=", "invite=MC-TEST", "invite=" + code + "&invite=" + code])
    assert.equal(parseInviteCode("https://example.com/#" + hash), "");
});
