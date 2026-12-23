-- MCP v2 capability gate. Existing issued keys keep their original capability ONLY.
-- Apply after the two private read/action modules in this release, in order.
begin;
alter table buddy_capture.keys add column scopes text[] not null default array['capture']::text[],
 add constraint bb_agent_scope_set check(cardinality(scopes) between 1 and 4 and scopes <@ array['read','detail','capture','act']::text[] and (not('detail'=any(scopes)) or 'read'=any(scopes)));
create table buddy_capture.action_receipts(
 id uuid primary key default gen_random_uuid(), key_id uuid not null references buddy_capture.keys(id) on delete cascade,
 request_id text not null, payload_hash bytea not null, result jsonb not null, created_at timestamptz not null default now(),
 unique(key_id, request_id));
create table buddy_capture.access_totals(
 key_id uuid not null references buddy_capture.keys(id) on delete cascade, local_day date not null, verb text not null, domain text not null,
 successes integer not null default 1,last_at timestamptz not null default now(),primary key(key_id,local_day,verb,domain));
alter table buddy_capture.action_receipts enable row level security;
alter table buddy_capture.access_totals enable row level security;
revoke all on buddy_capture.action_receipts, buddy_capture.access_totals from public, anon, authenticated;

-- Keep the original transactional writers intact and non-public; a direct PostgREST
-- caller cannot reach them to bypass the same gate enforced at /api/mcp.
alter function public.bb_agent_keys_v1(text,jsonb) set schema buddy_capture;
alter function public.bb_agent_capture_v1(text,text,jsonb) set schema buddy_capture;
revoke all on function buddy_capture.bb_agent_keys_v1(text,jsonb), buddy_capture.bb_agent_capture_v1(text,text,jsonb) from public, anon, authenticated;
create function public.bb_agent_keys_v1(p_op text,p_args jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare r jsonb; scope_set text[]; id_ uuid;
begin
 if p_op='create' then
  if jsonb_typeof(p_args)<>'object' or p_args-array['label','hash','scopes']<>'{}'::jsonb then raise invalid_parameter_value;end if;
  if p_args?'scopes' then
   if jsonb_typeof(p_args->'scopes') is distinct from 'array' or jsonb_array_length(p_args->'scopes') not between 1 and 4 then raise invalid_parameter_value;end if;
   select array_agg(distinct s order by s) into scope_set from jsonb_array_elements_text(p_args->'scopes') as x(s);
   if array_position(scope_set,null) is not null or cardinality(scope_set)<>jsonb_array_length(p_args->'scopes')
    or not(scope_set<@array['read','detail','capture','act']::text[]) or ('detail'=any(scope_set) and not('read'=any(scope_set))) then raise invalid_parameter_value;end if;
  else scope_set:=array['capture'];end if;
  r:=buddy_capture.bb_agent_keys_v1('create',p_args-'scopes'); id_:=(r->>'id')::uuid;
  update buddy_capture.keys set scopes=scope_set where id=id_ and owner_id=auth.uid();
  if not found then raise insufficient_privilege;end if; return r||jsonb_build_object('scopes',scope_set);
 end if;
 r:=buddy_capture.bb_agent_keys_v1(p_op,p_args);
 if p_op='list' then
 return (select coalesce(jsonb_agg(x.item||jsonb_build_object('scopes',k.scopes) order by x.seq),'[]'::jsonb)
 from jsonb_array_elements(r) with ordinality x(item,seq) join buddy_capture.keys k on k.id=(x.item->>'id')::uuid and k.owner_id=auth.uid());
 end if;
 return r;
end $$;
revoke all on function public.bb_agent_keys_v1(text,jsonb) from public,anon,authenticated;
grant execute on function public.bb_agent_keys_v1(text,jsonb) to authenticated;

create function buddy_capture.live_grant_v2(p_token text) returns buddy_capture.keys
language plpgsql security definer set search_path='' as $$
declare k buddy_capture.keys%rowtype;
begin
 if p_token is null or p_token!~'^bbcap_[0-9a-f]{64}$' then raise exception using errcode='PT401',message='授权无效';end if;
 select t.* into k from buddy_capture.keys t join public.user_spaces s on s.app_id=t.app_id and s.user_id=t.owner_id
 where t.digest=sha256(convert_to(p_token,'UTF8')) and t.revoked_at is null and t.expires_at>now() for update of t;
 if not found then raise exception using errcode='PT401',message='授权无效';end if;
 return k;
end $$;
revoke all on function buddy_capture.live_grant_v2(text) from public,anon,authenticated;
create function public.bb_agent_capture_v1(p_token text,p_op text,p_args jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare k buddy_capture.keys%rowtype; r jsonb;
begin
 k:=buddy_capture.live_grant_v2(p_token);
 if p_op='auth' then r:=buddy_capture.bb_agent_capture_v1(p_token,'auth','{}'); return r||jsonb_build_object('scopes',k.scopes);end if;
 if not('capture'=any(k.scopes)) then raise exception using errcode='PT403',message='本授权未开启语音归档';end if;
 return buddy_capture.bb_agent_capture_v1(p_token,p_op,p_args);
end $$;
revoke all on function public.bb_agent_capture_v1(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.bb_agent_capture_v1(text,text,jsonb) to anon;

create function public.bb_agent_business_v2(p_token text,p_op text,p_args jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare k buddy_capture.keys%rowtype;domain_ text; p jsonb; r jsonb; ref text; sig bytea; existing buddy_capture.action_receipts%rowtype; rid uuid;
begin
 k:=buddy_capture.live_grant_v2(p_token);
 if p_op is null or p_op not in('overview','search','detail','action') or jsonb_typeof(p_args) is distinct from 'object'
  or octet_length(p_args::text)>16000 then raise invalid_parameter_value;end if;
 if (p_op in('search','overview','detail') and not('read'=any(k.scopes))) or (p_op='detail' and not('detail'=any(k.scopes))) or
  (p_op='action' and not('act'=any(k.scopes))) then raise exception using errcode='PT403',message='授权范围不足';end if;
 perform buddy_capture.bb_agent_capture_v1(p_token,'auth','{}'); -- shared normal per-token throttling
 if p_op='action' then
  if p_args-array['requestId','intentConfirmed','action','details']<>'{}'::jsonb or p_args->'intentConfirmed' is distinct from 'true'::jsonb
   or jsonb_typeof(p_args->'details') is distinct from 'object' then raise invalid_parameter_value;end if;
  ref:=p_args->>'requestId';domain_:=p_args->>'action';p:=p_args->'details';
  if coalesce(ref,'')!~'^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$' or domain_ is null or domain_ not in(
   'create_contact','rename_contact','add_followup','create_task','complete_task','reschedule_appointment','set_contact_tag','set_followup_status') then raise invalid_parameter_value;end if;
  sig:=sha256(convert_to(p_args::text,'UTF8'));
  select * into existing from buddy_capture.action_receipts where key_id=k.id and request_id=ref;
  if found then if existing.payload_hash<>sig then raise exception using errcode='PT409',message='请求编号已用于其他动作';end if;
   return existing.result||jsonb_build_object('receiptId',existing.id,'replayed',true);end if;
  r:=buddy_capture.apply_business_v2(k.app_id,domain_,p);
  insert into buddy_capture.action_receipts(key_id,request_id,payload_hash,result) values(k.id,ref,sig,r) returning id into rid;
  r:=r||jsonb_build_object('receiptId',rid,'replayed',false);
 else
  domain_:=case when p_op='overview' then 'overview' else p_args->>'domain' end;p:=p_args-'domain';
  if domain_ is null or domain_ not in ('overview','contacts','contact','analysis','followups','policies','tasks','agenda','tags')
    or p_op='overview' and p_args?'domain' or p_op='search' and domain_ in('overview','contact','analysis')
    or p_op='detail' and domain_ not in ('contact','analysis','followups','policies','tasks','agenda') then raise invalid_parameter_value;end if;
  if p_op<>'detail' and (p?'includeText' or domain_='contact') then raise invalid_parameter_value;end if;
  if p_op='detail' and coalesce(nullif(p->>'id',''),nullif(p->>'contactId','')) is null then raise invalid_parameter_value;end if;
  if p?'includeText' and ((nullif(p->>'contactId','') is null and (domain_ not in ('tasks','agenda') or nullif(p->>'id','') is null)) or jsonb_typeof(p->'includeText') is distinct from 'boolean') then raise invalid_parameter_value;end if;
  if (select coalesce(sum(successes),0) from buddy_capture.access_totals where key_id=k.id and local_day=(now() at time zone 'Asia/Shanghai')::date and verb in ('search','detail'))>=250 and p_op<>'overview' then
   raise exception using errcode='PT429',message='当日分页查询已达上限'; end if;
  r:=buddy_capture.read_business_v2(k.app_id,domain_,p);
 end if;
 insert into buddy_capture.access_totals as a(key_id,local_day,verb,domain) values(k.id,(now() at time zone 'Asia/Shanghai')::date,p_op,domain_)
 on conflict(key_id,local_day,verb,domain) do update set successes=a.successes+1,last_at=now();
 return r;
end $$;
revoke all on function public.bb_agent_business_v2(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.bb_agent_business_v2(text,text,jsonb) to anon;
commit;
