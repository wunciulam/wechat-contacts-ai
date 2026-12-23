const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const base=path.resolve(__dirname,'../tools/kachabao-capture');
const source=name=>fs.readFileSync(path.join(base,name),'utf8');
const portal='https://www.kachabao.com/index/pcHome/order';
const app='https://baobao-46d.pages.dev/';
const currentVersion=JSON.parse(source('manifest.json')).version;
const webcrypto=require('node:crypto').webcrypto;
const requester={tabId:1,documentId:'fixture-document',origin:'https://baobao-46d.pages.dev'};
const accountId='private-fixture-account-A';
const accountResponse=(id=accountId)=>({ret:0,data:{agent:{agentId:id,truename:'测试姓名',mobile:'synthetic-private-phone'}}});
const declaration={requester,captureId:'f0000000-0000-0000-0000-000000000001'};
const nonce='f0000000-0000-0000-0000-000000000001';
const rows=[1,2].map(i=>({orderId:'A'+i,applicant:'测试甲'+i,productName:'合成商品'+i,status:'投保完成'}));
const toList=rows=>rows.map(row=>({deal_id:row.orderId,insurance_name:row.applicant,product_title:row.productName,dealStateTxt:row.status}));

function portalFixture({total=2,list=toList(rows),exportRows=rows,filtered=0,after=total,afterList=list,gate=0,accounts=[accountId]}={}) {
  const calls=[];
  let listener,passes=0,accountCalls=0,overrideAccount;
  const context=vm.createContext({
    URL, URLSearchParams, TextDecoder, AbortController, setTimeout, clearTimeout, Error, Uint8Array,crypto:webcrypto,
    location:{href:portal},
    chrome:{runtime:{id:'ext',getManifest:()=>({version:currentVersion}),onMessage:{addListener(fn){listener=fn;}}}},
    parseKachaCsv:()=>({rows:exportRows,total:exportRows.length+filtered,filtered}),
    fetch:async (url,opts)=>{
      calls.push({url,opts});
      let data='example sanitized synthetic export';
      if(url==='/agent/info'){
        const value=overrideAccount===undefined?accounts[Math.min(accountCalls++,accounts.length-1)]:overrideAccount;
        data=JSON.stringify(typeof value==='object'?value:accountResponse(value));
      } else if(url.includes('getDeals')) {
        const page=Number(new URLSearchParams(opts.body).get('page'));
        if(page===1)passes++;
        data=JSON.stringify({ret:0,data:{dealNum:passes===1?total:after,dealList:(passes===1?list:afterList).slice((page-1)*10,page*10)}});
      } else if(url.includes('checkParams')) {
        data=JSON.stringify({ret:gate});
      }
      return new Response(data);
    }
  });
  vm.runInContext(source('collector-entry.js'),context);
  const run=(extra={})=>new Promise(resolve=>listener({type:'BAOBAO_KCB_COLLECT',...declaration,...extra},{id:'ext'},resolve));
  const verify=(sourceReceipt,who=requester)=>new Promise(resolve=>listener({type:'BAOBAO_KCB_COLLECTOR_VERIFY_SOURCE',sourceReceipt,requester:who},{id:'ext'},resolve));
  return {run,calls,listener,verify,setAccount:v=>{overrideAccount=v;}};
}
test('automatic capture: checks a complete status-only export, with all renewal types and no date restriction',async()=>{
  const {run,calls}=portalFixture();
  const result=await run();
  assert.equal(result.ok,true); assert.equal(result.total,2); assert.equal(result.rows.length,2);assert.equal(result.exportTotal,2);assert.equal(result.exportOnly,0);
  assert.equal(calls.length,6);
  for(const call of calls) {
    const params=new URLSearchParams(call.opts.method==='POST'?call.opts.body:call.url.split('?')[1]);
    if(call.url==='/agent/info')continue;
    assert.equal(params.get('dealState'),'5'); assert.equal(params.get('renewalType'),'0'); assert.equal(params.get('insuranceBegTime'),'');
    assert.equal(call.opts.redirect,'error'); assert.equal(call.opts.credentials,'same-origin');
    if(call.opts.method==='POST') assert.equal(call.opts.headers['X-Requested-With'],'XMLHttpRequest');
  }
  assert.ok(calls[2].url.includes('checkParams')); assert.ok(calls[3].url.includes('exportDeals'));
});
test('zero results skip export',async()=>{
  const {run,calls}=portalFixture({total:0,list:[]});
  const result=await run(); assert.equal(result.ok,true); assert.equal(result.total,0); assert.equal(calls.length,3);
});
test('portal rejection or inconsistent counts never returns rows',async()=>{
  for(const opts of [{gate:1},{exportRows:[rows[0]]},{filtered:1},{after:3},{exportRows:[rows[0],rows[0]]}]) {
    const result=await portalFixture(opts).run(); assert.equal(result.ok,false); assert.equal('rows' in result,false);
  }
});
test('only extension worker may trigger portal collector',()=>{
  const {listener}=portalFixture();
  assert.equal(listener({type:'BAOBAO_KCB_COLLECT'},{id:'other'},()=>assert.fail('response')),false);
  assert.equal(listener({type:'BAOBAO_KCB_COLLECT'},{id:'ext',tab:{id:1}},()=>assert.fail('response')),false);
});
test('worker routes data back only on originating port and denies unapproved pages',async()=>{
  let listener; const tab={id:2,url:portal,status:'complete'};
  const context=vm.createContext({
    URL,Set,Error,setTimeout,
    chrome:{runtime:{id:'ext',getManifest:()=>({version:currentVersion}),onMessage:{addListener(fn){listener=fn;}}},
      tabs:{query:async()=>[tab],get:async()=>tab,sendMessage:async(_tab,msg)=>msg.type==='BAOBAO_KCB_COLLECTOR_PING'?{type:'BAOBAO_KCB_COLLECTOR_PONG',ready:true,version:currentVersion}:{ok:true,rows,total:2,filtered:0,sourceReceipt:nonce,sourceLabel:'测试*'}}}
  });
  vm.runInContext(source('background.js'),context);
  const send=(sender,requestId=nonce)=>new Promise((resolve,reject)=>{
    const accepted=listener({type:'BAOBAO_KCB_START',requestId},sender,resolve); if(!accepted)reject(Error('denied'));
  });
  const sender={id:'ext',frameId:0,documentId:'fixture-document',url:app,tab:{id:1,url:app}};
  const result=await send(sender); assert.equal(result.type,'BAOBAO_KCB_DONE');assert.equal(result.requestId,nonce);assert.equal(result.total,2);
  await assert.rejects(()=>send({...sender,url:'https://baobao-46d.pages.dev.evil.example'}));
  await assert.rejects(()=>send({...sender,frameId:1}));
  await assert.rejects(()=>send({...sender,url:'http://127.0.0.1:4198/',tab:{id:1,url:'http://127.0.0.1:4198/'}}));
  await assert.rejects(()=>send(sender,'invalid'));
});
test('manifest has no cookie, history or storage permissions',()=>{
  const manifest=JSON.parse(source('manifest.json')); assert.deepEqual(manifest.permissions||[],['scripting']);
  assert.deepEqual(manifest.host_permissions,['https://www.kachabao.com/*']);
  assert.equal(manifest.content_scripts.every(s=>!s.all_frames),true);
});

