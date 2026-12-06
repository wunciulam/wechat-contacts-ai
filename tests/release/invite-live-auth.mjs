// Runs only when explicitly given a private release-state path. Creates isolated
// disposable accounts; never reads or modifies existing customer data.
import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
const stateFile=process.env.INVITE_RELEASE_STATE;
if(!stateFile)throw Error('INVITE_RELEASE_STATE is required');
const state=JSON.parse(fs.readFileSync(stateFile,'utf8'));
const source=fs.readFileSync(new URL('../../vite.config.ts',import.meta.url),'utf8');
const apiKey=source.match(/eyJ[a-zA-Z0-9_.-]+/)[0];
const api='https://ulgqiixqaxxgodyowrep.supabase.co';
const save=()=>fs.writeFileSync(stateFile,JSON.stringify(state,null,2),{mode:0o600});
state.prefix ||= 'insurance-release-'+crypto.randomBytes(8).toString('hex')+'-';
state.password ||= crypto.randomBytes(24).toString('base64url')+'aB7!';
state.accounts ||= [];
state.liveChecks ||= [];
save();
async function request(path,body,token) {
  const response=await fetch(api+path,{method:body===undefined?'GET':'POST',headers:{apikey:apiKey,Authorization:'Bearer '+(token||apiKey),...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(20000)});
  const text=await response.text();let data;try{data=JSON.parse(text);}catch{data=text;}
  return {status:response.status,data};
}
const check=(name)=>{state.liveChecks.push(name);save();console.log('PASS '+name);};
const inviteCodes=state.inviteCodes||[state.inviteCode];
assert(inviteCodes.length>=2,'Release state needs two fresh invite codes');
for(const code of inviteCodes)assert.match(code,/^MC-[A-F0-9]{8,16}$/);
const settings=await request('/auth/v1/settings');
assert.equal(settings.status,200);
assert.equal(settings.data.mailer_autoconfirm,true,'Release tests must not send confirmation emails');
let response=await request('/rest/v1/rpc/invite_code_status',{p_code:inviteCodes[0]});
assert.equal(response.status,200);assert.equal(response.data,'available');check('live invite-code validation');
for(const [suffix,data] of [['missing',{}],['forged',{invite_code:'MC-NOTFOUND99'}]]) {
  response=await request('/auth/v1/signup',{email:state.prefix+suffix+'@example.com',password:state.password,data});
  assert(response.status>=400&&response.status!==429,'Missing/forged invitation must be rejected by Auth');
}
check('direct Auth signup rejects missing and forged codes');
for(let i=0;i<2;i++) {
  const email=state.prefix+'api'+i+'@example.com';
  response=await request('/auth/v1/signup',{email,password:state.password,data:{invite_code:inviteCodes[i]}});
  assert.equal(response.status,200,'Invite-code Auth signup failed');
  assert(response.data.user?.id&&response.data.access_token,'Signup must return an authenticated user');
  const account={email,id:response.data.user.id,accessToken:response.data.access_token,refreshToken:response.data.refresh_token};
  state.accounts.push(account);save();
  account.signupResponseEchoed = Boolean(response.data.user.user_metadata?.invite_code);save();
  response=await request('/auth/v1/user',undefined,account.accessToken);
  assert.equal(response.status,200,'Updated account metadata could not be read');
  account.metadataEchoed = Boolean(response.data.user_metadata?.invite_code);save();
  assert.equal(account.metadataEchoed,false,'Invite code must not remain in persisted user metadata');
  response=await request('/rest/v1/user_spaces?select=app_id',undefined,account.accessToken);
  assert.equal(response.status,200);assert.equal(response.data.length,1);
  account.appId=response.data[0].app_id;save();
  assert.notEqual(account.appId,'app_yp9dq7mofjm');
  response=await request('/rest/v1/app_data?select=id&app_id=eq.app_yp9dq7mofjm',undefined,account.accessToken);
  assert.equal(response.status,200);assert.deepEqual(response.data,[],'Invited account must not access administrator data');
  response=await request('/rest/v1/rpc/can_invite_friends',{},account.accessToken);
  assert.equal(response.status,200);assert.equal(response.data,false);
  response=await request('/rest/v1/rpc/create_invite_code',{},account.accessToken);
  assert.equal(response.status,403,'Non-admin must not create invitations');
  response=await request('/rest/v1/rpc/list_invite_codes',{},account.accessToken);
  assert.equal(response.status,403,'Non-admin must not list invitation history');
  response=await request('/auth/v1/token?grant_type=password',{email,password:state.password});
  assert.equal(response.status,200,'Existing invited user must log in without another code');
  await request('/auth/v1/logout',{},response.data.access_token);
  check('live signup '+(i+1)+', isolated space, permission checks and password login');
}
assert.notEqual(state.accounts[0].appId,state.accounts[1].appId);
check('two one-time codes create separate accounts and spaces');
state.liveApiPassed=true;save();
