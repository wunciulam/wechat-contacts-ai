-- BaoBao's agent capture capability. Secrets are generated locally in the signed-in UI.
-- Do not apply to a production project until the release checks in docs/mcp-capture.md pass.
begin;
create schema if not exists buddy_capture;
revoke all on schema buddy_capture from public, anon, authenticated;
create table buddy_capture.keys (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
 app_id text not null references public.user_spaces(app_id) on delete cascade, label text not null,
 digest bytea unique not null, created_at timestamptz not null default now(), expires_at timestamptz not null,
 revoked_at timestamptz, last_used_at timestamptz, window_start timestamptz not null default now(), uses integer not null default 0
);
create table buddy_capture.captures (
 id uuid primary key default gen_random_uuid(), key_id uuid not null references buddy_capture.keys(id) on delete cascade,
 client_ref text not null, payload_hash bytea not null, input jsonb, candidates jsonb not null default '[]',
 state text not null default 'pending' check(state in ('pending','saved','cancelled','expired')),
 receipt jsonb, created_at timestamptz not null default now(), unique(key_id,client_ref)
);
create table buddy_capture.appointments (
 id uuid primary key default gen_random_uuid(), app_id text not null references public.user_spaces(app_id) on delete cascade,
 capture_id uuid not null, contact_id text, title text not null, starts_at timestamptz not null,
 evidence text not null, created_at timestamptz not null default now()
);
create index capture_appointments_space_time on buddy_capture.appointments(app_id, starts_at);
revoke all on all tables in schema buddy_capture from public, anon, authenticated;
alter table buddy_capture.keys enable row level security;
alter table buddy_capture.captures enable row level security;
alter table buddy_capture.appointments enable row level security;

-- A logged-in advisor can manage keys for their own confirmed workspace. Exactly
-- one current owner-space binding, never an app_id or user_id from a client.
create function public.bb_agent_keys_v1(p_op text,p_args jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); space text; ans jsonb; k uuid;
begin
 if uid is null then raise insufficient_privilege; end if;
 select app_id into strict space from public.user_spaces where user_id=uid;
 if p_op='list' then
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'label',label,'expiresAt',expires_at,'revoked',revoked_at is not null,'lastUsedAt',last_used_at) order by created_at desc),'[]') into ans
 from buddy_capture.keys where owner_id=uid and app_id=space; return ans;
 elsif p_op='create' then
 if length(trim(coalesce(p_args->>'label',''))) not between 1 and 60 or coalesce(p_args->>'hash','')!~'^[0-9a-f]{64}$' then raise invalid_parameter_value;end if;
 perform 1 from public.user_spaces where app_id=space and user_id=uid for update;
 if (select count(*) from buddy_capture.keys where owner_id=uid and revoked_at is null and expires_at>now())>=8 then raise exception '最多同时授权 8 个工具';end if;
 insert into buddy_capture.keys(owner_id,app_id,label,digest,expires_at) values(uid,space,trim(p_args->>'label'),decode(p_args->>'hash','hex'),now()+interval '30 days') returning id into k;
 return jsonb_build_object('id',k);
 elsif p_op='revoke' then
 update buddy_capture.keys set revoked_at=coalesce(revoked_at,now()) where id=(p_args->>'id')::uuid and owner_id=uid and app_id=space;
 if not found then raise no_data_found;end if;
 update buddy_capture.captures set state='cancelled',input=null,candidates='[]' where key_id=(p_args->>'id')::uuid and state='pending'; return '{"revoked":true}'::jsonb;
 elsif p_op='agenda' then
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'title',title,'startsAt',starts_at,'contactId',contact_id) order by (case when coalesce((p_args->>'past')::boolean,false) then -extract(epoch from starts_at) else extract(epoch from starts_at) end)),'[]') into ans from
 (select id,title,starts_at,contact_id from buddy_capture.appointments where app_id=space and (case when coalesce((p_args->>'past')::boolean,false) then starts_at<now() else starts_at>=now() end) order by (case when coalesce((p_args->>'past')::boolean,false) then -extract(epoch from starts_at) else extract(epoch from starts_at) end),id limit 51 offset greatest(0,coalesce((p_args->>'offset')::integer,0))) t; return ans;
 else raise invalid_parameter_value;end if;
