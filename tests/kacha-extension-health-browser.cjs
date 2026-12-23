/* Actual Chromium health protocol smoke: fresh temporary profiles only.
 * All website network requests are intercepted; never contact actual accounts. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const app='https://baobao-46d.pages.dev/';
const dateNonce=i=>'a1234567-0000-0000-0000-'+String(i).padStart(12,'0');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'kcb-health-browser-'));
const legacy=path.join(tmp,'legacy');
fs.mkdirSync(legacy);
execFileSync('unzip',['-q',path.join(root,'public/downloads/kachabao-capture-v1.0.0.zip'),'-d',legacy]);
const ext=path.join(root,'tools/kachabao-capture');
const html=`<!doctype html><title>Health fixture</title><script>
window.results=[];window.addEventListener('message',e=>{if(e.data?.type==='BAOBAO_KCB_PONG')window.results.push(e.data)});
window.ping=requestId=>window.postMessage({type:'BAOBAO_KCB_PING',requestId},location.origin);
</script>`;
async function check(kind,extPath) {
  const context=await chromium.launchPersistentContext(path.join(tmp,kind),{
    headless:true,executablePath:process.env.CHROME_PATH||chromium.executablePath(),
    ignoreDefaultArgs:['--disable-extensions'],
    args:extPath?['--disable-extensions-except='+extPath,'--load-extension='+extPath]:['--disable-extensions'],
  });
  let unexpected=0,dialogs=0;
  try {
    await context.route('**/*',r=>{
      if(r.request().url()===app) return r.fulfill({contentType:'text/html',body:html});
      unexpected++;return r.abort('blockedbyclient');
    });
    const page=await context.newPage();
    page.on('dialog',d=>{dialogs++;return d.dismiss();});
    await page.goto(app);
    await page.waitForTimeout(750);
    const ping=async (i,expected)=>{
      const requestId=dateNonce(i);
      await page.evaluate(id=>window.ping(id),requestId);
      if(expected)await page.waitForFunction(id=>window.results.some(r=>r.requestId===id),requestId,{timeout:4000});
      else await page.waitForTimeout(1600);
      return page.evaluate(id=>window.results.find(r=>r.requestId===id)||null,requestId);
    };
    if(kind==='current'){
      let pong=await ping(1,true);assert.equal(pong.version,'1.0.3');assert.equal(pong.ready,true);
      // Chrome wakes an idle/stopped MV3 service worker on the next health ping.
      const cdp=await context.newCDPSession(page);
      await cdp.send('ServiceWorker.enable');await cdp.send('ServiceWorker.stopAllWorkers');await cdp.detach();
      pong=await ping(2,true);assert.equal(pong.ready,true);assert.equal(pong.version,'1.0.3');
    } else assert.equal(await ping(3,false),null);
    assert.equal(dialogs,0);assert.equal(unexpected,0);assert.equal(context.pages().filter(p=>p.url().includes('kachabao.com')).length,0);
    console.log('PASS actual Chromium health: '+kind+' (zero portal requests or dialogs)');
  } finally {await context.close();}
}
(async()=>{
  try{await check('current',ext);await check('missing',null);await check('legacy',legacy);}
  finally{fs.rmSync(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e.message);process.exitCode=1});
