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

  const illustration = page.locator('img[src="/images/login-illustration.png"]');
  await illustration.waitFor({ state: "visible" });
  await illustration.evaluate(img => img.decode());
  if (await page.locator('.buddy-auth-form>.buddy-auth-brand').isVisible()) throw Error('桌面登录不应显示表单内品牌块');
  if (await page.locator('.buddy-auth').getByText('你的专属保险跟进智能助手', {exact:true}).isVisible()) throw Error('桌面登录左栏品牌块应已移除');
  const selectedStyle = await loginTab.evaluate(el => ({background:getComputedStyle(el).backgroundColor,track:getComputedStyle(el.parentElement).backgroundColor, text:getComputedStyle(el).color}));
  if (selectedStyle.background !== 'rgb(255, 255, 255)' || selectedStyle.track !== 'rgb(245, 245, 245)' || selectedStyle.text !== 'rgb(23, 23, 23)') throw Error('登录注册选中态不是灰底白色选中项');
  const panelBox = await page.locator('.buddy-auth-panel').boundingBox();
  const artBox = await illustration.boundingBox();
  const introBox = await page.locator('.buddy-auth-intro').boundingBox();
  const formBox = await page.locator('.buddy-auth-form').boundingBox();
  if (!panelBox || Math.abs(panelBox.width - 960) > 1 || Math.abs(panelBox.height - 560) > 1 || Math.abs(panelBox.x - 172) > 1)
    throw Error('登录面板未按画板使用960×560居中双栏');
  if (!artBox || Math.abs(artBox.width - 313) > 1 || Math.abs(artBox.height - 237) > 1)
    throw Error('登录插画未按画板的313×237等比显示: ' + JSON.stringify(artBox));
  if (!introBox || Math.abs(introBox.width - 444) > 1 || artBox.x < introBox.x || artBox.x + artBox.width > introBox.x + introBox.width)
    throw Error('插画未收在444宽品牌介绍栏内');
  if (!formBox || formBox.x < 617 || formBox.x + formBox.width > panelBox.x + panelBox.width)
    throw Error('登录表单未落在右侧操作栏: ' + JSON.stringify({formBox, panelBox}));
  const controlHeights = await page.evaluate(() => ({
    input: getComputedStyle(document.querySelector('.buddy-auth-fields .input')).height,
    button: getComputedStyle(document.querySelector('.buddy-auth-fields .btn-primary')).height,
  }));
  if (controlHeights.input !== '38px' || controlHeights.button !== '36px') throw Error('输入或主按钮未沿用系统38/36高度');
  await page.screenshot({ path: "output/ui-regression/login-desktop.png" });

  // 手机宽度下登录界面不横向溢出
  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  if (await illustration.isVisible()) throw Error("手机端插画挤占表单空间");
  if (await page.locator('.buddy-auth-intro').isVisible()) throw Error("手机端品牌介绍栏挤占表单空间");
  await page.locator('.buddy-auth-form>.buddy-auth-brand').waitFor({ state: "visible", timeout: 5000 }).catch(() => { throw new Error("手机端缺少品牌名称与标语"); });
  if (!(await page.locator('.buddy-auth-form>.buddy-auth-brand').isVisible())) throw Error("手机端缺少品牌名称与标语");
  await page.screenshot({ path: "output/ui-regression/login-mobile.png" });
  await page.setViewportSize({ width: 1304, height: 880 });

  // 错误密码给出可执行提示
  await page.getByLabel("邮箱").fill("fixture@example.com");
  await page.getByLabel("密码", { exact: true }).fill("wrong");
  await page.getByRole("button", { name: "显示密码", exact: true }).click();
  if (await page.getByLabel("密码", { exact: true }).getAttribute("type") !== "text") throw Error("登录密码未显示");
  await page.getByRole("button", { name: "隐藏密码", exact: true }).click();
  if (await page.getByLabel("密码", { exact: true }).getAttribute("type") !== "password") throw Error("登录密码未隐藏");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await page.getByText("邮箱或密码不正确。").waitFor();

  if (await page.getByLabel("密码", { exact: true }).inputValue() !== "wrong")
    throw Error("登录失败丢失密码");
  await page.screenshot({ path: "output/ui-regression/login-error.png" });
  await page.getByLabel("邮箱").focus();
  await page.keyboard.press("Tab");
  if (!(await page.getByLabel("密码", { exact: true }).evaluate(el => el === document.activeElement)))
    throw Error("登录表单键盘顺序错误");

  // 普通入口可以注册，但必须填写邀请码。
  await page.getByRole("tab", { name: "注册" }).click();
  await page.getByLabel("邀请码", { exact: true }).waitFor();
  if (!(await page.getByRole("button", { name: "注册", exact: true }).isVisible()))
    throw Error("普通注册入口不可用");
  if ((await page.getByLabel("邀请码", { exact: true }).getAttribute("required")) === null)
    throw Error("注册页没有强制要求邀请码");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "output/ui-regression/register-mobile.png" });
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw Error("注册页横向溢出");
  await page.setViewportSize({width:390,height:400});
  await page.getByRole('tab', {name:'登录'}).click();
  await page.getByRole('button', {name:'登录',exact:true}).scrollIntoViewIfNeeded();
  await page.screenshot({path:"output/ui-regression/login-short-scroll.png"});
  if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw Error("短屏登录页横向溢出");
  await page.setViewportSize({ width: 1304, height: 880 });

  // 正确登录后回到主应用
  await page.getByRole("tab", { name: "登录" }).click();
  wrongPassword = false;
  await page.getByLabel("密码", { exact: true }).fill("fixture-password");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await page.getByRole("heading", { name: "示例客户", exact: true }).waitFor();

  await page.locator('img[src="/images/buddy-mark.svg"]').first().evaluate(img => img.decode());
  await page.screenshot({path:"output/ui-regression/buddy-sidebar-desktop.png",animations:"disabled"});

  return {
    errors,
    accountLabel,
    overflow,
  };
}
