// Real app, isolated synthetic login and REST fixture; no external requests.
import {createRequire} from 'node:module';import {readFile,mkdir} from 'node:fs/promises';import {createHash} from 'node:crypto';import {captureMcp} from '../public/_worker.js';import assert from 'node:assert/strict';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createServer} from 'vite';
const req=createRequire((process.env.MCP_TEST_PREFIX||process.cwd())+'/package.json'),{chromium}=req('playwright');
process.env.VITE_SUPABASE_URL='https://fixture.supabase.co';process.env.VITE_SUPABASE_ANON_KEY='synthetic-public-key';process.env.VITE_AUTH_BYPASS='0';
const vite=await createServer({server:{host:'127.0.0.1',port:0},logLevel:'error'});await vite.listen();const base='http://127.0.0.1:'+vite.httpServer.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:process.env.CHROMIUM_PATH?['--no-sandbox','--disable-dev-shm-usage']:[]});const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width:1304,height:880}});const page=await ctx.newPage();await ctx.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
const out=process.env.MCP_SCREENSHOT_DIR||join(tmpdir(),'baobao-agent-scoped-ui');await mkdir(out,{recursive:true});
const check=async (msg,operation)=>{await operation();console.log('PASS',msg);};
const settings=async()=>{await page.getByRole('button',{name:'账号设置',exact:true}).click();await page.getByRole('menuitem',{name:'Agent 连接'}).click();return page.getByRole('dialog',{name:'Agent 连接',exact:true});};
try{
 const setup=Function('return '+(await readFile('tests/ui/setup.js','utf8')).replaceAll('__BASE_URL__',base).replaceAll('sb-ulgqiixqaxxgodyowrep-auth-token','sb-fixture-auth-token'))();
 await setup(page);await page.keyboard.press('Escape');
 await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{(window.fixtureCopies??=[]).push(value)}}}));
 let created,hash,seq=0;const grants=[];const mcpCalls=[];const networkCalls=[];let forcedProbeStatus=0;const old={id:'legacy-grant',label:'原来的语音助手',expiresAt:'2027-01-21T00:00:00Z',revoked:false};
 await page.route('**/rest/v1/rpc/bb_agent_keys_v1',async r=>{const b=r.request().postDataJSON();
  if(b.p_op==='create'){hash=b.p_args.hash;assert.match(hash,/^[0-9a-f]{64}$/);assert.equal(JSON.stringify(b).includes('bbcap_'),false);created={id:'v2-'+(++seq),label:b.p_args.label,scopes:b.p_args.scopes,expiresAt:'2027-01-21T00:00:00Z',revoked:false};grants.push(created);}
  if(b.p_op==='revoke'){assert.equal(b.p_args.id,created.id);created.revoked=true;}
  return r.fulfill({json:b.p_op==='list'?[old,...grants]:b.p_op==='create'?created:{ok:true}});
 });
 await page.route('**/api/mcp',async r=>{
  const req=r.request(),body=req.postDataJSON(),headers=await req.allHeaders();
  mcpCalls.push({method:body.method,body,headers});
  assert.equal(req.method(),'POST');assert.equal(body.method,'tools/list');assert.equal(req.url(),base+'/api/mcp');
  assert.equal(body.id,1);assert.ok(!('token'in body));
  if(forcedProbeStatus)return r.fulfill({status:forcedProbeStatus,json:{error:'synthetic SECRET_NOT_FOR_UI'}});
  const res=await captureMcp(new Request(req.url(),{method:req.method(),headers,body:req.postData()}),{BAOBAO_SUPABASE_URL:'https://fixture.supabase.co',BAOBAO_SUPABASE_PUBLISHABLE_KEY:'fixture-only'},async(url,options)=>{
   assert.equal(url,'https://fixture.supabase.co/rest/v1/rpc/bb_agent_capture_v1');const input=JSON.parse(options.body);networkCalls.push(input.p_op);assert.equal(input.p_op,'auth');
   const ok=!created.revoked&&createHash('sha256').update(input.p_token).digest('hex')===hash;
   return new Response(JSON.stringify(ok?{scopes:created.scopes}:{error:'synthetic'}),{status:ok?200:401,headers:{'content-type':'application/json'}});
  });
  return r.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:await res.text()});
 });
 let d=await settings();const read=d.getByRole('checkbox',{name:'查询',exact:true}),detail=d.getByRole('checkbox',{name:'客户记录详情',exact:true}),capture=d.getByRole('checkbox',{name:'记录语音',exact:true}),act=d.getByRole('checkbox',{name:'执行日常操作',exact:true});
 const create=d.getByRole('button',{name:'创建授权'});await check('默认只读、旧授权仍仅记录语音',async()=>{assert.ok(await read.isChecked());for(const c of [detail,capture,act])assert.equal(await c.isChecked(),false);const legacy=d.getByText(old.label,{exact:true}).locator('..');await legacy.getByText('记录语音',{exact:true}).waitFor();assert.equal(await legacy.getByText('查询',{exact:true}).count(),0);});
 await page.screenshot({path:join(out,'01-桌面选择权限.png')});
 await check('记录详情依赖查询；无权限禁止创建',async()=>{await detail.check();await read.uncheck();assert.equal(await detail.isChecked(),false);assert.equal(await detail.isEnabled(),false);assert.equal(await create.isEnabled(),false);await read.check();});
 let token;
 await check('独立权限选择、传哈希不传密钥、权限原样生效',async()=>{
  await capture.check();await act.check();await detail.check();await d.getByLabel('工具名称').fill('隔离测试助手');await create.click();
  await d.getByLabel('新建的密钥').waitFor();assert.ok(!(await d.getByLabel('新建的密钥').inputValue()).startsWith('bbcap_'));
  assert.equal(await page.evaluate(()=>window.fixtureCopies?.length||0),0);
  await d.getByRole('button',{name:'复制密钥',exact:true}).click();token=await page.evaluate(()=>window.fixtureCopies.at(-1));assert.match(token,/^bbcap_[0-9a-f]{64}$/);
  assert.equal(createHash('sha256').update(token).digest('hex'),hash);assert.deepEqual([...created.scopes].sort(),['act','capture','detail','read']);
  const leaked=await page.evaluate(token=>[document.body.innerHTML,location.href,JSON.stringify(localStorage),JSON.stringify(sessionStorage)].some(x=>x.includes(token)),token);assert.equal(leaked,false);
 });
 await check('三步骤与官方使用说明，IDE 配置预览始终脱敏，完整配置只复制',async()=>{
  for(const name of ['第一步 创建授权','第二步 配置 Agent','第三步 检查与使用'])assert.equal(await d.getByRole('region',{name,exact:true}).count(),1);
  await d.getByText('自定义连接器',{exact:true}).waitFor();
  await d.getByRole('button',{name:'复制 Bearer 值',exact:true}).click();assert.equal(await page.evaluate(()=>window.fixtureCopies.at(-1)),'Bearer '+token);
  await d.getByRole('button',{name:'查看 WorkBuddy Code IDE 5+ 配置方式'}).click();const preview=d.getByLabel('IDE 脱敏配置预览');
  const before=await preview.innerText();assert.ok(!before.includes(token));assert.equal(JSON.parse(before).mcpServers.baobao.url,base+'/api/mcp');
  await d.getByRole('button',{name:'复制完整 IDE 配置'}).click();const config=JSON.parse(await page.evaluate(()=>window.fixtureCopies.at(-1)));assert.deepEqual(config,{mcpServers:{baobao:{type:'streamableHttp',url:base+'/api/mcp',headers:{Authorization:'Bearer '+token}}}});
  assert.ok(!(await preview.innerText()).includes(token));
  await d.getByRole('region',{name:'第二步 配置 Agent'}).evaluate(e=>e.scrollIntoView({block:'start'}));await page.screenshot({path:join(out,'02-桌面配置连接.png')});
  await d.getByRole('button',{name:'收起 WorkBuddy Code IDE 5+ 配置方式'}).click();await d.getByRole('button',{name:'其他 MCP 客户端'}).click();await d.getByText(/仅支持 OAuth/).waitFor();
  await d.getByRole('button',{name:'WorkBuddy',exact:true}).click();
 });
 await check('未主动自检不发请求；真实 worker tools/list 单次成功，无业务工具调用',async()=>{
  assert.equal(mcpCalls.length,0);await d.getByRole('button',{name:'检查保宝连接'}).click();
  await d.getByText(/保宝服务检查通过 · \d+ 项可用工具/).waitFor();
  assert.equal(mcpCalls.length,1);assert.deepEqual(networkCalls,['auth']);assert.equal(mcpCalls[0].headers.authorization,'Bearer '+token);
  assert.equal(await d.getByText(/并不代表 WorkBuddy/).count(),1);
  await page.screenshot({path:join(out,'03-授权自检.png')});
 });
 await check('无效授权、频率及服务异常得到可理解的安全提示',async()=>{
  for(const [code,expected] of [[401,/授权已过期/],[429,/过于频繁/],[503,/暂时无法检查/]]){
   forcedProbeStatus=code;await d.getByRole('button',{name:'检查保宝连接'}).click();await d.getByText(expected).waitFor();assert.equal(await d.getByText(/SECRET_NOT_FOR_UI/).count(),0);
  }forcedProbeStatus=0;
 });
 await check('新建另一个授权不撤销原授权',async()=>{
  const first=created;await capture.uncheck();await act.uncheck();await detail.uncheck();await d.getByLabel('工具名称').fill('第二个测试助手');await create.click();
  await d.getByText('第二个测试助手',{exact:true}).last().waitFor();
  assert.notEqual(created.id,first.id);assert.equal(grants.length,2);assert.equal(first.revoked,false);assert.equal(old.revoked,false);
 });await page.keyboard.press('Escape');
 d=await settings();
 await check('重开不再显示密钥；旧授权不可升级；撤销当前授权',async()=>{assert.equal(await d.getByLabel('新建的密钥').count(),0);assert.equal(await d.getByText('查询、客户记录详情、记录语音、执行日常操作',{exact:true}).count(),1);const row=d.getByText(created.label,{exact:true}).locator('../..');await row.getByRole('button',{name:'撤销',exact:true}).click();await row.getByRole('button',{name:'确认撤销'}).click();await row.getByText('已撤销',{exact:true}).waitFor();});await page.keyboard.press('Escape');
 await check('桌面客户链接按当前登录空间解析，刷新仍定位，关闭移除参数',async()=>{await page.goto(base+'/?view=contacts&customer=c1&tab=profile');let customer=page.getByRole('dialog',{name:'示例客户的客户详情',exact:true});await customer.waitFor();assert.equal(await customer.getByRole('tab',{name:'资料',exact:true}).getAttribute('aria-selected'),'true');await page.reload();await customer.waitFor();await page.keyboard.press('Escape');await customer.waitFor({state:'hidden'});assert.ok(!new URL(page.url()).searchParams.has('customer'));});
 await check('未知客户拒绝、无错客户详情展示',async()=>{await page.goto(base+'/?view=contacts&customer=other-tenant-contact&tab=profile');const missing=page.getByRole('dialog',{name:'客户详情',exact:true});await missing.getByText(/当前账号未找到此客户/).waitFor();assert.equal(await page.getByRole('dialog',{name:'示例客户的客户详情',exact:true}).count(),0);await page.keyboard.press('Escape');});
 await check('保单 ID 精确定位和错误 ID 拒绝',async()=>{await page.goto(base+'/?view=policies&policyId=p0');await page.getByRole('dialog',{name:'保单详情',exact:true}).getByText(/测试长名称医疗保险/).first().waitFor();await page.keyboard.press('Escape');await page.goto(base+'/?view=policies&policyId=other-tenant-policy');const missing=page.getByRole('dialog',{name:'保单详情',exact:true});await missing.getByText(/当前账号未找到这份保单/).waitFor();await page.keyboard.press('Escape');});
 await page.setViewportSize({width:390,height:844});await page.goto(base+'/?view=followups&customer=c1&tab=followup');await page.getByRole('dialog',{name:'示例客户的客户详情',exact:true}).waitFor();await page.keyboard.press('Escape');await page.goto(base+'/?view=contacts');await page.getByRole('button',{name:'我的',exact:true}).click();await page.getByRole('button',{name:'Agent 连接'}).click();d=page.getByRole('dialog',{name:'Agent 连接',exact:true});
 await check('手机授权默认只读且无横向溢出',async()=>{await d.getByRole('checkbox',{name:'查询',exact:true}).waitFor();assert.ok(await d.getByRole('checkbox',{name:'查询',exact:true}).isChecked());assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));await page.screenshot({path:join(out,'04-手机选择权限.png')});await d.getByRole('region',{name:'第二步 配置 Agent'}).evaluate(e=>e.scrollIntoView({block:'start'}));await page.screenshot({path:join(out,'05-手机配置连接.png')});});
 await check('旧 Vercel 域名只提供官网普通导航、不提供密钥或跨域测试',async()=>{
  // A synthetic document from the legacy origin is fulfilled locally; no network to that domain.
  const host='https://insurance-rose-seven.vercel.app',legacyContext=await browser.newContext({serviceWorkers:'block',viewport:{width:1304,height:880}});
  if(legacyContext.routeWebSocket)await legacyContext.routeWebSocket('**/*',socket=>socket.close());
  await legacyContext.route('**/*',async r=>{
   const u=new URL(r.request().url());if(u.origin!==host)return r.abort();
   if(u.pathname==='/api/mcp')throw Error('legacy attempted MCP request');
   const response=await r.fetch({url:base+u.pathname+u.search});return r.fulfill({response});
  });
  const legacy=await legacyContext.newPage();
  const fixture=Function('return '+(await readFile('tests/ui/setup.js','utf8')).replaceAll('__BASE_URL__',host).replaceAll('sb-ulgqiixqaxxgodyowrep-auth-token','sb-fixture-auth-token'))();
  await fixture(legacy); await legacy.keyboard.press('Escape');
  await legacy.getByRole('button',{name:'账号设置',exact:true}).click();await legacy.getByRole('menuitem',{name:'Agent 连接'}).click();
  const l=legacy.getByRole('dialog',{name:'Agent 连接',exact:true});assert.equal(await l.getByRole('link',{name:'在保宝官网连接 Agent'}).getAttribute('href'),'https://baobao-46d.pages.dev/');
  assert.equal(await l.getByRole('button',{name:'创建授权'}).count(),0);assert.equal(await l.getByRole('button',{name:'检查保宝连接'}).count(),0);await legacyContext.close();
 });
 console.log('Scoped UI fixture passed; all requests synthetic.');
}finally{await browser.close();await vite.close();}
