-- Entirely synthetic test; execute only in a newly initialized local DB.
create role anon;
create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('kcb.fixture.uid',true),'')::uuid$$;
grant usage on schema auth to authenticated,anon;
create table public.user_spaces(user_id uuid primary key, app_id text unique not null);
create table public.app_data(id uuid primary key default gen_random_uuid(), app_id text not null,data_type text not null,data jsonb,updated_at timestamptz, unique(app_id,data_type));
grant select on user_spaces to authenticated;
grant select,insert,update on app_data to authenticated;
alter table user_spaces enable row level security;
create policy own_space on user_spaces for select using(auth.uid()=user_id);
alter table app_data enable row level security;
create policy own_data on app_data for all using(app_id in(select app_id from user_spaces where user_id=auth.uid())) with check(app_id in(select app_id from user_spaces where user_id=auth.uid()));
insert into user_spaces values ('10000000-0000-0000-0000-000000000001','space-A'),('20000000-0000-0000-0000-000000000002','space-B');
insert into app_data values ('30000000-0000-0000-0000-000000000003','space-A','contacts','[]','2026-12-23T00:00:00Z'),('40000000-0000-0000-0000-000000000004','space-B','contacts','[]','2026-12-23T00:00:00Z');
\ir ../migrations/20261121_mingya_atomic_import.sql
\ir ../migrations/20261223_kachabao_scoped_import.sql
set role authenticated;
select set_config('kcb.fixture.uid','20000000-0000-0000-0000-000000000002',false);
do $$
begin
 begin
  perform commit_kachabao_import_v1('10000000-0000-0000-0000-000000000001','space-A','30000000-0000-0000-0000-000000000003','2026-12-23T00:00:00Z',null,'[{}]','{"policies":[]}');
  raise exception 'B improperly wrote to A';
 exception when insufficient_privilege then null;end;
 begin
  perform commit_kachabao_import_v1('20000000-0000-0000-0000-000000000002','space-A','30000000-0000-0000-0000-000000000003','2026-12-23T00:00:00Z',null,'[{}]','{"policies":[]}');
  raise exception 'B improperly claimed A space';
 exception when insufficient_privilege then null;end;
end$$;
select set_config('kcb.fixture.uid','',false);
do $$begin
 begin
  perform commit_kachabao_import_v1('10000000-0000-0000-0000-000000000001','space-A','30000000-0000-0000-0000-000000000003','2026-12-23T00:00:00Z',null,'[{}]','{"policies":[]}');
  raise exception 'signed-out user wrote';
 exception when insufficient_privilege then null;end;
end$$;
select set_config('kcb.fixture.uid','10000000-0000-0000-0000-000000000001',false);
select commit_kachabao_import_v1('10000000-0000-0000-0000-000000000001','space-A','30000000-0000-0000-0000-000000000003','2026-12-23T00:00:00Z',null,'[{"fixture":true}]','{"policies":[]}');
do $$ begin
 if not exists(select 1 from app_data where app_id='space-A' and data_type='contacts' and data='[{"fixture":true}]') then raise exception 'A valid write failed';end if;
 begin
  perform commit_kachabao_import_v1('10000000-0000-0000-0000-000000000001','space-A','30000000-0000-0000-0000-000000000003','2026-12-23T00:00:00Z',null,'[{}]','{"policies":[]}');
  raise exception 'stale revision wrote';
 exception when sqlstate 'PT409' then null;end;
end $$;
reset role;
do $$ begin
 if not exists(select 1 from app_data where app_id='space-B' and data='[]') then raise exception 'B data changed';end if;
 if has_function_privilege('anon','commit_kachabao_import_v1(uuid,text,uuid,timestamptz,timestamptz,jsonb,jsonb)','execute') then raise exception 'anon may execute';end if;
end $$;
