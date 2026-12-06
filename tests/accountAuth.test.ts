import test from "node:test";
import assert from "node:assert/strict";
import { authErrorText } from "../services/authErrorText.ts";

test("数据库错误码映射为可执行的中文提示", () => {
  assert.equal(authErrorText({ code: "PT403" }), "请输入有效的邀请码。");
  assert.equal(
    authErrorText({ code: "PT409", message: "邀请码已被使用，请填写新的邀请码。" }),
    "该邀请码已被使用，请填写新的邀请码。",
  );
  assert.equal(
    authErrorText({ code: "PT409", message: "邀请码无效，请检查后重试。" }),
    "邀请码无效，请检查后重试。",
  );
});

test("认证错误按常见原因归类", () => {
  assert.equal(
    authErrorText({ message: "Invalid login credentials" }),
    "邮箱或密码不正确。",
  );
  assert.equal(
    authErrorText({ message: "User already registered" }),
    "该邮箱已注册，请直接登录。",
  );
  assert.equal(
    authErrorText({ message: "Password should be at least 6 characters" }),
    "密码至少需要 6 位。",
  );
  assert.equal(
    authErrorText({ message: "Email not confirmed" }),
    "请先到邮箱点击确认链接，再登录。",
  );
});

test("未知错误保留原始提示，空错误给出兜底文案", () => {
  assert.equal(
    authErrorText({ message: "fetch failed" }),
    "fetch failed",
  );
  assert.equal(authErrorText(null), "操作未完成，请检查网络后重试。");
});

test("邀请码管理员错误提示", () => {
  assert.equal(
    authErrorText({ code: "PT403", message: "仅管理员可生成邀请码" }),
    "只有管理员可以生成邀请码。",
  );
  assert.equal(
    authErrorText({ message: "Database error saving new user" }),
    "注册未完成，请检查邀请码后重试。",
  );
});
