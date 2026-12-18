begin;
insert into public.app_data(app_id,data_type,data) values
 ('test_non_renewal','renewal_v1','{"policies":[{"id":"one","status":"正式保单","expiryDate":"2026-12-30","renewed":false,"payments":[{"date":"2026-12-10","status":"未缴费"}]},{"id":"two","payments":[]}],"imports":[],"settings":{}}'),
 ('test_non_renewal','contacts','[{"id":"c1","remarkInfo":"保留备注","policies":[{"id":"one","status":"正式保单","payments":[{"date":"2026-12-10","status":"未缴费"}]}]},{"id":"c2","policies":[{"id":"one","status":"正式保单","payments":[]}]}]'),
 ('foreign_non_renewal','renewal_v1','{"policies":[{"id":"one"}]}'),
 ('foreign_non_renewal','contacts','[]');
set local role anon;
do $$
declare a jsonb; b jsonb; c jsonb; r jsonb;
begin
 a:=public.mark_policy_installment_v1('test_non_renewal','one','non_renewal',null,null,null,'"客户已有其他保障"');
 b:=public.mark_policy_installment_v1('test_non_renewal','one','non_renewal',null,null,null,'"客户已有其他保障"');
 if a is distinct from b or a->'nonRenewal'->>'note' <> '客户已有其他保障' or a->'nonRenewal'->>'at' is null then raise exception 'bad decision acknowledgement'; end if;
 begin
  perform public.mark_policy_installment_v1('test_non_renewal','one','non_renewal',null,null,null,'"冲突"');
  raise exception 'stale edit accepted';
 exception when sqlstate 'PT409' then null; end;
 begin
  perform public.mark_policy_installment_v1('foreign_non_renewal','one','non_renewal',null,null,null,'""');
  raise exception 'cross-space write accepted';
 exception when sqlstate 'PT409' then null; end;
 select data into c from public.app_data where app_id='test_non_renewal' and data_type='contacts';
 select data into r from public.app_data where app_id='test_non_renewal' and data_type='renewal_v1';
 if c->0->>'remarkInfo' <> '保留备注' or c->0->'policies'->0->'nonRenewal' is distinct from a->'nonRenewal' or
    c->1->'policies'->0->'nonRenewal' is distinct from a->'nonRenewal' or
    r->'policies'->0->>'status' <> '正式保单' or r->'policies'->0->>'renewed' <> 'false' or
    r->'policies'->0->'payments'->0->>'status' <> '未缴费' or r->'policies'->1 ? 'nonRenewal' then raise exception 'decision changed unrelated data'; end if;
 a:=public.mark_policy_installment_v1('test_non_renewal','one','non_renewal',null,a->'nonRenewal',null,null);
 b:=public.mark_policy_installment_v1('test_non_renewal','one','non_renewal',null,null,null,null);
 if a is distinct from b or a->'nonRenewal' is distinct from 'null'::jsonb then raise exception 'undo failed'; end if;
end $$;
rollback;
