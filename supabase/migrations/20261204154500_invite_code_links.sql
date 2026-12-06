-- Invite registration returns to one-time codes.
-- A share link is only a convenience that pre-fills the code:
-- https://baobao-46d.pages.dev/#invite=MC-XXXXXXXXXXXX
-- Existing account and customer data is not rewritten.

create schema if not exists app_private;
revoke all on schema app_private from public, anon, authenticated;
grant usage on schema app_private to anon, authenticated;

create table if not exists public.invite_codes (
  code text primary key,
  note text,
  created_at timestamptz not null default now(),
  used_by uuid references auth.users(id),
  used_at timestamptz
);
alter table public.invite_codes enable row level security;
revoke all on public.invite_codes from public, anon, authenticated;

create or replace function app_private.normalize_invite_code(p_code text)
returns text language sql immutable set search_path = '' as $$
  select upper(btrim(coalesce(p_code, '')));
$$;
revoke all on function app_private.normalize_invite_code(text) from public, anon, authenticated;

create or replace function app_private.invite_code_status(p_code text)
returns text language plpgsql stable security definer set search_path = '' as $$
declare v_code text := app_private.normalize_invite_code(p_code); v_used uuid;
begin
  if v_code !~ '^MC-[A-Z0-9]{8,16}$' then return 'invalid'; end if;
  select used_by into v_used from public.invite_codes where code = v_code;
  if not found then return 'invalid'; end if;
  return case when v_used is null then 'available' else 'used' end;
end;
$$;
revoke all on function app_private.invite_code_status(text) from public;
grant execute on function app_private.invite_code_status(text) to anon, authenticated;
create or replace function public.invite_code_status(p_code text)
returns text language sql stable security invoker set search_path = '' as $$
  select app_private.invite_code_status(p_code);
$$;
revoke all on function public.invite_code_status(text) from public;
grant execute on function public.invite_code_status(text) to anon, authenticated;

create or replace function app_private.create_invite_code()
returns text language plpgsql security definer set search_path = '' as $$
declare v_code text; v_i integer;
begin
  if auth.uid() is null then
    raise exception '未登录' using errcode = 'PT401';
  end if;
  if not app_private.can_invite_friends() then
    raise exception '仅管理员可生成邀请码' using errcode = 'PT403';
  end if;
  for v_i in 1..8 loop
    v_code := 'MC-' || upper(substr(encode(extensions.gen_random_bytes(8), 'hex'), 1, 12));
    begin
      insert into public.invite_codes(code) values (v_code);
      return v_code;
    exception when unique_violation then
      null;
    end;
  end loop;
  raise exception '邀请码生成失败，请重试。' using errcode = 'PT500';
end;
$$;
revoke all on function app_private.create_invite_code() from public, anon;
grant execute on function app_private.create_invite_code() to authenticated;
create or replace function public.create_invite_code()
returns text language sql security invoker set search_path = '' as $$
  select app_private.create_invite_code();
$$;
revoke all on function public.create_invite_code() from public, anon;
grant execute on function public.create_invite_code() to authenticated;

