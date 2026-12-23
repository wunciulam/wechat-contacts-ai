/* Real Chrome extension integration test with every request intercepted.
   No live account, live service, or production customer data is contacted. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');
const root=path.resolve(__dirname,'..');
const ext=path.join(root,'tools/kachabao-capture');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'kcb-browser-fixture-'));
const order='https://www.kachabao.com/index/pcHome/order';
const portalHome='https://www.kachabao.com/index/pcHome';
const staleOrder=process.env.STALE_ORDER==='1';
const loginWait=process.env.LOGIN_WAIT==='1'||process.env.CANCEL_WAIT==='1';
const cancelWait=process.env.CANCEL_WAIT==='1';
const app='https://baobao-46d.pages.dev/';
const nonce='a1234567-0000-0000-0000-000000000001';
const fields=['订单号','商品ID','商品名称','保单状态','保费','首年推广费','活动补贴','支付金额','投保时间','退保时间','保单号','保障额度','保险起期','保险止期','保障时间','缴费期限','是否续保订单','投保人','投保人证件号','投保人手机','投保人性别','投保人出生日期','投保人邮箱','微信昵称','被保人','被保人证件号','被保人性别','被保人出生日期','订单生成时间','付款时间','开户行编码','开户行信息'];
const row=(i,renew)=>({订单号:'fixture'+i,商品ID:'fixture',商品名称:'合成测试商品'+i,保单状态:'投保完成',保费:'100',投保时间:'2026-12-01',保单号:'000000000000000'+i,保障额度:'100000',保险起期:'2026-12-01',保险止期:'2027-11-30',保障时间:'保1年',缴费期限:'缴1年',是否续保订单:renew,投保人:'测试甲'+i,被保人:'测试乙'+i,投保人证件号:'synthetic-private-never-transmit',投保人手机:'synthetic-private-never-transmit',开户行信息:'synthetic-private-never-transmit'});
const csv='\uFEFF'+fields.join(',')+'\r\n'+[row(1,'是'),row(2,'否'),row(3,'否')].map(r=>fields.map(k=>r[k]||'').join(',')).join('\r\n')+'\r\n';
(async()=>{
  const context=await chromium.launchPersistentContext(profile,{
    headless:true,
    executablePath:process.env.CHROME_PATH||chromium.executablePath(),
    ignoreDefaultArgs:['--disable-extensions'],
    args:['--disable-extensions-except='+ext,'--load-extension='+ext,'--no-sandbox'],
  });
  try {
    const calls=[];let currentAccount='fixture-stable-account-A';let authenticated=!loginWait;
    await context.route('**/*',async route=>{
      const req=route.request();const url=new URL(req.url());
      if(url.origin==='https://www.kachabao.com' && url.pathname==='/index/pcHome/login')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Fixture login page</title><a id="login" href="'+order+'">Login fixture</a>'});
      if(url.origin==='https://www.kachabao.com' && ['/index/pcHome/order','/index/pcHome'].includes(url.pathname)) {
        if(!authenticated)return route.fulfill({status:302,headers:{location:'https://www.kachabao.com/index/pcHome/login'}});
        return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Fixture order page</title><p>Test fixture only</p>'});
      }
      if(url.origin==='https://baobao-46d.pages.dev' && url.pathname==='/') return route.fulfill({contentType:'text/html',body:`<!doctype html><title>Fixture BaoBao</title><button id="start">采集测试</button><script>
        window.result=[];window.addEventListener('message',e=>{if(e.data&&e.data.type&&e.data.type!=='BAOBAO_KCB_START')window.result.push(e.data)});
        document.getElementById('start').onclick=()=>window.postMessage({type:'BAOBAO_KCB_START',requestId:'${nonce}'},location.origin);
      </script>`});
      if(url.origin==='https://www.kachabao.com' && url.pathname==='/agent/info'){calls.push(url.pathname);return route.fulfill({json:authenticated?{ret:0,data:{agent:{agentId:currentAccount,truename:'测试账户甲',mobile:'synthetic-private-never-transmit'}}}:{ret:10017}});}
      if(url.origin==='https://www.kachabao.com' && (url.pathname==='/PcDeal/getDeals' || url.pathname==='/PcDeal/checkParams' || url.pathname==='/PcDeal/exportDeals')) {
        calls.push(url.pathname);
        const params=req.method()==='POST'?new URLSearchParams(req.postData()):url.searchParams;
        assert.equal(params.get('dealState'),'5');assert.equal(params.get('renewalType'),'0');assert.equal(params.get('insuranceBegTime'),'');
        if(url.pathname==='/PcDeal/getDeals')return route.fulfill({json:{ret:0,data:{dealNum:'2',dealList:[1,2].map(i=>({deal_id:'fixture'+i,insurance_name:'测试甲'+i,product_title:'合成测试商品'+i,dealStateTxt:'投保完成'}))}}});
        if(url.pathname==='/PcDeal/checkParams')return route.fulfill({json:{ret:0}});
        return route.fulfill({contentType:'text/csv; charset=utf-8',body:csv});
      }
      return route.abort('blockedbyclient');
    });
    const target=loginWait?null:await context.newPage();
    // SPA navigation does not re-run declarative content scripts for a prior unmatched document.
    if(target)await target.goto(staleOrder?portalHome:order);
    if(staleOrder&&target) await target.evaluate(url=>history.pushState(null,'',url),order);
    const source=await context.newPage();
    await source.goto(app);
    await source.waitForTimeout(500);
    source.once('dialog',d=>d.accept());
    await source.locator('#start').click();
    await source.waitForFunction(()=>window.result.some(r=>r.type==='BAOBAO_KCB_ACK'));
    let beforeLogin=[];
    if(loginWait){
      try{await source.waitForFunction(()=>window.result.some(r=>r.type==='BAOBAO_KCB_PROGRESS'&&r.phase==='awaiting_login'),{},{timeout:25000});}catch(e){console.log('fixture events',await source.evaluate(()=>window.result.map(({type,phase,message,reason})=>({type,phase,message,reason}))),'fixture tabs',context.pages().map(p=>p.url()));throw e;}
      beforeLogin=calls.slice();assert.ok(beforeLogin.every(c=>c==='/agent/info')); 
      const login=context.pages().find(p=>p.url().startsWith('https://www.kachabao.com/'));assert.ok(login);await login.waitForURL('**/index/pcHome/login*',{timeout:10000});
      if(cancelWait){
        await source.evaluate(requestId=>window.postMessage({type:'BAOBAO_KCB_CANCEL',requestId},location.origin),nonce);
        await source.waitForTimeout(500);
      }
      authenticated=true;await login.locator('#login').click();
      if(cancelWait){await source.waitForTimeout(4000);assert.deepEqual(calls,beforeLogin);assert.equal(await source.evaluate(()=>window.result.some(r=>r.type==='BAOBAO_KCB_DONE')),false);console.log('PASS actual Chromium canceled login wait, no account or orders read');return;}
    }
    await source.waitForFunction(()=>window.result.some(r=>r.type==='BAOBAO_KCB_DONE'||r.type==='BAOBAO_KCB_ERROR'),{},{timeout:25000});
    const messages=await source.evaluate(()=>window.result);
    const end=messages.find(r=>r.type==='BAOBAO_KCB_DONE'||r.type==='BAOBAO_KCB_ERROR');
    assert.equal(end.type,'BAOBAO_KCB_DONE',end.message);
    assert.equal(end.requestId,nonce);assert.equal(end.rows.length,2);assert.equal(end.total,2);assert.equal(end.exportTotal,3);assert.equal(end.exportOnly,1);assert.ok(!end.rows.some(row=>row.orderId==='fixture3'));
    assert.ok(!JSON.stringify(end).includes('synthetic-private-never-transmit'));
    assert.deepEqual(calls,[...beforeLogin,'/agent/info','/PcDeal/getDeals','/PcDeal/checkParams','/PcDeal/exportDeals','/PcDeal/getDeals','/agent/info']);
    assert.ok(end.sourceReceipt);assert.ok(end.sourceLabel);assert.ok(!JSON.stringify(end).includes(currentAccount));
    const verify=async(i)=>{const requestId='a1234567-0000-0000-0000-'+String(i).padStart(12,'0');await source.evaluate(msg=>window.postMessage(msg,location.origin),{type:'BAOBAO_KCB_VERIFY_SOURCE',requestId,sourceReceipt:end.sourceReceipt});await source.waitForFunction(id=>window.result.some(m=>m.type==='BAOBAO_KCB_SOURCE_RESULT'&&m.requestId===id),requestId,{timeout:10000});return source.evaluate(id=>window.result.find(m=>m.type==='BAOBAO_KCB_SOURCE_RESULT'&&m.requestId===id),requestId);};
    assert.equal((await verify(2)).ok,true);assert.equal((await verify(3)).ok,true);
    currentAccount='fixture-stable-account-B';const switched=await verify(4);assert.equal(switched.ok,false);assert.equal(switched.reason,'source_changed');
    currentAccount='fixture-stable-account-A';assert.equal((await verify(5)).ok,false);
    console.log('PASS: actual Chromium extension '+(loginWait?'user-login resume':staleOrder?'SPA/stale-order recovery':'active order')+' + complete synthetic CSV captured; sensitive fields excluded.');
  }finally{await context.close();fs.rmSync(profile,{recursive:true,force:true});}
})().catch(err=>{console.error(err.message);process.exitCode=1});