test('packaged collector uses the real CSV parser and emits only whitelisted fields',async()=>{
  const header='订单号,保单号,商品名称,保单状态,投保人,被保人,保费,保障额度,保险起期,保险止期,缴费期限,保障时间,投保人证件号,投保人手机,开户行信息';
  const csv=header+'\n01,000000000002,合成测试产品,投保完成,测试甲,测试乙,100,100000,2026-12-01,2027-11-30,缴1年,保1年,synthetic-private,synthetic-private,synthetic-private';
  let fn;
  const context=vm.createContext({
    URL,URLSearchParams,TextDecoder,AbortController,setTimeout,clearTimeout,Error,Uint8Array,crypto:webcrypto,
    location:{href:portal},
    chrome:{runtime:{id:'ext',getManifest:()=>({version:currentVersion}),onMessage:{addListener(listener){fn=listener;}}}},
    fetch:async (url)=>new Response(url==='/agent/info'?JSON.stringify(accountResponse()):url.includes('getDeals')?JSON.stringify({ret:0,data:{dealNum:1,dealList:[{deal_id:"01",insurance_name:"测试甲",product_title:"合成测试产品",dealStateTxt:"投保完成"}]}}):url.includes('checkParams')?'{"ret":0}':csv)
  });
  vm.runInContext(source('collector.js'),context);
  const result=await new Promise(resolve=>fn({type:'BAOBAO_KCB_COLLECT',...declaration},{id:'ext'},resolve));
  assert.equal(result.ok,true);assert.equal(result.rows[0].policyNumber,'000000000002');assert.ok(!JSON.stringify(result).includes('synthetic-private'));
});
test('bridge accepts only its own window and the pending matching response nonce',()=>{
  let fn, sent, reply;
  const events=[];
  const window={confirm:()=>true,addEventListener(_,listener){fn=listener;},postMessage(value,origin){events.push({value,origin});}};
  const chrome={runtime:{sendMessage(value,callback){sent=value;reply=callback;}}};
  vm.runInContext(source('bridge.js'),vm.createContext({window,chrome,location:{origin:'https://baobao-46d.pages.dev'}}));
  const data={type:'BAOBAO_KCB_START',requestId:nonce};
  fn({source:{},origin:'https://baobao-46d.pages.dev',data});assert.equal(sent,undefined);
  fn({source:window,origin:'https://evil.example',data});assert.equal(sent,undefined);
  fn({source:window,origin:'https://baobao-46d.pages.dev',data});assert.equal(sent.requestId,nonce);
  assert.equal(events[0].value.type,'BAOBAO_KCB_ACK');
  reply({type:'BAOBAO_KCB_DONE',requestId:'deadbeef',rows});
  assert.equal(events[1].value.type,'BAOBAO_KCB_ERROR');assert.equal('rows' in events[1].value,false);
});

