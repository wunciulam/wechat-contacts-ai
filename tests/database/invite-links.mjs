import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

const pgBin = process.env.PG_BIN || '/opt/homebrew/opt/postgresql@14/bin';
if (!existsSync(join(pgBin, 'initdb'))) throw Error('Set PG_BIN to PostgreSQL binaries to run the database integration test.');
const dir = mkdtempSync(join(tmpdir(), 'insurance-invite-code-'));
const data = join(dir, 'data');
let started = false;
const pg = (cmd, args) => execFileSync(join(pgBin, cmd), args, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
const sql = query => pg('psql', ['-X', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-h', dir, '-U', 'postgres', '-d', 'postgres', '-c', query]).trim();
const fail = (query, pattern) => assert.throws(() => sql(query), error => pattern.test(String(error.stderr)));
const admin = '00000000-0000-0000-0000-000000000001';
const ordinary = '00000000-0000-0000-0000-000000000002';
const unbound = '00000000-0000-0000-0000-000000000003';
const asUser = (id, query) => `set request.jwt.claim.sub='${id}'; set role authenticated; ${query}`;

try {
  pg('initdb', ['-D', data, '-U', 'postgres', '-A', 'trust', '--no-locale', '-E', 'UTF8']);
  pg('pg_ctl', ['-D', data, '-l', join(dir, 'postgres.log'), '-o', `-k ${dir} -c listen_addresses=''`, '-w', 'start']);
  started = true;
  sql(`create role anon; create role authenticated; create role supabase_auth_admin;
    create schema extensions; create extension pgcrypto with schema extensions;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to anon, authenticated;
    create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}',raw_app_meta_data jsonb default '{}');
    create table public.user_spaces(user_id uuid primary key references auth.users(id),app_id text unique not null);
    alter table public.user_spaces enable row level security;
    create policy select_own_space on public.user_spaces for select to authenticated using(auth.uid()=user_id);
    grant select on public.user_spaces to authenticated;
    create table public.invite_codes(code text primary key,note text,created_at timestamptz not null default now(),used_by uuid references auth.users(id),used_at timestamptz);
    alter table public.invite_codes enable row level security;
    insert into auth.users(id,email) values('${admin}','admin@example.test'),('${ordinary}','ordinary@example.test'),('${unbound}','legacy@example.test');
    insert into public.user_spaces values('${admin}','app_yp9dq7mofjm'),('${ordinary}','ordinary-space');
    create function public.create_invite_codes(integer,text) returns text language sql as $$select 'legacy'$$;
    create function public.list_invite_codes() returns text language sql as $$select 'legacy'$$;`);
  sql(readFileSync(new URL('../../supabase/migrations/20261202072723_invite_share_links.sql', import.meta.url), 'utf8'));
  sql(readFileSync(new URL('../../supabase/migrations/20261202073255_strip_registration_invitation_metadata.sql', import.meta.url), 'utf8'));
  sql(readFileSync(new URL('../../supabase/migrations/20261204154500_invite_code_links.sql', import.meta.url), 'utf8'));
  sql(readFileSync(new URL('../../supabase/migrations/20261206070022_strip_invite_code_metadata.sql', import.meta.url), 'utf8'));

  assert.equal(sql("select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('invite_code_status','create_invite_code','list_invite_codes','activate_invite_code') and p.prosecdef;"), '0');
  assert.equal(sql("select relrowsecurity from pg_class where oid='public.invite_codes'::regclass;"), 't');
  fail('set role anon; select * from public.invite_codes;', /permission denied/);
  fail(asUser(admin, 'select * from public.invite_codes;'), /permission denied/);
  fail('set role anon; select public.create_invite_code();', /permission denied/);
  fail(asUser(ordinary, 'select public.create_invite_code();'), /仅管理员/);
  fail(asUser(ordinary, 'select * from public.list_invite_codes();'), /仅管理员/);
  fail(asUser(admin, 'select public.create_invite_link();'), /permission denied/);
  assert.equal(sql(asUser(admin, 'select public.can_invite_friends();')).split('\n').at(-1), 't');
  assert.equal(sql(asUser(ordinary, 'select public.can_invite_friends();')).split('\n').at(-1), 'f');
  assert.equal(sql('set role anon; select public.invite_code_status(null);').split('\n').at(-1), 'invalid');
  assert.equal(sql('set role anon; select public.invite_code_status(\'MC-NOTFOUND99\');').split('\n').at(-1), 'invalid');

  const code1 = sql(asUser(admin, 'select public.create_invite_code();')).split('\n').at(-1);
  const code2 = sql(asUser(admin, 'select public.create_invite_code();')).split('\n').at(-1);
  assert.match(code1, /^MC-[A-F0-9]{12}$/);
  assert.match(code2, /^MC-[A-F0-9]{12}$/);
  assert.notEqual(code1, code2);
  assert.equal(sql(`set role anon; select public.invite_code_status('${code1}');`).split('\n').at(-1), 'available');
  assert.equal(sql(asUser(admin, `select public.invite_code_status('${code1.toLowerCase()}');`)).split('\n').at(-1), 'available');

  fail("insert into auth.users(id,email) values(gen_random_uuid(),'no-code@example.test');", /请输入有效的邀请码/);
  fail("insert into auth.users(id,email,raw_app_meta_data) values(gen_random_uuid(),'spoof@example.test','{\"invite_code\":\"MC-SPOOF123456\"}');", /请输入有效的邀请码/);
  fail(`insert into auth.users(id,email,raw_user_meta_data) values(gen_random_uuid(),'invalid@example.test','{"invite_code":"MC-NOTFOUND99"}');`, /邀请码无效/);
  fail(`insert into auth.users(id,email,raw_user_meta_data) values(gen_random_uuid(),'link@example.test','{"invite_token":"${'f'.repeat(64)}"}');`, /请输入有效的邀请码/);

  const friendId = '00000000-0000-0000-0000-000000000004';
  sql(`grant usage on schema auth to supabase_auth_admin;
    grant insert on auth.users to supabase_auth_admin;
    set role supabase_auth_admin;
    insert into auth.users(id,email,raw_user_meta_data)
    values('${friendId}','friend@example.test','{"invite_code":"${code1}","nickname":"好友"}');`);
  assert.equal(sql(`select count(*) from public.user_spaces where user_id='${friendId}';`), '1');
  assert.equal(sql(`select raw_user_meta_data ? 'invite_code' from auth.users where id='${friendId}';`), 'f');
  assert.equal(sql(`select raw_app_meta_data ? 'invite_code' from auth.users where id='${friendId}';`), 'f');
  assert.equal(sql(`select raw_app_meta_data ? 'invite_code_hash' from auth.users where id='${friendId}';`), 't');
  assert.equal(sql(`select raw_user_meta_data ->> 'nickname' from auth.users where id='${friendId}';`), '好友');
  sql(`update auth.users
    set raw_user_meta_data = raw_user_meta_data || '{"invite_code":"${code1}"}'::jsonb
    where id='${friendId}';`);
  assert.equal(sql(`select raw_user_meta_data ? 'invite_code' from auth.users where id='${friendId}';`), 'f');
  assert.equal(sql(`set role anon; select public.invite_code_status('${code1}');`).split('\n').at(-1), 'used');
  fail(`insert into auth.users(id,email,raw_user_meta_data) values(gen_random_uuid(),'reuse@example.test','{"invite_code":"${code1}"}');`, /已被使用/);

  const history = sql(asUser(admin, `select code || '|' || coalesce(used_email, '') from public.list_invite_codes() order by created_at;`));
  assert(history.includes(code1 + '|friend@example.test'), '历史记录应显示已使用邀请码及账号');
  assert(history.includes(code2 + '|'), '历史记录应包含未使用邀请码');
  fail(asUser(ordinary, 'select * from public.list_invite_codes();'), /仅管理员/);

  fail(asUser(unbound, "select public.activate_invite_code('MC-NOTFOUND99');"), /邀请码无效/);
  fail(asUser(unbound, `select public.activate_invite_code('${code1}');`), /已被使用/);
  const space = sql(asUser(unbound, `select public.activate_invite_code('${code2}');`)).split('\n').at(-1);
  assert.notEqual(space, 'app_yp9dq7mofjm');
  assert.equal(sql(asUser(unbound, `select public.activate_invite_code('${code2}');`)).split('\n').at(-1), space);
  assert.equal(sql(`set role anon; select public.invite_code_status('${code2}');`).split('\n').at(-1), 'used');
  assert.equal(sql(asUser(unbound, 'select public.ensure_user_space(null);')).split('\n').at(-1), space);
  assert.equal(sql('select count(distinct app_id) from public.user_spaces;'), '4');
  assert.equal(sql('select count(*) from auth.users;'), '4');

  console.log('PASS database: one-time codes, linked status, history, direct signup gate, admin-only generation, used-code notice, isolated spaces and legacy activation');
} finally {
  if (started) pg('pg_ctl', ['-D', data, '-m', 'immediate', '-w', 'stop']);
  rmSync(dir, { recursive: true, force: true });
}
