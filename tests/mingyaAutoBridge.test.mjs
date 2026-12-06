import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const background=fs.readFileSync(new URL('../tools/mingya-export-extension/background.js',import.meta.url),'utf8');
const manifest=JSON.parse(fs.readFileSync(new URL('../tools/mingya-export-extension/manifest.json',import.meta.url),'utf8'));
const payload={version:1,status:{complete:true,count:1,total:1},records:[{list:{},detail:{policyIndexId:'auto-1',renewalBankName:'招商银行',renewalBankCode:'6225'}}],failures:[]};

test('manifest connects BaoBao, Mingya login and the MAIN-world collector without widening another site',()=>{
  assert.equal(manifest.background.service_worker,'background.js');
  assert.equal(manifest.version,'1.4.0');
  const scripts=manifest.content_scripts;
  assert.ok(manifest.host_permissions.includes('https://baobao-46d.pages.dev/*'));
  assert.ok(scripts.some(script=>script.js.includes('app-bridge.js')&&script.matches.includes('https://baobao-46d.pages.dev/*')&&script.matches.includes('https://*.baobao-46d.pages.dev/*')));
  assert.ok(scripts.some(script=>script.js.includes('auto.js')&&script.matches.includes('https://app.mingya.com.cn/*')));
  assert.ok(scripts.some(script=>script.js.includes('collector.js')&&script.world==='MAIN'&&script.matches.includes('https://app.mingya.com.cn/salespolicy/*')));
});

test('background opens the policy page, waits for login, collects once and returns the preview',async()=>{
  const storage={},sent=[],injections=[];
  const statuses=[
    {ready:true,status:{running:false,finishedAt:'',count:0,total:null,detailDone:0,failed:0,message:'已连接保单列表，可以开始采集。'}},
    {ready:true,status:{running:true,finishedAt:'',count:1,total:2,detailDone:0,failed:0,message:'正在读取列表，第 1 页…'}},
    {ready:true,status:{running:false,finishedAt:'2026-12-06T02:00:00Z',count:2,total:2,detailDone:2,failed:0,complete:true,message:'采集完成。'}}
  ];
  let listener;
  const chrome={
    storage:{session:{get:async key=>({[key]:storage[key]}),set:async value=>Object.assign(storage,value)}},
    tabs:{
      query:async()=>[{id:20,url:'https://app.mingya.com.cn/salespolicy/#/policy-list-p',windowId:1}],
      create:async options=>({id:20,...options,windowId:1}),
      update:async(id,patch)=>({id,windowId:1,...patch}),
      get:async id=>({id,windowId:1,url:'https://app.mingya.com.cn/salespolicy/#/policy-list-p'}),
      sendMessage:async(id,message)=>sent.push({id,message}),
      onUpdated:{addListener(){}},
      onRemoved:{addListener(){}}
    },
    windows:{update:async()=>{}},
    scripting:{executeScript:async options=>{
      const source=options.func.toString();
      if(options.target.tabId===20){
        if(source.includes('__mingyaExport?.start'))return [{result:undefined}];
        if(source.includes('__mingyaExport?.export'))return [{result:payload}];
        return [{result:statuses.shift()}];
      }
      injections.push(options);
      return [];
    }},
    runtime:{
      onMessage:{addListener:callback=>{listener=callback;}},
      onStartup:{addListener(){}},
      onInstalled:{addListener(){}}
    }
  };
  vm.runInNewContext(background,{chrome,crypto,setTimeout,clearTimeout,console});
  assert.equal(typeof listener,'function');
  const response=await new Promise(resolve=>listener(
    {type:'MINGYA_CAPTURE_REQUEST'},
    {tab:{id:10}},
    resolve
  ));
  assert.equal(response.ok,true);
  assert.equal(storage.mingyaAutoCaptureJob.phase,'waiting_login');
  await new Promise(resolve=>setTimeout(resolve,340));
  listener({type:'MINGYA_AUTO_TICK'},{},()=>{});
  await new Promise(resolve=>setTimeout(resolve,20));
  listener({type:'MINGYA_AUTO_TICK'},{},()=>{});
  await new Promise(resolve=>setTimeout(resolve,20));
  listener({type:'MINGYA_AUTO_TICK'},{},()=>{});
  await new Promise(resolve=>setTimeout(resolve,30));
  assert.equal(storage.mingyaAutoCaptureJob.phase,'done');
  const preview=injections.find(options=>options.target.tabId===10&&options.args?.[0]===payload);
  assert.ok(preview,'preview payload is posted back to the calling BaoBao tab');
  assert.ok(sent.some(item=>item.id===10&&item.message.type==='MINGYA_CAPTURE_STATUS'));
  assert.equal(sent.filter(item=>item.message.status?.phase==='collecting').length>0,true);
});
