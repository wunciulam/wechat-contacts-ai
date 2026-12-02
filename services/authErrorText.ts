/**
 * 数据库与认证错误 → 一句可执行的用户提示。
 * 独立模块，便于无浏览器依赖的单元测试。
 */
export const authErrorText = (error: unknown): string => {
  const err = error as { code?: string; message?: string };
  const raw = (err?.message || "").toLowerCase();
  switch (err?.code) {
    case "PT401":
      return "登录状态已失效，请重新登录。";
    case "PT403":
      if (raw.includes("仅管理员"))
        return "只有管理员可以分享邀请链接。";
      return "请通过好友分享的邀请链接注册。";
    case "PT409":
      return "邀请链接已失效，请向好友获取新链接。";
  }
  if (raw.includes("database error saving new user")) return "注册未完成，请检查邀请链接后重试。";
  if (raw.includes("invalid login credentials")) return "邮箱或密码不正确。";
  if (raw.includes("user already registered")) return "该邮箱已注册，请直接登录。";
  if (raw.includes("password should be at least"))
    return "密码至少需要 6 位。";
  if (raw.includes("email not confirmed")) return "请先到邮箱点击确认链接，再登录。";
  if (raw.includes("rate limit")) return "操作太频繁，请稍后再试。";
  if (raw.includes("signups not allowed")) return "当前未开放注册。";
  if (raw.includes("unable to validate email address")) return "邮箱格式不正确。";
  return err?.message || "操作未完成，请检查网络后重试。";
};