test('bridge requires native confirmation and excludes other localhost ports',()=>{
  let listener,started=false;const events=[];
  const window={confirm:(value)=>{assert.ok(value.includes('投保完成'));assert.ok(value.includes('4197'));return false;},addEventListener(_,fn){listener=fn;},postMessage(value){events.push(value);}};
  const chrome={runtime:{sendMessage(){started=true;}}};
  vm.runInContext(source('bridge.js'),vm.createContext({window,chrome,location:{origin:'http://127.0.0.1:9999'}}));
  assert.equal(listener,undefined);
  vm.runInContext(source('bridge.js'),vm.createContext({window,chrome,location:{origin:'http://127.0.0.1:4197'}}));
  listener({source:window,origin:'http://127.0.0.1:4197',data:{type:'BAOBAO_KCB_START',requestId:nonce}});
  assert.equal(started,false);assert.equal(events[0].type,'BAOBAO_KCB_ERROR');
});

test('health worker proves manifest version and does not touch any tabs',()=>{
  let listener, response;
  const version=JSON.parse(source('manifest.json')).version;
  const context=vm.createContext({URL,Set,Error,setTimeout,chrome:{
    runtime:{id:'ext',getManifest:()=>({version}),onMessage:{addListener(fn){listener=fn;}}},
    get tabs(){assert.fail('health may not inspect or open tabs');},
  }});
  vm.runInContext(source('background.js'),context);
  const sender={id:'ext',frameId:0,documentId:'fixture-document',url:app,tab:{id:1,url:app}};
  const request={type:'BAOBAO_KCB_PING',requestId:nonce};
  listener(request,sender,r=>response=r);
  assert.equal(response.type,'BAOBAO_KCB_PONG');
  assert.equal(response.version,version);assert.equal(response.requestId,nonce);
  assert.equal(response.ready,true);assert.equal(response.capabilities.includes('captureCompletedOrders'),true);
  for(const bad of [{...sender,id:'foreign'},{...sender,frameId:1},{...sender,url:'https://other.test'},{...sender,url:'http://localhost:4198/'}]){
    assert.equal(listener(request,bad,()=>assert.fail('must not respond')),false);
  }
  listener({...request,requestId:'unsafe'},sender,()=>assert.fail('invalid nonce'));
});
function healthHarness({version=currentVersion,reply='ok',origin='https://baobao-46d.pages.dev'}={}) {
  let fn, mode=reply, timerFn, runtimeCalls=0;const events=[];
  const window={confirm(){assert.fail('health must not confirm');},addEventListener(_,listener){fn=listener;},postMessage(value){events.push(value);}};
  const runtime={id:'ext',getManifest:()=>({version}),sendMessage(msg,cb){
    runtimeCalls++;assert.equal(msg.type,'BAOBAO_KCB_PING');
    if(mode==='throw')throw new Error('Extension context invalidated.');
    if(mode==='silent')return;
    if(mode==='lastError'){this.lastError={message:'Could not establish connection'};cb();delete this.lastError;return;}
    cb({type:'BAOBAO_KCB_PONG',requestId:mode==='wrongNonce'?'unknown':msg.requestId,ready:true,version:mode==='wrongVersion'?'9.0.0':version,capabilities:['captureCompletedOrders','healthCheck','verifySource','resumeAfterLogin']});
  }};
  vm.runInContext(source('bridge.js'),vm.createContext({window,chrome:{runtime},location:{origin},setTimeout:fn=>{timerFn=fn;return 1;},clearTimeout(){timerFn=undefined;}}));
  const ping=(id=nonce,source=window,eventOrigin=origin)=>fn?.({source,origin:eventOrigin,data:{type:'BAOBAO_KCB_PING',requestId:id}});
  return {ping,events,setMode:m=>{mode=m;},timeout:()=>timerFn?.(),invalidate:()=>{delete runtime.id;},count:()=>runtimeCalls};
}
test('health bridge rejects untrusted frames/nonces and never calls confirmation',()=>{
  const h=healthHarness();
  h.ping('wrong');h.ping(nonce,{});h.ping(nonce,undefined,'https://unexpected.test');
  assert.equal(h.count(),0);assert.equal(h.events.length,0);
  h.ping();
  assert.equal(h.events[0].ready,true);assert.equal(h.events[0].version,currentVersion);assert.equal(h.events[0].requestId,nonce);
  const blocked=healthHarness({origin:'http://127.0.0.1:4198'});blocked.ping();assert.equal(blocked.count(),0);
});
test('invalidated content script returns not-ready with its actually observed version',()=>{
  const h=healthHarness();h.invalidate();h.ping();
  assert.equal(h.events[0].ready,false);assert.equal(h.events[0].version,currentVersion);assert.equal(h.events[0].reason,'extension_context_invalidated');assert.equal(h.count(),0);
  const throwing=healthHarness({reply:'throw'});throwing.ping();
  assert.equal(throwing.events[0].reason,'extension_context_invalidated');
});
test('health bridge detects disconnect, version mismatch, bad nonce and timeout; later probes recover',()=>{
  for(const [mode,reason] of [['lastError','background_unreachable'],['wrongNonce','background_unreachable'],['wrongVersion','version_mismatch'],['silent','background_unreachable']]){
    const h=healthHarness({reply:mode});h.ping();if(mode==='silent')h.timeout();
    assert.equal(h.events.length,1);assert.equal(h.events[0].ready,false);assert.equal(h.events[0].reason,reason);
    h.setMode('ok');h.ping('a1234567-0000-0000-0000-000000000002');
    assert.equal(h.events[1].ready,true);assert.equal(h.events[1].version,currentVersion);
  }
});
test('v1.0.0 archive remains unchanged and has no safe health handshake',()=>{
  const {execFileSync}=require('node:child_process');
  const old=path.resolve(base,'../../public/downloads/kachabao-capture-v1.0.0.zip');
  const text=execFileSync('unzip',['-p',old,'bridge.js'],{encoding:'utf8'});
  assert.ok(!text.includes('BAOBAO_KCB_PING'));
  let fn;const events=[];
  const window={addEventListener(_,listener){fn=listener;},confirm(){assert.fail('probe must not prompt legacy capture');},postMessage(value){events.push(value);}};
  vm.runInContext(text,vm.createContext({window,location:{origin:app.slice(0,-1)},chrome:{runtime:{sendMessage(){assert.fail('legacy probe must not call background');}}}}));
  fn({source:window,origin:app.slice(0,-1),data:{type:'BAOBAO_KCB_PING',requestId:nonce}});
  assert.equal(events.length,0);
});

