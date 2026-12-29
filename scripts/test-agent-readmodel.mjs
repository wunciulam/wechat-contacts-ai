import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFile, readdir } from 'node:fs/promises'
import {nextPayment,reminderItems} from '../services/renewal.ts'
const req=createRequire((process.env.MCP_TEST_PREFIX || process.cwd())+'/package.json')
const {PGlite}=req('@electric-sql/pglite')
const db = new PGlite(), dir='supabase/migrations/'
const sql=async(q,p=[])=>(await db.query(q,p)).rows
await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
create table public.user_spaces(user_id uuid primary key references auth.users(id),app_id text not null unique);
create table public.app_data(id uuid primary key default gen_random_uuid(),app_id text not null,data_type text not null,data jsonb,updated_at timestamptz,unique(app_id,data_type));`)
for(const f of ['20261122024337_protect_followup_records.sql','20261122030239_skip_unchanged_followup_projection.sql','20261123021900_contact_name_memberships.sql','20261123053532_protect_policy_identity.sql','20261216133800_lead_multiple_tasks.sql','20261217012600_standalone_tasks.sql',(await readdir(dir)).find(f=>f.endsWith('_agent_voice_capture.sql')),(await readdir(dir)).find(f=>f.endsWith('_agent_reads.sql')),(await readdir(dir)).find(f=>f.endsWith('_renewal_installment_scope.sql'))])await db.exec(await readFile(dir+f,'utf8'))
const today=(await sql("select (now() at time zone 'Asia/Shanghai')::date::text d"))[0].d
const plus=(n)=>new Date(new Date(today+'T00:00:00Z').valueOf()+864e5*n).toISOString().slice(0,10)
const a={id:'c1',remarkName:'陈怡',phoneNumber:'13099999999',wxid:'privatewx',bankAccount:'privatebank',idCard:'privateid',remarkInfo:'private note',followUpStatus:'following',tags:['养老','旧标签'],followupAnalysis:{stage:'需求确认',revision:'old-revision',nextAction:'私密下一步',generatedAt:plus(-10)+'T09:00:00+08:00',evidence:[{recordId:'f1',quote:'private quote'}]},progressHistory:[{id:'f1',kind:'communication',date:plus(-2),content:'私密沟通摘要 13812345678 test@example.com',channel:'wechat',chat:{transcript:'private transcript'},updatedAt:plus(-1)+'T09:00:00Z'},{id:'task1',kind:'task',date:today,content:'私密待办内容'},{id:'task2',kind:'task',date:'',completed:true,content:'完成但日期未知'},{id:'task3',kind:'task',date:plus(-1),completed:true,completedAt:today+'T01:00:00+08:00',content:'昨日任务今日完成'}],policies:[{id:'p1',productName:'安心医疗',applicantId:'c1',policyNumber:'987654321',effectiveDate:plus(-600)}]};
const b={id:'c2',remarkName:'陈倩',tags:['养老'],progressHistory:[{id:'task4',kind:'task',date:plus(-1),content:'逾期待办'}]}
const ps=[{id:'p1',company:'某保险',productName:'安心医疗',applicantId:'c1',insuredId:'c2',status:'正式保单',policyNumber:'987654321',paymentBank:'private bank',nextPayDate:plus(-1),effectiveDate:plus(-600),payments:[{date:plus(-6),status:'已缴费'}]},{id:'p2',applicantId:'c1',status:'有效',productName:'养老险',payments:[{date:plus(-1),status:'未缴费'}],effectiveDate:plus(-100)},{id:'p3',applicantId:'c1',status:'有效',productName:'不续示例',nonRenewal:{note:'private reason',at:today},nextPayDate:plus(7)},{id:'p4',applicantId:'c2',status:'终止保单',productName:'终止示例',nextPayDate:plus(4)}]
await db.exec("insert into auth.users values('10000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002'); insert into public.user_spaces values('10000000-0000-4000-8000-000000000001','space-a'),('10000000-0000-4000-8000-000000000002','space-b')")
for(const [space,type,value] of [['space-a','contacts',[a,b]],['space-a','renewal_v1',{policies:ps}],['space-a','tag_groups_v1',{groups:[{id:'retirement',name:'保障需求'}],tags:[{name:'养老',groupId:'retirement'}]}],['space-b','contacts',[{id:'other',remarkName:'私密其他租户'}]]])await sql('insert into public.app_data(app_id,data_type,data) values($1,$2,$3::jsonb)',[space,type,JSON.stringify(value)])
await sql("insert into public.standalone_tasks(app_id,id,content,due_date) values('space-a','personal1','个人事项',$1::date)",[today])
await sql("insert into buddy_capture.appointments(app_id,capture_id,contact_id,title,starts_at,evidence) values('space-a',gen_random_uuid(),'c1','预约内容',now()+interval '1 day','private evidence')")
const read=async(domain,args={},space='space-a')=>(await sql('select buddy_capture.read_business_v2($1,$2,$3::jsonb) v',[space,domain,JSON.stringify(args)]))[0].v
const tests=[]
const check=(ok,msg)=>{assert.ok(ok,msg);tests.push(msg);console.log('PASS',msg)}
try{
 const c=await read('contacts',{query:'陈',limit:1})
 check(c.total===2&&c.items.length===1&&c.nextOffset===1,'客户分页')
 const c2=await read('contacts',{query:'陈',limit:1,offset:1})
 check(c2.items[0].id!==c.items[0].id&&c2.nextOffset===null,'稳定排序及翻页结束')
 check(!JSON.stringify(c).includes('private')&&!JSON.stringify(c).includes('1309'),'无私密联系方式和资料泄漏')
 const pd=await read('policies',{contactId:'c1'})
 check(pd.total===3&&pd.items.some(p=>p.id==='p1'&&p.reminderStatus==='待确认')&&pd.items.some(p=>p.id==='p2'&&p.reminderStatus==='逾期未缴'),'显式关联、去重、待确认和实际未缴区分')
 check(!JSON.stringify(pd).includes('987654321')&&!JSON.stringify(pd).includes('private'),'不返回保单号码、银行或其他原始数据')
 check((await read('policies',{contactId:'c2'})).total===2,'同一被保人保单显式关联')
 check(pd.items.find(p=>p.id==='p1').applicantName==='陈怡'&&pd.items.find(p=>p.id==='p1').insuredName==='陈倩','保单关系姓名来自授权空间内客户')
 check((await read('overview',{from:today,to:today})).counts.tasksOverdue===0&&(await read('overview',{from:today,to:today})).counts.tasksToday===2&&(await read('overview',{from:today,to:today})).counts.tasksCompletedToday===1,'概览日期确实过滤待办和按北京时间完成项')
 check((await read('overview',{from:today,to:today})).counts.pendingRenewalPolicies===0,'概览日期确实过滤续期通知')
 check((await read('policies',{status:'due'})).total===2,'不续和终止均排除提醒')
 check((await read('policies',{status:'overdue'})).total===1,'估计日期不当确定逾期')
 const o=await read('overview')
 check(o.counts.contactsTotal===2&&o.counts.policiesTotal===4&&o.counts.pendingRenewalPolicies===2&&o.counts.tasksToday===2&&o.counts.tasksOverdue===1&&o.counts.tasksCompletedToday===1&&o.counts.tasksCompletedDateUnknown===1,'工作台单位以及完成日期准确')
 check((await read('contacts',{status:'due_tasks'})).total===2&&o.counts.peopleWithDueTasks===2,'有到期任务的人数与确定列表一致')
 const tasks=await read('tasks',{status:'today'})
 check(tasks.total===2&&tasks.items.every(t=>t.revision.length===64&&!t.title),'待办无正文，CAS revision 可用')
 const t=await read('tasks',{id:'task1',includeText:true})
 check(t.items[0].title==='私密待办内容'&&t.items[0].contactName==='陈怡','明确单个事项按需返回正文')
 await assert.rejects(read('tasks',{includeText:true}));check(true,'禁止批量任务正文')
 const note=await read('followups',{contactId:'c1'})
 check(note.total===1&&note.items[0].contactName==='陈怡'&&!JSON.stringify(note).includes('私密沟通摘要'),'普通跟进只返回记录元数据')
 const details=await read('followups',{contactId:'c1',includeText:true})
 check(details.items[0].content==='私密沟通摘要 [号码已隐藏] [邮箱已隐藏]'&&!JSON.stringify(details).includes('private transcript')&&!JSON.stringify(details).includes('13812345678')&&!JSON.stringify(details).includes('test@example.com'),'单客户详情按需摘要但不泄露原始聊天')
 const an=await read('analysis',{contactId:'c1'})
 check(an.items[0].freshness==='stale'&&an.items[0].nextAction===undefined,'旧 revision 显式过时，不暴露自由文本')
 check((await read('agenda',{status:'upcoming'})).total===1,'真实独立日程存在')
 check((await read('tags')).items.some(g=>g.tag==='养老'&&g.contactCount===2),'标签目录包含正确人数')
 check((await read('contacts',{tag:'旧标签'})).items[0].id==='c1'&&(await read('contact',{contactId:'c1'})).items[0].tags.includes('养老')&&!(await read('contacts',{tag:'养老'})).items[0].tags,'精确标签查询和单客户详情返回标签，列表不暴露整套标签')
 check((await read('contacts',{query:"' OR 1=1 --"})).total===0,'搜索字符串不作为SQL解释')
 for(const bad of [{limit:21},{offset:10001},{from:'2026-02-30'},{contactId:'other'},{appId:'space-b'}])await assert.rejects(read('contacts',bad));check(true,'分页日期跨租户及任意字段拒绝')
 await assert.rejects(db.transaction(async tx=>{await tx.exec('set local role anon');await tx.query("select buddy_capture.read_business_v2('space-a','contacts','{}')")}));check(true,'匿名无法直接调用私有模型')
 check((await read('contacts',{},'space-b')).total===1,'不同顾问空间完全隔离')

 const paid=await read('policies',{status:'paid'})
 check(paid.total===1&&paid.items[0].latestRecordedPayment.scope==='latest_recorded_installment'&&paid.items[0].currentInstallmentStatus==='待确认','已缴过滤仅表示最近的已缴历史，不假定本期已缴')
 check((await read('policies',{status:'nonrenewal'})).items[0].id==='p3','明确不续期档案可查')
 check((await read('policies',{status:'pending_verification'})).items.every(p=>!p.nonRenewal&&p.status!=='终止保单'&&p.currentInstallmentStatus!=='未缴费'),'待核实筛选排除不续及终止，未缴事实单独')
 const suggest=await read('contacts',{query:'陈姐'})
 check(suggest.total===0&&suggest.needsSelection&&suggest.candidates.length===2&&suggest.candidates.every(x=>Object.keys(x).every(k=>['id','name'].includes(k)))&&!JSON.stringify(suggest).includes('1309'),'近似候选只返回少量名称编号，不自动归档或展示电话')
 const fixtures=[
  {id:'cmp-contacted',applicantId:'c1',status:'有效',effectiveDate:plus(-360),payments:[{date:plus(-1),status:'未缴费',contactedAt:today+'T00:00:00Z',amount:'100'}],premium:'100'},
  {id:'cmp-closed',applicantId:'c1',status:'终止保单',payments:[{date:plus(-1),status:'未缴费'}]},
  {id:'cmp-no-renewal',applicantId:'c1',status:'有效',nonRenewal:{note:'test',at:today},nextPayDate:plus(5),payments:[]},
  {id:'cmp-unknown',applicantId:'c1',status:'有效',effectiveDate:plus(-31),payments:[{date:plus(-1),status:'待确认'}]},
  {id:'cmp-hkd',applicantId:'c1',status:'正式保单',effectiveDate:plus(-360),nextPayDate:plus(5),payments:[{date:plus(-360),status:'已缴费'}],fwd:{currency:'HKD'},premium:'200'},
  {id:'cmp-usd',applicantId:'c1',status:'正式保单',effectiveDate:plus(-365),paymentFrequency:'Annually',paymentYears:'10年',payments:[{date:plus(-365),status:'已缴费'}],mingya:{currency:'USD'},premium:'300'},
  {id:'cmp-both',applicantId:'c1',status:'有效',effectiveDate:plus(-360),nextPayDate:plus(3),expiryDate:plus(3),payments:[]},
  {id:'cmp-month',applicantId:'c1',status:'有效',effectiveDate:'2025-01-31',paymentFrequency:'monthly',paymentYears:'10年',payments:[{date:'2025-02-28',status:'已缴费'}]},
  {id:'cmp-reference',applicantId:'c1',status:'正式保单',effectiveDate:plus(-365),mingya:{currency:'USD',mappingVersion:2,nextPayDate:plus(-1),nextPremium:'300',nextPremiumIsReference:true},payments:[]}
 ]
 await sql("update public.app_data set data=$1::jsonb where app_id='space-a' and data_type='renewal_v1'",[JSON.stringify({policies:[...ps,...fixtures]})])
 const output=(await read('policies')).items
 const actual=reminderItems(fixtures,today)
 for(const fixture of fixtures){
  const row=output.find(p=>p.id===fixture.id), rn=actual.find(x=>x.policy.id===fixture.id), pn=nextPayment(fixture,today)
  assert.ok(row)
  assert.equal(row.reminderType??null,rn?.type??null,fixture.id+' reminder kind')
  assert.equal(row.reminderDate??null,rn?.date??null,fixture.id+' reminder date')
  assert.equal(row.nextPayment?.date??null,pn?.date??null,fixture.id+' payment date')
  assert.equal(row.nextPayment?.estimated??false,pn?.estimated??false,fixture.id+' estimated')
 }
 check(true,'9组实际renewal.ts differential日期与提醒类型一致')

 // Regression: a captured due date must not override its recorded payment.
 const confirmed={date:'2026-12-08',amount:'1200',status:'已缴费',confirmedAt:'2026-12-28T00:00:00Z'}
 const annual={applicantId:'c1',status:'有效',effectiveDate:'2025-12-08',paymentFrequency:'Annually',paymentYears:'20年',premium:'1200',nextPayDate:'2026-12-08',payments:[confirmed]}
 const scopeFixtures=[
  {...annual,id:'reg-paid-fwd',fwd:{rawCoverage:{paid_to_date:'2026-12-08',coverage_issue_date:'2025-12-08'}}},
  {...annual,id:'reg-paid-legacy',payments:[{...confirmed,confirmedAt:undefined}]},
  {...annual,id:'reg-paid-mingya',mingya:{mappingVersion:2,nextPayDate:'2026-12-08',nextPremium:'1200',capturedAt:'2026-12-28T01:00:00Z'}},
  {...annual,id:'reg-later-due',nextPayDate:'2027-12-08'},
  {...annual,id:'reg-no-term',paymentYears:undefined,paymentFrequency:undefined},
  {...annual,id:'reg-unpaid',payments:[{...confirmed,status:'未缴费',estimated:false}]},
  {id:'reg-expiry-confirmed',applicantId:'c1',status:'有效',expiryDate:plus(10),renewed:true,renewedAtExpiryDate:plus(10),payments:[]},
  {id:'reg-expiry-later',applicantId:'c1',status:'有效',expiryDate:plus(10),renewed:true,renewedAtExpiryDate:plus(-350),payments:[]},
  {id:'reg-expiry-legacy',applicantId:'c1',status:'有效',expiryDate:plus(10),renewed:true,payments:[]},
  {id:'reg-expiry-unknown-anchor',applicantId:'c1',status:'有效',expiryDate:plus(10),renewed:true,renewedAtExpiryDate:'',payments:[]},
 ]
 await sql("update public.app_data set data=$1::jsonb where app_id='space-a' and data_type='renewal_v1'",[JSON.stringify({policies:[...ps,...fixtures,...scopeFixtures]})])
 for(const fixture of scopeFixtures){
  const row=(await read('policies',{id:fixture.id})).items[0],rn=reminderItems([fixture],today)[0],pn=nextPayment(fixture,today)
  assert.ok(row)
  assert.equal(row.reminderType??null,rn?.type??null,fixture.id+' reminder kind')
  assert.equal(row.reminderDate??null,rn?.date??null,fixture.id+' reminder date')
  assert.equal(row.nextPayment?.date??null,pn?.date??null,fixture.id+' payment date')
  assert.equal(row.nextPayment?.estimated??false,pn?.estimated??false,fixture.id+' estimated')
 }
 check(true,'10组同一期已缴、独立下期、无缴费期、撤销、历史到期 differential 一致')

 check(output.find(p=>p.id==='cmp-contacted').reminderContacted&&output.find(p=>p.id==='cmp-contacted').currentInstallmentStatus==='未缴费','已联系绝不等于已缴')
 check(output.find(p=>p.id==='cmp-hkd').currency==='HKD'&&output.find(p=>p.id==='cmp-usd').currency==='USD'&&output.find(p=>p.id==='cmp-hkd').nextPayment.estimated,'多币种及估算保持币种，不合并金额')
 check((await read('policies',{source:'fwd'})).items.every(p=>p.sourceKey==='fwd')&&(await read('policies',{source:'mingya'})).items.some(p=>p.id==='cmp-usd'),'来源严格筛选')
 await sql("update public.app_data set data=$1::jsonb where app_id='space-a' and data_type='contacts'",[JSON.stringify([{...a,policies:[...a.policies,{id:'legacy-policy',productName:'旧记录',status:'有效'}]},{...b,progressHistory:[...b.progressHistory,{id:'task1',kind:'task',date:today,content:'另一客户私文'}]}])])
 const legacy=await read('policies',{id:'legacy-policy'})
 check(legacy.items[0].canonical===false&&legacy.items[0].applicantId==='c1'&&(await read('policies',{id:'p1'})).items[0].canonical===true,'仅真正存在renewal_v1的保单 canonical')
 await assert.rejects(read('tasks',{id:'task1',includeText:true}))
 check((await read('tasks',{id:'task1',contactId:'c1',includeText:true})).items[0].title==='私密待办内容','相同任务ID跨联系人不返回两人的详情，指定联系人后方可读取')
 console.log(tests.length+' read-model checks passed')
} finally {await db.close()}
