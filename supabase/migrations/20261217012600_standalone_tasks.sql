-- Personal workbench tasks need no contact. Keep ownership and lifecycle
-- separate from customer records and enforce the same private workspace scope.
create table public.standalone_tasks (
  app_id text not null references public.user_spaces (app_id) on delete cascade,
  id text not null check (char_length(id) between 1 and 128),
  content text not null check (char_length(btrim(content)) between 1 and 24000),
  due_date date,
  completed_at timestamptz,
  updated_at timestamptz not null default clock_timestamp(),
  primary key (app_id, id)
);

alter table public.standalone_tasks enable row level security;
revoke all on table public.standalone_tasks from public, anon, authenticated;
grant select, delete on table public.standalone_tasks to authenticated;
grant insert (app_id, id, content, due_date, completed_at),
      update (content, due_date, completed_at) on table public.standalone_tasks to authenticated;

create policy standalone_tasks_own_space on public.standalone_tasks
  for all to authenticated
  using (app_id in (select s.app_id from public.user_spaces s where s.user_id = (select auth.uid())))
  with check (app_id in (select s.app_id from public.user_spaces s where s.user_id = (select auth.uid())));

create function public.stamp_standalone_task() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  new.updated_at := greatest(clock_timestamp(), old.updated_at + interval '1 microsecond');
  return new;
end;
$$;
revoke all on function public.stamp_standalone_task() from public, anon, authenticated;
create trigger stamp_standalone_task before update on public.standalone_tasks
  for each row execute function public.stamp_standalone_task();
