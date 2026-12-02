import test from "node:test";
import assert from "node:assert/strict";
import { buildInviteLink, parseInviteToken, isInviteToken } from "../services/inviteLinks.ts";
const token = "a1".repeat(32);
test("分享链接包含正式注册地址，令牌仅在片段中传递", () => {
  const url = new URL(buildInviteLink(token));
  assert.equal(url.origin, "https://insurance-rose-seven.vercel.app");
  assert.equal(url.pathname, "/");
  assert.equal(url.search, "");
  assert.equal(parseInviteToken(url.href), token);
});
test("拒绝旧邀请码、短令牌、非hex值和注入内容", () => {
  for (const invalid of ["", "MC-ABCDEFGHIJ", "a".repeat(63), "a".repeat(65), "g".repeat(64), "<script>", token + "\n"]) {
    assert.equal(isInviteToken(invalid), false);
    assert.throws(() => buildInviteLink(invalid));
  }
});
test("普通入口不包含邀请资格，查询参数中的值不能冒充分享链接", () => {
  assert.equal(parseInviteToken("https://example.com/"), null);
  assert.equal(parseInviteToken("https://example.com/?invite=" + token), null);
  assert.equal(parseInviteToken("https://example.com/#type=recovery"), null);
});
test("畸形和重复的邀请参数不能被当作有效令牌", () => {
  for (const hash of ["invite=", "invite=MC-TEST", "invite=" + token + "&invite=" + token])
    assert.equal(parseInviteToken("https://example.com/#" + hash), "");
});
