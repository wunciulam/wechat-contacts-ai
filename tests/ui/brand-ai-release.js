async page => {
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const dialog=page.getByRole('dialog',{name:'示例客户的客户详情',exact:true});
  await dialog.getByRole('tab',{name:'跟进',exact:true}).click();
  const card=dialog.locator('.followup-ai-card');await card.waitFor();
  const visual=await card.evaluate(el=>({glows:el.querySelectorAll('.followup-ai-glow>span').length,duration:getComputedStyle(el).animationDuration,blur:getComputedStyle(el.querySelector('.followup-ai-glow-cyan')).filter}));
  if(visual.glows!==4||visual.duration!=='10s'||visual.blur!=='blur(80px)')throw Error('Merged deployment lost the already released AI card style: '+JSON.stringify(visual));
  await page.screenshot({path:'output/ui-regression/merged-ai-desktop.png',animations:'disabled'});
  await page.setViewportSize({width:390,height:844});
  if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('Merged mobile layout overflow');
  await page.screenshot({path:'output/ui-regression/merged-ai-mobile.png',animations:'disabled'});
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'打开菜单',exact:true}).click();
  await page.getByRole('heading',{name:'保宝巴蒂',exact:true}).waitFor();
  await page.getByText('你的专属保险跟进智能助手',{exact:true}).waitFor();
  await page.screenshot({path:'output/ui-regression/merged-brand-mobile.png',animations:'disabled'});
  return {errors,visual,mergedBrandPreserved:true,mobile:true};
}
