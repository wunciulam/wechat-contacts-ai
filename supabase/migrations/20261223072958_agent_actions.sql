-- Non-destructive, single-record advisor actions. Private implementation only.
begin;
create function buddy_capture.apply_business_v2(p_space text,p_action text,p_args jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 allowed text[]; required text[]; fld text; v jsonb;
 contacts jsonb; c jsonb; r jsonb; changed jsonb; directory jsonb; renew jsonb; new_name text; current_name text; cid text;
 personal boolean:=false; rid text; body_text text; day date; today date:=(clock_timestamp() at time zone 'Asia/Shanghai')::date;
 appointment buddy_capture.appointments%rowtype; standalone public.standalone_tasks%rowtype;
 new_start timestamptz; tag text; present boolean; before_present boolean; current_status text;
 stamp text:=to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
begin
 if p_space is null or not exists(select 1 from public.user_spaces where app_id=p_space) then raise insufficient_privilege;end if;
 if jsonb_typeof(p_args) is distinct from 'object' or octet_length(p_args::text)>16000 then raise invalid_parameter_value;end if;
 case p_action
 when 'create_contact' then allowed:=array['name']; required:=allowed;
 when 'rename_contact' then allowed:=array['contactId','expectedName','name'];required:=allowed;
 when 'add_followup' then allowed:=array['contactId','expectedName','date','content','channel'];required:=array['contactId','expectedName','date','content'];
 when 'create_task' then allowed:=array['contactId','expectedName','personal','date','content'];required:=array['content'];
 when 'complete_task' then allowed:=array['contactId','expectedName','personal','recordId','expectedRevision'];required:=array['recordId','expectedRevision'];
 when 'reschedule_appointment' then allowed:=array['appointmentId','expectedContactId','expectedName','expectedStartAt','startAt'];required:=array['appointmentId','expectedContactId','expectedStartAt','startAt'];
 when 'set_contact_tag' then allowed:=array['contactId','expectedName','tag','expectedPresent','present'];required:=allowed;
 when 'set_followup_status' then allowed:=array['contactId','expectedName','expectedStatus','status'];required:=allowed;
 else raise invalid_parameter_value;
 end case;
 if p_args-allowed<>'{}'::jsonb or not(p_args?&required) then raise invalid_parameter_value; end if;
 for fld,v in select key,value from jsonb_each(p_args) loop
  if fld in ('personal','present','expectedPresent') then
   if jsonb_typeof(v)<>'boolean' then raise invalid_parameter_value;end if;
  elsif v='null'::jsonb and fld in ('date','expectedContactId') then continue;
  elsif jsonb_typeof(v)<>'string' or length(v#>>'{}')>4000 then raise invalid_parameter_value;
  end if;
 end loop;
 if p_args?'date' and nullif(p_args->>'date','') is not null then
  if p_args->>'date' !~ '^\d{4}-\d{2}-\d{2}$' then raise invalid_parameter_value;end if;
  day:=(p_args->>'date')::date;
  if to_char(day,'YYYY-MM-DD')<>p_args->>'date' or day<'1900-01-01'::date or day>'2100-12-31'::date then raise invalid_parameter_value;end if;
 end if;
 cid:=nullif(p_args->>'contactId','');
 if p_action in ('create_task','complete_task') then
  personal:=coalesce((p_args->>'personal')::boolean,false);
  if personal then
   if p_args?'contactId' or p_args?'expectedName' then raise invalid_parameter_value;end if;
  elsif cid is null then raise invalid_parameter_value;
  end if;
 end if;
 -- Serialize contact writes against existing UI whole-workspace updates and their triggers.
 -- Personal tasks have their own row lock. Appointment updates lock the contact first, then its row.
 if not personal then
  select data into contacts from public.app_data where app_id=p_space and data_type='contacts' for update;
  if jsonb_typeof(contacts) is distinct from 'array' and (p_action<>'reschedule_appointment' or p_args->>'expectedContactId' is not null) then raise exception using errcode='PT409',message='客户资料未就绪';end if;
 end if;
 if p_action='reschedule_appointment' then cid:=p_args->>'expectedContactId'; end if;
 if cid is not null then
  if length(cid)>160 then raise invalid_parameter_value;end if;
  select value into c from jsonb_array_elements(contacts) where value->>'id'=cid;
  current_name:=coalesce(nullif(btrim(c->>'remarkName'),''),nullif(btrim(c->>'nickname'),''),'');
  if c is null or current_name='' or current_name is distinct from p_args->>'expectedName' then raise exception using errcode='PT409',message='客户或姓名已变化；请重新查询并确认';end if;
 elsif p_action not in ('create_contact','reschedule_appointment') and not personal then
  raise invalid_parameter_value;
 end if;
 if cid is null and p_args?'expectedName' then raise invalid_parameter_value;end if;

 if p_action in ('create_contact','rename_contact') then
  new_name:=btrim(p_args->>'name');
  if char_length(new_name) not between 2 and 60 or new_name~'[[:cntrl:]]' then raise invalid_parameter_value;end if;
  if exists(select 1 from jsonb_array_elements(contacts) x where public.contact_name_key_v1(x)=public.contact_name_key_v1(jsonb_build_object('remarkName',new_name)) and (cid is null or x->>'id'<>cid)) then
   raise exception using errcode='PT409',message='已有同名客户；请查看现有客户并确认，不会自动合并';
  end if;
  if p_action='create_contact' then
   cid:=gen_random_uuid()::text;
   changed:=jsonb_build_object('id',cid,'remarkName',new_name,'nickname',new_name,'wxid','','remarkInfo','','tags','[]'::jsonb,
      'dealProducts','[]'::jsonb,'intentProducts','[]'::jsonb,'policies','[]'::jsonb,'progressHistory','[]'::jsonb,
      'addedAt',floor(extract(epoch from clock_timestamp())*1000),'followUpStatus','idle');
   perform public.save_customer_profile_v1(p_space,changed,null);
  else
   -- Legacy imports may bind by human-readable names as well as IDs.
   -- Do not rename a policy-linked customer through this capability: use the UI to review identity.
   select data into renew from public.app_data where app_id=p_space and data_type='renewal_v1';
   if exists(select 1 from jsonb_array_elements(contacts) x cross join lateral jsonb_array_elements(coalesce(x->'policies','[]')) p
     where x->>'id'=cid or coalesce(p->>'applicantId','')=cid or coalesce(p->>'insuredId','')=cid or
     p->>'applicant'=current_name or p->>'insured'=current_name)
     or exists(select 1 from jsonb_array_elements(coalesce(renew->'policies','[]')) p
      where p->>'applicantId'=cid or p->>'insuredId'=cid or p->>'applicant'=current_name or p->>'insured'=current_name) then
      raise exception using errcode='PT409',message='客户关联保单，请到保宝复核身份后编辑';
   end if;
   changed:=jsonb_build_object('id',cid,'remarkName',new_name);
   if c->>'nickname'=current_name then changed:=changed||jsonb_build_object('nickname',new_name);end if;
   perform public.save_customer_profile_v1(p_space,changed,c);
  end if;
  return jsonb_build_object('action',p_action,'status','saved','contactId',cid);
 elsif p_action in ('add_followup','create_task') then
  body_text:=btrim(p_args->>'content');
  if char_length(body_text) not between 1 and 3000 then raise invalid_parameter_value;end if;
  rid:=gen_random_uuid()::text;
  if p_action='add_followup' then
   if day is null or day>today or (p_args?'channel' and p_args->>'channel' not in ('wechat','phone','meeting','attempt','internal')) then raise invalid_parameter_value;end if;
   r:=jsonb_build_object('id',rid,'kind','communication','date',day::text,'content',body_text,'captureSource',jsonb_build_object('type','agent_business_v2'));
   if p_args?'channel' then r:=r||jsonb_build_object('channel',p_args->>'channel');end if;
  else
   r:=jsonb_build_object('id',rid,'kind','task','date',coalesce(day::text,''),'content',body_text,'completed',false,'captureSource',jsonb_build_object('type','agent_business_v2'));
  end if;
  if personal then
   -- Advisory lock serializes duplicate task creation from independent Agent grants.
   perform pg_advisory_xact_lock(hashtextextended(p_space||':agent-personal-create',0));
   if exists(select 1 from public.standalone_tasks t where t.app_id=p_space and t.completed_at is null and t.content=body_text and t.due_date is not distinct from day) then
    raise exception using errcode='PT409',message='同一日期已有相同待办';
   end if;
   insert into public.standalone_tasks(app_id,id,content,due_date) values(p_space,rid,body_text,day);
  else
   perform public.save_followup_bundle_v1(p_space,cid,jsonb_build_object('writes',jsonb_build_array(jsonb_build_object('record',r))));
  end if;
  return jsonb_build_object('action',p_action,'status','saved','contactId',cid,'recordId',rid,'date',day);
 elsif p_action='complete_task' then
  rid:=p_args->>'recordId'; if rid='' or length(rid)>128 or p_args->>'expectedRevision' !~ '^[0-9a-f]{64}$' then raise invalid_parameter_value;end if;
  if personal then
   select * into standalone from public.standalone_tasks where app_id=p_space and id=rid for update;
   if not found or encode(sha256(convert_to(jsonb_build_array(standalone.id,standalone.content,standalone.due_date,standalone.completed_at,standalone.updated_at)::text,'UTF8')),'hex') is distinct from p_args->>'expectedRevision' then
     raise exception using errcode='PT409',message='待办已变化，请重新核对';
   end if;
   if standalone.completed_at is null then update public.standalone_tasks set completed_at=clock_timestamp() where app_id=p_space and id=rid returning completed_at into standalone.completed_at;end if;stamp:=to_char(standalone.completed_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"');
  else
   select value into r from jsonb_array_elements(coalesce(c->'progressHistory','[]')) where value->>'id'=rid;
   if r is null or r->>'kind' is distinct from 'task' or encode(sha256(convert_to(r::text,'UTF8')),'hex') is distinct from p_args->>'expectedRevision'
     or coalesce(c->'progressDeletedIds','[]')?rid then raise exception using errcode='PT409',message='待办已变化，请重新核对';end if;
   if coalesce((r->>'completed')::boolean,false)=false then
    changed:=r||jsonb_build_object('completed',true,'completedAt',stamp);
    perform public.save_followup_bundle_v1(p_space,cid,jsonb_build_object('writes',jsonb_build_array(jsonb_build_object('record',changed,'expected',r))));
   else stamp:=r->>'completedAt';end if;
   -- No automatic follow-up communication; user may separately record a factual follow-up.
  end if;
  return jsonb_build_object('action',p_action,'status','completed','contactId',cid,'recordId',rid,'completedAt',stamp);
 elsif p_action='reschedule_appointment' then
  if p_args->>'startAt'!~'^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$'
   or p_args->>'expectedStartAt'!~'^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$' then raise invalid_parameter_value;end if;
  new_start:=(p_args->>'startAt')::timestamptz; if new_start<clock_timestamp() then raise invalid_parameter_value;end if;
  select * into appointment from buddy_capture.appointments where app_id=p_space and id=(p_args->>'appointmentId')::uuid for update;
  if not found or appointment.contact_id is distinct from cid or appointment.starts_at is distinct from (p_args->>'expectedStartAt')::timestamptz then
   raise exception using errcode='PT409',message='日程已变化，请重新查询';
  end if;
  update buddy_capture.appointments set starts_at=new_start where app_id=p_space and id=appointment.id;
  return jsonb_build_object('action',p_action,'status','saved','contactId',cid,'appointmentId',appointment.id,'startAt',new_start);
 elsif p_action='set_contact_tag' then
  tag:=btrim(p_args->>'tag');if length(tag) not between 1 and 64 or tag~'[[:cntrl:]]' then raise invalid_parameter_value;end if;
  present:=(p_args->>'present')::boolean;before_present:=coalesce(c->'tags','[]')?tag;
  if before_present is distinct from (p_args->>'expectedPresent')::boolean then raise exception using errcode='PT409',message='标签已变化，请重新查询';end if;
  if present and not before_present then
   select data into directory from public.app_data where app_id=p_space and data_type='tag_groups_v1';
   if not exists(select 1 from jsonb_array_elements(coalesce(directory->'tags','[]')) t where t->>'name'=tag)
    and not exists(select 1 from jsonb_array_elements(contacts) x where coalesce(x->'tags','[]')?tag) then
    raise exception using errcode='PT409',message='只能关联已有标签，请先在保宝创建标签';
   end if;
   changed:=jsonb_build_object('id',cid,'remarkName',c->>'remarkName','nickname',c->>'nickname','tags',coalesce(c->'tags','[]')||jsonb_build_array(tag));
  elsif not present and before_present then changed:=jsonb_build_object('id',cid,'remarkName',c->>'remarkName','nickname',c->>'nickname','tags',(coalesce(c->'tags','[]'))-tag);end if;
  if changed is not null then perform public.save_customer_profile_v1(p_space,changed,c);end if;
  return jsonb_build_object('action',p_action,'status','saved','contactId',cid,'present',present);
 elsif p_action='set_followup_status' then
  current_status:=case when c->>'followUpStatus'='following' then 'following' else 'idle' end;
  if p_args->>'status' not in ('following','idle') or p_args->>'expectedStatus' not in ('following','idle') then raise invalid_parameter_value;end if;
  if current_status is distinct from p_args->>'expectedStatus' then raise exception using errcode='PT409',message='客户状态已变化，请重新检查';end if;
  changed:=jsonb_build_object('id',cid,'remarkName',c->>'remarkName','nickname',c->>'nickname','followUpStatus',p_args->>'status');
  perform public.save_customer_profile_v1(p_space,changed,c);
  return jsonb_build_object('action',p_action,'status','saved','contactId',cid,'followUpStatus',p_args->>'status');
 end if;
 raise invalid_parameter_value;
end $$;
revoke all on function buddy_capture.apply_business_v2(text,text,jsonb) from public,anon,authenticated,service_role;
commit;
