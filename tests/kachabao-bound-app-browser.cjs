/* Production bundle acceptance with synthetic auth, spaces, RPC and source bridge.
 * Does not use a browser profile or contact any external server. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const previewOnly=!!process.env.KCB_PREVIEW_DIST;
const dist=path.resolve(process.env.KCB_PREVIEW_DIST||process.env.KCB_PROD_DIST||'dist');
const setupText=fs.readFileSync(path.join(__dirname,'ui/setup.js'),'utf8');
const source={orderId:'scope-fixture-01',policyNumber:'0001234',productName:'合成账户绑定保单',status:'投保完成',applicant:'独立合成客户',insured:'独立合成客户',premium:'100',coverage:'1000',effectiveDate:'2026-11-01',expiryDate:'2027-10-31',paymentYears:'缴1年',coveragePeriod:'保1年',personGroup:'g1'};
const receipt='a0000000-0000-4000-8000-000000000001';
const A={id:'u1',email:'fixture@example.com',aud:'authenticated',role:'authenticated',app_metadata:{provider:'email'},user_metadata:{}}, B={...A,id:'u2',email:'other@example.com'};
const makeServer=()=>http.createServer((req,res)=>{
 const f=path.resolve(dist,'.'+decodeURIComponent(new URL(req.url,'http://local').pathname));
 if(f!==dist&&!f.startsWith(dist+path.sep))return res.writeHead(403).end();
 const file=fs.existsSync(f)&&fs.statSync(f).isDirectory()?path.join(f,'index.html'):f;
 if(!fs.existsSync(file))return res.writeHead(404).end();
 res.setHeader('Content-Type',{'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml'}[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);
});
function installBridge({source,receipt}){
 window.__boundFixture={sourceValid:true,sourceChecks:0,starts:0};
 window.addEventListener('message',e=>{
  if(e.source!==window||e.origin!==location.origin)return;const d=e.data||{},send=m=>window.postMessage({requestId:d.requestId,...m},location.origin);
  if(d.type==='BAOBAO_KCB_PING')send({type:'BAOBAO_KCB_PONG',version:'99.0.0',ready:true});
  if(d.type==='BAOBAO_KCB_START'){window.__boundFixture.starts++;send({type:'BAOBAO_KCB_ACK'});send({type:'BAOBAO_KCB_DONE',rows:[source],total:1,filtered:0,exportTotal:1,exportOnly:0,sourceReceipt:receipt,sourceLabel:'采集测***试'});}
  if(d.type==='BAOBAO_KCB_VERIFY_SOURCE'){window.__boundFixture.sourceChecks++;send({type:'BAOBAO_KCB_SOURCE_RESULT',sourceReceipt:d.sourceReceipt,ok:window.__boundFixture.sourceValid});}
 });
}
(async()=>{
 const server=makeServer();await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
 const setup=eval('('+setupText.replaceAll('__BASE_URL__',origin).trim().replace(/;$/,'')+')');
 const browser=await chromium.launch({...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{channel:'chrome'}),headless:true,args:['--no-sandbox']});
 async function scenario(mode){
   const context=await browser.newContext({viewport:{width:1304,height:880}});await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
   if(context.routeWebSocket)await context.routeWebSocket('**/*',socket=>socket.close());
   const page=await context.newPage();await page.addInitScript(installBridge,{source,receipt});await setup(page);
   let current=A,commits=0;
   await page.route('**/auth/v1/user',route=>current?route.fulfill({json:current}):route.fulfill({status:401,json:{message:'expired synthetic session'}}));
   await page.route('**/rest/v1/user_spaces*',route=>route.fulfill({json:current?.id==='u1'?{app_id:'app_yp9dq7mofjm'}:{app_id:'space-B'}}));
   await page.route('**/rest/v1/rpc/commit_kachabao_import_v1',async route=>{
    const body=route.request().postDataJSON();commits++;
    assert.equal(body.p_expected_user_id,'u1');assert.equal(body.p_app_id,'app_yp9dq7mofjm');
    assert.equal(current?.id,'u1');page._follow.contacts=body.p_contacts;page._follow.renewal=body.p_renewal;
    await route.fulfill({json:'2026-11-23T04:00:00Z'});
   });
   await page.keyboard.press('Escape');
   await page.getByRole('button',{name:/添加 \/ 导入/}).first().click();await page.getByRole('button',{name:'咔嚓保采集',exact:true}).click();await page.getByRole('button',{name:'打开咔嚓保并采集',exact:true}).click();
   await page.getByRole('button',{name:'采集投保完成订单',exact:true}).click();
   const preview=page.getByRole('dialog',{name:'咔嚓保保单导入'});await preview.waitFor();await preview.getByText('采集测***试',{exact:true}).waitFor();await preview.getByText('fi***@example.com',{exact:true}).waitFor();
   const button=preview.getByRole('button',{name:'确认导入 1 份',exact:true});
   await preview.getByRole('checkbox',{name:'我已核对来源和目标账号'}).waitFor();
   assert.equal(await button.isDisabled(),true);
   await preview.getByRole('checkbox',{name:'我已核对来源和目标账号'}).check();await button.waitFor();
   if(mode==='logout-event'){
     current=null;
     await page.evaluate(()=>{const channel=new BroadcastChannel('sb-ulgqiixqaxxgodyowrep-auth-token');channel.postMessage({event:'SIGNED_OUT',session:null});channel.close();});
     await preview.waitFor({state:'hidden'});
     assert.equal(commits,0);console.log('PASS',mode,'scoped RPC calls',commits);await context.close();return;
   }
   if(mode==='target-switch')current=B;
   if(mode==='expired')current=null;
   if(mode==='source-switch')await page.evaluate(()=>{window.__boundFixture.sourceValid=false;});
   await button.click();
   if(mode==='normal'){
    await preview.getByText('保单已导入',{exact:true}).waitFor();assert.equal(commits,1);assert.ok(page._follow.renewal.policies.some(p=>p.policyNumber===source.policyNumber));
    assert.ok(await page.evaluate(()=>window.__boundFixture.sourceChecks>=3));
   }else{
    await page.getByRole('dialog',{name:'咔嚓保保单采集'}).waitFor();assert.equal(commits,0);
   }
   console.log('PASS',mode,'scoped RPC calls',commits);
   await context.close();
 }
 async function demo(){
   const context=await browser.newContext({viewport:{width:1304,height:880}});
   await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
   const page=await context.newPage();let commits=0;
   await page.route('**/rest/v1/rpc/commit_kachabao_import_v1',route=>{commits++;return route.abort()});
   await page.addInitScript(installBridge,{source,receipt});
   await page.goto(origin+'/?previewData=1');
   await page.getByRole('button',{name:/添加 \/ 导入/}).first().click();await page.getByRole('button',{name:'咔嚓保采集',exact:true}).click();await page.getByRole('button',{name:'打开咔嚓保并采集',exact:true}).click();
   await page.getByRole('button',{name:'采集投保完成订单',exact:true}).click();
   const d=page.getByRole('dialog',{name:'咔嚓保保单导入'});await d.getByText('这是试用预览，不会保存客户或保单。',{exact:false}).waitFor();
   assert.equal(await d.getByRole('button',{name:/确认导入/}).count(),0);assert.equal(await d.getByRole('checkbox').count(),0);
   assert.equal(commits,0);await context.close();console.log('PASS local preview no save action and zero RPC');
 }
 try{if(previewOnly)await demo();else for(const mode of ['normal','target-switch','expired','source-switch','logout-event'])await scenario(mode);}finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
