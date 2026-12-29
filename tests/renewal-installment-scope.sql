-- Run only against an isolated test database with migration applied.
-- All synthetic rows and decisions roll back.
begin;
insert into public.app_data(app_id,data_type,data) values
 ('test_scope','renewal_v1','{"policies":[{"id":"annual","status":"有效","effectiveDate":"2025-12-08","nextPayDate":"2026-12-08","premium":"1200","paymentYears":"20年","paymentFrequency":"Annually","payments":[{"date":"2025-12-08","amount":"1200","status":"已缴费","source":"FWD 首期"}],"fwd":{"rawCoverage":{"paid_to_date":"2026-12-08","coverage_issue_date":"2025-12-08"}}},{"id":"expiry","status":"有效","expiryDate":"2026-12-30","payments":[]},{"id":"legacy","status":"有效","expiryDate":"2026-12-31","renewed":true,"payments":[]},{"id":"other","status":"有效","nextPayDate":"2026-12-08","payments":[]},{"id":"unknown-anchor","status":"有效","expiryDate":"2026-12-31","renewed":true,"renewedAtExpiryDate":"","payments":[]}],"settings":{},"imports":[]}'),
 ('test_scope','contacts','[{"id":"fictional","remarkInfo":"do not infer payment or modify","policies":[{"id":"annual","payments":[{"date":"2025-12-08","amount":"1200","status":"已缴费","source":"FWD 首期"}]},{"id":"expiry","expiryDate":"2026-12-30","payments":[]},{"id":"legacy","expiryDate":"2026-12-31","renewed":true,"payments":[]}]}]'),
 ('foreign_scope','renewal_v1','{"policies":[{"id":"expiry","expiryDate":"2026-12-30","payments":[]}]}'),
 ('foreign_scope','contacts','[]');
