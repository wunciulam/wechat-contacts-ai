async (page) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let wrongPassword = true;
  await page.route("**/auth/v1/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (req.method() === "POST" && url.pathname.endsWith("/token")) {
      if (wrongPassword)
        return route.fulfill({
          status: 400,
          json: {
            error: "invalid_grant",
            error_description: "Invalid login credentials",
          },
        });
      return route.fulfill({
        status: 200,
        json: {
          access_token: "fixture-access-token-2",
          refresh_token: "fixture-refresh-token-2",
          token_type: "bearer",
          expires_in: 604800,
          expires_at: 1900000000,
          user: {
            id: "u1",
            aud: "authenticated",
            role: "authenticated",
            email: "fixture@example.com",
            app_metadata: { provider: "email" },
            user_metadata: {},
            created_at: "2026-01-01T00:00:00Z",
          },
        },
      });
    }
    if (req.method() === "POST" && url.pathname.endsWith("/logout"))
      return route.fulfill({ status: 204 });
    return route.fulfill({ status: 200, json: {} });
  });

  // 侧栏显示当前账号，可退出；先关掉场景基座打开的客户详情弹窗
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "账号设置" }).click();
  const logout = page.getByRole("menuitem", { name: "退出登录" });
  await logout.waitFor();
  const accountLabel = await page
    .getByText("fixture@example.com")
    .isVisible();

  // 退出后进入登录界面
  await logout.click();
  const loginTab = page.getByRole("tab", { name: "登录" });
  await loginTab.waitFor();

  const illustration = page.locator('img[src="/images/login-assistant.png"]');
  await illustration.waitFor({ state: "visible" });
  await illustration.evaluate(img => img.decode());
  await page.screenshot({ path: "output/ui-regression/login-desktop.png" });

  // 手机宽度下登录界面不横向溢出
  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  if (await illustration.isVisible()) throw Error("手机端插画挤占表单空间");
  await page.screenshot({ path: "output/ui-regression/login-mobile.png" });
  await page.setViewportSize({ width: 1304, height: 880 });

  // 错误密码给出可执行提示
  await page.getByLabel("邮箱").fill("fixture@example.com");
  await page.getByLabel("密码").fill("wrong");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await page.getByText("邮箱或密码不正确。").waitFor();

  if (await page.getByLabel("密码").inputValue() !== "wrong")
    throw Error("登录失败丢失密码");
  await page.screenshot({ path: "output/ui-regression/login-error.png" });
  await page.getByLabel("邮箱").focus();
  await page.keyboard.press("Tab");
  if (!(await page.getByLabel("密码").evaluate(el => el === document.activeElement)))
    throw Error("登录表单键盘顺序错误");

  // 注册页缺少邀请码时直接提示
  await page.getByRole("tab", { name: "注册" }).click();
  await page.getByLabel("邮箱").fill("fixture@example.com");
  await page.getByLabel("密码").fill("fixture-password");
  await page.getByRole("button", { name: "注册", exact: true }).click();
  await page.getByText("请输入邀请码。").waitFor();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "注册", exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: "output/ui-regression/register-mobile.png" });
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth))
    throw Error("注册页横向溢出");
  await page.setViewportSize({ width: 1304, height: 880 });

  // 正确登录后回到主应用
  await page.getByRole("tab", { name: "登录" }).click();
  wrongPassword = false;
  await page.getByLabel("密码").fill("fixture-password");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await page.getByRole("heading", { name: "示例客户", exact: true }).waitFor();

  return {
    errors,
    accountLabel,
    overflow,
  };
}
