-- GoTrue can merge signup metadata again after the initial auth.users INSERT.
-- Strip both the retired bearer token and the new one-time invite code from
-- later metadata writes, preserving unrelated profile fields.
create or replace function app_private.strip_registration_invitation_metadata()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  new.raw_user_meta_data := coalesce(new.raw_user_meta_data, '{}'::jsonb)
    - 'invite_token'
    - 'invite_code';
  return new;
end;
$$;
revoke all on function app_private.strip_registration_invitation_metadata() from public, anon, authenticated;

update auth.users
set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) - 'invite_code'
where raw_user_meta_data ? 'invite_code';
