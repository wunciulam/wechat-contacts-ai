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
 let created,hash,seq=0,createFail=false;const grants=[];const mcpCalls=[];const networkCalls=[];let forcedProbeStatus=0;const old={id:'legacy-grant',label:'原来的语音助手',expiresAt:'2027-01-21T00:00:00Z',revoked:false};
 await page.route('**/rest/v1/rpc/bb_agent_keys_v1',async r=>{const b=r.request().postDataJSON();
  if(b.p_op==='create'&&createFail){await new Promise(resolve=>setTimeout(resolve,600));return r.fulfill({status:500,json:{message:'synthetic failure'}});}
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
 let d=await settings();
 const next=()=>d.getByRole('button',{name:'下一步',exact:true}),back=()=>d.getByRole('button',{name:'上一步',exact:true}),create=()=>d.getByRole('button',{name:'创建授权',exact:true}),manage=()=>d.getByRole('button',{name:'已授权管理',exact:true}),wizard=()=>d.getByRole('button',{name:'连接新助手',exact:true});
 const r1=()=>d.getByRole('region',{name:'第一步 选择助手',exact:true}),r2=()=>d.getByRole('region',{name:'第二步 创建授权',exact:true}),r3=()=>d.getByRole('region',{name:'第三步 连接与检查',exact:true}),mr=()=>d.getByRole('region',{name:'已授权管理',exact:true});
 const only=async n=>{await [r1,r2,r3][n-1]().waitFor();for(const [i,r] of [r1,r2,r3].entries())if(i!==n-1)assert.equal(await r().count(),0);assert.equal(await mr().count(),0);};
 const footerVisible=async button=>{const box=await button.boundingBox();assert.ok(box&&box.y>=0&&box.y+box.height<=await page.evaluate(()=>innerHeight));};
 const read=d.getByRole('checkbox',{name:'查询',exact:true}),detail=d.getByRole('checkbox',{name:'客户记录详情',exact:true}),capture=d.getByRole('checkbox',{name:'记录语音',exact:true}),act=d.getByRole('checkbox',{name:'执行日常操作',exact:true});
 await check('首步四项权限默认全部可见且勾选；打开无授权写入；旧授权未升级',async()=>{
  await only(1);for(const card of [read,detail,capture,act]){assert.equal(await card.isVisible(),true);assert.equal(await card.isChecked(),true);}assert.equal(await r1().getByRole('checkbox').count(),4);assert.equal(await d.getByRole('button',{name:/更多权限/}).count(),0);assert.equal(await create().count(),0);assert.equal(grants.length,0);
  assert.equal(await r1().getByRole('button',{name:/WorkBuddy/}).getAttribute('aria-pressed'),'true');await footerVisible(next());await page.screenshot({path:join(out,'01-桌面-选择助手.png')});
  await manage().click();await mr().waitFor();assert.equal(await r1().count(),0);const legacy=d.getByText(old.label,{exact:true}).locator('..');await legacy.getByText('记录语音',{exact:true}).waitFor();assert.equal(await legacy.getByText('查询',{exact:true}).count(),0);
  await wizard().click();await only(1);
 });
 await check('逐项取消可用；取消查询联动取消详情；全部取消禁止继续',async()=>{
  await detail.uncheck();assert.equal(await read.isChecked(),true);await detail.check();await capture.uncheck();await act.uncheck();await read.uncheck();assert.equal(await detail.isChecked(),false);assert.equal(await detail.isEnabled(),false);assert.equal(await next().isEnabled(),false);await read.check();
 });
 let token;
 await check('第二步先明确创建才生成密钥；不会自动发送或探测服务',async()=>{
  await capture.check();await act.check();await detail.check();await d.getByLabel('工具名称').fill('隔离测试助手');await next().click();await only(2);
  assert.equal(grants.length,0);assert.equal(mcpCalls.length,0);assert.equal(await d.getByLabel('新建的密钥').count(),0);await footerVisible(create());
  await back().click();await only(1);assert.equal(await d.getByLabel('工具名称').inputValue(),'隔离测试助手');await next().click();await only(2);assert.equal(grants.length,0);
  createFail=true;await create().click();assert.equal(await d.getByRole('button',{name:'关闭',exact:true}).isEnabled(),false);await page.keyboard.press('Escape');await d.getByText('操作未完成，请稍后重试。',{exact:true}).waitFor();assert.equal(await r2().count(),1);assert.equal(grants.length,0);assert.equal(await d.getByLabel('新建的密钥').count(),0);assert.ok((await r2().innerText()).includes('隔离测试助手'));createFail=false;
  await create().click();await d.getByRole('button',{name:'复制完整配置',exact:true}).waitFor();assert.equal(await d.getByLabel('新建的密钥').count(),0);assert.equal(await d.getByLabel('MCP 地址').count(),0);assert.equal(await page.evaluate(()=>window.fixtureCopies?.length||0),0);
  await d.getByRole('button',{name:'复制完整配置',exact:true}).click();const config=JSON.parse(await page.evaluate(()=>window.fixtureCopies.at(-1)));token=config.mcpServers.baobao.headers.Authorization.replace(/^Bearer /,'');assert.match(token,/^bbcap_[0-9a-f]{64}$/);
  assert.deepEqual(config,{mcpServers:{baobao:{type:'streamableHttp',url:base+'/api/mcp',headers:{Authorization:'Bearer '+token}}}});
  assert.equal(createHash('sha256').update(token).digest('hex'),hash);assert.deepEqual([...created.scopes].sort(),['act','capture','detail','read']);assert.equal(mcpCalls.length,0);
  const leaked=await page.evaluate(token=>[document.body.innerHTML,location.href,JSON.stringify(localStorage),JSON.stringify(sessionStorage)].some(x=>x.includes(token)),token);assert.equal(leaked,false);
  await footerVisible(next());await page.screenshot({path:join(out,'02-桌面-连接信息.png')});
 });
 await check('高级参数默认折叠；IDE 预览始终脱敏、完整配置仅显式复制',async()=>{
  assert.equal(await d.getByRole('button',{name:'复制 Bearer 值',exact:true}).count(),0);assert.equal(await d.getByLabel('MCP 地址').count(),0);
  await d.getByRole('button',{name:'分项表单 / 查看高级连接参数'}).click();assert.equal(await d.getByLabel('MCP 地址').inputValue(),base+'/api/mcp');assert.ok(!(await d.getByLabel('新建的密钥').inputValue()).includes(token));await d.getByRole('button',{name:'复制密钥',exact:true}).click();assert.equal(await page.evaluate(()=>window.fixtureCopies.at(-1)),token);await d.getByRole('button',{name:'复制 Bearer 值',exact:true}).click();assert.equal(await page.evaluate(()=>window.fixtureCopies.at(-1)),'Bearer '+token);
  await d.getByRole('button',{name:'查看 WorkBuddy Code IDE 5+ 配置方式'}).click();const preview=d.getByLabel('IDE 脱敏配置预览');
  const before=await preview.innerText();assert.ok(!before.includes(token));assert.equal(JSON.parse(before).mcpServers.baobao.url,base+'/api/mcp');
  await d.getByRole('button',{name:'复制完整 IDE 配置'}).click();const config=JSON.parse(await page.evaluate(()=>window.fixtureCopies.at(-1)));assert.deepEqual(config,{mcpServers:{baobao:{type:'streamableHttp',url:base+'/api/mcp',headers:{Authorization:'Bearer '+token}}}});assert.ok(!(await preview.innerText()).includes(token));
  await d.getByRole('button',{name:'收起高级连接参数'}).click();
 });
 await check('第三步 WorkBuddy 独立指引；未主动自检不发请求；真实 worker tools/list 仅一次且不写业务',async()=>{
  await next().click();await only(3);await r3().getByText(/专家·技能·连接器/).waitFor();assert.equal(await r3().getByText(/仅支持 OAuth/).count(),0);assert.equal(await d.getByRole('button',{name:'复制地址',exact:true}).count(),0);
  await d.getByRole('button',{name:'复制完整配置',exact:true}).click();assert.equal(JSON.parse(await page.evaluate(()=>window.fixtureCopies.at(-1))).mcpServers.baobao.headers.Authorization,'Bearer '+token);
  await d.getByRole('button',{name:'如果是分项表单，展开按字段填写'}).click();await d.getByRole('button',{name:'复制地址',exact:true}).click();assert.equal(await page.evaluate(()=>window.fixtureCopies.at(-1)),base+'/api/mcp');await d.getByRole('button',{name:'复制密钥',exact:true}).click();assert.equal(await page.evaluate(()=>window.fixtureCopies.at(-1)),token);await d.getByRole('button',{name:'复制 Bearer 值',exact:true}).click();assert.equal(await page.evaluate(()=>window.fixtureCopies.at(-1)),'Bearer '+token);await d.getByRole('button',{name:'收起连接帮助'}).click();
  assert.equal(mcpCalls.length,0);await d.getByRole('button',{name:'检查保宝连接'}).click();await d.getByText(/保宝授权可用 · \d+ 项可用工具/).waitFor();
  assert.equal(mcpCalls.length,1);assert.deepEqual(networkCalls,['auth']);assert.equal(mcpCalls[0].headers.authorization,'Bearer '+token);assert.equal(await d.getByText(/以客户端状态为准/).count(),1);
  await footerVisible(d.getByRole('button',{name:'完成',exact:true}));await page.screenshot({path:join(out,'03-桌面-连接与自检.png')});
 });
 await check('无效授权、频率及服务异常提示安全；上一步保留本次已有密钥',async()=>{
  for(const [code,expected] of [[401,/授权已过期/],[429,/过于频繁/],[503,/暂时无法检查/]]){forcedProbeStatus=code;await d.getByRole('button',{name:'检查保宝连接'}).click();await d.getByText(expected).waitFor();assert.equal(await d.getByText(/SECRET_NOT_FOR_UI/).count(),0);}forcedProbeStatus=0;
  await back().click();await only(2);await d.getByRole('button',{name:'复制完整配置',exact:true}).click();assert.equal(JSON.parse(await page.evaluate(()=>window.fixtureCopies.at(-1))).mcpServers.baobao.headers.Authorization,'Bearer '+token);
 });
 await check('改助手或权限需要明确新建；既有授权不撤销；通用配置不混 WorkBuddy',async()=>{
  const first=created;await back().click();await only(1);await r1().getByRole('button',{name:/其他 MCP 客户端/}).click();
  await capture.uncheck();await act.uncheck();await detail.uncheck();await d.getByLabel('工具名称').fill('第二个测试助手');await next().click();await only(2);
  assert.equal(await d.getByLabel('新建的密钥').count(),0);assert.equal(grants.length,1);await create().click();await d.getByLabel('新建的密钥').waitFor();assert.notEqual(created.id,first.id);assert.equal(grants.length,2);assert.deepEqual(created.scopes,['read']);assert.deepEqual([...first.scopes].sort(),['act','capture','detail','read']);assert.equal(first.revoked,false);assert.equal(old.revoked,false);assert.equal(old.scopes,undefined);
  assert.equal(await d.getByRole('button',{name:'复制完整配置',exact:true}).count(),0);await d.getByRole('button',{name:'查看高级连接参数'}).click();assert.equal(await d.getByRole('button',{name:/WorkBuddy Code IDE/}).count(),0);await next().click();await only(3);await r3().getByRole('button',{name:'找不到对应字段？'}).click();await r3().getByText(/仅支持 OAuth/).waitFor();assert.equal(await r3().getByText(/WorkBuddy/).count(),0);
  await page.screenshot({path:join(out,'07-桌面-通用MCP.png')});
 });
 await check('切换授权管理清除一次性密钥，重开不再显示，只有显式撤销才撤权',async()=>{
  await manage().click();await mr().waitFor();assert.equal(await r1().count()+await r2().count()+await r3().count(),0);assert.equal(await d.getByLabel('新建的密钥').count(),0);
  assert.equal(await d.getByText('查询、客户记录详情、记录语音、执行日常操作',{exact:true}).count(),1);
  const row=d.getByText(created.label,{exact:true}).locator('../..');await row.getByRole('button',{name:'撤销',exact:true}).click();await row.getByRole('button',{name:'确认撤销'}).click();await row.getByText('已撤销',{exact:true}).waitFor();await page.screenshot({path:join(out,'08-桌面-独立授权管理.png')});
  await page.keyboard.press('Escape');d=await settings();await only(1);assert.equal(await d.getByLabel('新建的密钥').count(),0);assert.ok(await read.isChecked());
 });await page.keyboard.press('Escape');
 await check('桌面客户链接按当前登录空间解析，刷新仍定位，关闭移除参数',async()=>{await page.goto(base+'/?view=contacts&customer=c1&tab=profile');let customer=page.getByRole('dialog',{name:'示例客户的客户详情',exact:true});await customer.waitFor();assert.equal(await customer.getByRole('tab',{name:'资料',exact:true}).getAttribute('aria-selected'),'true');await page.reload();await customer.waitFor();await page.keyboard.press('Escape');await customer.waitFor({state:'hidden'});assert.ok(!new URL(page.url()).searchParams.has('customer'));});
 await check('未知客户拒绝、无错客户详情展示',async()=>{await page.goto(base+'/?view=contacts&customer=other-tenant-contact&tab=profile');const missing=page.getByRole('dialog',{name:'客户详情',exact:true});await missing.getByText(/当前账号未找到此客户/).waitFor();assert.equal(await page.getByRole('dialog',{name:'示例客户的客户详情',exact:true}).count(),0);await page.keyboard.press('Escape');});
 await check('保单 ID 精确定位和错误 ID 拒绝',async()=>{await page.goto(base+'/?view=policies&policyId=p0');await page.getByRole('dialog',{name:'保单详情',exact:true}).getByText(/测试长名称医疗保险/).first().waitFor();await page.keyboard.press('Escape');await page.goto(base+'/?view=policies&policyId=other-tenant-policy');const missing=page.getByRole('dialog',{name:'保单详情',exact:true});await missing.getByText(/当前账号未找到这份保单/).waitFor();await page.keyboard.press('Escape');});
 await page.setViewportSize({width:390,height:844});await page.goto(base+'/?view=followups&customer=c1&tab=followup');await page.getByRole('dialog',{name:'示例客户的客户详情',exact:true}).waitFor();await page.keyboard.press('Escape');await page.goto(base+'/?view=contacts');await page.getByRole('button',{name:'我的',exact:true}).click();await page.getByRole('button',{name:'Agent 连接'}).click();d=page.getByRole('dialog',{name:'Agent 连接',exact:true});
 await check('手机三步完整往返，主操作固定底部且无横向溢出',async()=>{
  const noOverflow=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  await only(1);for(const card of [read,detail,capture,act]){assert.ok(await card.isVisible());assert.ok(await card.isChecked());}assert.equal(await d.getByRole('button',{name:/更多权限/}).count(),0);await noOverflow();await footerVisible(next());const lastCard=await act.locator('xpath=ancestor::label').boundingBox(),footer=await d.locator('.workspace-dialog-footer').boundingBox();assert.ok(lastCard&&footer&&lastCard.y+lastCard.height<=footer.y,'last permission card must be fully readable before footer');await page.screenshot({path:join(out,'04-手机-选择助手.png')});
  await next().click();await only(2);await noOverflow();await footerVisible(create());await create().click();await d.getByRole('button',{name:'复制完整配置',exact:true}).waitFor();assert.equal(await d.getByRole('button',{name:'复制密钥',exact:true}).count(),0);await footerVisible(next());await page.screenshot({path:join(out,'05-手机-连接信息.png')});
  await next().click();await only(3);await noOverflow();await footerVisible(d.getByRole('button',{name:'完成',exact:true}));await page.screenshot({path:join(out,'06-手机-连接与检查.png')});
  await back().click();await only(2);await d.getByRole('button',{name:'复制完整配置',exact:true}).waitFor();await footerVisible(next());await next().click();await only(3);await d.getByRole('button',{name:'完成',exact:true}).click();await d.waitFor({state:'hidden'});
 });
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
