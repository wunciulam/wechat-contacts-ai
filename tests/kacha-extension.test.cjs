const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const base=path.resolve(__dirname,'../tools/kachabao-capture');
const source=name=>fs.readFileSync(path.join(base,name),'utf8');
const portal='https://www.kachabao.com/index/pcHome/order';
const app='https://baobao-46d.pages.dev/';
const nonce='f0000000-0000-0000-0000-000000000001';
const rows=[{orderId:'A1'},{orderId:'A2'}];

function portalFixture({total=2,list=[{},{}],exportRows=rows,filtered=0,after=total,gate=0}={}) {
  const calls=[];
  let listener,countCalls=0;
  const context=vm.createContext({
    URL, URLSearchParams, TextDecoder, AbortController, setTimeout, clearTimeout, Error, Uint8Array,
    location:{href:portal},
    chrome:{runtime:{id:'ext',onMessage:{addListener(fn){listener=fn;}}}},
    parseKachaCsv:()=>({rows:exportRows,total:exportRows.length+filtered,filtered}),
    fetch:async (url,opts)=>{
      calls.push({url,opts});
      let data='example sanitized synthetic export';
      if(url.includes('getDeals')) {
        data=JSON.stringify({ret:0,data:{dealNum:countCalls++===0?total:after,dealList:list}});
      } else if(url.includes('checkParams')) {
        data=JSON.stringify({ret:gate});
      }
      return new Response(data);
    }
  });
  vm.runInContext(source('collector-entry.js'),context);
  const run=()=>new Promise(resolve=>listener({type:'BAOBAO_KCB_COLLECT'},{id:'ext'},resolve));
  return {run,calls,listener};
}
test('automatic capture: checks a complete status-only export, with all renewal types and no date restriction',async()=>{
  const {run,calls}=portalFixture();
  const result=await run();
  assert.equal(result.ok,true); assert.equal(result.total,2); assert.equal(result.rows.length,2);
  assert.equal(calls.length,4);
  for(const call of calls) {
    const params=new URLSearchParams(call.opts.method==='POST'?call.opts.body:call.url.split('?')[1]);
    assert.equal(params.get('dealState'),'5'); assert.equal(params.get('renewalType'),'0'); assert.equal(params.get('insuranceBegTime'),'');
    assert.equal(call.opts.redirect,'error'); assert.equal(call.opts.credentials,'same-origin');
    if(call.opts.method==='POST') assert.equal(call.opts.headers['X-Requested-With'],'XMLHttpRequest');
  }
  assert.ok(calls[1].url.includes('checkParams')); assert.ok(calls[2].url.includes('exportDeals'));
});
test('zero results skip export',async()=>{
  const {run,calls}=portalFixture({total:0,list:[]});
  const result=await run(); assert.equal(result.ok,true); assert.equal(result.total,0); assert.equal(calls.length,1);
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
    chrome:{runtime:{id:'ext',onMessage:{addListener(fn){listener=fn;}}},
      tabs:{query:async()=>[tab],get:async()=>tab,sendMessage:async()=>({ok:true,rows,total:2,filtered:0})}}
  });
  vm.runInContext(source('background.js'),context);
  const send=(sender,requestId=nonce)=>new Promise((resolve,reject)=>{
    const accepted=listener({type:'BAOBAO_KCB_START',requestId},sender,resolve); if(!accepted)reject(Error('denied'));
  });
  const sender={id:'ext',frameId:0,url:app,tab:{id:1,url:app}};
  const result=await send(sender); assert.equal(result.type,'BAOBAO_KCB_DONE');assert.equal(result.requestId,nonce);assert.equal(result.total,2);
  await assert.rejects(()=>send({...sender,url:'https://baobao-46d.pages.dev.evil.example'}));
  await assert.rejects(()=>send({...sender,frameId:1}));
  await assert.rejects(()=>send({...sender,url:'http://127.0.0.1:4198/',tab:{id:1,url:'http://127.0.0.1:4198/'}}));
  await assert.rejects(()=>send(sender,'invalid'));
});
test('manifest has no cookie, history or storage permissions',()=>{
  const manifest=JSON.parse(source('manifest.json')); assert.deepEqual(manifest.permissions||[],[]);
  assert.deepEqual(manifest.host_permissions,['https://www.kachabao.com/*']);
  assert.equal(manifest.content_scripts.every(s=>!s.all_frames),true);
});

test('packaged collector uses the real CSV parser and emits only whitelisted fields',async()=>{
  const header='订单号,保单号,商品名称,保单状态,投保人,被保人,保费,保障额度,保险起期,保险止期,缴费期限,保障时间,投保人证件号,投保人手机,开户行信息';
  const csv=header+'\n01,000000000002,合成测试产品,投保完成,测试甲,测试乙,100,100000,2026-12-01,2027-11-30,缴1年,保1年,synthetic-private,synthetic-private,synthetic-private';
  let fn;
  const context=vm.createContext({
    URL,URLSearchParams,TextDecoder,AbortController,setTimeout,clearTimeout,Error,Uint8Array,
    location:{href:portal},
    chrome:{runtime:{id:'ext',onMessage:{addListener(listener){fn=listener;}}}},
    fetch:async (url)=>new Response(url.includes('getDeals')?JSON.stringify({ret:0,data:{dealNum:1,dealList:[{}]}}):url.includes('checkParams')?'{"ret":0}':csv)
  });
  vm.runInContext(source('collector.js'),context);
  const result=await new Promise(resolve=>fn({type:'BAOBAO_KCB_COLLECT'},{id:'ext'},resolve));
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
