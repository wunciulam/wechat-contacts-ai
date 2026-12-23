/* Isolated visual QA with synthetic orders and bridge messages. No portal requests. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright');
const url=process.env.KCB_PREVIEW_URL||'http://127.0.0.1:4197/?previewData=1';
const u=new URL(url);
if(!['127.0.0.1','localhost'].includes(u.hostname)||u.searchParams.get('previewData')!=='1')throw Error('synthetic local preview required');
const dir=process.env.KCB_QA_DIR||'/tmp/kcb-ui-compare/after';
fs.mkdirSync(dir,{recursive:true});
const providers=[
 {key:'mingya',tab:'明亚采集',start:'打开明亚并采集',title:'明亚保单采集',status:'需要安装一次采集助手'},
 {key:'fwd',tab:'FWD 采集',start:'打开 FWD 并采集',title:'FWD 保单采集',status:'未检测到 FWD 采集助手'},
 {key:'kcb',tab:'咔嚓保采集',start:'打开咔嚓保并采集',title:'咔嚓保保单采集',status:'未检测到可用的咔嚓保助手'}
];
const safari='Mozilla/5.0 (Macintosh; Intel Mac OS X 14_1) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
const csvHead='订单号,保单号,商品名称,保单状态,投保人,被保人,保费,保障额度,保险起期,保险止期,缴费期限,保障时间';
const csv=csvHead+'\n'+Array.from({length:21},(_,i)=>[
 'visual-order-'+i,'0000'+String(i).padStart(2,'0'),
 '视觉验收合成超长商品名称长期综合医疗保障和家庭健康计划'.repeat(i===1?2:1),'投保完成',
 i===0?'陈女士':'测试投保人'+String(i),i===0?'陈女士':'测试被保人'+String(i),
 '100','50000','2026-12-01','2027-11-30','缴1年','保1年'
].join(',')).join('\n');
const issues=[];
const fix=(viewport,msg)=>issues.push(viewport+' '+msg);
const bySize={};
function bridgeMock(mode){
 window.__visualKcb={mode,id:''};
 window.addEventListener('message',event=>{
  if(event.source!==window||event.origin!==location.origin)return;
  const m=event.data||{};
  if(m.type==='BAOBAO_KCB_PING'&&window.__visualKcb.mode==='ready')window.postMessage({type:'BAOBAO_KCB_PONG',requestId:m.requestId,version:'1.0.2',ready:true},location.origin);
  if(m.type==='BAOBAO_KCB_START'&&window.__visualKcb.mode==='ready'){
   window.__visualKcb.id=m.requestId;
   window.postMessage({type:'BAOBAO_KCB_ACK',requestId:m.requestId},location.origin);
  }
 });
}
(async()=>{
 const browser=await chromium.launch({...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{channel:'chrome'}),headless:true,args:['--no-sandbox']});
 const create=async(viewport,mode='missing',userAgent)=>{
  const page=await browser.newPage({viewport,...(userAgent?{userAgent}:{})});
  await page.route('**/*',route=>{
   const target=new URL(route.request().url());
   if(['http:','https:'].includes(target.protocol)&&target.origin!==u.origin)return route.abort();
   return route.continue();
  });
  await page.addInitScript(bridgeMock,mode);
  await page.goto(url);return page;
 };
 const enter=async(page,provider)=>{
   if(page.viewportSize().width<768)await page.getByRole('button',{name:'筛选与添加',exact:true}).click();
   await page.getByRole('button',{name:'添加 / 导入',exact:false}).first().click();
   await page.getByRole('button',{name:provider.tab,exact:true}).click();
   await page.getByRole('button',{name:provider.start,exact:true}).waitFor();
 };
 const show=async(page,provider)=>{await page.getByRole('button',{name:provider.start,exact:true}).click();return page.getByRole('dialog',{name:provider.title,exact:true});};
 const metrics=dialog=>dialog.evaluate(el=>{
  const body=el.querySelector('[data-dialog-body]'),head=el.querySelector('header'),footer=el.querySelector('.workspace-dialog-footer');
  const box=n=>{const {x,y,width,height}=n.getBoundingClientRect();return [x,y,width,height].map(v=>Math.round(v));};
  return {box:box(el),header:box(head),body:box(body),footer:box(footer),steps:[...el.querySelectorAll('.wb-capture-steps li')].map(box),horizontal:{body:body.scrollWidth-body.clientWidth,dialog:el.scrollWidth-el.clientWidth},bodyOverflow:body.scrollHeight-body.clientHeight};
 });
 const checkBounds=(name,m,v)=>{
   if(m.horizontal.body>1||m.horizontal.dialog>1)fix(name,'horizontal overflow '+JSON.stringify(m.horizontal));
   if(m.box[0]<-1||m.box[1]<-1||m.box[0]+m.box[2]>v.width+1||m.box[1]+m.box[3]>v.height+1)fix(name,'dialog outside viewport '+JSON.stringify(m.box));
 };
 const screen=(page,name)=>page.screenshot({path:dir+'/'+name+'.png',animations:'disabled'});
 try{
  for(const viewport of (process.env.KCB_MOBILE_ONLY?[{width:390,height:844}]:[{width:1304,height:880},{width:390,height:844}])){
   const size=viewport.width===390?'mobile':'desktop',set=bySize[size]={};
   for(const p of providers){
    const page=await create(viewport);await enter(page,p);
    const entry=page.locator('.wb-capture-step');
    await entry.locator('img').waitFor();
    await entry.locator('img').evaluate(img=>img.decode());
    const a=await entry.evaluate(el=>{const image=el.querySelector('img'),r=image.getBoundingClientRect(),button=el.querySelector('button').getBoundingClientRect();return {scene:el.querySelector('[data-buddy-scene]')?.getAttribute('data-buddy-scene'),img:[r.x,r.y,r.width,r.height].map(Math.round),loaded:image.complete&&image.naturalWidth>0,button:[button.x,button.y,button.width,button.height].map(Math.round)};});
    if(!a.loaded)fix(size+' '+p.key,'illustration not loaded');
    if(p.key==='kcb')await screen(page,'entry-'+size);
    const dialog=await show(page,p);await page.getByText(p.status,{exact:true}).waitFor({timeout:9000});
    const m=await metrics(dialog);checkBounds(size+' '+p.key,m,viewport);
    if(m.steps.length!==3)fix(size+' '+p.key,'missing shared three-step guide');
    if(size==='mobile'){
      const before=m.footer[1],body=dialog.locator('[data-dialog-body]');
      await body.evaluate(el=>el.scrollTop=el.scrollHeight);
      const after=(await metrics(dialog)).footer[1];
      if(Math.abs(before-after)>1)fix(size+' '+p.key,'footer moves on body scroll');
      await body.evaluate(el=>el.scrollTop=0);
    }
    await screen(page,'missing-'+p.key+'-'+size);
    set[p.key]={entry:a,missing:m};console.log(size,p.key,JSON.stringify(m));await page.close();
   }
   const ref=set.mingya.missing;
   for(const key of ['fwd','kcb']){
     const m=set[key].missing;
     for(const part of ['box','header','footer'])if(Math.abs(m[part][0]-ref[part][0])>2||Math.abs(m[part][2]-ref[part][2])>2)fix(size+' '+key,part+' horizontal mismatch vs mingya: '+JSON.stringify([ref[part],m[part]]));
     if(set[key].entry.img[2]!==set.mingya.entry.img[2]||set[key].entry.img[3]!==set.mingya.entry.img[3])fix(size+' '+key,'entry illustration size mismatch');
   }
   const page=await create(viewport,'ready');await enter(page,providers[2]);
   const dialog=await show(page,providers[2]);await page.getByText('咔嚓保采集助手已就绪',{exact:true}).waitFor();
   const ready=await metrics(dialog);checkBounds(size+' ready',ready,viewport);
   await page.getByRole('button',{name:'采集投保完成订单',exact:true}).click();await page.getByText('正在读取咔嚓保订单',{exact:true}).waitFor();
   const collecting=await metrics(dialog);checkBounds(size+' collecting',collecting,viewport);
   await page.waitForFunction(()=>!!window.__visualKcb.id);
   await page.evaluate(()=>window.postMessage({type:'BAOBAO_KCB_ERROR',requestId:window.__visualKcb.id,message:'合成验收：订单读取失败，请重试。'},location.origin));
   await page.getByText('采集遇到问题',{exact:true}).waitFor();
   const error=await metrics(dialog);checkBounds(size+' error',error,viewport);
   if(size==='mobile'&&[collecting,error].some(m=>Math.abs(m.footer[1]-ready.footer[1])>1))fix(size,'footer shifted by capture status');
   await page.locator('summary').filter({hasText:'已经有以前导出的文件'}).click();
   await page.getByRole('button',{name:'选择官网 CSV',exact:true}).waitFor();
   await page.getByLabel('选择咔嚓保 CSV').setInputFiles({name:'synthetic-visual.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});
   const preview=page.getByRole('dialog',{name:'咔嚓保保单导入'});
   await page.getByText('读取 21 条 · 投保完成 21 条 · 过滤其他状态 0 条').waitFor();
   assert.equal(await page.getByRole('button',{name:'确认导入 20 份',exact:true}).isDisabled(),true,'ownership review must block saving');
   console.log(size,'review loaded');const pm=await metrics(preview);checkBounds(size+' review',pm,viewport);
   await screen(page,'review-'+size);
   await page.getByRole('button',{name:'下一页',exact:true}).click();
   await page.getByText('2 / 2 · 共 21 条').waitFor();
   await page.getByRole('button',{name:'上一页',exact:true}).click();
   await page.getByRole('button',{name:'展开 000001',exact:true}).click();
   await page.getByText('订单号',{exact:true}).waitFor();
   const expanded=await metrics(preview);checkBounds(size+' expanded',expanded,viewport);
   await screen(page,'review-expanded-'+size);
   if(size==='mobile'){
    const before=expanded.footer[1];
    await preview.locator('[data-dialog-body]').evaluate(el=>el.scrollTop=el.scrollHeight);
    if(Math.abs((await metrics(preview)).footer[1]-before)>1)fix(size,'review footer moves on body scroll');
   }
   set.kcb.states={ready,collecting,error,review:pm,expanded};
   await page.close();
   const unsupported=await create(viewport,'ready',safari);await enter(unsupported,providers[2]);
   const ud=await show(unsupported,providers[2]);await unsupported.getByText('请用电脑上的 Chrome 或 Edge',{exact:true}).waitFor();
   await unsupported.getByRole('button',{name:'选择官网 CSV',exact:true}).waitFor();
   const um=await metrics(ud);checkBounds(size+' unsupported',um,viewport);set.kcb.states.unsupported=um;await unsupported.close();
  }
  fs.writeFileSync(dir+'/metrics.json',JSON.stringify({bySize,issues},null,2));
  console.log(JSON.stringify({bySize,issues},null,2));
  if(issues.length)process.exitCode=1;
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
