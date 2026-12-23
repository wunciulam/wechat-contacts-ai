-- This wrapper is specifically for Kachabao. Old provider RPC remains unchanged.
-- Does not bypass RLS; compare the expected account atomically on the server.
create or replace function public.commit_kachabao_import_v1(
  p_expected_user_id uuid,
  p_app_id text, p_contact_id uuid, p_contact_revision timestamptz,
  p_renewal_revision timestamptz, p_contacts jsonb, p_renewal jsonb
) returns timestamptz
language plpgsql security invoker set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or auth.uid() is distinct from p_expected_user_id
     or not exists (select 1 from public.user_spaces where user_id=auth.uid() and app_id=p_app_id) then
    raise exception using errcode='42501',message='当前保宝登录账号或数据空间已变化';
  end if;
  return public.commit_mingya_import_v2(p_app_id,p_contact_id,p_contact_revision,p_renewal_revision,p_contacts,p_renewal);
end;
$$;
revoke all on function public.commit_kachabao_import_v1(uuid,text,uuid,timestamptz,timestamptz,jsonb,jsonb) from public, anon;
grant execute on function public.commit_kachabao_import_v1(uuid,text,uuid,timestamptz,timestamptz,jsonb,jsonb) to authenticated;
