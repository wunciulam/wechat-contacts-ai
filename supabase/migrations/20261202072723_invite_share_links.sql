-- Share-link registration. No existing account or customer data is rewritten.
-- Private bearer links use 256 random bits; only SHA-256 digests are stored.
create schema if not exists app_private;
revoke all on schema app_private from public, anon, authenticated;
grant usage on schema app_private to anon, authenticated;

create table app_private.registration_links (
  token_hash text primary key check (token_hash ~ '^[a-f0-9]{64}$'),
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
alter table app_private.registration_links enable row level security;
revoke all on app_private.registration_links from public, anon, authenticated;

create function app_private.can_invite_friends()
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists (
    select 1 from public.user_spaces
    where user_id = auth.uid() and app_id = 'app_yp9dq7mofjm'
  );
$$;
revoke all on function app_private.can_invite_friends() from public, anon;
grant execute on function app_private.can_invite_friends() to authenticated;

create function public.can_invite_friends()
returns boolean language sql stable security invoker set search_path = '' as $$
  select app_private.can_invite_friends();
$$;
revoke all on function public.can_invite_friends() from public, anon;
grant execute on function public.can_invite_friends() to authenticated;

create function app_private.create_invite_link()
returns text language plpgsql security definer set search_path = '' as $$
declare v_token text;
begin
  if auth.uid() is null then
    raise exception '未登录' using errcode = 'PT401';
  end if;
  if not app_private.can_invite_friends() then
    raise exception '仅管理员可分享邀请链接' using errcode = 'PT403';
  end if;
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into app_private.registration_links(token_hash, created_by)
  values (encode(extensions.digest(v_token, 'sha256'), 'hex'), auth.uid());
  return v_token;
end;
$$;
revoke all on function app_private.create_invite_link() from public, anon;
grant execute on function app_private.create_invite_link() to authenticated;
create function public.create_invite_link()
returns text language sql security invoker set search_path = '' as $$
  select app_private.create_invite_link();
$$;
revoke all on function public.create_invite_link() from public, anon;
grant execute on function public.create_invite_link() to authenticated;

-- Intentionally anonymous: checks proof of link possession, returning only a boolean.
create function app_private.validate_invite_link(p_token text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(p_token ~ '^[a-f0-9]{64}$', false) and exists (
    select 1 from app_private.registration_links
    where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
      and revoked_at is null
  );
$$;
revoke all on function app_private.validate_invite_link(text) from public;
grant execute on function app_private.validate_invite_link(text) to anon, authenticated;
create function public.validate_invite_link(p_token text)
returns boolean language sql stable security invoker set search_path = '' as $$
  select app_private.validate_invite_link(p_token);
$$;
revoke all on function public.validate_invite_link(text) from public;
grant execute on function public.validate_invite_link(text) to anon, authenticated;

-- Authoritative gate: even a direct call to Supabase /auth/v1/signup needs a valid link.
-- User metadata supplies a credential, never a trusted privilege or app_id.
create function app_private.require_registration_link()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_token text := new.raw_user_meta_data ->> 'invite_token'; v_hash text;
begin
  if v_token is null or v_token !~ '^[a-f0-9]{64}$' then
    raise exception '请通过好友分享的邀请链接注册。' using errcode = 'PT403';
  end if;
  v_hash := encode(extensions.digest(v_token, 'sha256'), 'hex');
  perform 1 from app_private.registration_links
    where token_hash = v_hash and revoked_at is null for share;
  if not found then
    raise exception '邀请链接已失效，请向好友获取新链接。' using errcode = 'PT409';
  end if;
  new.raw_user_meta_data := coalesce(new.raw_user_meta_data, '{}'::jsonb) - 'invite_token';
  new.raw_app_meta_data := coalesce(new.raw_app_meta_data, '{}'::jsonb)
    || jsonb_build_object('registration_link_hash', v_hash);
  return new;
end;
$$;
revoke all on function app_private.require_registration_link() from public, anon, authenticated;
create trigger require_registration_link before insert on auth.users
for each row execute function app_private.require_registration_link();

-- Provision at signup rather than waiting for a browser to redeem a code.
-- Email confirmation works on a second device with no invitation in its storage.
create function app_private.provision_invited_user_space()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.user_spaces(user_id, app_id)
  values (new.id, 'app_' || replace(pg_catalog.gen_random_uuid()::text, '-', ''));
  return new;
end;
$$;
revoke all on function app_private.provision_invited_user_space() from public, anon, authenticated;
create trigger provision_invited_user_space after insert on auth.users
for each row execute function app_private.provision_invited_user_space();

-- Link activation only for accounts created by the previous release without a space.
create function app_private.activate_invite_link(p_token text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); v_app text;
begin
  if v_user is null then raise exception '未登录' using errcode = 'PT401'; end if;
  -- Serializes retries for the same account; never create two spaces for one user.
  perform 1 from auth.users where id = v_user for update;
  if not found then raise exception '未登录' using errcode = 'PT401'; end if;
  select app_id into v_app from public.user_spaces where user_id = v_user;
  if found then return v_app; end if;
  if not app_private.validate_invite_link(p_token) then
    raise exception '邀请链接已失效，请向好友获取新链接。' using errcode = 'PT409';
  end if;
  perform 1 from app_private.registration_links
    where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
      and revoked_at is null for share;
  if not found then raise exception '邀请链接已失效' using errcode = 'PT409'; end if;
  v_app := 'app_' || replace(pg_catalog.gen_random_uuid()::text, '-', '');
  insert into public.user_spaces(user_id, app_id) values (v_user, v_app);
  return v_app;
end;
$$;
revoke all on function app_private.activate_invite_link(text) from public, anon;
grant execute on function app_private.activate_invite_link(text) to authenticated;
create function public.activate_invite_link(p_token text)
returns text language sql security invoker set search_path = '' as $$
  select app_private.activate_invite_link(p_token);
$$;
revoke all on function public.activate_invite_link(text) from public, anon;
grant execute on function public.activate_invite_link(text) to authenticated;

create function app_private.read_user_space()
returns text language plpgsql security definer set search_path = '' as $$
declare v_app text;
begin
  if auth.uid() is null then raise exception '未登录' using errcode = 'PT401'; end if;
  select app_id into v_app from public.user_spaces where user_id = auth.uid();
  if not found then raise exception '需要邀请链接' using errcode = 'PT403'; end if;
  return v_app;
end;
$$;
revoke all on function app_private.read_user_space() from public, anon;
grant execute on function app_private.read_user_space() to authenticated;
-- Retain the old signature for existing bound accounts, but never redeem old codes.
create or replace function public.ensure_user_space(p_code text default null)
returns text language sql security invoker set search_path = '' as $$
  select app_private.read_user_space();
$$;
revoke all on function public.ensure_user_space(text) from public, anon;
grant execute on function public.ensure_user_space(text) to authenticated;
revoke execute on function public.create_invite_codes(integer,text) from public, anon, authenticated;
revoke execute on function public.list_invite_codes() from public, anon, authenticated;
