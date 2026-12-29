-- Renewal decisions are installment/expiry scoped. This migration ONLY replaces
-- functions and adds a private helper; it performs no production data rewrite.
-- Runnable rollback: supabase/rollback/20261229064610_renewal_installment_scope.sql.
-- Restores public.mark_policy_installment_v1 from 20261218055200_policy_non_renewal.sql;
-- CREATE OR REPLACE the original buddy_capture.read_next_v2 and read_business_v2 definitions
-- from 20261223072936_agent_reads.sql, then DROP FUNCTION buddy_capture.read_expiry_confirmed_v3(jsonb,date).
-- Retain all customer/payment/confirmation history created after this migration.
begin;
-- Non-renewal is an advisor decision only. Preserve the policy status, expiry, and payments.
create or replace function public.mark_policy_installment_v1(
 p_app_id text,p_policy_id text,p_kind text,p_date text,p_expected jsonb,p_seed jsonb,p_target jsonb
) returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare
 r public.app_data%rowtype; c public.app_data%rowtype; policy jsonb; payment jsonb;
 result_payments jsonb; changed jsonb; stamp text:=to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
 idx integer; payment_idx integer; expiry_date text; old_anchor text; scoped_renewed boolean; renewal_history jsonb; previous_confirmation jsonb; contact_row record; policy_row record; projection_changed boolean:=false;
