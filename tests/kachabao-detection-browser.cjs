/* Real Chromium UI test; only synthetic bridge messages, no real order requests. */
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const fs=require('node:fs');
const path=require('node:path');
const url=process.env.KCB_PREVIEW_URL||'http://127.0.0.1:4197/?previewData=1';
const origin=new URL(url).origin;
if(!['127.0.0.1','localhost'].includes(new URL(url).hostname)||new URL(url).searchParams.get('previewData')!=='1')throw Error('Safety: synthetic local preview only');
const pluginName='kachabao-capture-v1.0.3.zip';
const safari='Mozilla/5.0 (Macintosh; Intel Mac OS X 14_1) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
const synthetic={orderId:'test-order',policyNumber:'000042',productName:'合成保单',status:'投保完成',applicant:'咔嚓检测甲',insured:'咔嚓检测甲',premium:'99',coverage:'1000',effectiveDate:'2026-12-01',expiryDate:'2027-11-30',paymentYears:'缴1年',coveragePeriod:'保1年',personGroup:'g1'};
const titles={missing:'未检测到可用的咔嚓保助手',outdated:'采集助手需要更新',disconnected:'采集助手未接通',ready:'咔嚓保采集助手已就绪',unsupported:'请用电脑上的 Chrome 或 Edge'};
function installFixture({initial,row}) {
  // Reload reuses the deliberately changed synthetic mode in this test session.
  const state=window.__kcbUiTest={mode:sessionStorage.getItem('fixture-kcb-mode')||initial,pings:0,starts:0,sendStart:true};
  window.addEventListener('message',event=>{
    if(event.source!==window||event.origin!==location.origin)return;
    const m=event.data||{};
    if(m.type==='BAOBAO_KCB_PING'){
      state.pings++;
      const versions={ready:['1.0.3',true],future:['1.2.0',true],old:['1.0.2',true],disconnected:['1.0.3',false],wrong:['1.0.3',true]};
      if(!versions[state.mode])return;
      const [version,ready]=versions[state.mode];
      window.postMessage({type:'BAOBAO_KCB_PONG',requestId:state.mode==='wrong'?'wrong-nonce':m.requestId,version,ready},location.origin);
    }
    if(m.type==='BAOBAO_KCB_VERIFY_SOURCE'){
      state.verify=(state.verify||0)+1;
      window.postMessage({type:'BAOBAO_KCB_SOURCE_RESULT',requestId:m.requestId,sourceReceipt:m.sourceReceipt,ok:state.sourceLive!==false},location.origin);
    }
    if(m.type==='BAOBAO_KCB_START'){
      state.starts++;
      if(!state.sendStart)return;
      if(state.mode!=='ready')return;
      window.postMessage({type:'BAOBAO_KCB_ACK',requestId:m.requestId},location.origin);
      window.postMessage({type:'BAOBAO_KCB_DONE',requestId:m.requestId,sourceReceipt:'b34eaf5e-8057-447b-8c6c-83a8e0bf0c35',sourceLabel:'合＊＊甲',rows:[row],total:1,filtered:0,exportTotal:3,exportOnly:2},location.origin);
    }
  });
}
(async()=>{
 const browser=await chromium.launch({...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{}),headless:true,args:['--no-sandbox']});
 const outgoingWrites=[];
 const setup=async(mode,userAgent)=>{
  const page=await browser.newPage({viewport:{width:1280,height:840},acceptDownloads:true,...(userAgent?{userAgent}:{})});
  await page.route('**/*',route=>{
   const target=new URL(route.request().url());
   if(['http:','https:'].includes(target.protocol)&&target.origin!==origin){
    if(route.request().method()!=='GET')outgoingWrites.push(route.request().method());
    return route.abort();
   }
   return route.continue();
  });
  await page.addInitScript(installFixture,{initial:mode,row:synthetic});
  await page.goto(url);
  return page;
 };
 const open=async(page)=>{
  await page.getByRole('button',{name:'添加 / 导入',exact:false}).first().click();
  await page.getByRole('button',{name:'咔嚓保采集',exact:true}).click();await page.getByRole('button',{name:'打开咔嚓保并采集',exact:true}).click();
  await page.getByRole('dialog',{name:'咔嚓保保单采集'}).waitFor();
  assert.equal(await page.getByRole('button',{name:'打开咔嚓保采集',exact:true}).count(),0);
 };
 const wait=async(page,phase)=>{
  const loc=page.locator('[data-kcb-bridge="'+phase+'"]');
  await loc.waitFor({timeout:7000});
  if(titles[phase]) await page.getByText(titles[phase],{exact:true}).waitFor();
  const guide=['missing','outdated','disconnected'].includes(phase);assert.equal(await loc.getAttribute('data-kcb-install-guide'),guide?'true':null);
  const d=page.getByRole('dialog',{name:'咔嚓保保单采集'}),shell=d.locator(':scope > div').first();
  await page.waitForTimeout(80);
  const shellBox=await shell.boundingBox();assert.ok(shellBox&& (guide?shellBox.height>566:Math.abs(shellBox.height-566)<=2),'collector modal height '+phase+' '+JSON.stringify(shellBox));
  if(guide){await d.locator('[data-dialog-body]').evaluate(el=>el.scrollTop=0);const image=await d.locator('[data-install-media]').boundingBox(),next=await d.getByRole('button',{name:'下一步',exact:false}).boundingBox(),footer=await d.locator('.workspace-dialog-footer').boundingBox();assert.ok(image.y+image.height<=footer.y+1&&next.y+next.height<=footer.y+1,'guide initial content hidden '+phase);}
 };
 const set=async(page,mode)=>page.evaluate(mode=>{window.__kcbUiTest.mode=mode;sessionStorage.setItem('fixture-kcb-mode',mode);},mode);
 const counts=page=>page.evaluate(()=>({pings:window.__kcbUiTest.pings,starts:window.__kcbUiTest.starts}));
 const noCollect=async page=>assert.equal((await counts(page)).starts,0,'detection must not begin collection');
 const canCsv=async page=>{const b=page.getByRole('button',{name:'选择官网 CSV',exact:true});if(!(await b.isVisible()))await page.getByText('已经有以前导出的文件',{exact:true}).click();assert(await b.isEnabled());};
 const retry=async page=>{const btn=page.getByRole('button',{name:'重新检测',exact:true});if(await btn.isVisible())await btn.click();else await page.evaluate(()=>window.dispatchEvent(new Event('focus')));};
 const zip=async page=>{
   const download=page.getByRole('link',{name:'下载采集助手',exact:true}).last();
   await download.waitFor();
   const href=await download.getAttribute('href');
   assert.equal(new URL(href,origin).pathname,'/downloads/'+pluginName);
   const response=await page.request.get(new URL(href,origin).href);
   assert.equal(response.status(),200);
   const bytes=await response.body();
   assert.equal(bytes.subarray(0,4).toString('hex'),'504b0304');
   assert.deepEqual(bytes,fs.readFileSync(path.join(__dirname,'../public/downloads',pluginName)));
   const [downloaded]=await Promise.all([page.waitForEvent('download'),download.click()]);
   assert.equal(downloaded.suggestedFilename(),pluginName);
   await downloaded.delete();
 };
 try{
  const missing=await setup('missing');
  await open(missing);await wait(missing,'missing');
  assert.ok((await counts(missing)).pings>0);await noCollect(missing);await canCsv(missing);
  await zip(missing);console.log('PASS: missing extension shows guided install and serves exact downloadable ZIP');
  await set(missing,'ready');await retry(missing);await wait(missing,'ready');await noCollect(missing);
  console.log('PASS: install followed by re-detection sees current ready bridge and does not collect automatically');
  await set(missing,'missing');await retry(missing);await wait(missing,'disconnected');await noCollect(missing);await canCsv(missing);
  console.log('PASS: previously connected bridge becomes disconnected on retry timeout');
  await set(missing,'ready');
  await Promise.all([missing.waitForNavigation(),missing.getByRole('button',{name:'安装好了，刷新并检测',exact:true}).click()]);
  await wait(missing,'ready');await noCollect(missing);await canCsv(missing);
  console.log('PASS: refresh guidance restores wizard and re-detects installed extension');
  await missing.evaluate(()=>{window.__kcbUiTest.sendStart=false;});
  await missing.getByRole('button',{name:'采集投保完成订单',exact:true}).click();
  await wait(missing,'disconnected');assert.equal((await counts(missing)).starts,1);await canCsv(missing);
  console.log('PASS: stale ready bridge without collection ACK is shown disconnected and retains CSV path');
  await missing.evaluate(()=>{window.__kcbUiTest.sendStart=true;});await retry(missing);await wait(missing,'ready');
  await missing.getByRole('button',{name:'采集投保完成订单',exact:true}).click();
  await missing.getByText(/2 条仅存在于导出/).waitFor();
  assert.equal((await counts(missing)).starts,2);
  await missing.getByText('合＊＊甲',{exact:true}).waitFor();
  await missing.getByText(/这是试用预览，不会保存客户或保单/).waitFor();
  assert.equal(await missing.getByRole('button',{name:/确认导入/}).count(),0);
  await missing.evaluate(()=>{window.__kcbUiTest.sourceLive=false;window.dispatchEvent(new Event('focus'));});
  await missing.getByText(/咔嚓保账号或订单页已变化，旧预览已清除/).waitFor();
  assert.equal(await missing.getByText('合＊＊甲',{exact:true}).count(),0);
  console.log('PASS: account switch erased preview; demo has no save action');
  console.log('PASS: explicit capture with simulated current bridge reaches preview without auto-saving');
  await missing.close();
  const old=await setup('old');await open(old);await wait(old,'outdated');await noCollect(old);await canCsv(old);
  assert.equal(await old.getByRole('button',{name:'采集投保完成订单',exact:true}).count(),0);
  await old.getByText('安装遇到问题？',{exact:true}).click();
  await old.getByText('当前 v1.0.2，', {exact:false}).waitFor();
  await old.close();console.log('PASS: old version is distinguishable and not permitted to collect');
  const disconnected=await setup('disconnected');await open(disconnected);await wait(disconnected,'disconnected');await noCollect(disconnected);await canCsv(disconnected);await disconnected.close();
  console.log('PASS: extension installed but background not ready is distinguishable');
  const wrong=await setup('wrong');await open(wrong);await wait(wrong,'missing');await noCollect(wrong);await wrong.close();
  console.log('PASS: unrelated PONG nonce cannot masquerade as installed bridge');
  const next=await setup('future');await open(next);await wait(next,'ready');await noCollect(next);await canCsv(next);await next.close();
  console.log('PASS: later compatible version stays ready');
  const unsupported=await setup('ready',safari);await open(unsupported);await wait(unsupported,'unsupported');await canCsv(unsupported);assert.deepEqual(await counts(unsupported),{pings:0,starts:0});await unsupported.close();
  console.log('PASS: non-Chrome UA shows fallback with no bridge requests');
  assert.equal(outgoingWrites.length,0);console.log('PASS: zero external writes');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
