-- GoTrue may merge the original signup metadata again after auth.users INSERT.
-- Strip the bearer invitation from those later writes as well, preserving all
-- unrelated profile metadata. No existing user row is rewritten by this migration.
create function app_private.strip_registration_invitation_metadata()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  new.raw_user_meta_data := coalesce(new.raw_user_meta_data, '{}'::jsonb) - 'invite_token';
  return new;
end;
$$;
revoke all on function app_private.strip_registration_invitation_metadata() from public, anon, authenticated;
create trigger strip_registration_invitation_metadata
before update of raw_user_meta_data on auth.users
for each row execute function app_private.strip_registration_invitation_metadata();
