/* Private browser fixture; no real accounts, no external network. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const url=process.env.GUIDE_PREVIEW_URL||'http://127.0.0.1:4199/?previewData=1',origin=new URL(url).origin;
if(!['127.0.0.1','localhost'].includes(new URL(url).hostname)||new URL(url).searchParams.get('previewData')!=='1')throw Error('fixture only');
const out=process.env.GUIDE_QA_DIR||'/tmp/collector-guide-qa';fs.mkdirSync(out,{recursive:true});
const variants=[
 {name:'mingya',tab:'明亚采集',open:'打开明亚并采集',title:'明亚保单采集',folder:'mingya-export-extension',zip:'mingya-capture-extension-v1.5.5.zip'},
 {name:'fwd',tab:'FWD 采集',open:'打开 FWD 并采集',title:'FWD 保单采集',folder:'fwd-export-extension',zip:'fwd-capture-extension-v1.1.6.zip'},
 {name:'kcb',tab:'咔嚓保采集',open:'打开咔嚓保并采集',title:'咔嚓保保单采集',folder:'含 manifest.json 的解压文件夹',zip:'kachabao-capture-v1.0.3.zip'}
];
(async()=>{
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-sandbox']});
try{
 for(const size of [{width:1304,height:880},{width:390,height:844},{width:320,height:740}]){
  for(const p of variants){
   const page=await browser.newPage({viewport:size,acceptDownloads:true});
   await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
   await page.goto(url);
   if(size.width<768)await page.getByRole('button',{name:'筛选与添加',exact:true}).click();
   await page.getByRole('button',{name:'添加 / 导入',exact:false}).first().click();
   await page.getByRole('button',{name:p.tab,exact:true}).click();
   await page.getByRole('button',{name:p.open,exact:true}).click();
   const d=page.getByRole('dialog',{name:p.title,exact:true}),steps=d.locator('.wb-capture-steps>li');
   await steps.first().waitFor();assert.equal(await steps.count(),7);
   const expectedStepNames=['下载插件','解压文件','打开扩展管理','开启开发者模式','加载解压扩展','选择插件文件夹','回保宝检测'];for(let i=0;i<expectedStepNames.length;i++){const label=steps.nth(i).getByText(expectedStepNames[i],{exact:true});assert.equal(await label.isVisible(),true);assert.equal(await steps.nth(i).getByText(String(i+1).padStart(2,'0'),{exact:true}).isVisible(),true);}
   const stepLayouts=await steps.getByRole('button').evaluateAll(els=>els.map(el=>{let r=el.getBoundingClientRect(),n=el.firstElementChild.getBoundingClientRect();return {h:r.height,offset:n.top-r.top,xOffset:(n.left+n.width/2)-(r.left+r.width/2)}}));assert.ok(stepLayouts.every(v=>Math.abs(v.h-stepLayouts[0].h)<1&&Math.abs(v.offset-stepLayouts[0].offset)<1&&Math.abs(v.xOffset)<1),JSON.stringify(stepLayouts));
   const selectedBrowser = d.getByRole('button',{name:'Chrome',exact:true});assert.equal(await selectedBrowser.getAttribute('aria-pressed'),'true');assert.equal(await selectedBrowser.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 255, 255)');assert.equal(await d.getByText('教学预览 · 正式站检测',{exact:true}).count(),0);
   const browserMarks=d.getByRole('group',{name:'浏览器版本'}).locator('img');assert.equal(await browserMarks.count(),3);assert.deepEqual(await browserMarks.evaluateAll(async imgs=>await Promise.all(imgs.map(async img=>{await img.decode();return img.naturalWidth>0&&img.naturalHeight>0;}))),[true,true,true]);
   assert.equal(await d.getByText('安装遇到问题？',{exact:true}).isVisible(),true);
   const media=d.locator('[data-install-media]');assert.equal(await d.locator('[data-install-action]').count(),0);assert.equal(await d.locator('.wb-capture-steps [aria-current=step]').evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)');
   await media.locator('img').evaluate(img=>img.decode());
   assert.equal(await media.getAttribute('data-install-media'),'playing');
   await d.getByRole('button',{name:'暂停演示',exact:false}).click();
   await media.locator('img').evaluate(img=>img.decode());assert.equal(await media.getAttribute('data-install-media'),'paused');
   assert.match(await media.locator('img').getAttribute('src'),/\.webp/);
   await d.getByRole('button',{name:'重新播放',exact:false}).click();
   await media.locator('img').evaluate(img=>img.decode());assert.match(await media.locator('img').getAttribute('src'),/\.gif/);
   const link=d.getByRole('link',{name:/下载.*采集助手/}).first();
   const href=await link.getAttribute('href');assert.ok(href.endsWith(p.zip));const response=await page.request.get(origin+href);assert.equal(response.status(),200);assert.equal((await response.body()).subarray(0,4).toString('hex'),'504b0304');
   await d.locator('[data-dialog-body]').evaluate(el=>el.scrollTop=0);
   if(size.width===1304){const content=await media.boundingBox(),fixedFooter=await d.locator('.workspace-dialog-footer').boundingBox(),next=await d.getByRole('button',{name:'下一步',exact:false}).boundingBox();assert.ok(content.y+content.height<=fixedFooter.y+1&&next.y+next.height<=fixedFooter.y+1,'actual guide initial image/next clipped '+JSON.stringify([content,next,fixedFooter]));}
   await page.screenshot({path:path.join(out,p.name+'-download-'+size.width+'.png'),animations:'disabled'});
   for(let i=1;i<7;i++){
    await d.getByRole('button',{name:'下一步',exact:false}).click();await media.locator('img').evaluate(img=>img.decode());
    if(i===2){await d.getByRole('button',{name:'Edge',exact:true}).click();await d.getByText('edge://extensions',{exact:true}).waitFor();await d.getByRole('button',{name:'360安全浏览器',exact:true}).click();await d.getByText('请切换到极速模式，是否支持保宝以实际检测为准。',{exact:true}).waitFor();await d.getByRole('button',{name:'其他浏览器',exact:true}).click();assert.equal(await d.getByText('chrome://extensions',{exact:true}).count(),0);await d.getByRole('button',{name:'Chrome',exact:true}).click();await d.getByText('chrome://extensions',{exact:true}).waitFor();}
    assert.equal(await d.locator('[data-install-action]').count(),i===2||i===5?1:0);if(i===2)assert.equal(await d.getByRole('button',{name:'复制地址',exact:true}).isVisible(),true);
    if(i===5){assert.ok((await d.getByLabel('请选择的插件目录').textContent()).includes(p.folder));await page.screenshot({path:path.join(out,p.name+'-folder-'+size.width+'.png'),animations:'disabled'});}
    const overflow=await d.evaluate(el=>{const body=el.querySelector('[data-dialog-body]');return Math.max(el.scrollWidth-el.clientWidth,body.scrollWidth-body.clientWidth);});assert.ok(overflow<=1,'horizontal overflow '+overflow);
   }
   assert.equal(await d.getByRole('button',{name:'下一步',exact:false}).isDisabled(),true);
   const footer=d.locator('.workspace-dialog-footer'),before=await footer.boundingBox();
   await d.locator('[data-dialog-body]').evaluate(el=>el.scrollTop=el.scrollHeight);
   const after=await footer.boundingBox();assert.equal(Math.round(before.y),Math.round(after.y));
   assert.equal(await footer.getByRole('link',{name:'下载采集助手',exact:true}).isVisible(),true);
   await d.getByText('已经有以前导出的文件',{exact:true}).click();
   await d.getByRole('button',{name:p.name==='kcb'?'选择官网 CSV':'导入采集文件',exact:true}).waitFor();
   await page.close();console.log('PASS',p.name,size.width);
  }
 }
 for(const p of variants){
   const page=await browser.newPage({viewport:{width:1304,height:880}});
   await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
   await page.addInitScript(()=>{window.__guideActions=0;window.addEventListener('message',e=>{if(e.source===window&&/BAOBAO_KCB_(PING|START)|FWD_BRIDGE_PING|MINGYA/.test(String(e.data?.type||'')))window.__guideActions++;});});
   await page.goto(url+'&installGuide='+(p.name==='kcb'?'kachabao':p.name));
   const d=page.getByRole('dialog',{name:p.title,exact:true});
   await d.getByText('首次安装采集助手',{exact:true}).waitFor();
   await d.locator('[data-install-media] img').evaluate(img=>img.decode());
   assert.equal(await d.getByRole('button',{name:'正式站检测',exact:true}).isDisabled(),true);
   assert.equal(await page.evaluate(()=>window.__guideActions),0);
   const content=await d.locator('[data-install-media]').boundingBox(),footer=await d.locator('.workspace-dialog-footer').boundingBox(),next=await d.getByRole('button',{name:'下一步',exact:false}).boundingBox();
   assert.ok(next.y+next.height<=footer.y,'next action obscured');
   assert.ok(content.y+content.height<=footer.y+1,'initial teaching video clipped by footer '+JSON.stringify([content,footer]));

   await page.screenshot({path:path.join(out,p.name+'-deep-link-desktop.png'),animations:'disabled'});await page.close();
   console.log('PASS teaching-only link',p.name);
 }
 for(const browserMode of [{name:'mobile-safari',viewport:{width:390,height:844},ua:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'}, {name:'desktop-safari',viewport:{width:1304,height:880},ua:'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_1) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15'}]){
  for(const p of variants){
   const page=await browser.newPage({viewport:browserMode.viewport,userAgent:browserMode.ua});
   await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
   await page.goto(url);
   if(browserMode.viewport.width<768)await page.getByRole('button',{name:'筛选与添加',exact:true}).click();
   await page.getByRole('button',{name:'添加 / 导入',exact:false}).first().click();await page.getByRole('button',{name:p.tab,exact:true}).click();await page.getByRole('button',{name:p.open,exact:true}).click();
   const d=page.getByRole('dialog',{name:p.title,exact:true});
   if(p.name==='kcb'){
     await d.getByText('请用电脑上的 Chrome 或 Edge',{exact:true}).waitFor();
     await d.getByRole('button',{name:'选择官网 CSV',exact:true}).waitFor();
     await d.getByText('查看电脑安装步骤',{exact:true}).click();
     const fallbackDownload=d.locator('[data-install-action]').getByRole('link',{name:'下载采集助手',exact:true});await fallbackDownload.waitFor();assert.ok((await fallbackDownload.getAttribute('href')).endsWith(p.zip));
   }
   await d.getByText(/手机只能查看教程|当前 Safari 或 Firefox 无法安装/).first().waitFor();
   assert.equal(await d.locator('.wb-capture-steps>li').count(),7);
   await page.screenshot({path:path.join(out,p.name+'-'+browserMode.name+'.png'),animations:'disabled'});await page.close();console.log('PASS unsupported browser guide',p.name,browserMode.name);
  }
 }
}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