test('collector health ping does not fetch orders and reinjection is idempotent',()=>{
  let listeners=[];
  const context=vm.createContext({
    URL,URLSearchParams,TextDecoder,AbortController,setTimeout,clearTimeout,Error,Uint8Array,crypto:webcrypto,
    location:{href:portal},chrome:{runtime:{id:'ext',getManifest:()=>({version:currentVersion}),onMessage:{addListener(fn){listeners.push(fn);}}}},
    fetch(){assert.fail('health probe must not fetch portal');}
  });
  vm.runInContext(source('collector.js'),context);vm.runInContext(source('collector.js'),context);
  assert.equal(listeners.length,1);let result;
  listeners[0]({type:'BAOBAO_KCB_COLLECTOR_PING'},{id:'ext'},r=>result=r);
  assert.equal(result.type,'BAOBAO_KCB_COLLECTOR_PONG');assert.equal(result.ready,true);assert.equal(result.version,currentVersion);
  context.location.href='https://www.kachabao.com/index/pcHome';
  assert.equal(listeners[0]({type:'BAOBAO_KCB_COLLECTOR_PING'},{id:'ext'},()=>assert.fail('must not reply outside exact order route')),false);
});
test('missing reader is recovered only in exact order tab after authorized start; data read occurs exactly once', async()=>{
  let listener,ready=false,injections=0,reads=0;
  const tab={id:2,url:portal,status:'complete'};
  const context=vm.createContext({URL,Set,Error,setTimeout:fn=>fn(),chrome:{
    runtime:{id:'ext',getManifest:()=>({version:currentVersion}),onMessage:{addListener(fn){listener=fn;}}},
    scripting:{executeScript:async opts=>{assert.equal(opts.target.tabId,2);assert.equal(opts.target.frameIds[0],0);assert.equal(opts.files[0],'collector.js');injections++;ready=true;}},
    tabs:{query:async()=>[tab],get:async()=>tab,sendMessage:async(_id,msg)=>{
      if(msg.type==='BAOBAO_KCB_COLLECTOR_PING'){
        if(!ready)throw Error('Could not establish connection');
        return {type:'BAOBAO_KCB_COLLECTOR_PONG',version:currentVersion,ready:true};
      }
      if(msg.type==='BAOBAO_KCB_PROGRESS')return {ok:true};
      reads++;return {ok:true,rows,total:2,filtered:0,sourceReceipt:nonce,sourceLabel:'测试*'};
    }}
  }});
  vm.runInContext(source('background.js'),context);
  const sender={id:'ext',frameId:0,documentId:'fixture-document',url:app,tab:{url:app,id:1}};
  let pong;listener({type:'BAOBAO_KCB_PING',requestId:nonce},sender,r=>pong=r);
  assert.equal(pong.ready,true);assert.equal(injections,0);assert.equal(reads,0);
  const result=await new Promise(resolve=>listener({type:'BAOBAO_KCB_START',requestId:nonce},sender,resolve));
  assert.equal(result.type,'BAOBAO_KCB_DONE');assert.equal(injections,1);assert.equal(reads,1);
});

