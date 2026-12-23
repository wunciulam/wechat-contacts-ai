-- Private read model. Never grant this function to a client role.
begin;
create function buddy_capture.read_array_v2(v jsonb) returns jsonb
language sql immutable set search_path='' as $$select case when jsonb_typeof(v)='array' then v else '[]'::jsonb end$$;
create function buddy_capture.read_date_v2(v text) returns date
language plpgsql immutable set search_path='' as $$
declare d date;
begin
 if coalesce(v,'') !~ '^\d{4}-\d{2}-\d{2}$' then return null; end if;
 d:=v::date;
 if to_char(d,'YYYY-MM-DD')<>v then return null;end if;
 return d;
exception when others then return null;end$$;
create function buddy_capture.read_timestamp_v2(v text) returns timestamptz
language plpgsql stable set search_path='' as $$
begin
 if coalesce(v,'') !~ '^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}.*(Z|[+-]\d{2}(:?\d{2})?)$' then return null;end if;
 return v::timestamptz;
 exception when others then return null;
end$$;
create function buddy_capture.read_label_v2(v text,n integer default 80) returns text
language sql immutable set search_path='' as $$
select case when coalesce(v,'') ~ '[[:cntrl:]]|[0-9]{5,}|@' then null else nullif(left(btrim(v),n),'') end
$$;
-- Date normalization and month-end anchoring match renewal.ts. No bank/account,
-- insured identity, policy/application number, amounts or source raw objects leave SQL.
-- Additional best-effort screen of explicit phone/card/id-number/email patterns
-- even on targeted detail; clinical text is not safely recognizable by regex.
create function buddy_capture.read_text_v2(v text,n integer) returns text
language sql immutable set search_path='' as $$
select left(regexp_replace(regexp_replace(v,'[[:alnum:]._%+-]+@[[:alnum:].-]+[.][[:alpha:]]{2,}','[邮箱已隐藏]','g'),'[+]?[0-9]([[:space:].-]*[0-9]){6,}[Xx]?','[号码已隐藏]','g'),n)
$$;
create function buddy_capture.read_mths_v2(v text) returns integer
language sql immutable set search_path='' as $$
select case when lower(coalesce(v,'')) ~ '趸|一次|single|lumpsum|oneoff|躉|整付' then 0 when lower(v)~'半年|semi.?annual|half.?year' then 6 when lower(v)~'季|quarter' then 3 when lower(v)~'月|month' then 1 when lower(v)~'年|annual|year' then 12 else 0 end$$;
create function buddy_capture.read_manual_after_v2(pay jsonb, stamp text) returns boolean
language sql stable set search_path='' as $$
select coalesce(buddy_capture.read_timestamp_v2(pay->>'confirmedAt'),'epoch'::timestamptz)>coalesce(buddy_capture.read_timestamp_v2(stamp),'epoch'::timestamptz) or exists(select 1 from jsonb_array_elements(buddy_capture.read_array_v2(pay->'history'))h where coalesce(h->>'source','') not like '明亚%' and coalesce(buddy_capture.read_timestamp_v2(h->>'at'),'epoch'::timestamptz)>coalesce(buddy_capture.read_timestamp_v2(stamp),'epoch'::timestamptz))
$$;
-- Return one actionable installment, and separately retain paid history as a
-- factual field; due date alone is not evidence that money is actually overdue.
create function buddy_capture.read_next_v2(p jsonb,asof date) returns jsonb
language plpgsql stable set search_path='' as $$
declare effective date; term date; nextdate date; prev jsonb; pd date; src jsonb:=p->'mingya'; payments jsonb:=buddy_capture.read_array_v2(p->'payments'); mm int; yy int; delta int; d date; rawstatus text:=coalesce(p->>'status','');
begin
 if rawstatus~'撤单|退保|拒保|终止|失效|明亚状态' or rawstatus in ('17','22') then return null;end if;
 effective:=buddy_capture.read_date_v2(left(coalesce(nullif(p->>'effectiveDate',''),p#>>'{fwd,effectiveDate}'),10));
 if p->'fwd' is not null then effective:=coalesce(buddy_capture.read_date_v2(left(coalesce(p#>>'{fwd,rawDetail,info,issue_date}',p#>>'{fwd,rawDetail,info,coverage_issue_date}',p#>>'{fwd,rawCoverage,coverage_issue_date}',p#>>'{fwd,rawCoverage,issue_date}'),10)),effective); end if;
 term:=buddy_capture.read_date_v2(left(coalesce(nullif(p->>'paymentEndDate',''),p#>>'{mingya,paymentEndDate}'),10));
 yy:=case when coalesce(p->>'paymentYears','')~'^\d{1,3}年$' then substring(p->>'paymentYears','^\d+')::int end;
 if effective is not null and yy is not null and (term is null or p->'fwd' is not null) then term:=(effective+make_interval(months=>yy*12))::date;end if;
 -- Detail field from Mingya v2 takes precedence unless a better manual
 -- payment after capture explicitly superseded it.
 nextdate:=buddy_capture.read_date_v2(left(src->>'nextPayDate',10));
 if src->>'mappingVersion'='2' and nextdate is not null and (term is null or nextdate<term)
 and not exists(select 1 from jsonb_array_elements(payments)x where buddy_capture.read_manual_after_v2(x,src->>'capturedAt') and ((x->>'status'='未缴费' and x->>'date'<=nextdate::text) or (x->>'status'='已缴费' and x->>'date'>=nextdate::text)))
 and not(coalesce(term<=asof,false) and src->>'nextPremiumIsReference'='true') then
 return jsonb_build_object('date',nextdate,'paymentStatus',case when src->>'nextPremiumIsReference'='true' then '待确认' else '未缴费' end,'estimated',false,'amountReference',coalesce(src->>'nextPremiumIsReference'='true',false));
 end if;
 nextdate:=buddy_capture.read_date_v2(left(coalesce(nullif(p->>'nextPayDate',''),p#>>'{fwd,nextPayDate}'),10));
 if p->'fwd' is not null then nextdate:=coalesce(buddy_capture.read_date_v2(left(coalesce(p#>>'{fwd,rawCoverage,paid_to_date}',p#>>'{fwd,rawDetail,info,paid_to_date}'),10)),nextdate);end if;
 if nextdate is not null then return jsonb_build_object('date',nextdate,'paymentStatus','待确认','estimated',true);end if;
 select x into prev from jsonb_array_elements(payments)x where buddy_capture.read_date_v2(x->>'date') is not null order by x->>'date' desc limit 1;
 pd:=buddy_capture.read_date_v2(prev->>'date');
 -- Reconcile the captured last-paid installment only if its contractual date
 -- matches, or an existing row uses that date; subsequent manual edits win.
 d:=buddy_capture.read_date_v2(src->>'lastPaidDate');
 mm:=buddy_capture.read_mths_v2(coalesce(nullif(p->>'paymentFrequency',''),src->>'paymentFrequency'));
 if src->>'mappingVersion'='2' and d is not null and coalesce(src->>'lastPaidPremium','')~'[0-9]' and (pd is null or d>=pd) then
 delta:=case when effective is not null then (extract(year from d)-extract(year from effective))::int*12+(extract(month from d)-extract(month from effective))::int end;
 if (pd=d or (effective is not null and d>=effective and ((mm=0 and d=effective) or (mm>0 and delta%nullif(mm,0)=0 and d=(effective+make_interval(months=>delta))::date))))
 and not(pd=d and buddy_capture.read_manual_after_v2(prev,src->>'capturedAt')) then
 prev:=jsonb_build_object('date',d,'status','已缴费'); pd:=d; end if;
 end if;
 if pd is null and p->'fwd' is not null and effective is not null and coalesce(p->>'premium','')<>'' then prev:=jsonb_build_object('date',effective,'status','已缴费');pd:=effective;end if;
 if prev->>'status'='未缴费' then
 if term is null or pd<term then return jsonb_build_object('date',pd,'paymentStatus',case when prev->>'estimated'='true' then '待确认' else '未缴费' end,'estimated',coalesce(prev->>'estimated'='true',false),'amountReference',coalesce(prev->>'amountReference'='true',false));end if;return null;
 end if;
 if pd is not null and prev->>'status'<>'已缴费' then return null;end if;
 if term<=asof or (pd is null and effective<asof) or mm=0 or effective is null or term is null or coalesce(p->>'paymentYears','')~'趸' then return null;end if;
 if pd is null then nextdate:=effective; else
 delta:=greatest(1,(extract(year from pd)-extract(year from effective))::int*12+(extract(month from pd)-extract(month from effective))::int);
 delta:=(delta/mm)*mm;
 if (effective+make_interval(months=>delta))::date<>pd then return null;end if;
 nextdate:=(effective+make_interval(months=>delta+mm))::date;
 end if;
 if nextdate<term then return jsonb_build_object('date',nextdate,'paymentStatus','待确认','estimated',true);end if;
 return null;
end$$;

create function buddy_capture.read_business_v2(p_space text,p_domain text,p_args jsonb default '{}') returns jsonb
language plpgsql stable security invoker set search_path='' set jit=off as $$
declare cfg jsonb:=coalesce(p_args,'{}'); ct jsonb; rr jsonb; tg jsonb; rules jsonb; answer jsonb; rows jsonb:='[]'; lim int; ofs int; q text; cid text; rid text; s text; sr text; tag_filter text; fd date; td date; asof date:=(now() at time zone 'Asia/Shanghai')::date; detail boolean; n int; counts jsonb;
begin
 if jsonb_typeof(cfg)<>'object' or cfg-array['query','contactId','id','status','from','to','limit','offset','includeText','source','tag']<>'{}'::jsonb then raise invalid_parameter_value;end if;
 if p_domain not in ('contacts','contact','analysis','followups','policies','tasks','agenda','tags','overview') then raise invalid_parameter_value;end if;
 if (cfg?'limit' and (jsonb_typeof(cfg->'limit')<>'number' or cfg->>'limit' !~ '^\d{1,2}$')) or (cfg?'offset' and (jsonb_typeof(cfg->'offset')<>'number' or cfg->>'offset' !~ '^\d{1,5}$')) or (cfg?'includeText' and jsonb_typeof(cfg->'includeText')<>'boolean') then raise invalid_parameter_value;end if;
 lim:=coalesce((cfg->>'limit')::int,20);ofs:=coalesce((cfg->>'offset')::int,0);
 q:=lower(btrim(coalesce(cfg->>'query','')));cid:=nullif(cfg->>'contactId','');rid:=nullif(cfg->>'id','');s:=coalesce(cfg->>'status','');sr:=coalesce(cfg->>'source','');tag_filter:=coalesce(nullif(btrim(cfg->>'tag'),''),'');detail:=coalesce(cfg->>'includeText'='true',false);
 fd:=buddy_capture.read_date_v2(cfg->>'from');td:=buddy_capture.read_date_v2(cfg->>'to');
 if lim not between 1 and 20 or ofs not between 0 and 10000 or length(q)>60 or coalesce(length(cid),0)>160 or coalesce(length(rid),0)>160 or length(s)>60 or (cfg?'from' and fd is null) or (cfg?'to' and td is null) or fd>td then raise invalid_parameter_value;end if;
 if tag_filter<>'' and (p_domain<>'contacts' or length(tag_filter)>80) then raise invalid_parameter_value;end if;
 if sr<>'' and (p_domain<>'policies' or sr not in ('mingya','fwd','other')) then raise invalid_parameter_value;end if;
 if p_domain='overview' and (q<>'' or s<>'' or rid is not null or lim<>20 or ofs<>0) then raise invalid_parameter_value;end if;
 if p_domain in ('analysis','followups','tasks','agenda') and q<>'' then raise invalid_parameter_value;end if;
 if p_domain='analysis' and (s<>'' or fd is not null or td is not null or rid is not null) then raise invalid_parameter_value;end if;
 if p_domain='followups' and s<>'' then raise invalid_parameter_value;end if;
 if p_domain='tags' and (cid is not null or rid is not null or s<>'' or fd is not null or td is not null) then raise invalid_parameter_value;end if;
 if p_domain in ('contact','analysis','followups') and cid is null then raise invalid_parameter_value;end if;
 -- Free-text only for one explicitly targeted client or individual task/event.
 if detail and not (p_domain in ('contact','analysis','followups','tasks','agenda') and (cid is not null or (p_domain in ('tasks','agenda') and rid is not null))) then raise invalid_parameter_value;end if;
 select buddy_capture.read_array_v2(data) into ct from public.app_data where app_id=p_space and data_type='contacts';ct:=coalesce(ct,'[]');
 select data into rr from public.app_data where app_id=p_space and data_type='renewal_v1';rr:=coalesce(rr,'{}');
 select data into tg from public.app_data where app_id=p_space and data_type='tag_groups_v1';tg:=coalesce(tg,'{}');
 select data into rules from public.app_data where app_id=p_space and data_type='followup_rules_v1';
 IF rules is null or exists(select 1 from unnest(array['unanswered','following','paused']) k where case when coalesce(rules->>k,'')~'^[1-9][0-9]{0,2}$' then (rules->>k)::int>365 else true end) then rules:='{"unanswered":3,"following":14,"paused":30}';end if;
 -- A duplicate legacy task id is not a contact or personal identity. A
 -- targeted text request must not expose two independent people.
 if p_domain='tasks' and rid is not null and cid is null and (
 (select count(*) from public.standalone_tasks t where t.app_id=p_space and t.id=rid)
 + (select count(*) from jsonb_array_elements(ct)c cross join lateral jsonb_array_elements(buddy_capture.read_array_v2(c->'progressHistory'))h where h->>'id'=rid and h->>'kind'='task')
 )>1 then raise exception using errcode='PT409',message='该记录编号有多条匹配，请指定联系人';end if;
 if cid is not null and not exists(select 1 from jsonb_array_elements(ct)c where c->>'id'=cid) then raise exception using errcode='PT404',message='找不到该客户';end if;
 -- Contact / policy linkage is explicit; legacy embedded rows remain attached
 -- only via their containing record. Never guess a relationship from a name.
 with clients as materialized (
  select c, c->>'id' id,buddy_capture.read_label_v2(coalesce(nullif(btrim(c->>'remarkName'),''),nullif(btrim(c->>'nickname'),''),'未命名'),60) name,
   coalesce((select max(buddy_capture.read_date_v2(h->>'date')) from jsonb_array_elements(buddy_capture.read_array_v2(c->'progressHistory'))h where coalesce(h->>'kind','')<>'task' and coalesce(h->>'channel','') not in ('internal','attempt') and buddy_capture.read_date_v2(h->>'date')<=asof),case when jsonb_array_length(buddy_capture.read_array_v2(c->'progressDeletedIds'))=0 and buddy_capture.read_date_v2(c->>'lastDate')<=asof then buddy_capture.read_date_v2(c->>'lastDate') end) last_contact
  from jsonb_array_elements(ct)c where coalesce(c->>'id','')<>''
 ), managed as materialized (
  select p,p->>'id' id,nullif(p->>'applicantId','') applicant_id,nullif(p->>'insuredId','') insured_id,true canonical,
   nullif(p#>>'{mingya,key}','') mingya_key,public.policy_business_key_v1(p) biz_key,public.policy_insured_names_v1(p) insured_names
  from jsonb_array_elements(buddy_capture.read_array_v2(rr->'policies'))p where coalesce(p->>'id','')<>''
 ), legacy_unmatched as materialized (
  select l.p,l.p->>'id' id,coalesce(nullif(l.p->>'applicantId',''),c.id) applicant_id,nullif(l.p->>'insuredId','') insured_id,false canonical,c.id owner_id,
   nullif(l.p#>>'{mingya,key}','') mingya_key,public.policy_business_key_v1(l.p) biz_key,public.policy_insured_names_v1(l.p) insured_names
  from clients c cross join lateral jsonb_array_elements(buddy_capture.read_array_v2(c.c->'policies')) as l(p)
  where coalesce(l.p->>'id','')<>''
   and not exists(select 1 from managed m where m.id=l.p->>'id')
   and not exists(select 1 from managed m where m.mingya_key=nullif(l.p#>>'{mingya,key}',''))
 ), legacy as materialized (
  select distinct on (l.id) l.p,l.id,l.applicant_id,l.insured_id,l.canonical
  from legacy_unmatched l
  where not exists(select 1 from managed m where m.biz_key=l.biz_key and not(l.mingya_key is not null and m.mingya_key is not null and l.mingya_key<>m.mingya_key)
  and(cardinality(l.insured_names)=0 or cardinality(m.insured_names)=0 or l.insured_names=m.insured_names))
  order by l.id,l.owner_id
 ), pol as materialized (
  select *,case when p_domain in ('overview','policies') then buddy_capture.read_next_v2(p,asof) end pay,coalesce(buddy_capture.read_date_v2(left(case when p->'fwd' is not null then coalesce(p#>>'{fwd,rawCoverage,mat_or_exp_date}',p#>>'{fwd,rawCoverage,coverage_term_date}',p#>>'{fwd,rawDetail,info,mat_or_exp_date}') end,10)),buddy_capture.read_date_v2(left(coalesce(p->>'expiryDate',p#>>'{mingya,expiryDate}',p#>>'{fwd,expiryDate}'),10))) expiry
  from (select p,id,applicant_id,insured_id,canonical from managed union all select * from legacy)b
 ), policies as materialized (
  select *,case when p->'mingya' is not null and p->'mingya'<>'null' then 'mingya' when p->'fwd' is not null and p->'fwd'<>'null' then 'fwd' else 'other' end source_key,
 (select jsonb_strip_nulls(jsonb_build_object('date',buddy_capture.read_date_v2(x->>'date'),'status',buddy_capture.read_label_v2(x->>'status',20),'scope','latest_recorded_installment')) from jsonb_array_elements(buddy_capture.read_array_v2(p->'payments'))x where buddy_capture.read_date_v2(x->>'date') is not null and x->>'status' in ('已缴费','未缴费','待确认') order by x->>'date' desc limit 1) latest_recorded,
 case when p->'nonRenewal' is not null and p->'nonRenewal'<>'null'::jsonb or coalesce(p->>'status','')~'撤单|退保|拒保|终止|失效|明亚状态' or p->>'status' in ('17','22') then null when buddy_capture.read_date_v2(pay->>'date')<=asof+30 then 'payment' when expiry<=asof+30 and coalesce(p->>'renewed','false')<>'true' then 'renewal' end reminder_type,
  case when p->'nonRenewal' is not null and p->'nonRenewal'<>'null'::jsonb or coalesce(p->>'status','')~'撤单|退保|拒保|终止|失效|明亚状态' or p->>'status' in ('17','22') then null when buddy_capture.read_date_v2(pay->>'date')<=asof+30 then buddy_capture.read_date_v2(pay->>'date') when expiry<=asof+30 and coalesce(p->>'renewed','false')<>'true' then expiry end due
  from pol
 ), tsks as materialized (
  select h->>'id' id,c.id person,buddy_capture.read_date_v2(h->>'date') d,coalesce(h->>'completed'='true',false) done,h->>'completedAt' completed_at,h->>'content' title,h->>'updatedAt' updated_at,encode(sha256(convert_to(h::text,'UTF8')),'hex') rev from clients c cross join lateral jsonb_array_elements(buddy_capture.read_array_v2(c.c->'progressHistory'))h where h->>'kind'='task' and coalesce(h->>'id','')<>''
  union all select t.id,null,t.due_date,t.completed_at is not null,t.completed_at::text,t.content,t.updated_at::text,encode(sha256(convert_to(jsonb_build_array(t.id,t.content,t.due_date,t.completed_at,t.updated_at)::text,'UTF8')),'hex') from public.standalone_tasks t where t.app_id=p_space
 ), attention as materialized (
 select c.id,case when exists(select 1 from tsks t where t.person=c.id and not t.done and t.d<=asof) then 'due_tasks' end due_reason,
 case when c.last_contact is not null and not coalesce(c.c->>'doNotContact'='true',false) and not coalesce(c.c#>>'{followupAnalysis,doNotContact}'='true',false) and coalesce(buddy_capture.read_date_v2(c.c->>'followupSnoozedUntil'),asof)<=asof
  and not exists(select 1 from tsks t where t.person=c.id and not t.done)
  and asof-c.last_contact>=case when c.c#>>'{followupAnalysis,stage}'='暂缓' then (rules->>'paused')::int else (rules->>'following')::int end
  then 'review_dormant_contact' end check_reason
 from clients c
 ), appointments as (
  select a.id::text id,a.contact_id person,a.title,a.starts_at, (a.starts_at at time zone 'Asia/Shanghai')::date d from buddy_capture.appointments a where a.app_id=p_space
 ), groups as (
  select g->>'id' id,buddy_capture.read_label_v2(g->>'name') label from jsonb_array_elements(buddy_capture.read_array_v2(tg->'groups'))g where coalesce(g->>'id','')<>'' union all select '', '未分组'
 ), tag_names as (
  select distinct value #>>'{}' t from clients c cross join lateral jsonb_array_elements(buddy_capture.read_array_v2(c.c->'tags')) union select t->>'name' from jsonb_array_elements(buddy_capture.read_array_v2(tg->'tags'))t
 ), records as (
  select c.id sk,0::bigint o1, jsonb_strip_nulls(jsonb_build_object('id',c.id,'name',c.name,'status',case when c.c->>'followUpStatus'='following' then 'following' else 'idle' end,'lastContactDate',c.last_contact,'policyCount',(select count(*) from policies p where c.id in (p.applicant_id,p.insured_id)),'tags',case when p_domain='contact' then (select coalesce(jsonb_agg(buddy_capture.read_label_v2(x#>>'{}',80)) filter(where buddy_capture.read_label_v2(x#>>'{}',80) is not null),'[]'::jsonb) from jsonb_array_elements(buddy_capture.read_array_v2(c.c->'tags'))x) end,'openTaskCount',(select count(*) from tsks t where t.person=c.id and not t.done),'dueTaskCount',(select count(*) from tsks t where t.person=c.id and not t.done and t.d<=asof),'attentionReason',(select coalesce(a.due_reason,a.check_reason) from attention a where a.id=c.id),'doNotContact',coalesce(c.c->>'doNotContact'='true',false) or coalesce(c.c#>>'{followupAnalysis,doNotContact}'='true',false),'snoozedUntil',buddy_capture.read_date_v2(c.c->>'followupSnoozedUntil'))) obj
  from clients c where p_domain in ('contacts','contact') and (tag_filter='' or c.c->'tags' ? tag_filter) and (cid is null or c.id=cid) and (rid is null or rid=c.id) and (q='' or strpos(lower(coalesce(c.name,'')),q)>0 or strpos(lower(coalesce(buddy_capture.read_label_v2(c.c->>'nickname',60),'')),q)>0) and (s='' or s=case when c.c->>'followUpStatus'='following' then 'following' else 'idle' end or (s='due_tasks' and exists(select 1 from attention a where a.id=c.id and a.due_reason is not null)) or (s='overdue_followup_check' and exists(select 1 from attention a where a.id=c.id and a.check_reason is not null))) and (fd is null or c.last_contact>=fd) and (td is null or c.last_contact<=td)
  union all select c.id,0,jsonb_strip_nulls(jsonb_build_object('contactId',c.id,'name',c.name,'stage',buddy_capture.read_label_v2(c.c#>>'{followupAnalysis,stage}'),'generatedAt',c.c#>>'{followupAnalysis,generatedAt}','revisionVersion',case when c.c#>>'{followupAnalysis,revision}' like 'v2:%' then 'v2' end,'freshness',case when c.c->'followupAnalysis' is null then 'none'
 when coalesce(c.c#>>'{followupAnalysis,revision}','') not like 'v2:%' or buddy_capture.read_timestamp_v2(c.c#>>'{followupAnalysis,generatedAt}') is null then 'stale'
 when exists(select 1 from jsonb_array_elements(buddy_capture.read_array_v2(c.c->'progressHistory'))h where greatest(buddy_capture.read_timestamp_v2(h->>'updatedAt'),buddy_capture.read_timestamp_v2(h->>'completedAt'))>buddy_capture.read_timestamp_v2(c.c#>>'{followupAnalysis,generatedAt}') or coalesce(h->>'kind','')<>'task' and buddy_capture.read_date_v2(h->>'date')>(buddy_capture.read_timestamp_v2(c.c#>>'{followupAnalysis,generatedAt}') at time zone 'Asia/Shanghai')::date) then 'stale'
 when exists(select 1 from jsonb_array_elements(buddy_capture.read_array_v2(c.c#>'{followupAnalysis,evidence}'))e where not exists(select 1 from jsonb_array_elements(buddy_capture.read_array_v2(c.c->'progressHistory'))h where h->>'id'=e->>'recordId' and coalesce(h->>'kind','')<>'task' and coalesce(e->>'quote','')<>'' and (strpos(coalesce(h->>'content',''),e->>'quote')>0 or strpos(coalesce(h#>>'{chat,transcript}',''),e->>'quote')>0 or exists(select 1 from jsonb_array_elements(buddy_capture.read_array_v2(h#>'{chat,messages}'))m where strpos(coalesce(m->>'text',''),e->>'quote')>0)))) then 'stale'
 when exists(select 1 from policies p where c.id in (p.applicant_id,p.insured_id) and greatest(buddy_capture.read_timestamp_v2(p.p#>>'{mingya,capturedAt}'),buddy_capture.read_timestamp_v2(p.p#>>'{fwd,capturedAt}'),buddy_capture.read_timestamp_v2(p.p->>'importedAt'))>buddy_capture.read_timestamp_v2(c.c#>>'{followupAnalysis,generatedAt}')) then 'stale' else 'unverified' end,'nextAction',case when detail then buddy_capture.read_text_v2(c.c#>>'{followupAnalysis,nextAction}',500) end,'evidenceIds', (select coalesce(jsonb_agg(left(e->>'recordId',160)), '[]'::jsonb) from jsonb_array_elements(buddy_capture.read_array_v2(c.c#>'{followupAnalysis,evidence}'))e where e->>'recordId' is not null)))
  from clients c where p_domain='analysis' and c.id=cid
  union all select h->>'id',-coalesce((buddy_capture.read_date_v2(h->>'date')-date '1970-01-01')::bigint,-999999),jsonb_strip_nulls(jsonb_build_object('id',h->>'id','contactId',c.id,'contactName',c.name,'date',buddy_capture.read_date_v2(h->>'date'),'kind','communication','channel',buddy_capture.read_label_v2(h->>'channel',20),'source','customer_record','content',case when detail then buddy_capture.read_text_v2(h->>'content',1000) end))
  from clients c cross join lateral jsonb_array_elements(buddy_capture.read_array_v2(c.c->'progressHistory'))h where p_domain='followups' and c.id=cid and coalesce(h->>'kind','')<>'task' and coalesce(h->>'id','')<>'' and (rid is null or rid=h->>'id') and(fd is null or buddy_capture.read_date_v2(h->>'date')>=fd) and(td is null or buddy_capture.read_date_v2(h->>'date')<=td)
  union all select p.id,coalesce((p.due-date '1970-01-01')::bigint,999999),jsonb_strip_nulls(jsonb_build_object('id',p.id,'canonical',p.canonical,'productName',buddy_capture.read_label_v2(p.p->>'productName',80),'company',buddy_capture.read_label_v2(p.p->>'company',80),'status',buddy_capture.read_label_v2(p.p->>'status',30),'applicantId',case when exists(select 1 from clients c where c.id=p.applicant_id) then p.applicant_id end,'insuredId',case when exists(select 1 from clients c where c.id=p.insured_id) then p.insured_id end,'applicantName',(select name from clients c where c.id=p.applicant_id),'insuredName',(select name from clients c where c.id=p.insured_id),'source',case p.source_key when 'mingya' then '明亚' when 'fwd' then 'FWD' else '手动或其他导入' end,
 'sourceKey',p.source_key,'currency',case when coalesce(nullif(p.p#>>'{mingya,currency}',''),nullif(p.p#>>'{fwd,currency}',''),'CNY')~'^[A-Za-z]{3}$' then upper(coalesce(nullif(p.p#>>'{mingya,currency}',''),nullif(p.p#>>'{fwd,currency}',''),'CNY')) end,
 'reminderContacted',case when p.reminder_type='payment' then exists(select 1 from jsonb_array_elements(buddy_capture.read_array_v2(p.p->'payments'))x where x->>'date'=p.due::text and coalesce(x->>'contactedAt','')<>'') when p.reminder_type='renewal' then p.p#>>'{reminderContacted,date}'=p.due::text end,'effectiveDate',buddy_capture.read_date_v2(left(p.p->>'effectiveDate',10)),'expiryDate',p.expiry,'nonRenewal',p.p->'nonRenewal' is not null and p.p->'nonRenewal'<>'null'::jsonb,'nextPayment',p.pay,'reminderType',p.reminder_type,'reminderDate',p.due,'reminderStatus',case when p.reminder_type='renewal' then case when p.due<asof then '到期待确认' else '待续期' end when p.reminder_type='payment' then case when p.pay->>'paymentStatus'='未缴费' and p.pay->>'estimated'='false' and p.pay->>'amountReference' is distinct from 'true' and p.due<asof then '逾期未缴' when p.pay->>'paymentStatus'='未缴费' and p.pay->>'estimated'='false' and p.pay->>'amountReference' is distinct from 'true' then '待缴费' else '待确认' end end,'latestRecordedPayment',p.latest_recorded,'currentInstallmentStatus',case when p.pay->>'paymentStatus'='未缴费' and p.pay->>'estimated'='false' and p.pay->>'amountReference' is distinct from 'true' then '未缴费' when p.pay is not null then '待确认' else '无可靠本期应缴记录' end))
  from policies p where p_domain='policies' and (sr='' or sr=p.source_key) and (cid is null or cid in (p.applicant_id,p.insured_id)) and (rid is null or rid=p.id) and (q='' or strpos(lower(coalesce(p.p->>'productName','')),q)>0 or strpos(lower(coalesce(p.p->>'company','')),q)>0) and(s='' or s=p.p->>'status' or (s in ('paid','latest_paid') and p.latest_recorded->>'status'='已缴费') or (s='nonrenewal' and p.p->'nonRenewal' is not null and p.p->'nonRenewal'<>'null'::jsonb) or (s='pending_verification' and (p.p->'nonRenewal' is null or p.p->'nonRenewal'='null'::jsonb) and coalesce(p.p->>'status','')!~'撤单|退保|拒保|终止|失效|明亚状态' and coalesce(p.p->>'status','') not in ('17','22') and (p.pay is null or p.pay->>'paymentStatus'<>'未缴费' or p.pay->>'estimated'='true' or p.pay->>'amountReference'='true')) or (s in ('renewal','due') and p.due is not null) or(s='overdue' and p.due<asof and p.reminder_type='payment' and p.pay->>'paymentStatus'='未缴费' and p.pay->>'estimated'='false' and p.pay->>'amountReference' is distinct from 'true')) and (fd is null or p.due>=fd) and (td is null or p.due<=td)
  union all select coalesce(t.person,'~')||':'||t.id,coalesce((t.d-date '1970-01-01')::bigint,999999),jsonb_strip_nulls(jsonb_build_object('id',t.id,'contactId',t.person,'contactName',(select name from clients c where c.id=t.person),'personal',t.person is null,'date',t.d,'completed',t.done,'completedAt',t.completed_at,'updatedAt',t.updated_at,'revision',t.rev,'title',case when detail then buddy_capture.read_text_v2(t.title,500) end))
  from tsks t where p_domain='tasks' and(cid is null or cid=t.person) and(rid is null or rid=t.id) and (s='' or s='completed' and t.done or s='open' and not t.done or s='today' and t.d=asof and not t.done or s='overdue' and t.d<asof and not t.done or s='undated' and t.d is null and not t.done) and(fd is null or t.d>=fd) and(td is null or t.d<=td)
  union all select a.id,extract(epoch from a.starts_at)::bigint,jsonb_strip_nulls(jsonb_build_object('id',a.id,'contactId',a.person,'contactName',(select name from clients c where c.id=a.person),'startsAt',a.starts_at,'title',case when detail then buddy_capture.read_text_v2(a.title,500) end))
  from appointments a where p_domain='agenda' and(cid is null or cid=a.person) and(rid is null or rid=a.id) and(s='' or s='past' and a.starts_at<now() or s='upcoming' and a.starts_at>=now())and(fd is null or a.d>=fd) and(td is null or a.d<=td)
  union all select g.id||':'||t.t,0,jsonb_strip_nulls(jsonb_build_object('groupId',g.id,'groupName',g.label,'tag',buddy_capture.read_label_v2(t.t),'contactCount',(select count(*) from clients c where c.c->'tags' ? t.t)))
  from tag_names t left join lateral(select x->>'groupId' gid from jsonb_array_elements(buddy_capture.read_array_v2(tg->'tags'))x where x->>'name'=t.t limit 1)m on true join groups g on g.id=case when exists(select 1 from groups gg where gg.id=m.gid) then m.gid else '' end where p_domain='tags' and t.t is not null and (q='' or strpos(lower(t.t),q)>0 or strpos(lower(coalesce(g.label,'')),q)>0)
  union all select g.id,0,jsonb_build_object('groupId',g.id,'groupName',g.label,'groupOnly',true)from groups g where p_domain='tags' and g.id<>'' and(q='' or strpos(lower(coalesce(g.label,'')),q)>0)
 ), overview_clients as (
 select * from clients c where (cid is null or c.id=cid) and (fd is null or c.last_contact>=fd) and (td is null or c.last_contact<=td)
 ), overview_policies as (
 select * from policies p where (cid is null or cid in (p.applicant_id,p.insured_id)) and(fd is null or p.due>=fd) and(td is null or p.due<=td)
 ), overview_open as (
 select * from tsks t where not done and(cid is null or cid=t.person)and(fd is null or d>=fd)and(td is null or d<=td)
 ), overview_done as (
 select *,(buddy_capture.read_timestamp_v2(completed_at) at time zone 'Asia/Shanghai')::date done_date from tsks t where done and(cid is null or cid=t.person)
 ), overview_completed as (
 select * from overview_done where(fd is null or done_date>=fd)and(td is null or done_date<=td)
 ), overview_agenda as (
 select * from appointments a where(cid is null or cid=a.person) and(fd is null or a.d>=fd)and(td is null or a.d<=td)
 ), counted as (select count(*)::int n from records), page as (select obj,sk,o1 from records order by o1,sk collate "C" limit lim offset ofs)
 select case when p_domain='overview' then '[]'::jsonb else coalesce((select jsonb_agg(obj order by o1,sk collate "C") from page),'[]') end,case when p_domain='overview' then 0 else counted.n end,
 case when p_domain='overview' then jsonb_build_object('contactsTotal',(select count(*) from overview_clients),'followingPeople',(select count(*) from overview_clients c where c.c->>'followUpStatus'='following'),'peopleWithDueTasks',(select count(distinct person) from overview_open where d<=asof and person is not null),'peopleToReviewDormant',(select count(*) from attention a where a.check_reason is not null and a.id in(select id from overview_clients)),'policiesTotal',(select count(*) from overview_policies),'pendingRenewalPolicies',(select count(*) from overview_policies where due is not null),'pendingRenewalPeople',(select count(distinct applicant_id) from overview_policies where due is not null and applicant_id in(select id from clients)),'confirmedOverduePolicies',(select count(*) from overview_policies where due<asof and reminder_type='payment' and pay->>'paymentStatus'='未缴费' and pay->>'estimated'='false' and pay->>'amountReference' is distinct from 'true'),'tasksOpen',(select count(*) from overview_open),'tasksToday',(select count(*) from overview_open where d=asof),'tasksOverdue',(select count(*) from overview_open where d<asof),'tasksUndated',(select count(*) from overview_open where d is null),'tasksCompleted',(select count(*) from overview_completed),'tasksCompletedToday',(select count(*) from overview_completed where done_date=asof),'tasksCompletedDateUnknown',(select count(*) from overview_done where done_date is null),'appointmentsUpcoming',(select count(*) from overview_agenda where starts_at>=now()),'aiRecommendations','需在保宝核验分析版本') end into rows,n,counts from counted;
 if p_domain='overview' then return jsonb_build_object('domain',p_domain,'asOf',asof,'units',jsonb_build_object('contacts','人','policies','份','tasks','项','appointments','项'),'counts',counts,'range',jsonb_build_object('from',fd,'to',td,'contactsDate','lastContactDate','policiesDate','reminderDate','openTasksDate','dueDate','completedTasksDate','completionDate','agendaDate','appointmentDate','unknownCompletionDateExcludedFromRange',true));end if;
 if p_domain='contacts' and n=0 and q<>'' and cid is null and rid is null and s='' and tag_filter='' and fd is null and td is null and ofs=0 then
 select coalesce(jsonb_agg(jsonb_build_object('id',x->>'id','name',buddy_capture.read_label_v2(x->>'name',60))),'[]') into answer
 from jsonb_array_elements(buddy_capture.matches(p_space,q))x where buddy_capture.read_label_v2(x->>'name',60) is not null;
 return jsonb_build_object('domain',p_domain,'asOf',asof,'items',rows,'total',0,'nextOffset',null,'units','人','needsSelection',jsonb_array_length(answer)>0,'candidates',answer);
 end if;
 return jsonb_build_object('domain',p_domain,'asOf',asof,'items',rows,'total',n,'nextOffset',case when ofs+lim<n and ofs+lim<=10000 then ofs+lim end,'units',case when p_domain in ('contacts','contact','analysis') then '人' when p_domain='policies' then '份' else '项' end);
end$$;
revoke all on function buddy_capture.read_array_v2(jsonb),buddy_capture.read_date_v2(text),buddy_capture.read_timestamp_v2(text),buddy_capture.read_label_v2(text,integer),buddy_capture.read_text_v2(text,integer),buddy_capture.read_mths_v2(text),buddy_capture.read_manual_after_v2(jsonb,text),buddy_capture.read_next_v2(jsonb,date),buddy_capture.read_business_v2(text,text,jsonb) from public,anon,authenticated;
commit;
