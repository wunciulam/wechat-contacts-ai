// Exercise the real app (desktop/mobile); every external URL is blocked or a fixture.
import {createRequire} from 'node:module';import {readFile,mkdir} from 'node:fs/promises';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createServer} from 'vite';
const req=createRequire((process.env.MCP_TEST_PREFIX||process.cwd())+'/package.json'),{chromium}=req('playwright');
process.env.VITE_SUPABASE_URL='https://fixture.supabase.co';process.env.VITE_SUPABASE_ANON_KEY='synthetic-public-key';process.env.VITE_AUTH_BYPASS='0';
const vite=await createServer({server:{host:'127.0.0.1',port:0},logLevel:'error'});await vite.listen();const base='http://127.0.0.1:'+vite.httpServer.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true});const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width:1304,height:880}});const page=await ctx.newPage();await ctx.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
const out=process.env.MCP_SCREENSHOT_DIR||join(tmpdir(),'baobao-agent-ui');await mkdir(out,{recursive:true});
try{
 const setup=Function('return '+(await readFile('tests/ui/setup.js','utf8')).replaceAll('__BASE_URL__',base).replaceAll('sb-ulgqiixqaxxgodyowrep-auth-token','sb-fixture-auth-token'))();
 await setup(page);await page.keyboard.press('Escape');
 await page.evaluate(()=>Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async text=>{window.fixtureClipboard=text;}}}));
 let granted,hash;await page.route('**/rest/v1/rpc/bb_agent_keys_v1',async r=>{const b=r.request().postDataJSON();if(b.p_op==='create'){hash=b.p_args.hash;assert.match(hash,/^[0-9a-f]{64}$/);assert.equal(JSON.stringify(b).includes('bbcap_'),false);granted={id:'key1',label:b.p_args.label,expiresAt:'2027-01-21T00:00:00Z',revoked:false};}if(b.p_op==='revoke')granted.revoked=true;
 const agenda=[{id:'event1',title:'和示例客户沟通教育金',startsAt:'2026-12-25T07:00:00Z',contactId:'c1'}];
 return r.fulfill({json:b.p_op==='agenda'?(b.p_args.past?[]:agenda):b.p_op==='list'?(granted?[granted]:[]):b.p_op==='create'?granted:{ok:true}});});
 await page.getByRole('button',{name:'账号设置',exact:true}).click();
 await page.getByRole('menuitem',{name:'Agent 连接'}).click();let d=page.getByRole('dialog',{name:'Agent 连接',exact:true});
 await d.getByLabel('工具名称').fill('合成语音助手');await d.getByRole('button',{name:'下一步',exact:true}).click();await d.getByRole('button',{name:'创建授权'}).click();await d.getByRole('button',{name:'复制完整配置',exact:true}).click();const credential=JSON.parse(await page.evaluate(()=>window.fixtureClipboard)).mcpServers.baobao.headers.Authorization.replace(/^Bearer /,'');await d.getByRole('button',{name:'分项表单 / 查看高级连接参数'}).click();assert.match(credential,/^bbcap_[0-9a-f]{64}$/);assert.equal(createHash('sha256').update(credential).digest('hex'),hash);assert.ok(!(await d.getByLabel('新建的密钥').inputValue()).includes(credential));
 await d.getByLabel('新建的密钥').waitFor();await page.keyboard.press('Escape');await page.getByRole('button',{name:'账号设置',exact:true}).click();await page.getByRole('menuitem',{name:'Agent 连接'}).click();
 assert.equal(await d.getByLabel('新建的密钥').count(),0);await d.getByRole('button',{name:'已授权管理'}).click();await page.screenshot({path:join(out,'01-授权管理.png')});await d.getByRole('button',{name:'撤销',exact:true}).click();await d.getByRole('button',{name:'确认撤销'}).click();await d.getByText('已撤销',{exact:true}).waitFor();await page.keyboard.press('Escape');
 await page.getByRole('button',{name:/跟进工作台/}).first().click();await page.getByRole('button',{name:'我的日程'}).click();
 d=page.getByRole('dialog',{name:'我的日程',exact:true});await d.getByText('和示例客户沟通教育金').waitFor();await page.screenshot({path:join(out,'02-日程客户.png')});await d.getByRole('button',{name:/查看客户/}).click();await page.getByRole('dialog').getByText('示例客户',{exact:true}).first().waitFor();await page.keyboard.press('Escape');
 await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'我的',exact:true}).click();await page.getByRole('button',{name:'Agent 连接'}).click();
 d=page.getByRole('dialog',{name:'Agent 连接',exact:true});await d.getByLabel('工具名称').waitFor();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));await page.screenshot({path:join(out,'03-手机授权.png')});await page.keyboard.press('Escape');
 await page.getByRole('button',{name:'工作台',exact:true}).click();await page.getByRole('button',{name:'我的日程',exact:true}).click();d=page.getByRole('dialog',{name:'我的日程',exact:true});await d.getByRole('button',{name:'历史日程'}).click();await d.getByText('暂无历史日程').waitFor();
 console.log('Desktop+mobile UI passed: create, hash-only request, one-time secret, revoke, agenda, customer link, history, no horizontal overflow.');
}finally{await browser.close();await vite.close();}
