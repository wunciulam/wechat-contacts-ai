async (page) => {
  const evidence = {};
  const side = page.locator('aside.wb-sidebar:visible');
  const assert = (condition, label) => { if (!condition) throw Error(label); };
  await page.setViewportSize({width:1304,height:880});
  await page.goto('__BASE_URL__/');
  await side.waitFor();
  const navigation = {followups:'跟进工作台',contacts:'全部联系人',policies:'保单管理'};
  for (const [view,label] of Object.entries(navigation)) {
    await side.getByRole('button',{name:label,exact:true}).click();
    const current = side.locator('.side-views button[aria-current="page"]');
    await current.getByText(label,{exact:true}).waitFor();
    const width = (await side.boundingBox()).width;
    assert(width === 196, view + ': sidebar width ' + width);
    const color = await side.locator('.side-surface').evaluate(s => getComputedStyle(s).backgroundColor);
    assert(color === 'rgb(247, 249, 252)', view + ': sidebar color ' + color);
    assert(await page.evaluate(() => document.documentElement.scrollWidth === window.innerWidth), view + ': overflows');
    evidence[view] = {rail:width,color,current:(await current.innerText()).trim()};
  }
  await page.setViewportSize({width:768,height:880});
  await page.goto('__BASE_URL__/?view=contacts');
  await side.waitFor();
  assert((await side.boundingBox()).width === 196,'tablet rail shrunk');
  const slogan = side.getByText('你的专属保险跟进智能助手',{exact:true});
  await slogan.waitFor();
  const brand = await slogan.boundingBox(), fold = await side.locator('.side-fold').boundingBox();
  const field = await side.locator('.global-search').boundingBox();
  assert(fold.y + fold.height <= brand.y && brand.y + brand.height <= field.y &&
    brand.x + brand.width <= 190 && await slogan.evaluate(el=>el.scrollWidth <= el.clientWidth+1),
    'slogan is clipped or overlaps the fold control');
  for (const width of [390,375]) {
    await page.setViewportSize({width,height:844});
    await page.goto('__BASE_URL__/?view=followups');
    await page.locator('.mobile-bottom-nav').getByRole('button',{name:'我的',exact:true}).click();
    const title = page.locator('.mobile-app-header');
    assert((await title.innerText()).trim() === '我的', 'missing account header from follow-up');
    await page.locator('.mobile-bottom-nav').getByRole('button',{name:'添加',exact:true}).click();
    const add = page.getByRole('dialog',{name:'添加',exact:true});
    await add.waitFor();
    const button = add.getByRole('button',{name:'添加客户',exact:true});
    assert((await button.boundingBox()).height >= 44,'mobile add target too small');
    assert(await page.evaluate(() => document.documentElement.scrollWidth === window.innerWidth),'mobile overflow');
    await page.keyboard.press('Escape');
    await add.waitFor({state:'hidden'});
    evidence['mobile' + width] = {accountTitle:true,addTouch:true,escapeCloses:true};
  }
  await page.goto('__BASE_URL__/downloads/');
  const download = page.getByRole('link',{name:/下载采集助手/});
  await download.waitFor();
  assert((await download.getAttribute('href')).endsWith('mingya-capture-extension-v1.5.5.zip'),'changed download package');
  assert(await download.evaluate(x=>getComputedStyle(x).backgroundColor)==='rgb(23, 23, 23)','download primary is not black');
  evidence.download = {packageUnchanged:true,blackAction:true};
  return evidence;
};