test('official list/export mismatch reconciles only complete unique list members over all pages',async()=>{
  const full=Array.from({length:12},(_,i)=>({orderId:'order'+i,applicant:'假客户'+i,productName:'假产品'+i,status:'投保完成'}));
  const extra={...full[0],orderId:'EXTRA'};
  const list=toList(full);
  const {run,calls}=portalFixture({total:12,list,exportRows:[extra,...full]});
  const result=await run();
  assert.equal(result.ok,true);assert.equal(result.total,12);assert.equal(result.exportTotal,13);assert.equal(result.exportOnly,1);
  assert.equal(result.rows.some(r=>r.orderId==='EXTRA'),false);
  const listCalls=calls.filter(c=>c.url.includes('getDeals')).map(c=>new URLSearchParams(c.opts.body).get('page'));
  assert.deepEqual(listCalls,['1','2','1','2']);
});
test('same count with different membership, conflicting identities, duplicate IDs, or wrong status fails closed',async()=>{
  for(const options of [
    {afterList:toList([rows[0],{...rows[1],orderId:'NEW'}])},
    {exportRows:[rows[0],{...rows[1],applicant:'不同客户'}]},
    {list:[toList(rows)[0],toList(rows)[0]]},
    {list:[toList(rows)[0],{...toList(rows)[1],dealStateTxt:'已退款'}]},
    {exportRows:[...rows,{...rows[0]}]},
    {exportRows:[rows[0],{...rows[1],orderId:'DIFFERENT'}]},
  ]){
    const result=await portalFixture(options).run();
    assert.equal(result.ok,false);assert.equal('rows' in result,false);
  }
});

test('source binding is private, permits repeat verification, rejects wrong requester without reading, and invalidates on account change',async()=>{
  const f=portalFixture();const result=await f.run();
  assert.equal(result.ok,true);assert.ok(result.sourceReceipt);assert.equal(result.sourceLabel,'测＊＊＊');assert.ok(!JSON.stringify(result).includes(accountId));
  const initial=f.calls.length;
  assert.equal((await f.verify(result.sourceReceipt,{...requester,documentId:'wrong-document'})).reason,'source_expired');
  assert.equal(f.calls.length,initial);
  assert.equal((await f.verify(result.sourceReceipt)).ok,true);
  assert.equal((await f.verify(result.sourceReceipt)).ok,true);
  f.setAccount('private-fixture-account-B');assert.equal((await f.verify(result.sourceReceipt)).reason,'source_changed');
  f.setAccount(accountId);const after=f.calls.length;assert.equal((await f.verify(result.sourceReceipt)).reason,'source_expired');assert.equal(f.calls.length,after);
});
test('an account change during collection or unverifiable account fails before returning any row',async()=>{
  for(const opts of [{accounts:[accountId,'private-fixture-account-B']},{accounts:[{ret:10017}]},{accounts:[{ret:0,data:{agent:{truename:'无稳定ID'}}}]}]){
    const f=portalFixture(opts),result=await f.run();
    assert.equal(result.ok,false);assert.equal('rows' in result,false);
    if(opts.accounts[0]&&typeof opts.accounts[0]==='object')assert.equal(f.calls.length,1);
  }
});