set local role anon;
do $$
declare a jsonb;b jsonb;c jsonb;p jsonb;
begin
 a:=public.mark_policy_installment_v1('test_scope','annual','payment','2026-12-08',null,'{"date":"2026-12-08","amount":"1200","status":"待确认","estimated":true}','"已缴费"');
 if a#>>'{payments,1,status}' is distinct from '已缴费' then raise exception 'payment not persisted'; end if;
 b:=public.mark_policy_installment_v1('test_scope','annual','payment','2026-12-08',null,'{"date":"2026-12-08","amount":"1200","status":"待确认","estimated":true}','"已缴费"');
 if b is distinct from a-'reminderContacted' or jsonb_array_length(b#>'{payments,1,history}')<>1 then raise exception 'payment retry duplicated history';end if;
 c:=public.mark_policy_installment_v1('test_scope','annual','payment','2026-12-08',b#>'{payments,1}',null,'"已缴费"');
 if c is distinct from b then raise exception 'same-target exact payment retry duplicated history';end if;
 a:=public.mark_policy_installment_v1('test_scope','expiry','renewal','2026-12-30','false',null,'true');
 b:=public.mark_policy_installment_v1('test_scope','expiry','renewal','2026-12-30','false',null,'true');
 if a is distinct from b or b->>'renewedAtExpiryDate' is distinct from '2026-12-30' or b->>'renewalConfirmedAt' is null or jsonb_array_length(b->'renewalHistory')<>1 then raise exception 'scoped renewal or retry failed';end if;
 begin perform public.mark_policy_installment_v1('test_scope','expiry','renewal','2027-12-30','true',null,'false');raise exception 'stale date accepted';exception when sqlstate 'PT409' then null;end;
 begin perform public.mark_policy_installment_v1('foreign_scope','expiry','renewal','2026-12-30','false',null,'true');raise exception 'foreign write succeeded';exception when sqlstate 'PT409' then null;end;
 select data into c from public.app_data where app_id='test_scope' and data_type='contacts';
 if c->0->>'remarkInfo'<>'do not infer payment or modify' or c#>>'{0,policies,1,renewedAtExpiryDate}' is distinct from '2026-12-30' then raise exception 'projection mismatch';end if;
 select data->'policies'->1 into p from public.app_data where app_id='test_scope' and data_type='renewal_v1';
 if p->>'renewedAtExpiryDate' is distinct from '2026-12-30' then raise exception 'missing persisted scope';end if;
 a:=public.mark_policy_installment_v1('test_scope','legacy','renewal','2026-12-31','true',null,'true');
 if a->>'renewedAtExpiryDate' is distinct from '2026-12-31' then raise exception 'legacy confirmation missed';end if;
 begin perform public.mark_policy_installment_v1('test_scope','unknown-anchor','renewal',null,'true',null,'false');raise exception 'unscoped legacy accepted unknown anchor';exception when sqlstate 'PT409' then null;end;
 a:=public.mark_policy_installment_v1('test_scope','unknown-anchor','renewal','2026-12-31','false',null,'true');
 if a->>'renewedAtExpiryDate' is distinct from '2026-12-31' or jsonb_array_length(a->'renewalHistory') is distinct from 1 or a#>>'{renewalHistory,0,date}' is distinct from '2026-12-31' then raise exception 'unknown legacy anchor fabricated confirmation history';end if;
end $$;
reset role;
-- Simulate subsequent insurer capture advancing only the expiry date.
update public.app_data set data=jsonb_set(data,'{policies,1,expiryDate}','"2027-12-30"') where app_id='test_scope' and data_type='renewal_v1';
set local role anon;
do $$
declare a jsonb;b jsonb;c jsonb;
begin
 begin perform public.mark_policy_installment_v1('test_scope','expiry','renewal',null,'true',null,'false');raise exception 'old unscoped client caused next-period undo';exception when sqlstate 'PT409' then null;end;
 a:=public.mark_policy_installment_v1('test_scope','expiry','renewal','2027-12-30','false',null,'true');
 if a->>'renewedAtExpiryDate' is distinct from '2027-12-30' or jsonb_array_length(a->'renewalHistory')<>2 then raise exception 'new period must preserve prior renewal history';end if;
 b:=public.mark_policy_installment_v1('test_scope','expiry','renewal','2027-12-30','true',null,'false');
 c:=public.mark_policy_installment_v1('test_scope','expiry','renewal','2027-12-30','true',null,'false');
 if b is distinct from c or c->>'renewed' is distinct from 'false' or c->>'renewalConfirmedAt' is null or jsonb_array_length(c->'renewalHistory')<>2 then raise exception 'undo idempotency/history failed';end if;
end $$;
reset role;
do $$
declare x jsonb;p jsonb;n jsonb;
begin
 select data#>'{policies,0}' into p from public.app_data where app_id='test_scope' and data_type='renewal_v1';
 x:=buddy_capture.read_next_v2(p,'2026-12-29');
 if x->>'date' is distinct from '2027-12-08' or x->>'estimated' is distinct from 'true' then raise exception 'stale source resurrected paid period: %',x;end if;
 x:=buddy_capture.read_next_v2(p||'{"paymentYears":"","paymentFrequency":""}'::jsonb,'2026-12-29');
 if x is not null then raise exception 'unknown terms fabricated date: %',x;end if;
 p:=p||'{"fwd":{"rawCoverage":{"paid_to_date":"2028-12-08","coverage_issue_date":"2025-12-08"}}}'::jsonb;
 x:=buddy_capture.read_next_v2(p,'2026-12-29');
 if x->>'date' is distinct from '2028-12-08' then raise exception 'later independent due suppressed';end if;
 x:=buddy_capture.read_next_v2('{"status":"有效","nextPayDate":"2026-12-08","payments":[{"date":"2026-12-08","status":"未缴费","confirmedAt":"2026-12-28T00:00:00Z","estimated":false},{"date":"2027-12-08","status":"已缴费"}]}'::jsonb,'2026-12-29');
 if x->>'date' is distinct from '2026-12-08' or x->>'paymentStatus' is distinct from '未缴费' then raise exception 'explicit unpaid suppressed';end if;
 x:=buddy_capture.read_next_v2('{"status":"有效","nextPayDate":"2026-12-08","payments":[{"date":"2026-12-08","status":"未缴费","contactedAt":"2026-12-28T00:00:00Z"}]}'::jsonb,'2026-12-29');
 if x->>'date' is distinct from '2026-12-08' then raise exception 'contacted illegally interpreted as paid';end if;
 x:=buddy_capture.read_next_v2('{"status":"有效","effectiveDate":"2025-12-08","paymentYears":"20年","paymentFrequency":"期交-年","mingya":{"mappingVersion":2,"nextPayDate":"2026-12-08","lastPaidDate":"2026-12-08","lastPaidPremium":"1200","capturedAt":"2026-12-29T00:00:00Z"},"payments":[]}'::jsonb,'2026-12-29');
 if x->>'date' is distinct from '2027-12-08' then raise exception 'Mingya last-paid did not close stale source: %',x;end if;
 if not coalesce(buddy_capture.read_expiry_confirmed_v3('{"renewed":true,"expiryDate":"2026-12-30"}','2026-12-30'),false) or buddy_capture.read_expiry_confirmed_v3('{"renewed":true,"renewedAtExpiryDate":"2026-12-30","expiryDate":"2027-12-30"}','2027-12-30') or buddy_capture.read_expiry_confirmed_v3('{"renewed":true,"renewedAtExpiryDate":"","expiryDate":"2027-12-30"}','2027-12-30') then raise exception 'expiry scope incorrectly hides independent expiry';end if;
end $$;
set local role anon;
do $$
begin
 begin perform buddy_capture.read_next_v2('{}'::jsonb,'2026-12-29');raise exception 'anonymous private read';exception when insufficient_privilege then null;end;
 begin perform buddy_capture.read_expiry_confirmed_v3('{}'::jsonb,'2026-12-29');raise exception 'anonymous private read';exception when insufficient_privilege then null;end;
end $$;
rollback;
