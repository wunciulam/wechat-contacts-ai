async (page) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const assert = (ok, message) => { if (!ok) throw Error(message); };
  let reads = 0, failRead = false, forbidden = false;
  await page.route('**/rest/v1/rpc/can_invite_friends', async r => {
    reads++;
    if (failRead) return r.fulfill({status:500,json:{message:'fixture failure'}});
    return r.fulfill({json:!forbidden});
  });
  await page.route('**/auth/v1/user', r => r.fulfill({json:{id:'u1',email:'fixture@example.com'}}));
  await page.route('**/auth/v1/token**', r => r.fulfill({status:400,json:{error:'invalid_grant',error_description:'Invalid login credentials'}}));
  await page.keyboard.press('Escape');
  const settings = page.getByRole('button',{name:'账号设置',exact:true});
  await settings.focus();
  await page.keyboard.press('ArrowDown');
  const menu = page.getByRole('menu',{name:'账号设置'});
  await menu.waitFor();
  assert(await menu.getByRole('menuitem').count() === 4,'账号菜单应有四个入口：修改个人信息、邀请朋友、AI 设置、退出登录');
  assert(await page.getByRole('dialog').count() === 0 && reads === 0,'设置不能直接打开弹窗或读取邀请');
  assert(await page.getByRole('menuitem',{name:'修改个人信息'}).evaluate(e=>e===document.activeElement),'首项应获得焦点');
  await page.keyboard.press('End');
  assert(await page.getByRole('menuitem',{name:'退出登录'}).evaluate(e=>e===document.activeElement),'End 应聚焦末项');
  assert(await page.getByRole('menuitem',{name:'AI 设置'}).count()===1,'账号菜单需要 AI 设置入口');
  await page.screenshot({path:'output/ui-regression/settings-desktop-menu.png'});
  await page.keyboard.press('Escape');
  assert(
    await settings.evaluate(e=>e===document.activeElement),
    'Escape 应返回设置: ' +
      JSON.stringify(
        await page.evaluate(() => ({
          tag: document.activeElement?.tagName,
          label: document.activeElement?.getAttribute("aria-label"),
          className: document.activeElement?.className,
          body: document.activeElement === document.body,
        })),
      ),
  );
  await settings.click();
  await page.getByRole('menuitem',{name:'修改个人信息'}).click();
  let profile = page.getByRole('dialog',{name:'修改个人信息',exact:true});
  await profile.waitFor();
  assert(!await page.getByRole('menu').count() && !await profile.getByRole('button',{name:'生成邀请码'}).count() && reads===0,'个人信息不能混入邀请');
  await profile.getByLabel('当前密码').fill('wrong-password');
  await profile.getByLabel('新密码',{exact:true}).fill('new-password');
  await profile.getByLabel('确认新密码').fill('new-password');
  await profile.getByRole('button',{name:'保存新密码'}).click();
  await profile.getByRole('alert').filter({hasText:'当前密码不正确'}).waitFor();
  assert(await profile.getByLabel('新密码',{exact:true}).inputValue()==='new-password','失败应保留输入');
  await page.screenshot({path:'output/ui-regression/settings-desktop-failure.png'});
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'继续修改',exact:true}).click();
  await profile.waitFor();
  assert(await profile.getByLabel('新密码',{exact:true}).inputValue()==='new-password','取消放弃应保留修改');
  await profile.getByLabel('当前密码').fill('');
  await profile.getByLabel('新密码',{exact:true}).fill('');
  await profile.getByLabel('确认新密码').fill('');
  await page.keyboard.press('Escape');
  await settings.click();
  await page.getByRole('menuitem',{name:'邀请朋友'}).click();
  let invite = page.getByRole('dialog',{name:'邀请朋友',exact:true});
  await invite.getByRole('button',{name:'生成邀请码',exact:true}).waitFor();
  assert(!await invite.getByLabel('当前密码').count(),'邀请中不能出现密码');
  await invite.locator('[data-dialog-body]').evaluate(e=>e.scrollTop=e.scrollHeight);
  await page.screenshot({path:'output/ui-regression/settings-desktop-invite-scroll.png'});
  assert(await invite.getByRole('button',{name:'关闭',exact:true}).isVisible(),'滚动后关闭应可见');
  await page.keyboard.press('Escape');
  failRead = true;
  await settings.click(); await page.getByRole('menuitem',{name:'邀请朋友'}).click();
  await invite.getByRole('alert').waitFor();
  failRead = false;
  await invite.getByRole('button',{name:'重试',exact:true}).click();
  await invite.getByRole('button',{name:'生成邀请码',exact:true}).waitFor();
  await page.keyboard.press('Escape');
  await page.setViewportSize({width:390,height:844});
  const my = page.getByRole('button',{name:'我的',exact:true});
  const account = page.locator('.mobile-account-page');
  await my.click();
  await account.waitFor();
  await page.screenshot({path:'output/ui-regression/settings-mobile-menu.png'});
  const box = await account.boundingBox();
  assert(box.x===0 && box.width===390 && box.y>=55,'手机账号页应停留在应用内容区');
  assert(await page.locator('.mobile-bottom-nav').isVisible(),'手机账号页应保留底部导航');
  assert(!await page.getByRole('dialog',{name:'我的',exact:true}).count(),'手机账号页不应再打开全屏弹窗');
  assert(!await page.locator('.mobile-app-header button[aria-label="返回"]:visible').count(),'手机账号页不应出现返回按钮');
  assert(await account.getByRole('button',{name:'AI 设置',exact:true}).isVisible(),'手机我的页需要 AI 设置入口');
  await account.getByRole('button',{name:'修改个人信息',exact:true}).click();
  await profile.waitFor();
  assert(await page.getByRole('dialog').count()===1,'手机应关闭导航再打开表单');
  await profile.getByLabel('当前密码').fill('wrong');
  await profile.getByLabel('新密码',{exact:true}).fill('new-password');
  await profile.getByLabel('确认新密码').fill('new-password');
  await profile.getByRole('button',{name:'保存新密码'}).click();
  await profile.getByRole('alert').waitFor();
  await profile.locator('[data-dialog-body]').evaluate(e=>e.scrollTop=e.scrollHeight);
  await page.screenshot({path:'output/ui-regression/settings-mobile-profile.png'});
  assert(await profile.getByRole('button',{name:'保存新密码'}).isVisible(),'手机保存按钮应可达');
  for (const name of ['当前密码','新密码','确认新密码']) await profile.getByLabel(name,{exact:true}).fill('');
  await page.keyboard.press('Escape');
  await account.waitFor();
  await account.getByRole('button',{name:'邀请朋友',exact:true}).click();
  await invite.getByRole('button',{name:'生成邀请码',exact:true}).waitFor();
  await invite.locator('[data-dialog-body]').evaluate(e=>e.scrollTop=e.scrollHeight);
  await page.screenshot({path:'output/ui-regression/settings-mobile-invite-scroll.png'});
  assert(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),'手机不能整页横向溢出');
  await page.keyboard.press('Escape');
  forbidden=true;
  await account.waitFor();
  await account.getByRole('button',{name:'邀请朋友',exact:true}).click();
  await invite.getByText('请联系管理员获取邀请码。').waitFor();
  assert(!await invite.getByRole('button',{name:'生成邀请码',exact:true}).count(),'非管理员不能生成邀请');
  await page.keyboard.press('Escape');
  await page.setViewportSize({width:1304,height:880});
  return {errors, lazyInvite:true, separateDialogs:true, keyboard:true, failureRetention:true, mobile:true, inviteRetry:true, nonAdmin:true};
}
