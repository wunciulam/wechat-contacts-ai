async page => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const assert = (value, message) => { if (!value) throw Error(message); };
  const code1 = 'MC-A1B2C3D4E5F6';
  const code2 = 'MC-112233445566';
  const usedCode = 'MC-ABCDEF123456';
  let creates = 0;
  let failCreate = true;
  let oldRequests = 0;
  const statusMap = {
    [code1]: 'available',
    [code2]: 'available',
    [usedCode]: 'used',
  };

  await page.route('**/rest/v1/rpc/can_invite_friends', route => route.fulfill({ json: true }));
  for (const name of ['create_invite_link', 'validate_invite_link', 'activate_invite_link']) {
    await page.route('**/rest/v1/rpc/' + name, route => {
      oldRequests++;
      return route.fulfill({ status: 500, json: { message: '旧分享链接接口不得调用' } });
    });
  }
  await page.route('**/rest/v1/rpc/create_invite_code', route => {
    creates++;
    if (failCreate) return route.fulfill({ status: 500, json: { message: '邀请码生成失败，请重试。' } });
    return route.fulfill({ json: creates === 2 ? code1 : code2 });
  });
  await page.route('**/rest/v1/rpc/list_invite_codes', route => route.fulfill({
    json: [
      { code: code1, created_at: '2026-12-04T06:00:00Z', used_at: null, used_email: null },
      { code: usedCode, created_at: '2026-12-03T06:00:00Z', used_at: '2026-12-03T07:30:00Z', used_email: 'friend@example.test' },
    ],
  }));
  await page.route('**/rest/v1/rpc/invite_code_status', route => {
    const value = route.request().postDataJSON().p_code;
    return route.fulfill({ json: statusMap[value] || 'invalid' });
  });

  await page.evaluate(() => {
    window._copied = [];
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async text => { window._copied.push(text); } },
    });
  });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '账号设置', exact: true }).click();
  await page.getByRole('menuitem', { name: '邀请朋友', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '邀请朋友', exact: true });
  await dialog.getByRole('button', { name: '生成邀请码', exact: true }).waitFor();
  assert(await dialog.getByRole('list', { name: '邀请流程' }).getByRole('listitem').count() === 3, '应有三个图式步骤');
  assert(!await dialog.getByLabel('邀请码', { exact: true }).count(), '初始视图不应罗列邀请码');
  assert(!await dialog.getByLabel('邀请链接', { exact: true }).count(), '生成前不应伪造邀请链接');

  await dialog.getByRole('button', { name: '生成邀请码', exact: true }).click();
  await dialog.getByRole('alert').filter({ hasText: '邀请码生成失败' }).waitFor();
  assert(creates === 1, '生成失败只能请求一次');
  failCreate = false;
  await dialog.getByRole('button', { name: '生成邀请码', exact: true }).click();
  await dialog.getByLabel('邀请码', { exact: true }).waitFor();
  assert(await dialog.getByLabel('邀请码', { exact: true }).inputValue() === code1, '应显示新生成的邀请码');
  const link = await dialog.getByLabel('邀请链接', { exact: true }).inputValue();
  assert(link === 'https://baobao-46d.pages.dev/#invite=' + code1, '邀请链接必须对应邀请码并使用 baobao 域名');

  await dialog.getByRole('button', { name: '复制邀请码', exact: true }).click();
  await dialog.getByText('邀请码已复制', { exact: true }).waitFor();
  await dialog.getByRole('button', { name: '复制邀请链接', exact: true }).click();
  await dialog.getByText('链接已复制', { exact: true }).waitFor();
  assert(await page.evaluate(() => window._copied.join('|')) === code1 + '|' + link, '邀请码和链接应分别复制');
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async () => { throw Error('denied'); } },
    });
    document.execCommand = () => false;
  });
  await dialog.getByRole('button', { name: '复制邀请链接', exact: true }).click();
  await dialog.getByRole('alert').filter({ hasText: '复制失败' }).waitFor();
  assert(await dialog.getByLabel('邀请码', { exact: true }).inputValue() === code1, '复制失败应保留邀请码');
  assert(await dialog.getByLabel('邀请链接', { exact: true }).inputValue() === link, '复制失败应保留邀请链接');
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async text => { window._copied.push(text); } },
    });
  });
  await dialog.getByRole('button', { name: '复制邀请链接', exact: true }).click();
  await dialog.getByText('链接已复制', { exact: true }).waitFor();
  await page.screenshot({ path: 'output/ui-regression/invite-code-desktop.png' });

  await dialog.getByRole('button', { name: '历史记录', exact: true }).click();
  await dialog.getByRole('heading', { name: '邀请码记录', exact: true }).waitFor();
  await dialog.getByText(usedCode, { exact: true }).waitFor();
  const historyText = await page.locator('body').innerText();
  assert(historyText.includes('已使用'), '历史记录应提示已使用邀请码');
  assert(historyText.includes('friend@example.test'), '历史记录应显示使用账号');
  assert(historyText.includes('可使用'), '历史记录应区分可使用邀请码');
  await page.screenshot({ path: 'output/ui-regression/invite-code-history.png' });
  await dialog.getByRole('button', { name: '返回邀请', exact: true }).click();
  await dialog.getByRole('button', { name: '生成新的邀请码', exact: true }).click();
  await page.waitForFunction(expected => Array.from(document.querySelectorAll('input')).some(input => input.value === expected), code2);
  assert(await dialog.getByLabel('邀请码', { exact: true }).inputValue() === code2, '再次生成应替换为新的邀请码');
  assert(await dialog.getByLabel('邀请链接', { exact: true }).inputValue() === 'https://baobao-46d.pages.dev/#invite=' + code2, '新邀请码应生成对应链接');

  await page.setViewportSize({ width: 375, height: 360 });
  await dialog.locator('[data-dialog-body]').evaluate(element => { element.scrollTop = element.scrollHeight; });
  const generate = await dialog.getByRole('button', { name: '生成新的邀请码', exact: true }).boundingBox();
  const back = await dialog.getByRole('button', { name: '返回', exact: true }).boundingBox();
  assert(back.y >= 0 && generate.y + generate.height <= 360, '短屏滚动后返回和生成按钮应可见');
  assert(!await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), '手机不能横向溢出');
  await page.screenshot({ path: 'output/ui-regression/invite-code-short-screen.png' });
  await page.keyboard.press('Escape');

  let signupCalls = 0;
  let failSignup = true;
  let confirmEmail = true;
  const payloads = [];
  await page.route('**/auth/v1/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/signup')) {
      signupCalls++;
      payloads.push(route.request().postDataJSON());
      if (failSignup) return route.fulfill({ status: 400, json: { msg: '注册暂时不可用，请稍后重试。' } });
      const user = {
        id: 'friend-code-u1',
        aud: 'authenticated',
        role: 'authenticated',
        email: 'friend-code@example.test',
        app_metadata: { provider: 'email' },
        user_metadata: {},
        created_at: '2026-01-01T00:00:00Z',
      };
      return route.fulfill({ json: confirmEmail ? { user } : {
        access_token: 'fixture-code-token',
        refresh_token: 'fixture-code-refresh',
        token_type: 'bearer',
        expires_in: 604800,
        expires_at: 1900000000,
        user,
      } });
    }
    if (path.endsWith('/logout')) return route.fulfill({ status: 204 });
    return route.fulfill({ json: {} });
  });
  await page.route('**/rest/v1/user_spaces*', route => route.fulfill({ json: { app_id: 'app_code_fixture_space' } }));
  await page.evaluate(() => {
    localStorage.removeItem('sb-ulgqiixqaxxgodyowrep-auth-token');
    localStorage.setItem('auth_last_user_id', 'signed-out-code-fixture');
    sessionStorage.clear();
  });

  await page.setViewportSize({ width: 1304, height: 880 });
  await page.goto('__BASE_URL__/#invite=' + code1);
  await page.getByRole('heading', { name: '创建账号', exact: true }).waitFor();
  assert(await page.getByRole('tab', { name: '登录', exact: true }).count() === 1, '登录页应保留正常登录入口');
  assert(await page.getByRole('tab', { name: '注册', exact: true }).count() === 1, '登录页应支持正常注册');
  assert(await page.getByLabel('邀请码', { exact: true }).inputValue() === code1, '邀请链接应预填对应邀请码');
  assert(await page.getByRole('button', { name: '注册', exact: true }).isVisible(), '应直接进入可注册状态');
  assert(!page.url().includes(code1), '读取邀请码后应从地址栏移除');

  await page.getByRole('button', { name: '显示密码', exact: true }).click();
  assert(await page.getByLabel('密码', { exact: true }).getAttribute('type') === 'text', '注册密码应可显示');
  await page.getByRole('button', { name: '隐藏密码', exact: true }).click();
  assert(await page.getByLabel('密码', { exact: true }).getAttribute('type') === 'password', '注册密码应可隐藏');
  await page.getByLabel('邮箱', { exact: true }).fill('friend-code@example.test');
  await page.getByLabel('密码', { exact: true }).fill('fixture-pass-123');
  await page.getByRole('button', { name: '注册', exact: true }).click();
  await page.getByRole('alert').waitFor();
  assert(await page.getByLabel('邀请码', { exact: true }).inputValue() === code1, '注册失败应保留邀请码');
  assert(await page.getByLabel('邮箱', { exact: true }).inputValue() === 'friend-code@example.test', '注册失败应保留邮箱');
  assert(await page.getByLabel('密码', { exact: true }).inputValue() === 'fixture-pass-123', '注册失败应保留密码');
  assert(payloads[0].data.invite_code === code1, '注册请求必须携带邀请码');
  await page.screenshot({ path: 'output/ui-regression/invite-code-register-failure.png' });

  failSignup = false;
  await page.getByRole('button', { name: '注册', exact: true }).click();
  await page.getByText('确认邮件已发送，请到邮箱点击链接后登录。', { exact: true }).waitFor();
  assert(await page.evaluate(() => sessionStorage.getItem('insurance-buddy:invite-code')) === null, '注册成功后应清理待用邀请码');

  statusMap[code1] = 'used';
  await page.goto('__BASE_URL__/#invite=' + code1);
  await page.getByText('该邀请码已被使用，请填写新的邀请码。', { exact: true }).waitFor();
  assert(await page.getByLabel('邀请码', { exact: true }).inputValue() === code1, '已使用邀请码应保留并提示');
  await page.screenshot({ path: 'output/ui-regression/invite-code-used.png' });

  await page.getByLabel('邀请码', { exact: true }).fill('MC-NOTFOUND99');
  await page.getByLabel('邀请码', { exact: true }).blur();
  await page.getByText('邀请码无效，请检查后重试。', { exact: true }).waitFor();
  const signupsBeforeInvalid = signupCalls;
  await page.getByRole('button', { name: '注册', exact: true }).click();
  assert(signupCalls === signupsBeforeInvalid, '无效邀请码不能发起注册');

  confirmEmail = false;
  await page.goto('__BASE_URL__/#invite=' + code2);
  await page.getByLabel('邮箱', { exact: true }).fill('direct@example.test');
  await page.getByLabel('密码', { exact: true }).fill('fixture-pass-123');
  await page.getByRole('button', { name: '注册', exact: true }).click();
  await page.getByRole('heading', { name: '示例客户', exact: true }).waitFor();
  await page.getByRole('button', { name: '账号设置', exact: true }).click();
  await page.getByRole('menuitem', { name: '退出登录', exact: true }).click();

  await page.goto('__BASE_URL__/?recovery-test=1#type=recovery');
  await page.getByLabel('新密码', { exact: true }).waitFor();
  assert(!await page.getByRole('tab', { name: '注册', exact: true }).count(), '重置密码不能被邀请注册覆盖');

  await page.route('**/rest/v1/user_spaces*', route => route.fulfill({ json: null }));
  await page.route('**/rest/v1/rpc/ensure_user_space', route => route.fulfill({ status: 403, json: { code: 'PT403', message: '需要邀请码' } }));
  let activatedCode = '';
  await page.route('**/rest/v1/rpc/activate_invite_code', route => {
    activatedCode = route.request().postDataJSON().p_code;
    return route.fulfill({ json: 'app_legacy_code_fixture' });
  });
  await page.evaluate(() => {
    localStorage.setItem('sb-ulgqiixqaxxgodyowrep-auth-token', JSON.stringify({
      access_token: 'fixture-legacy-code-token',
      refresh_token: 'fixture-legacy-code-refresh',
      token_type: 'bearer',
      expires_in: 604800,
      expires_at: 1900000000,
      user: {
        id: 'legacy-code-u1',
        aud: 'authenticated',
        role: 'authenticated',
        email: 'legacy-code@example.test',
        app_metadata: { provider: 'email' },
        user_metadata: {},
        created_at: '2026-01-01T00:00:00Z',
      },
    }));
  });
  statusMap[code2] = 'available';
  await page.goto('__BASE_URL__/');
  await page.getByLabel('邀请码', { exact: true }).fill(code2);
  await page.getByRole('button', { name: '完成注册', exact: true }).click();
  await page.getByRole('heading', { name: '示例客户', exact: true }).waitFor();
  assert(activatedCode === code2, '旧的未绑定账号应使用邀请码完成激活');
  assert(oldRequests === 0, '不得调用旧分享链接接口');

  await page.setViewportSize({ width: 375, height: 844 });
  await page.evaluate(() => {
    localStorage.removeItem('sb-ulgqiixqaxxgodyowrep-auth-token');
    sessionStorage.clear();
  });
  await page.goto('__BASE_URL__/');
  await page.getByRole('tab', { name: '注册', exact: true }).click();
  await page.getByLabel('邀请码', { exact: true }).waitFor();
  await page.screenshot({ path: 'output/ui-regression/invite-code-register-mobile.png' });
  assert(!await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), '注册页手机不能横向溢出');
  await page.setViewportSize({ width: 1304, height: 880 });
  await page.evaluate(() => {
    localStorage.setItem('auth_last_user_id', 'u1');
    sessionStorage.clear();
  });

  return {
    errors,
    generatedCodeAndLink: true,
    oneCodePerGenerate: true,
    historyOnDemand: true,
    usedCodeNotice: true,
    normalRegistrationWithCode: true,
    linkedRegistrationPrefillsCode: true,
    copyFailureRetained: true,
    registrationRetry: true,
    legacyActivation: true,
    mobile: true,
  };
}
