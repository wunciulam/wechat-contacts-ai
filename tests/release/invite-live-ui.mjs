import fs from 'node:fs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const stateFile=process.env.INVITE_RELEASE_STATE;
if(!stateFile)throw Error('INVITE_RELEASE_STATE required');
const state=JSON.parse(fs.readFileSync(stateFile,'utf8'));
const production=process.env.LIVE_PRODUCTION==='1';
const out=process.env.LIVE_OUTPUT_DIR||'output/live-invite';fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const context=await browser.newContext({viewport:{width:1304,height:880}});
const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
const save=()=>fs.writeFileSync(stateFile,JSON.stringify(state,null,2),{mode:0o600});
try {
  if(!production)await page.goto(state.stageAccessUrl);
  const base=production?state.productionUrl:state.stageUrl;
  const email=state.prefix+(production?'prod-ui':'stage-ui')+'@example.com';
  await page.goto(base.replace(/\/$/,'')+'/#invite='+state.inviteCode);
  await page.getByLabel('邮箱',{exact:true}).waitFor();
  assert.equal(await page.getByRole('tab',{name:'注册',exact:true}).getAttribute('aria-selected'),'true');
  assert.equal(await page.getByLabel('邀请码',{exact:true}).inputValue(),state.inviteCode);
  assert(!page.url().includes(state.inviteCode));
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:out+'/register-mobile.png'});
  await page.getByLabel('邮箱',{exact:true}).fill(email);
  await page.getByLabel('密码',{exact:true}).fill(state.password);
  const signupResponse=page.waitForResponse(r=>r.url().includes('/auth/v1/signup')&&r.request().method()==='POST');
  await page.getByRole('button',{name:'注册',exact:true}).click();
  const response=await signupResponse;const data=await response.json();
  if(data.user?.id){state.accounts.push({email,id:data.user.id,accessToken:data.access_token,refreshToken:data.refresh_token});save();}
  assert.equal(response.status(),200,'Live browser signup failed');
  const my=page.getByRole('button',{name:'我的',exact:true});
  await my.waitFor({timeout:20000});
  await my.click();
  await page.getByText(email,{exact:true}).waitFor();
  await page.getByRole('button',{name:'邀请朋友',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'邀请朋友',exact:true});
  await dialog.getByText('请联系管理员获取邀请码。',{exact:true}).waitFor();
  assert.equal(await dialog.getByRole('button',{name:'生成邀请码',exact:true}).count(),0);
  await page.screenshot({path:out+'/non-admin-mobile.png'});
  await page.keyboard.press('Escape');
  await page.setViewportSize({width:1304,height:880});
  await page.screenshot({path:out+'/new-account-desktop.png'});
  if(await page.getByRole('button',{name:'账号设置',exact:true}).isVisible().catch(()=>false)){
    await page.getByRole('button',{name:'账号设置',exact:true}).click();
    await page.getByRole('menuitem',{name:'退出登录',exact:true}).click();
  }else{
    await page.getByRole('button',{name:'我的',exact:true}).click();
    await page.getByRole('button',{name:'退出登录',exact:true}).click();
  }
  await page.getByRole('tab',{name:'登录',exact:true}).waitFor();
  await page.getByRole('tab',{name:'注册',exact:true}).click();
  await page.getByLabel('邀请码',{exact:true}).waitFor();
  assert.equal(await page.getByLabel('邀请码',{exact:true}).getAttribute('required')!==null,true);
  assert.equal(await page.getByRole('button',{name:'注册',exact:true}).count(),1);
  await page.screenshot({path:out+'/no-link-registration.png'});
  assert.deepEqual(errors,[]);
  state[production?'liveProductionPassed':'liveStagePassed']=true;save();
  fs.writeFileSync(out+'/results.json',JSON.stringify({passed:true,production,checks:['live linked entry','prefilled invite code','actual Auth signup','new account access','non-admin invitation permission','signout','normal registration requires code'],pageErrors:errors},null,2));
  console.log('PASS live '+(production?'production':'staged')+' browser signup and invitation flow');
} finally {await browser.close();}
