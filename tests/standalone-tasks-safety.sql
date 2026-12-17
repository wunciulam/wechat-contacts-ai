-- Disposable fixture only: apply after the standalone migration to a test DB
-- with space-a and space-b belonging to the two synthetic accounts below.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
insert into public.standalone_tasks(app_id,id,content,due_date)
values ('space-a','a-1','日后整理',null), ('space-a','a-2','续期前核对','2026-12-20');
do $$
declare seed timestamptz; n int;
begin
  if (select count(*) from public.standalone_tasks where app_id='space-a' and due_date is null) <> 1 then raise exception 'scheduled/unscheduled data did not persist'; end if;
  select updated_at into seed from public.standalone_tasks where id='a-1';
  update public.standalone_tasks set due_date='2026-12-21', completed_at=clock_timestamp() where id='a-1' and updated_at=seed;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'completion not persisted'; end if;
  update public.standalone_tasks set content='stale' where id='a-1' and updated_at=seed;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'stale edit succeeded'; end if;
  begin
    update public.standalone_tasks set app_id='space-b' where id='a-1';
    raise exception 'task ownership changed';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.standalone_tasks(app_id,id,content) values ('space-b','fake','fake');
    raise exception 'foreign task inserted';
  exception when insufficient_privilege then null; end;
  if (select count(*) from public.standalone_tasks where id='a-1' and completed_at is not null and due_date='2026-12-21') <> 1 then raise exception 'invalid persisted result'; end if;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', true);
do $$
declare n int;
begin
  if exists (select 1 from public.standalone_tasks where id='a-1') then raise exception 'foreign task visible'; end if;
  delete from public.standalone_tasks where id='a-1'; get diagnostics n = row_count;
  if n <> 0 then raise exception 'foreign task deleted'; end if;
end $$;
set local role anon;
do $$
begin
  begin
    perform 1 from public.standalone_tasks;
    raise exception 'anonymous read succeeded';
  exception when insufficient_privilege then null; end;
end $$;
rollback;