create or replace function app_private.list_invite_codes()
returns table(code text, created_at timestamptz, used_at timestamptz, used_email text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception '未登录' using errcode = 'PT401';
  end if;
  if not app_private.can_invite_friends() then
    raise exception '仅管理员可查看邀请码' using errcode = 'PT403';
  end if;
  return query
    select ic.code, ic.created_at, ic.used_at, au.email
      from public.invite_codes ic
      left join auth.users au on au.id = ic.used_by
     order by ic.created_at desc;
end;
$$;
revoke all on function app_private.list_invite_codes() from public, anon;
grant execute on function app_private.list_invite_codes() to authenticated;
drop function if exists public.list_invite_codes();
create function public.list_invite_codes()
returns table(code text, created_at timestamptz, used_at timestamptz, used_email text)
language sql stable security invoker set search_path = '' as $$
  select * from app_private.list_invite_codes();
$$;
revoke all on function public.list_invite_codes() from public, anon;
grant execute on function public.list_invite_codes() to authenticated;

-- The code is required for every new Auth user. Validation happens before insert,
-- while the one-time claim happens after insert so a failed transaction rolls both back.
create or replace function app_private.require_invite_code()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_code text; v_used uuid;
begin
  v_code := app_private.normalize_invite_code(new.raw_user_meta_data ->> 'invite_code');
  if v_code !~ '^MC-[A-Z0-9]{8,16}$' then
    raise exception '请输入有效的邀请码。' using errcode = 'PT403';
  end if;
  select used_by into v_used from public.invite_codes where code = v_code for share;
  if not found then
    raise exception '邀请码无效，请检查后重试。' using errcode = 'PT409';
  end if;
  if v_used is not null then
    raise exception '邀请码已被使用，请填写新的邀请码。' using errcode = 'PT409';
  end if;
  new.raw_app_meta_data := coalesce(new.raw_app_meta_data, '{}'::jsonb)
    || jsonb_build_object(
      'invite_code', v_code,
      'invite_code_hash', encode(extensions.digest(v_code, 'sha256'), 'hex')
    );
  return new;
end;
$$;
revoke all on function app_private.require_invite_code() from public, anon, authenticated;

create or replace function app_private.consume_invite_code_and_provision_space()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_code text := new.raw_app_meta_data ->> 'invite_code'; v_claimed text;
begin
  update public.invite_codes
     set used_by = new.id, used_at = now()
   where code = v_code and used_by is null
   returning code into v_claimed;
  if v_claimed is null then
    raise exception '邀请码已被使用，请填写新的邀请码。' using errcode = 'PT409';
  end if;
  insert into public.user_spaces(user_id, app_id)
  values (new.id, 'app_' || replace(pg_catalog.gen_random_uuid()::text, '-', ''));
  update auth.users
     set raw_app_meta_data = raw_app_meta_data - 'invite_code',
         raw_user_meta_data = raw_user_meta_data - 'invite_code'
   where id = new.id;
  return new;
end;
$$;
revoke all on function app_private.consume_invite_code_and_provision_space() from public, anon, authenticated;

drop trigger if exists require_registration_link on auth.users;
drop trigger if exists provision_invited_user_space on auth.users;
drop trigger if exists require_invite_code on auth.users;
drop trigger if exists consume_invite_code_and_provision_space on auth.users;
create trigger require_invite_code before insert on auth.users
for each row execute function app_private.require_invite_code();
create trigger consume_invite_code_and_provision_space after insert on auth.users
for each row execute function app_private.consume_invite_code_and_provision_space();

-- A signed-in account created before provisioning can finish with a code.
create or replace function app_private.activate_invite_code(p_code text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); v_code text; v_app text; v_used uuid;
begin
  if v_user is null then raise exception '未登录' using errcode = 'PT401'; end if;
  perform 1 from auth.users where id = v_user for update;
  if not found then raise exception '未登录' using errcode = 'PT401'; end if;
  select app_id into v_app from public.user_spaces where user_id = v_user;
  if found then return v_app; end if;
  v_code := app_private.normalize_invite_code(p_code);
  if v_code !~ '^MC-[A-Z0-9]{8,16}$' then
    raise exception '邀请码无效，请检查后重试。' using errcode = 'PT409';
  end if;
  update public.invite_codes
     set used_by = v_user, used_at = now()
   where code = v_code and used_by is null
   returning code into v_app;
  if v_app is null then
    select used_by into v_used from public.invite_codes where code = v_code;
    if v_used is not null then
      raise exception '邀请码已被使用，请填写新的邀请码。' using errcode = 'PT409';
    end if;
    raise exception '邀请码无效，请检查后重试。' using errcode = 'PT409';
  end if;
  v_app := 'app_' || replace(pg_catalog.gen_random_uuid()::text, '-', '');
  insert into public.user_spaces(user_id, app_id) values (v_user, v_app);
  return v_app;
end;
$$;
revoke all on function app_private.activate_invite_code(text) from public, anon;
grant execute on function app_private.activate_invite_code(text) to authenticated;
create or replace function public.activate_invite_code(p_code text)
returns text language sql security invoker set search_path = '' as $$
  select app_private.activate_invite_code(p_code);
$$;
revoke all on function public.activate_invite_code(text) from public, anon;
grant execute on function public.activate_invite_code(text) to authenticated;

-- Retire the previous bearer-link invitation path. New registrations require a code.
revoke execute on function public.create_invite_link() from public, anon, authenticated;
revoke execute on function public.validate_invite_link(text) from public, anon, authenticated;
revoke execute on function public.activate_invite_link(text) from public, anon, authenticated;
revoke execute on function public.create_invite_codes(integer, text) from public, anon, authenticated;
