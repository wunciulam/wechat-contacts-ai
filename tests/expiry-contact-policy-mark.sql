begin;
insert into public.app_data(app_id,data_type,data) values
 ('test_expiry_contact','renewal_v1','{"policies":[{"id":"exp","expiryDate":"2026-12-30","payments":[]},{"id":"another","payments":[]}],"settings":{},"imports":[]}'),
 ('test_expiry_contact','contacts','[{"id":"c1","remarkInfo":"preserve","policies":[{"id":"exp","expiryDate":"2026-12-30","payments":[]}]}]');
set local role anon;
do $$
declare a jsonb; b jsonb; c jsonb; r jsonb;
begin
 a:=public.mark_policy_installment_v1('test_expiry_contact','exp','expiry_contact','2026-12-30',null,null,null);
 b:=public.mark_policy_installment_v1('test_expiry_contact','exp','expiry_contact','2026-12-30',null,null,null);
 if a is distinct from b or a->'payments' <> '[]' or a->>'renewed' <> 'false' or a->'reminderContacted'->>'at' is null then
   raise exception 'expiry contact should be idempotent and not create a payment or renew';
 end if;
 begin
  perform public.mark_policy_installment_v1('test_expiry_contact','exp','expiry_contact','2026-12-29',null,null,null);
  raise exception 'stale expiry date accepted';
 exception when sqlstate 'PT409' then null; end;
 select data into c from public.app_data where app_id='test_expiry_contact' and data_type='contacts';
 select data into r from public.app_data where app_id='test_expiry_contact' and data_type='renewal_v1';
 if c->0->>'remarkInfo'<>'preserve' or c->0->'policies'->0->'reminderContacted' is distinct from a->'reminderContacted' or r->'policies'->1->>'id' <> 'another' then
  raise exception 'contact projection or unrelated policy was changed incorrectly';
 end if;
end $$;
rollback;
