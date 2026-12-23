/* Genuine packaged extension + actual local BaoBao demo UI. No portal network or live account. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process'),{chromium}=require('playwright');
const target='http://127.0.0.1:4197',tmp=fs.mkdtempSync(path.join(os.tmpdir(),'baobao-kcb-app-'));
(async()=>{let context;const dir=path.join(tmp,'extension');fs.mkdirSync(dir);
 try{execFileSync('unzip',['-q',path.join(__dirname,'../public/downloads/kachabao-capture-v1.0.3.zip'),'-d',dir]);
 const manifest=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'),'utf8'));
 context=await chromium.launchPersistentContext(path.join(tmp,'profile'),{headless:true,executablePath:process.env.CHROME_PATH||chromium.executablePath(),ignoreDefaultArgs:['--disable-extensions'],args:['--load-extension='+dir,'--disable-extensions-except='+dir]});
 let portal=0,dialogs=0;await context.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===target)return r.continue();if(u.hostname==='www.kachabao.com')portal++;return r.abort();});
 const p=await context.newPage();p.on('dialog',async d=>{dialogs++;await d.dismiss()});await p.goto(target+'/?previewData=1');
 await p.getByRole('button',{name:'添加 / 导入'}).first().click();await p.getByRole('button',{name:'咔嚓保采集',exact:true}).click();await p.getByRole('button',{name:'打开咔嚓保并采集',exact:true}).click();
 const ready=p.locator('[data-kcb-bridge="ready"]');await ready.waitFor();assert((await ready.textContent()).includes('v'+manifest.version));assert.equal(dialogs,0);assert.equal(portal,0);
 await p.getByRole('button',{name:'采集投保完成订单'}).click();await p.getByText('已取消采集，未读取订单。').waitFor();assert.equal(dialogs,1);assert.equal(portal,0);
 console.log('PASS packaged extension + real BaoBao source tab: ready/version before any native confirmation, zero portal traffic; explicit start + cancel, zero portal traffic.');
 }finally{if(context)await context.close();fs.rmSync(tmp,{recursive:true,force:true});}})().catch(e=>{console.error(e.message);process.exitCode=1;});