end $$;
revoke all on function public.bb_agent_keys_v1(text,jsonb) from public, anon, authenticated;
grant execute on function public.bb_agent_keys_v1(text,jsonb) to authenticated;

-- Only append through these limited functions. No policy, phone, message history or
-- arbitrary workspace data can be enumerated or returned. No service-role key.
create function buddy_capture.matches(p_space text,p_query text) returns jsonb
language sql stable set search_path='' as $$
 with q as(select lower(trim(p_query)) v), names as(
 select c->>'id' id, left(coalesce(nullif(c->>'remarkName',''),nullif(c->>'nickname',''),'未命名'),60) label,
 lower(trim(coalesce(c->>'remarkName',''))) remark, lower(trim(coalesce(c->>'nickname',''))) nick,
 regexp_replace(coalesce(c->>'phoneNumber',''),'[^0-9]','','g') phone
 from public.app_data a cross join lateral jsonb_array_elements(a.data) c where a.app_id=p_space and a.data_type='contacts'
 ), ranked as(
 select id,label,phone,
 case when q.v in(remark,nick) then 100
 when strpos(remark,q.v)>0 or strpos(nick,q.v)>0 then 75
 when (length(remark)>=2 and strpos(q.v,remark)>0) or (length(nick)>=2 and strpos(q.v,nick)>0) then 65
 when length(q.v)>=2 and length(q.v)=length(remark) and (select count(*) from generate_series(1,least(60,length(q.v))) n where substr(q.v,n,1)=substr(remark,n,1))>=greatest(2,length(q.v)-1) then 60
 when length(q.v)>=2 and length(q.v)=length(nick) and (select count(*) from generate_series(1,least(60,length(q.v))) n where substr(q.v,n,1)=substr(nick,n,1))>=greatest(2,length(q.v)-1) then 55
 when length(q.v)>=2 and (left(q.v,1)=left(remark,1) or left(q.v,1)=left(nick,1)) then 20 else 0 end score
 from names cross join q where q.v<>'' and length(q.v)<=60
 ), top_results as(select * from ranked where score>0 order by score desc,label,id limit 5)
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',label,'hint',case when length(phone)>=7 then '尾号 '||right(phone,4) else '' end,'exact',score=100) order by score desc,label,id),'[]') from top_results;
$$;
revoke all on function buddy_capture.matches(text,text) from public, anon, authenticated;
create function public.bb_agent_capture_v1(p_token text,p_op text,p_args jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare k buddy_capture.keys%rowtype; d buddy_capture.captures%rowtype; a jsonb; e jsonb; cand jsonb; chosen text;
 rec text; rec_day text; w jsonb:='[]'; ids jsonb:='[]'; rid text; payload_digest bytea; ref text; raw text;
 ev text; title text; dat text; kind text; q text; r jsonb; personal boolean; matches integer; dt timestamptz;
begin
 if p_token is null or p_token!~'^bbcap_[0-9a-f]{64}$' then raise exception using errcode='PT401',message='授权无效或已到期'; end if;
 select t.* into k from buddy_capture.keys t join public.user_spaces s on s.app_id=t.app_id and s.user_id=t.owner_id
 where t.digest=sha256(convert_to(p_token,'UTF8')) and t.revoked_at is null and t.expires_at>now() for update of t;
 if not found then raise exception using errcode='PT401',message='授权无效或已到期';end if;
 if k.window_start>now()-interval '1 minute' and k.uses>=90 then raise exception using errcode='PT429',message='请求频繁，请稍后重试';end if;
 update buddy_capture.keys set last_used_at=now(),window_start=case when window_start<=now()-interval '1 minute' then now() else window_start end,
 uses=case when window_start<=now()-interval '1 minute' then 1 else uses+1 end where id=k.id;
 if p_op='auth' then return '{"ok":true}';end if;
 if jsonb_typeof(p_args)<>'object' or octet_length(p_args::text)>64000 then raise invalid_parameter_value;end if;
 -- Expire unconfirmed text the next time this grant is used. Retain only receipts/idempotency metadata thereafter.
 update buddy_capture.captures set state='expired',input=null,candidates='[]' where key_id=k.id and state='pending' and created_at<now()-interval '24 hours';
 if p_op='capture' then
 if p_args - array['requestId','recordedAt','transcript','contact','personal','entries'] <> '{}'::jsonb then raise invalid_parameter_value;end if;
 ref:=p_args->>'requestId';raw:=p_args->>'transcript';rec:=p_args->>'recordedAt';q:=trim(coalesce(p_args->>'contact',''));
 if coalesce(ref,'')!~'^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$' or coalesce(length(raw),0) not between 1 and 12000 or length(q)>60
 or coalesce(rec,'')!~'^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$' then raise invalid_parameter_value;end if;
 dt:=rec::timestamptz;
 personal:=coalesce((p_args->>'personal')::boolean,false);
 if personal and q<>'' then raise invalid_parameter_value;end if;
 if jsonb_typeof(p_args->'entries') is distinct from 'array' or jsonb_array_length(p_args->'entries') not between 1 and 16 then raise invalid_parameter_value;end if;
 for e in select value from jsonb_array_elements(p_args->'entries') loop
 if jsonb_typeof(e)<>'object' or e-array['kind','content','evidence','date','startAt'] <> '{}'::jsonb then raise invalid_parameter_value;end if;
 kind:=e->>'kind'; ev:=e->>'evidence';title:=e->>'content';dat:=e->>'date';
 if coalesce(kind,'') not in ('followup','task','appointment') or coalesce(length(trim(title)),0) not between 1 and 500 or coalesce(length(trim(ev)),0) not between 2 and 1000 or strpos(raw,ev)=0 then raise exception using errcode='22023',message='每条记录须由转写原话支持';end if;
 -- Guard obvious negation, speculation and hypothetical suggestions. The host still
 -- performs semantic classification; ambiguous instructions must be clarified.
 if kind='task' and ev ~* '(也许|可能|或许|不确定|要不要|不用|不要|不需要|暂不|先别|先不|如果|假如|建议.{0,4}可以|maybe|might|perhaps|do not|do not need|don.t|not sure)' then
 raise exception using errcode='22023',message='待办必须是明确承诺，而不是建议或猜测';end if;
 if personal and kind='followup' then raise exception using errcode='22023',message='跟进必须归属客户';end if;
 if dat is not null and (dat!~'^\d{4}-\d\d-\d\d$' or (dat::date)::text<>dat) then raise invalid_parameter_value;end if;
 if kind='appointment' then
 if dat is not null or coalesce(e->>'startAt','')!~'^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$' then raise exception using errcode='22023',message='请先确认日程开始时间和时区';end if;
 perform (e->>'startAt')::timestamptz;
 elsif e ? 'startAt' then raise invalid_parameter_value;end if;
 -- Never turn a future appointment into a past communication.
 if kind='followup' and dat::date>(dt at time zone 'Asia/Shanghai')::date then raise invalid_parameter_value;end if;
 end loop;
 payload_digest:=sha256(convert_to(p_args::text,'UTF8'));
 select * into d from buddy_capture.captures where key_id=k.id and client_ref=ref for update;
 if found then
 if d.payload_hash<>payload_digest then raise exception using errcode='PT409',message='该请求编号已用于其他记录';end if;
 if d.state='saved' then return d.receipt||'{"replayed":true}'::jsonb;end if;
 if d.state<>'pending' then return jsonb_build_object('status',d.state);end if;
 return jsonb_build_object('status','needs_contact','draftId',d.id,'candidates',d.candidates,'question','这段记录属于哪位客户？可选候选，或补充姓名再查。');
 end if;
 -- Keep exact-name auto-matching stable until the customer change commits.
 if not personal then perform 1 from public.app_data where app_id=k.app_id and data_type='contacts' for update;end if;
 cand:=case when personal then '[]'::jsonb else buddy_capture.matches(k.app_id,q) end;
 insert into buddy_capture.captures(key_id,client_ref,payload_hash,input,candidates) values(k.id,ref,payload_digest,p_args-'transcript',cand) returning * into d;
 if not personal then
 select count(*),min(v->>'id') into matches,chosen from jsonb_array_elements(cand) v where (v->>'exact')::boolean;
 -- ASR nicknames/honorifics and names detached from source always need a human decision.
 if matches<>1 or length(q)<2 or q~'(先生|女士|小姐|姐|哥|总|老师|太太|阿姨|叔叔)$' or strpos(raw,q)=0 then
 return jsonb_build_object('status','needs_contact','draftId',d.id,'candidates',cand,'question','这段记录属于哪位客户？可选候选，或补充姓名再查。'); end if;
 end if;
 elsif p_op in ('search','confirm','cancel') then
 select * into d from buddy_capture.captures where id=(p_args->>'draftId')::uuid and key_id=k.id for update;
 if not found then raise exception using errcode='PT404',message='找不到这份草稿';end if;
 if d.state='saved' then return d.receipt||'{"replayed":true}'::jsonb;end if;
 if d.state<>'pending' then return jsonb_build_object('status',d.state);end if;
 if p_op='cancel' then update buddy_capture.captures set state='cancelled',input=null,candidates='[]' where id=d.id;return '{"status":"cancelled"}';end if;
 if p_op='search' then q:=trim(p_args->>'query');if coalesce(length(q),0) not between 1 and 60 then raise invalid_parameter_value;end if;
 cand:=buddy_capture.matches(k.app_id,q);update buddy_capture.captures set candidates=cand where id=d.id;
 return jsonb_build_object('status','needs_contact','draftId',d.id,'candidates',cand,'question','请选择对应客户；没有匹配请补充姓名，或取消。');end if;
 chosen:=p_args->>'contactId';
 if chosen is null or not exists(select 1 from jsonb_array_elements(d.candidates) v where v->>'id'=chosen) then raise exception using errcode='PT409',message='客户不在当前候选中，请重新选择';end if;
 else raise invalid_parameter_value;end if;
 a:=d.input;rec_day:=(((a->>'recordedAt')::timestamptz at time zone 'Asia/Shanghai')::date)::text;
 if chosen is not null then
 -- Serialize with the existing customer workspace writer, and ensure the selected
 -- name/identity still exists. Do not copy or return the customer's full record.
 perform 1 from public.app_data t where t.app_id=k.app_id and t.data_type='contacts' and exists(
 select 1 from jsonb_array_elements(t.data)c join jsonb_array_elements(d.candidates) opt on c->>'id'=opt->>'id'
 where c->>'id'=chosen and left(coalesce(nullif(c->>'remarkName',''),nullif(c->>'nickname',''),'未命名'),60)=opt->>'name'
 and (case when length(regexp_replace(coalesce(c->>'phoneNumber',''),'[^0-9]','','g'))>=7 then '尾号 '||right(regexp_replace(c->>'phoneNumber','[^0-9]','','g'),4) else '' end)=opt->>'hint') for update;
 if not found then raise exception using errcode='PT409',message='客户资料已变化，请重新查找';end if;end if;
 for e in select value from jsonb_array_elements(a->'entries') loop
 rid:=gen_random_uuid()::text;kind:=e->>'kind';title:=trim(e->>'content');dat:=e->>'date';
 if kind='appointment' then
 insert into buddy_capture.appointments(id,app_id,capture_id,contact_id,title,starts_at,evidence) values(rid::uuid,k.app_id,d.id,chosen,title,(e->>'startAt')::timestamptz,e->>'evidence');
 elsif chosen is null then
 insert into public.standalone_tasks(app_id,id,content,due_date) values(k.app_id,rid,title,dat::date);
 else
 r:=jsonb_build_object('id',rid,'kind',case when kind='followup' then 'communication' else 'task' end,
 'date',case when kind='followup' then coalesce(dat,rec_day) else coalesce(dat,'') end,'content',title,
 'captureSource',jsonb_build_object('type','agent_voice','recordedAt',a->>'recordedAt','captureId',d.id,'quote',e->>'evidence'));
 if kind='task' then r:=r||'{"completed":false}'::jsonb;end if;w:=w||jsonb_build_array(jsonb_build_object('record',r));
 end if;
 ids:=ids||jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('kind',kind,'id',rid,'date',case when kind='followup' then coalesce(dat,rec_day) else dat end,'startAt',e->>'startAt')));
 end loop;
 if jsonb_array_length(w)>0 then perform public.save_followup_bundle_v1(k.app_id,chosen,jsonb_build_object('writes',w));end if;
 r:=jsonb_build_object('status','saved','captureId',d.id,'contactId',chosen,'recordedAt',a->>'recordedAt','source','agent_voice','records',ids);
 update buddy_capture.captures set state='saved',input=null,candidates='[]',receipt=r where id=d.id;
 return r;
end $$;
revoke all on function public.bb_agent_capture_v1(text,text,jsonb) from public, anon, authenticated;
grant execute on function public.bb_agent_capture_v1(text,text,jsonb) to anon;
commit;