begin
 if p_kind is null or p_kind not in ('contact','expiry_contact','payment','renewal','non_renewal') then raise exception using errcode='22023',message='未知操作'; end if;
 if p_kind not in ('renewal','non_renewal') and (p_date is null or p_date !~ '^\d{4}-\d{2}-\d{2}$') then raise exception using errcode='22023',message='缴费日期不正确'; end if;
 if (p_kind='renewal' and jsonb_typeof(p_target) is distinct from 'boolean') or
    (p_kind='payment' and (p_target is null or p_target not in ('"已缴费"'::jsonb,'"未缴费"'::jsonb))) then
  raise exception using errcode='22023',message='目标状态不正确';
 end if;
 perform id from public.app_data where app_id=p_app_id and data_type in('contacts','renewal_v1') order by data_type for update;
 select * into r from public.app_data where app_id=p_app_id and data_type='renewal_v1';
 select * into c from public.app_data where app_id=p_app_id and data_type='contacts';
 if r.id is null or c.id is null then raise exception using errcode='PT409',message='请刷新后重新同步保单'; end if;
 select value,(ordinality-1)::integer into policy,idx from jsonb_array_elements(r.data->'policies') with ordinality where value->>'id'=p_policy_id;
 if policy is null then
  -- Contact-only manual policies are promoted on their first status mark.
  select p.value||jsonb_build_object('applicantId',ct.value->>'id','payments',coalesce(p.value->'payments','[]'::jsonb)) into policy
   from jsonb_array_elements(c.data) ct cross join lateral jsonb_array_elements(coalesce(ct.value->'policies','[]'::jsonb)) p
   where p.value->>'id'=p_policy_id limit 1;
  if policy is null then raise exception using errcode='PT409',message='保单已变化，请刷新后重试'; end if;
  idx:=jsonb_array_length(r.data->'policies');
 end if;
 result_payments:=coalesce(policy->'payments','[]'::jsonb);
 if p_kind='non_renewal' then
  if p_target is not null and p_target <> 'null'::jsonb and
    (jsonb_typeof(p_target) is distinct from 'string' or length(p_target #>> '{}') > 300) then
   raise exception using errcode='22023',message='不续期原因最多 300 字';
  end if;
  if (nullif(policy->'nonRenewal','null'::jsonb) is null and nullif(p_target,'null'::jsonb) is null)
     or (policy->'nonRenewal'->'note' = p_target) then
   return jsonb_build_object('payments',result_payments,'renewed',coalesce(policy->'renewed','false'::jsonb),
    'reminderContacted',policy->'reminderContacted','nonRenewal',policy->'nonRenewal');
  end if;
  if nullif(policy->'nonRenewal','null'::jsonb) is distinct from nullif(p_expected,'null'::jsonb) then
   raise exception using errcode='PT409',message='不续期记录已变化，请刷新后重试';
  end if;
  changed:=jsonb_build_object('nonRenewal',case when nullif(p_target,'null'::jsonb) is null then 'null'::jsonb
     else jsonb_build_object('note',p_target,'at',stamp) end);
 elsif p_kind='expiry_contact' then
  if policy->>'expiryDate' is distinct from p_date then
   raise exception using errcode='PT409',message='保障到期日已变化，请刷新后重试';
  end if;
  if policy->'reminderContacted'->>'date' = p_date then
   return jsonb_build_object('payments',result_payments,'renewed',coalesce(policy->'renewed','false'::jsonb),'reminderContacted',policy->'reminderContacted');
  end if;
  changed:=jsonb_build_object('reminderContacted',jsonb_build_object('date',p_date,'at',stamp));
 elsif p_kind='renewal' then
  expiry_date:=policy->>'expiryDate';
  old_anchor:=policy->>'renewedAtExpiryDate';
  -- The caller must confirm the specific coverage expiry, not a timeless flag.
  -- An older client can omit the date only when there is no contradictory scoped date.
  begin
   if expiry_date is null or expiry_date !~ '^\d{4}-\d{2}-\d{2}$' or expiry_date::date::text is distinct from expiry_date then
    raise exception using errcode='PT409',message='保障到期日尚未确认，请核对后重试';
   end if;
  exception when datetime_field_overflow or invalid_datetime_format then
   raise exception using errcode='PT409',message='保障到期日尚未确认，请核对后重试';
  end;
  if (p_date is not null and p_date is distinct from expiry_date)
     or (p_date is null and old_anchor is not null and old_anchor<>expiry_date) then
   raise exception using errcode='PT409',message='保障到期日已变化，请刷新后重试';
  end if;
  scoped_renewed:=coalesce(policy->'renewed'='true'::jsonb,false) and coalesce(old_anchor,expiry_date)=expiry_date;
  if to_jsonb(scoped_renewed) is distinct from p_expected and to_jsonb(scoped_renewed) is distinct from p_target then
   raise exception using errcode='PT409',message='续保状态已变化，请刷新后重试';
  end if;
  renewal_history:=case when jsonb_typeof(policy->'renewalHistory')='array' then policy->'renewalHistory' else '[]'::jsonb end;
  -- Retain the previous explicitly confirmed expiry as history, including legacy
  -- records where the original confirmation timestamp was not retained.
  if policy->'renewed'='true'::jsonb then
   begin
    if coalesce(old_anchor,expiry_date) ~ '^\d{4}-\d{2}-\d{2}$' and coalesce(old_anchor,expiry_date)::date::text=coalesce(old_anchor,expiry_date) then
     previous_confirmation:=jsonb_strip_nulls(jsonb_build_object('date',coalesce(old_anchor,expiry_date),'at',policy->>'renewalConfirmedAt'));
     if not exists(select 1 from jsonb_array_elements(renewal_history) h where h=previous_confirmation) then
      renewal_history:=renewal_history||jsonb_build_array(previous_confirmation);
     end if;
    end if;
   exception when datetime_field_overflow or invalid_datetime_format then null; -- Legacy malformed scope is not confirmation evidence.
   end;
  end if;
  if p_target='true'::jsonb and scoped_renewed and old_anchor=expiry_date then
   -- Identical scoped retry preserves the confirmation timestamp and history.
   changed:=jsonb_build_object('renewed',true,'renewedAtExpiryDate',expiry_date,
    'renewalConfirmedAt',policy->'renewalConfirmedAt','renewalHistory',renewal_history);
  elsif p_target='false'::jsonb and not scoped_renewed and old_anchor=expiry_date and policy->'renewed'='false'::jsonb then
   changed:=jsonb_build_object('renewed',false,'renewedAtExpiryDate',expiry_date,'renewalConfirmedAt',policy->'renewalConfirmedAt','renewalHistory',renewal_history);
  elsif p_target='true'::jsonb then
   renewal_history:=renewal_history||jsonb_build_array(jsonb_build_object('date',expiry_date,'at',stamp));
   changed:=jsonb_build_object('renewed',true,'renewedAtExpiryDate',expiry_date,'renewalConfirmedAt',stamp,'renewalHistory',renewal_history);
  else
   changed:=jsonb_build_object('renewed',false,'renewedAtExpiryDate',expiry_date,'renewalConfirmedAt',stamp,'renewalHistory',renewal_history);
  end if;
 else
  select value,(ordinality-1)::integer into payment,payment_idx from jsonb_array_elements(result_payments) with ordinality where value->>'date'=p_date;
  if payment is distinct from nullif(p_expected,'null'::jsonb) then
   -- A retry of the same completed request is safe and creates no duplicate history.
   if p_kind='payment' and payment->'status'=p_target and (payment->>'confirmedAt') is not null then
    return jsonb_build_object('payments',result_payments,'renewed',coalesce(policy->'renewed','false'::jsonb));
   end if;
   if p_kind='contact' and (payment->>'contactedAt') is not null and
      (payment-'contactedAt') is not distinct from (coalesce(nullif(p_expected,'null'::jsonb),p_seed)-'contactedAt') then
    return jsonb_build_object('payments',result_payments,'renewed',coalesce(policy->'renewed','false'::jsonb));
   end if;
   raise exception using errcode='PT409',message='这期缴费记录已变化，请刷新后重试';
  end if;
  if p_kind='payment' and payment->'status'=p_target and (payment->>'confirmedAt') is not null then
   return jsonb_build_object('payments',result_payments,'renewed',coalesce(policy->'renewed','false'::jsonb));
  end if;
  if payment is null then
   if p_seed is null or jsonb_typeof(p_seed) <> 'object' or p_seed->>'date' is distinct from p_date or p_seed->>'amount' is null then
    raise exception using errcode='22023',message='缺少该期缴费金额';
   end if;
   payment:=jsonb_build_object('date',p_date,'amount',p_seed->>'amount','status',coalesce(p_seed->>'status','未缴费')) ||
     case when p_seed ? 'estimated' then jsonb_build_object('estimated',p_seed->'estimated') else '{}'::jsonb end ||
     case when p_seed ? 'amountReference' then jsonb_build_object('amountReference',p_seed->'amountReference') else '{}'::jsonb end;
  end if;
  if p_kind='contact' then payment:=payment||jsonb_build_object('contactedAt',stamp);
  else
   payment:=payment||jsonb_build_object('status',p_target,'confirmedAt',stamp,'paidAt',case when p_target='"已缴费"'::jsonb then to_char(clock_timestamp() at time zone 'Asia/Shanghai','YYYY-MM-DD') else null end,
    'history',coalesce(payment->'history','[]'::jsonb)||jsonb_build_array(jsonb_build_object('at',stamp,'from',payment->>'status','to',p_target,'source','人工标记')));
  end if;
  if payment_idx is null then result_payments:=result_payments||jsonb_build_array(payment);
  else result_payments:=jsonb_set(result_payments,array[payment_idx::text],payment); end if;
  changed:=jsonb_build_object('payments',result_payments);
 end if;
 update public.app_data set data=jsonb_set(r.data,array['policies',idx::text],policy||changed),updated_at=stamp::timestamptz where id=r.id;
 -- Change only status fields in matching contact policies; preserve all customer edits.
 for contact_row in select value,ordinality-1 as n from jsonb_array_elements(c.data) with ordinality loop
  for policy_row in select value,ordinality-1 as n from jsonb_array_elements(coalesce(contact_row.value->'policies','[]'::jsonb)) with ordinality where value->>'id'=p_policy_id loop
   if policy_row.value is distinct from (policy_row.value||changed) then
    c.data:=jsonb_set(c.data,array[contact_row.n::text,'policies',policy_row.n::text],policy_row.value||changed);
    projection_changed:=true;
   end if;
  end loop;
 end loop;
 if projection_changed then
  update public.app_data set data=c.data,updated_at=stamp::timestamptz where id=c.id;
 end if;
 return jsonb_build_object('payments',result_payments,
  'renewed',coalesce(changed->'renewed',policy->'renewed','false'::jsonb),
  'reminderContacted',coalesce(changed->'reminderContacted',policy->'reminderContacted')) ||
  case when p_kind='non_renewal' then jsonb_build_object('nonRenewal',changed->'nonRenewal') when p_kind='renewal' then jsonb_build_object(
    'renewedAtExpiryDate',changed->'renewedAtExpiryDate','renewalConfirmedAt',changed->'renewalConfirmedAt','renewalHistory',changed->'renewalHistory') else '{}'::jsonb end;
end; $$;
revoke all on function public.mark_policy_installment_v1(text,text,text,text,jsonb,jsonb,jsonb) from public;
grant execute on function public.mark_policy_installment_v1(text,text,text,text,jsonb,jsonb,jsonb) to anon,authenticated;

create or replace function buddy_capture.read_next_v2(p jsonb,asof date) returns jsonb
language plpgsql stable set search_path='' as $$
declare effective date; term date; nextdate date; detaildate date; prev jsonb; exact_payment jsonb; pd date; src jsonb:=p->'mingya'; payments jsonb:=buddy_capture.read_array_v2(p->'payments'); seed jsonb; mm int; yy int; delta int; d date; estimated boolean; amount_reference boolean; rawstatus text:=coalesce(p->>'status','');
begin
 if rawstatus~'撤单|退保|拒保|终止|失效|明亚状态' or rawstatus in ('17','22') then return null;end if;
 effective:=buddy_capture.read_date_v2(left(coalesce(nullif(p->>'effectiveDate',''),p#>>'{fwd,effectiveDate}'),10));
 if p->'fwd' is not null and p->'fwd'<>'null'::jsonb then
  effective:=coalesce(buddy_capture.read_date_v2(left(coalesce(p#>>'{fwd,rawDetail,info,issue_date}',p#>>'{fwd,rawDetail,info,coverage_issue_date}',p#>>'{fwd,rawCoverage,coverage_issue_date}',p#>>'{fwd,rawCoverage,issue_date}'),10)),effective);
  -- The raw FWD first-installment seed may have used its former signing date;
  -- reconcile locally without altering retained payment history in storage.
  if effective is not null then
   select x into seed from jsonb_array_elements(payments) with ordinality as t(x,n) where x->>'source'='FWD 首期'
    order by (x->>'date'=effective::text) desc,n limit 1;
   if seed is not null then
    select coalesce(jsonb_agg(x),'[]'::jsonb) into payments from jsonb_array_elements(payments)x where x->>'source' is distinct from 'FWD 首期';
    if not exists(select 1 from jsonb_array_elements(payments)x where x->>'date'=effective::text) then
     payments:=payments||jsonb_build_array(seed||jsonb_build_object('date',effective));
    end if;
   end if;
  end if;
 end if;
 term:=buddy_capture.read_date_v2(left(coalesce(nullif(p->>'paymentEndDate',''),p#>>'{mingya,paymentEndDate}'),10));
 yy:=case when coalesce(p->>'paymentYears','')~'^\d{1,3}年$' then substring(p->>'paymentYears','^\d+')::int end;
 if effective is not null and yy is not null and (term is null or p->'fwd' is not null and p->'fwd'<>'null'::jsonb) then term:=(effective+make_interval(months=>yy*12))::date;end if;
 mm:=buddy_capture.read_mths_v2(coalesce(nullif(p->>'paymentFrequency',''),src->>'paymentFrequency'));
 -- Reconcile Mingya's explicit last-paid date before testing either candidate,
 -- even when the paid installment is not the latest record in the array.
 d:=buddy_capture.read_date_v2(src->>'lastPaidDate');
 if src->>'mappingVersion'='2' and d is not null and coalesce(src->>'lastPaidPremium','')~'[0-9]' then
  select x into exact_payment from jsonb_array_elements(payments)x where x->>'date'=d::text limit 1;
  delta:=case when effective is not null then (extract(year from d)-extract(year from effective))::int*12+(extract(month from d)-extract(month from effective))::int end;
  if (exact_payment is not null or (effective is not null and d>=effective and ((mm=0 and d=effective) or (mm>0 and delta%nullif(mm,0)=0 and d=(effective+make_interval(months=>delta))::date))))
   and not coalesce(buddy_capture.read_manual_after_v2(exact_payment,src->>'capturedAt'),false) then
   select coalesce(jsonb_agg(x),'[]'::jsonb) into payments from jsonb_array_elements(payments)x where x->>'date' is distinct from d::text;
   payments:=payments||jsonb_build_array(coalesce(exact_payment,'{}'::jsonb)||jsonb_build_object('date',d,'status','已缴费'));
  end if;
 end if;
 detaildate:=case when src->>'mappingVersion'='2' then buddy_capture.read_date_v2(left(src->>'nextPayDate',10)) end;
 if detaildate is not null and (term is null or detaildate<term)
 and not exists(select 1 from jsonb_array_elements(payments)x where x->>'date'=detaildate::text and x->>'status'='已缴费')
 and not exists(select 1 from jsonb_array_elements(payments)x where buddy_capture.read_manual_after_v2(x,src->>'capturedAt') and x->>'status'='未缴费' and x->>'date'<=detaildate::text) then
  select x into exact_payment from jsonb_array_elements(payments)x where x->>'date'=detaildate::text limit 1;
  estimated:=coalesce(exact_payment->>'estimated'='true',false);
  amount_reference:=coalesce(exact_payment->>'amountReference'='true',src->>'nextPremiumIsReference'='true',false);
  if not(coalesce(term<=asof,false) and amount_reference) then
   return jsonb_build_object('date',detaildate,'paymentStatus',case when estimated or amount_reference then '待确认' else coalesce(exact_payment->>'status','未缴费') end,'estimated',estimated,'amountReference',amount_reference);
  end if;
 end if;
 nextdate:=buddy_capture.read_date_v2(left(coalesce(nullif(p->>'nextPayDate',''),p#>>'{fwd,nextPayDate}'),10));
 if p->'fwd' is not null and p->'fwd'<>'null'::jsonb then nextdate:=coalesce(buddy_capture.read_date_v2(left(coalesce(p#>>'{fwd,rawCoverage,paid_to_date}',p#>>'{fwd,rawDetail,info,paid_to_date}'),10)),nextdate);end if;
 if nextdate is not null and nextdate is distinct from detaildate and (term is null or nextdate<term) and
    not exists(select 1 from jsonb_array_elements(payments)x where x->>'date'=nextdate::text and x->>'status'='已缴费') then
  select x into exact_payment from jsonb_array_elements(payments)x where x->>'date'=nextdate::text limit 1;
  estimated:=coalesce(exact_payment->>'estimated'='true',true);
  amount_reference:=coalesce(exact_payment->>'amountReference'='true',false);
  return jsonb_build_object('date',nextdate,'paymentStatus',case when estimated or amount_reference then '待确认' else coalesce(exact_payment->>'status','待确认') end,'estimated',estimated,'amountReference',amount_reference);
 end if;
 select x into prev from jsonb_array_elements(payments)x where buddy_capture.read_date_v2(x->>'date') is not null order by x->>'date' desc limit 1;
 pd:=buddy_capture.read_date_v2(prev->>'date');
 if prev->>'status' in ('未缴费','待确认') then
 if term is null or pd<term then return jsonb_build_object('date',pd,'paymentStatus',case when prev->>'estimated'='true' or prev->>'amountReference'='true' then '待确认' else prev->>'status' end,'estimated',coalesce(prev->>'estimated'='true',false),'amountReference',coalesce(prev->>'amountReference'='true',false));end if;return null;
 end if;
 if pd is not null and prev->>'status'<>'已缴费' then return null;end if;
 if term<=asof or (pd is null and effective<asof) or mm=0 or effective is null or term is null or coalesce(p->>'paymentYears','')~'趸' then return null;end if;
 if pd is null then nextdate:=effective; else
 delta:=greatest(0,(extract(year from pd)-extract(year from effective))::int*12+(extract(month from pd)-extract(month from effective))::int);
 delta:=(delta/mm)*mm;
 if (effective+make_interval(months=>delta))::date<>pd then return null;end if;
 nextdate:=(effective+make_interval(months=>delta+mm))::date;
 end if;
 if nextdate<term then return jsonb_build_object('date',nextdate,'paymentStatus','待确认','estimated',true);end if;
 return null;
end$$;

create function buddy_capture.read_expiry_confirmed_v3(p jsonb, expiry date) returns boolean
language sql immutable set search_path='' as $$
 select coalesce(p->'renewed'='true'::jsonb,false) and expiry is not null and
    case when p->>'renewedAtExpiryDate' is not null then coalesce(buddy_capture.read_date_v2(p->>'renewedAtExpiryDate')=expiry,false)
         else coalesce(buddy_capture.read_date_v2(p->>'expiryDate')=expiry,false) end
$$;
revoke all on function buddy_capture.read_expiry_confirmed_v3(jsonb,date) from public,anon,authenticated;
create or replace function buddy_capture.read_business_v2(p_space text,p_domain text,p_args jsonb default '{}') returns jsonb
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
 case when p->'nonRenewal' is not null and p->'nonRenewal'<>'null'::jsonb or coalesce(p->>'status','')~'撤单|退保|拒保|终止|失效|明亚状态' or p->>'status' in ('17','22') then null when buddy_capture.read_date_v2(pay->>'date')<=asof+30 then 'payment' when expiry<=asof+30 and not buddy_capture.read_expiry_confirmed_v3(p,expiry) then 'renewal' end reminder_type,
  case when p->'nonRenewal' is not null and p->'nonRenewal'<>'null'::jsonb or coalesce(p->>'status','')~'撤单|退保|拒保|终止|失效|明亚状态' or p->>'status' in ('17','22') then null when buddy_capture.read_date_v2(pay->>'date')<=asof+30 then buddy_capture.read_date_v2(pay->>'date') when expiry<=asof+30 and not buddy_capture.read_expiry_confirmed_v3(p,expiry) then expiry end due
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

revoke all on function buddy_capture.read_next_v2(jsonb,date),buddy_capture.read_business_v2(text,text,jsonb) from public,anon,authenticated;
commit;
