/* Start previewData=1 with the project's local, nonproduction backend configuration. */
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url=process.env.KCB_PREVIEW_URL||'http://127.0.0.1:4197/?previewData=1';
if(!['127.0.0.1','localhost'].includes(new URL(url).hostname)||new URL(url).searchParams.get('previewData')!=='1')throw Error('Safety: synthetic local preview only');
const headers='订单号,保单号,商品名称,保单状态,投保人,被保人,保费,保障额度,保险起期,保险止期,缴费期限,保障时间';
const csv=headers+'\nfixture-1,00001,演示医疗,投保完成,咔嚓演示甲,咔嚓演示甲,99,1000,2026-11-25,2027-11-24,缴1年,保1年\nfixture-2,00002,未完成测试,已退款,测试,测试,10,50,2026-11-25,2027-11-24,缴1年,保1年';
(async()=>{const browser=await chromium.launch({...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{}),headless:true,args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:1280,height:840}});const writes=[];const origin=new URL(url).origin;
 await page.route('**/*',route=>{const target=new URL(route.request().url());if(target.origin!==origin&&['http:','https:'].includes(target.protocol)){if(route.request().method()!=='GET')writes.push(route.request().method());return route.abort();}return route.continue();});
 const enter=async()=>{await page.getByRole('button',{name:'添加 / 导入',exact:false}).first().click();await page.getByRole('button',{name:'咔嚓保采集',exact:true}).click();await page.getByRole('button',{name:'打开咔嚓保并采集',exact:true}).click();};
 const file=async()=>{await page.getByLabel('选择咔嚓保 CSV').setInputFiles({name:'synthetic.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});};
 try{await page.goto(url);await enter();await file();await page.getByText('读取 2 条 · 投保完成 1 条 · 过滤其他状态 1 条').waitFor();await page.getByRole('button',{name:'确认导入 1 份',exact:true}).click();await page.getByText('保单已导入',{exact:true}).waitFor();await page.getByRole('button',{name:'完成',exact:true}).click();await enter();await file();await page.getByText('无变化',{exact:true}).first().waitFor();assert(await page.getByRole('button',{name:'确认导入',exact:true}).isDisabled());assert.equal(writes.length,0);console.log('PASS: app entry > source > completed-only CSV preview > explicit local confirmation > duplicate blocked; zero external writes');}finally{await browser.close();}})().catch(e=>{console.error(e.message);process.exitCode=1;});
