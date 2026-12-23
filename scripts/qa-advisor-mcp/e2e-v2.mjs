import {createRequire} from 'node:module';import {readFile,writeFile} from 'node:fs/promises';import {randomBytes,createHash} from 'node:crypto';import {execFile} from 'node:child_process';import {promisify} from 'node:util';import assert from 'node:assert/strict';
const req=createRequire(new URL('./deps/package.json',import.meta.url)),{Client}=req('@modelcontextprotocol/sdk/client/index.js'),{StreamableHTTPClientTransport}=req('@modelcontextprotocol/sdk/client/streamableHttp.js'),{Miniflare,Response:MFResponse}=req('miniflare');
const statefile=process.env.QA_STATE_FILE,dbp=process.env.QA_DB_PORT,auth='http://127.0.0.1:'+process.env.QA_AUTH_PORT,rest='http://127.0.0.1:'+process.env.QA_REST_PORT,workerp=Number(process.env.QA_WORKER_PORT),pub='fixture-public-routing-key-only',virtual='https://baobao-staging.supabase.co';
assert.ok(statefile&&dbp&&workerp,'Only fixture runner may launch this test');
const exec=promisify(execFile),secretA='SYNTHETIC_PRIVATE_A_91823',secretB='SYNTHETIC_PRIVATE_B_18239',followupText='QA限定跟进自由文本',actionText='QA明确执行的跟进自由文本',policyNumber='QA-POLICY-12345678';
const db=async q=>(await exec('./pg/usr/lib/postgresql/17/bin/psql',['-XAtq','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-p',dbp,'-U','postgres','-d','postgres','-c',q],{maxBuffer:1e6})).stdout.trim();
const quote=v=>"'"+String(v).replaceAll("'","''")+"'";
const rpc=async(fn,args,jwt)=>{const r=await fetch(rest+'/rpc/'+fn,{method:'POST',headers:{'Content-Type':'application/json',...(jwt?{Authorization:'Bearer '+jwt}:{})},body:JSON.stringify(args)});let data;try{data=await r.json();}catch{data=null;}return{status:r.status,data};};
const manage=(user,p_op,p_args={})=>rpc('bb_agent_keys_v1',{p_op,p_args},user?.jwt);
const business=(grant,p_op,p_args={})=>rpc('bb_agent_business_v2',{p_token:grant.token,p_op,p_args});
const capture=(grant,p_op,p_args={})=>rpc('bb_agent_capture_v1',{p_token:grant.token,p_op,p_args});
const now=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const makeContact=(id,name,secret,phone,p=[])=>( {id,remarkName:name,nickname:name,wxid:'wxid-'+secret,remarkInfo:secret,phoneNumber:phone,idCard:'CARD-'+secret,bankAccount:'BANK-'+secret,address:'ADDR-'+secret,tags:['保障需求'],dealProducts:[],intentProducts:[],policies:p,progressHistory:[],addedAt:Date.now(),followUpStatus:'following'});
let checks=0;
function test(cond,msg){assert.ok(cond,msg);console.log('PASS',++checks,msg);}
function expectStatus(r,code,msg){test(r.status===code,msg+' [got '+r.status+']');}
async function login(i){let email='qa-v2-'+i+'-'+Date.now()+'@example.invalid',password=randomBytes(24).toString('base64url')+'a9!';let r=await fetch(auth+'/signup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password})});if(!r.ok)throw Error('fixture signup '+r.status);r=await fetch(auth+'/token?grant_type=password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password})});const j=await r.json();if(!r.ok||!j.access_token||!/^[\da-f-]{36}$/.test(j.user?.id||''))throw Error('fixture login '+r.status);return{uid:j.user.id,jwt:j.access_token};}
async function grant(user,label,scopes){const token='bbcap_'+randomBytes(32).toString('hex');const args={label,hash:createHash('sha256').update(token).digest('hex'),...(scopes===undefined?{}:{scopes})};const r=await manage(user,'create',args);if(r.status!==200)throw Error('Grant create failed '+label+' HTTP '+r.status);return {id:r.data.id,token};}
const mkAction=(requestId,action,details,intentConfirmed=true)=>({requestId,action,details,intentConfirmed});
function noLeak(x,patterns=[secretA,secretB,policyNumber]){const s=JSON.stringify(x);return !patterns.some(p=>s.includes(p));}
const note={requestId:'qa-legacy-note-v2',recordedAt:now+'T09:00:00+08:00',transcript:'我需要整理合成文件。',personal:true,entries:[{kind:'task',content:'整理合成旧授权文件',evidence:'我需要整理合成文件'}]};
if(process.argv[2]==='prepare'){
 const a=await login(1),b=await login(2);assert.notEqual(a.uid,b.uid);
 const pol={id:'qa-p1',productName:'合成医疗保障',company:'QA承保方',policyNumber,applicationNumber:'QA-ORDER-123456',applicant:'陈怡',insured:'陈怡',applicantId:'qa-a1',insuredId:'qa-a1',premium:'124.00',coverage:'100000',paymentAccount:'ACCOUNT-'+secretA,effectiveDate:'2024-12-23',expiryDate:'2027-12-23',paymentFrequency:'年缴',paymentYears:'5年',status:'有效',payments:[{date:now,amount:'124.00',status:'未缴费',estimated:false}]};
 const a1=makeContact('qa-a1','陈怡',secretA,'13000000001',[pol]);a1.progressHistory=[{id:'qa-f1',kind:'communication',date:now,content:followupText,channel:'phone',updatedAt:'2026-12-23T01:00:00.000Z'},{id:'qa-t1',kind:'task',date:now,content:'QA已有客户任务',completed:false,updatedAt:'2026-12-23T01:00:00.000Z'}];
 const legacyPolicy={...pol,id:'qa-legacy-policy',productName:'合成传统医疗保障',policyNumber:'LEGACY-87654321',applicant:'陈倩',insured:'陈倩',applicantId:'qa-a2',insuredId:'qa-a2'};const a2=makeContact('qa-a2','陈倩',secretA,'13000000002',[legacyPolicy]);
 const b1=makeContact('qa-b1','赵租户乙',secretB,'13000000003');b1.progressHistory=[{id:'qa-fb',kind:'communication',date:now,content:secretB,updatedAt:'2026-12-23T01:00:00.000Z'}];
 const arows=quote(JSON.stringify([a1,a2])),brows=quote(JSON.stringify([b1])),renew=quote(JSON.stringify({policies:[pol]})),tags=quote(JSON.stringify({groups:[{id:'qa-g1',name:'保障'}],tags:[{name:'保障需求',groupId:'qa-g1'}]}));
 await db(`insert into public.user_spaces values(${quote(a.uid)},'qa-a'),(${quote(b.uid)},'qa-b'); insert into public.app_data(app_id,data_type,data) values('qa-a','contacts',${arows}),('qa-a','renewal_v1',${renew}),('qa-a','tag_groups_v1',${tags}),('qa-b','contacts',${brows}); insert into public.standalone_tasks(app_id,id,content,due_date) values('qa-a','qa-personal','QA已有个人待办',null),('qa-b','qa-personal-b','${secretB}',null); insert into buddy_capture.appointments(app_id,capture_id,contact_id,title,starts_at,evidence) values('qa-a',gen_random_uuid(),'qa-a1','合成预约',now()+interval '1 day','QA预约证据');`);
 const legacy=await grant(a,'pre-existing legacy');const r=await capture(legacy,'auth');assert.equal(r.status,200);assert.equal(r.data.ok,true);assert.equal(r.data.scopes,undefined);
 await writeFile(statefile,JSON.stringify({a,b,legacy}),{mode:0o600});console.log('Prepared two real GoTrue identities, real seeded workspace, and genuine V1-issued credential before migration.');
 process.exit(0);
}
const {a,b,legacy}=JSON.parse(await readFile(statefile,'utf8'));
const read=await grant(a,'metadata read',['read']),detail=await grant(a,'read + detail',['read','detail']),act=await grant(a,'act only',['act']),all=await grant(a,'all scopes',['read','detail','capture','act']),other=await grant(b,'other tenant all',['read','detail','capture','act']);
const existing=(await manage(a,'list')).data;test(existing.some(x=>x.id===legacy.id&&JSON.stringify(x.scopes)==='["capture"]'),'V1-issued credential migrated to capture-only, no privilege escalation');
test(existing.length===5&&(await manage(b,'list')).data.length===1&&!JSON.stringify(existing).includes(legacy.token),'Authenticated key list scoped to owner and omits credential');
const invalidScope=await manage(a,'create',{label:'detail without read',hash:createHash('sha256').update(randomBytes(32)).digest('hex'),scopes:['detail']});test(invalidScope.status>=400,'detail grant without read rejected');
expectStatus(await manage(null,'list'),401,'anonymous caller cannot manage account grants');
for(const [g,scope] of [[legacy,['capture']],[read,['read']],[detail,['detail','read']],[act,['act']],[all,['act','capture','detail','read']]]){
 const r=await capture(g,'auth');test(r.status===200&&JSON.stringify([...r.data.scopes].sort())===JSON.stringify(scope.sort()),'native PostgreSQL grant/auth scope '+scope.join(','));
}
expectStatus(await business(legacy,'overview'),403,'legacy key direct v2 read denied');
expectStatus(await capture(read,'capture',note),403,'read-only grant cannot bypass worker to use old capture RPC');
expectStatus(await business(read,'detail',{domain:'contact',contactId:'qa-a1'}),403,'read-only direct detail denied');
expectStatus(await business(read,'action',mkAction('qa-direct-deny-1','create_contact',{name:'不应创建'})),403,'read-only direct action denied');
expectStatus(await business(act,'search',{domain:'contacts'}),403,'act-only direct read denied');
expectStatus(await capture(act,'capture',note),403,'act-only direct legacy capture denied');
expectStatus(await business(other,'detail',{domain:'contact',contactId:'qa-a1'}),404,'direct detail cross-tenant denied');
expectStatus(await business(read,'search',{domain:'contacts',app_id:'qa-b'}),400,'client-supplied app_id rejected');
for(const rpcName of ['live_grant_v2','read_business_v2','apply_business_v2']){
 const r=await rpc(rpcName,{});test(r.status>=400,'private helper '+rpcName+' not discoverable on public REST');
}
test(await db("select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='buddy_capture' and c.relkind='r' and not c.relrowsecurity")==='0','All private grant/audit/receipt tables have RLS');
test(await db("select count(*) from information_schema.role_table_grants where table_schema='buddy_capture' and grantee in('anon','authenticated','PUBLIC')")==='0','Private tables have no public client grants');
const worker=await readFile((process.env.QA_REPO_DIR||'./repo')+'/public/_worker.js','utf8');let outbound=0;
const m=new Miniflare({modules:true,script:worker,host:'127.0.0.1',port:workerp,compatibilityDate:'2025-11-25',bindings:{BAOBAO_SUPABASE_URL:virtual,BAOBAO_SUPABASE_PUBLISHABLE_KEY:pub},outboundService:async r=>{const u=new URL(r.url);if(u.origin!==virtual||!/^\/rest\/v1\/rpc\/bb_agent_(capture_v1|business_v2)$/.test(u.pathname)||r.headers.get('apikey')!==pub)throw Error('Unexpected outbound route on isolated fixture');outbound++;const x=await fetch(rest+u.pathname.replace('/rest/v1',''),{method:r.method,headers:{'Content-Type':'application/json'},body:await r.text()});return new MFResponse(await x.arrayBuffer(),{status:x.status,headers:{'Content-Type':x.headers.get('Content-Type')||'application/json'}});}});await m.ready;
const url=new URL('http://127.0.0.1:'+workerp+'/api/mcp');const sessions=[];
async function sdk(g){const c=new Client({name:'qa-scoped-real-sdk',version:'1'});await c.connect(new StreamableHTTPClientTransport(url,{requestInit:{headers:{Authorization:'Bearer '+g.token}}}));sessions.push(c);return c;}
const call=async(c,name,args={})=>c.callTool({name,arguments:args});
async function denied(c,name,args={}){try{const r=await call(c,name,args);return !!r.isError||r.structuredContent?.status==='error';}catch{return true;}}
const content=async(c,name,args={})=>{const began=performance.now();const r=await call(c,name,args);if(r.isError||!r.structuredContent)throw Error('SDK tool response error '+name+' '+JSON.stringify(r.content));if(name==='baobao_overview'||(name==='baobao_search'&&['contacts','policies'].includes(args.domain))) console.log('TIMING',name,args.domain||'aggregate',Math.round(performance.now()-began)+'ms');return r.structuredContent;};
try{
 const cl=await sdk(legacy),cr=await sdk(read),cd=await sdk(detail),cw=await sdk(act),ca=await sdk(all),cb=await sdk(other);
 const listed=async(c)=>(await c.listTools()).tools.map(x=>x.name);
 const descriptors=(await ca.listTools()).tools;const allNames=descriptors.map(t=>t.name);test(['baobao_capture','baobao_overview','baobao_search','baobao_detail','baobao_action'].every(n=>allNames.includes(n)),'real SDK lists old and new tools for full grant');
 test(descriptors.filter(t=>['baobao_overview','baobao_search','baobao_detail','baobao_action'].includes(t.name)).every(t=>t.annotations?.readOnlyHint===(t.name!=='baobao_action')&&t.annotations?.destructiveHint===(t.name==='baobao_action')&&t.annotations?.idempotentHint===true&&t.annotations?.openWorldHint===false&&/[\u3400-\u9fff]/.test(t.annotations?.title||t.title||'')),'MCP annotations mark the mutating action as potentially non-additive and surface Chinese display names');
 const matrix=[[cl,['baobao_cancel_capture','baobao_capture','baobao_confirm_contact','baobao_refine_contact']],[cr,['baobao_overview','baobao_search']],[cd,['baobao_detail','baobao_overview','baobao_search']],[cw,['baobao_action']]];
 for(const [client,expected] of matrix){const got=(await listed(client)).sort();test(JSON.stringify(got)===JSON.stringify(expected.sort()),'Scoped tools/list returns only capability allowlist: '+got.join(','));}
 const raw=async(g,name,args)=>{const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream',Authorization:'Bearer '+g.token},body:JSON.stringify({jsonrpc:'2.0',id:72,method:'tools/call',params:{name,arguments:args}})});return {status:r.status,challenge:r.headers.get('WWW-Authenticate'),data:await r.json().catch(()=>null)};};
 const forbidden=await raw(read,'baobao_action',mkAction('qa-forged-action-01','create_contact',{name:'不应落地'}));
 test(forbidden.status===403&&forbidden.challenge?.includes('insufficient_scope'),'public Worker explicit insufficient_scope challenge for forged tool call');
 async function modern(g,method,name,args,extra={}){
  const version='2026-07-28',params={_meta:{'io.modelcontextprotocol/protocolVersion':version,'io.modelcontextprotocol/clientInfo':{name:'scoped-fixture-modern',version:'1'},'io.modelcontextprotocol/clientCapabilities':{elicitation:{form:{}}}},...(name?{name,arguments:args}:{}),...extra};
  const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream',Authorization:'Bearer '+g.token,'MCP-Protocol-Version':version,'Mcp-Method':method,...(name?{'Mcp-Name':name}:{})},body:JSON.stringify({jsonrpc:'2.0',id:212,method,params})});return{status:r.status,data:await r.json()};
 }
 const discover=await modern(read,'server/discover');test(discover.status===200&&discover.data.result?.supportedVersions.includes('2026-07-28')&&discover.data.result?.cacheScope==='private','modern protocol real server/discover scoped/private heartbeat');
 const mlist=await modern(read,'tools/list');test(mlist.status===200&&mlist.data.result?.tools?.length===2&&mlist.data.result.tools.every(t=>['baobao_overview','baobao_search'].includes(t.name)),'modern tools/list scope enforcement matches legacy SDK');
 const mcall=await modern(read,'tools/call','baobao_search',{domain:'contacts',limit:1});test(mcall.status===200&&mcall.data.result?.resultType==='complete'&&mcall.data.result?.structuredContent?.items?.length===1,'modern protocol structured query from real backend');
 const mdeny=await modern(read,'tools/call','baobao_detail',{domain:'contact',contactId:'qa-a1'});test(mdeny.status===403,'modern read-only client cannot bypass detail gate');


 test(await denied(cl,'baobao_overview'),'legacy capture cannot issue public MCP overview');
 test(await denied(cr,'baobao_capture',note),'read-only cannot issue public MCP capture');
 test(await denied(cr,'baobao_detail',{domain:'contact',contactId:'qa-a1'}),'read-only cannot issue public MCP detail');
 test(await denied(cr,'baobao_action',mkAction('qa-sdk-deny-001','create_contact',{name:'不应创建'})),'read-only cannot issue public MCP action');
 test(await denied(cw,'baobao_search',{domain:'contacts'}),'act-only cannot issue public MCP search');
 const o=await content(cr,'baobao_overview',{});test(o.domain==='overview'&&o.counts&&noLeak(o),'metadata overview structured counts without sensitive fields');
 const contacts=await content(cr,'baobao_search',{domain:'contacts',limit:1});test(contacts.items.length===1&&contacts.total===2&&contacts.nextOffset===1&&noLeak(contacts),'contact search deterministic page and count, private data omitted');
 const contacts2=await content(cr,'baobao_search',{domain:'contacts',limit:1,offset:1});test(contacts2.items.length===1&&contacts2.items[0].id!==contacts.items[0].id,'second page does not repeat first');
 const bcontacts=await content(cb,'baobao_search',{domain:'contacts'});test(bcontacts.items.length===1&&bcontacts.items[0].id==='qa-b1'&&noLeak(bcontacts),'tenant B only sees own redacted metadata');
 const policies=await content(cr,'baobao_search',{domain:'policies'});test(policies.items.length===2&&policies.items.filter(x=>x.id==='qa-p1').length===1&&policies.items.find(x=>x.id==='qa-p1').canonical===true&&noLeak(policies,[secretA,secretB,policyNumber,'LEGACY-87654321']),'policy search deduplicates contact and managed projection and omits policy number/payment account');
 const webContact=new URL(contacts.items[0].webUrl),webPolicy=new URL(policies.items.find(x=>x.id==='qa-p1').webUrl);
 test(webContact.origin===url.origin&&webContact.searchParams.get('customer')===contacts.items[0].id&&webContact.searchParams.get('view')==='contacts','customer link targets exact current public origin and ID');
 test(webPolicy.origin===url.origin&&webPolicy.searchParams.get('policyId')==='qa-p1'&&webPolicy.searchParams.get('view')==='policies','policy link targets exact current public origin and ID');
 const oldPolicy=policies.items.find(x=>x.id==='qa-legacy-policy'),legacyLink=new URL(oldPolicy.webUrl);
 test(oldPolicy.canonical===false&&legacyLink.origin===url.origin&&legacyLink.searchParams.get('customer')==='qa-a2'&&legacyLink.searchParams.get('tab')==='policies'&&!legacyLink.searchParams.has('policyId'),'legacy embedded policy links to exact customer policy tab, never fabricated canonical policy ID');

 test(!JSON.stringify([webContact.href,webPolicy.href]).includes('bbcap_'),'deep links do not embed bearer credential');

 const f=await content(cr,'baobao_search',{domain:'followups',contactId:'qa-a1'});test(f.items.length===1&&noLeak(f,[followupText,secretA,secretB]),'followup search shows metadata not free-text');
 const fd=await content(cd,'baobao_detail',{domain:'followups',contactId:'qa-a1',includeText:true});test(fd.items.some(x=>x.content===followupText)&&noLeak(fd),'targeted explicit detail reads free-text only when detail scope exists');
 test(await denied(cd,'baobao_detail',{domain:'followups',contactId:'qa-b1',includeText:true}),'detail cannot read other tenant target');
 const tasks=await content(cr,'baobao_search',{domain:'tasks'});test(tasks.items.some(x=>x.id==='qa-t1')&&tasks.items.some(x=>x.id==='qa-personal')&&noLeak(tasks,['QA已有客户任务','QA已有个人待办',secretA]),'customer and standalone task metadata both present, titles omitted');
 const agenda=await content(cr,'baobao_search',{domain:'agenda'});test(agenda.items.length===1&&agenda.items[0].contactId==='qa-a1'&&noLeak(agenda,['合成预约','QA预约证据']),'agenda metadata available without title/evidence');
 const tags=await content(cr,'baobao_search',{domain:'tags'});test(tags.items.length>0&&noLeak(tags),'tag search works');
 test(await denied(ca,'baobao_action',mkAction('qa-no-confirm-01','create_contact',{name:'不应创建'},false)),'explicit false confirmation cannot write');
 test(await denied(ca,'baobao_action',mkAction('qa-cross-act-01','add_followup',{contactId:'qa-b1',expectedName:'赵租户乙',date:now,content:'不应跨租户写'})),'full grant cannot write other tenant target');
 test(await denied(ca,'baobao_action',mkAction('qa-stale-act-01','add_followup',{contactId:'qa-a1',expectedName:'错误姓名',date:now,content:'不应写错客户'})),'stale expected identity rejected');
 const created=await content(cw,'baobao_action',mkAction('qa-sdk-create-01','create_contact',{name:'刘合成'}));test(created.status==='saved'&&created.contactId&&created.receiptId,'act-only creates explicitly confirmed contact through SDK');
 const repeated=await content(cw,'baobao_action',mkAction('qa-sdk-create-01','create_contact',{name:'刘合成'}));test(repeated.replayed===true&&repeated.receiptId===created.receiptId&&repeated.contactId===created.contactId,'same request replay returns original receipt');
 test(await denied(cw,'baobao_action',mkAction('qa-sdk-create-01','create_contact',{name:'另一个人'})),'same request ID different content rejected');
 const action=mkAction('qa-sdk-followup-01','add_followup',{contactId:'qa-a1',expectedName:'陈怡',date:now,content:actionText,channel:'meeting'});
 const deliveries=await Promise.all([0,1,2,3].map(()=>content(ca,'baobao_action',action)));
 test(new Set(deliveries.map(x=>x.receiptId)).size===1&&deliveries.filter(x=>x.replayed).length===3,'real SDK/PostgREST/PG parallel action commits once');
 const stored=await db("select count(*) from public.app_data a cross join lateral jsonb_array_elements(a.data)c cross join lateral jsonb_array_elements(coalesce(c->'progressHistory','[]'))h where a.app_id='qa-a' and a.data_type='contacts' and c->>'id'='qa-a1' and h->>'content'="+quote(actionText));
 test(stored==='1','exactly one underlying persisted followup');
 const added=await content(ca,'baobao_action',mkAction('qa-sdk-task-001','create_task',{personal:true,content:'QA明确个人待办',date:now}));test(added.status==='saved'&&added.recordId,'explicit personal task created');
 const t=await content(ca,'baobao_search',{domain:'tasks'}),found=t.items.find(x=>x.id===added.recordId);test(found?.revision,'task metadata includes opaque revision for safe action');
 const done=await content(ca,'baobao_action',mkAction('qa-sdk-task-done-01','complete_task',{personal:true,recordId:added.recordId,expectedRevision:found.revision}));test(done.status==='completed','task completed using fresh observed revision');
 const after=await content(ca,'baobao_search',{domain:'tasks'});test(after.items.some(x=>x.id===added.recordId&&x.completed),'completed state visible after actual write');
 test(await denied(ca,'baobao_action',mkAction('qa-sdk-stale-task-02','complete_task',{personal:true,recordId:added.recordId,expectedRevision:found.revision})),'stale revision after completion is rejected');
 const ownTask=tasks.items.find(x=>x.id==='qa-t1');
 const customerDone=await content(ca,'baobao_action',mkAction('qa-customer-done-01','complete_task',{contactId:'qa-a1',expectedName:'陈怡',recordId:'qa-t1',expectedRevision:ownTask.revision}));
 test(customerDone.status==='completed','linked customer task completes with exact current revision');
 const beforeCommunication=await db("select count(*) from public.app_data a cross join lateral jsonb_array_elements(a.data)c cross join lateral jsonb_array_elements(coalesce(c->'progressHistory','[]'))h where a.app_id='qa-a' and a.data_type='contacts' and c->>'id'='qa-a1' and h->>'kind'='communication'");
 test(beforeCommunication==='2','task completion did not create fake communication history');
 const rename=await content(ca,'baobao_action',mkAction('qa-contact-rename-01','rename_contact',{contactId:created.contactId,expectedName:'刘合成',name:'刘合成二'}));test(rename.status==='saved','non-policy-linked contact can be renamed after explicit confirmation');
 test(await denied(ca,'baobao_action',mkAction('qa-policy-rename-01','rename_contact',{contactId:'qa-a1',expectedName:'陈怡',name:'陈错误改名'})),'policy-linked contact rename refused for manual identity review');
 const state=await content(ca,'baobao_action',mkAction('qa-contact-status-01','set_followup_status',{contactId:'qa-a2',expectedName:'陈倩',expectedStatus:'following',status:'idle'}));test(state.followUpStatus==='idle','explicit status change applied');
 const tag=await content(ca,'baobao_action',mkAction('qa-contact-tag-001','set_contact_tag',{contactId:'qa-a2',expectedName:'陈倩',tag:'保障需求',expectedPresent:true,present:false}));test(tag.present===false,'existing tag membership can be explicitly changed');
 const apt=agenda.items[0],newStart=new Date(Date.parse(apt.startsAt)+3600000).toISOString();
 const appointment=await content(ca,'baobao_action',mkAction('qa-appointment-move-01','reschedule_appointment',{appointmentId:apt.id,expectedContactId:'qa-a1',expectedName:'陈怡',expectedStartAt:apt.startsAt,startAt:newStart}));test(appointment.status==='saved'&&Date.parse(appointment.startAt)===Date.parse(newStart),'appointment reschedules using actual earlier timestamp');
 test(await denied(ca,'baobao_action',mkAction('qa-appointment-stale-01','reschedule_appointment',{appointmentId:apt.id,expectedContactId:'qa-a1',expectedName:'陈怡',expectedStartAt:apt.startsAt,startAt:newStart})),'old appointment timestamp rejected after reschedule');
 const analysis=await content(cd,'baobao_detail',{domain:'analysis',contactId:'qa-a1'});test(analysis.domain==='analysis'&&noLeak(analysis),'analysis detail is scoped');

 const legacyRes=await content(cl,'baobao_capture',note);test(legacyRes.status==='saved','genuine pre-migration capture-only key retains V1 write');
 const receiptLeak=await db("select count(*) from buddy_capture.action_receipts where result::text like '%"+actionText+"%' or result::text like '%"+secretA+"%'");test(receiptLeak==='0','action receipts do not store private free text');
 const auditLeak=await db("select count(*) from buddy_capture.access_totals where row_to_json(access_totals)::text like '%"+actionText+"%' or row_to_json(access_totals)::text like '%"+secretA+"%'");test(auditLeak==='0'&&(await db('select count(*) from buddy_capture.access_totals'))!=='0','access audit is metadata-only and records actual authorized use');
 const bcount=await db("select jsonb_array_length(data) from public.app_data where app_id='qa-b' and data_type='contacts'");test(bcount==='1','tenant B business records untouched');

 const budget=await grant(a,'daily read metadata cap',['read','detail']),budgetId=quote(budget.id);
 await db("insert into buddy_capture.access_totals(key_id,local_day,verb,domain,successes) values("+budgetId+",(now() at time zone 'Asia/Shanghai')::date-1,'search','contacts',250),("+budgetId+",(now() at time zone 'Asia/Shanghai')::date,'search','contacts',249)");
 const budgetCount=()=>db("select coalesce(sum(successes),0) from buddy_capture.access_totals where key_id="+budgetId+" and local_day=(now() at time zone 'Asia/Shanghai')::date and verb in('search','detail')");
 expectStatus(await business(budget,'detail',{domain:'contact',contactId:'qa-does-not-exist-private'}),404,'not-found query returns safe 404 at daily budget 249');
 test(await budgetCount()==='249','not-found lookup does not increment authorized successful-read audit');
 const bc=await sdk(budget),last=await content(bc,'baobao_search',{domain:'contacts',query:'qa-nonexistent-query-marker'});test(last.total===0&&last.items.length===0,'250th authorized lookup succeeds with empty result; no hidden record leak');
 test(await budgetCount()==='250','today paginated read cap is exact and does not include yesterday');
 const rlimit=await raw(budget,'baobao_detail',{domain:'contact',contactId:'qa-a1'});
 test(rlimit.status===429&&rlimit.data?.error?.data?.reason==='BB_SCOPE_RATE_LIMIT','251st scoped read rejected from actual HTTP Worker with 429 and BB_SCOPE_RATE_LIMIT reason');
 expectStatus(await business(budget,'search',{domain:'contacts'}),429,'251st scoped database read also denied; no direct bypass');
 test(await budgetCount()==='250','failed rate limit does not exceed audit counter or consume another result');
 const overviewAfterLimit=await content(bc,'baobao_overview',{});test(overviewAfterLimit.domain==='overview','aggregate overview still available after pagination budget is exhausted');
 test((await content(cb,'baobao_search',{domain:'contacts'})).total===1,'other tenant pagination budget isolated');
 test((await db("select count(*) from buddy_capture.access_totals where row_to_json(access_totals)::text like '%qa-nonexistent-query-marker%' or row_to_json(access_totals)::text like '%qa-does-not-exist-private%'"))==='0','audit contains neither query text nor non-existent private ID');
 const notMine=await manage(b,'revoke',{id:all.id});test(notMine.status>=400,'tenant B cannot revoke tenant A credential');
 const revoke=await manage(a,'revoke',{id:all.id});test(revoke.status===200,'owner revokes real grant');
 expectStatus(await business(all,'search',{domain:'contacts'}),401,'revoked key blocked directly in PostgreSQL RPC');
 expectStatus(await capture(all,'auth'),401,'revoked key blocked in V1 auth');
 test(await denied(ca,'baobao_search',{domain:'contacts'}),'revoked key blocked via already-connected SDK');
 test(outbound>10,'Worker actually called local authorized PostgREST');
 console.log(checks+' real scoped CRM checks passed; local synthetic backend only.');
}finally{for(const c of sessions)await c.close().catch(()=>{});await m.dispose();}
