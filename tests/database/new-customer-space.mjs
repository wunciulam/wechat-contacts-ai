import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

const pgBin = process.env.PG_BIN || '/opt/homebrew/opt/postgresql@14/bin';
if (!existsSync(join(pgBin, 'initdb'))) throw Error('Set PG_BIN to PostgreSQL binaries to run this database integration test.');
const dir = mkdtempSync(join(tmpdir(), 'insurance-new-customer-'));
const data = join(dir, 'data');
let started = false;
const pg = (cmd, args) => execFileSync(join(pgBin, cmd), args, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
const sql = query => pg('psql', ['-X', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-h', dir, '-U', 'postgres', '-d', 'postgres', '-c', query]).trim();
const fail = (query, pattern) => assert.throws(() => sql(query), error => pattern.test(String(error.stderr)));
const user = '00000000-0000-0000-0000-000000000001';
const asUser = query => `set request.jwt.claim.sub='${user}'; set role authenticated; ${query}`;

try {
  pg('initdb', ['-D', data, '-U', 'postgres', '-A', 'trust', '--no-locale', '-E', 'UTF8']);
  pg('pg_ctl', ['-D', data, '-l', join(dir, 'postgres.log'), '-o', `-k ${dir} -c listen_addresses=''`, '-w', 'start']);
  started = true;
  sql(`
    create role anon;
    create role authenticated;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    create table public.user_spaces(user_id uuid primary key, app_id text unique not null);
    create table public.app_data(
      id uuid primary key default gen_random_uuid(),
      app_id text not null,
      data_type text not null,
      data jsonb not null,
      updated_at timestamptz not null default now(),
      unique(app_id, data_type)
    );
    alter table public.user_spaces enable row level security;
    alter table public.app_data enable row level security;
    create policy own_space on public.user_spaces for select to authenticated using(user_id = auth.uid());
    create policy space_data on public.app_data for all to authenticated
      using(app_id in (select app_id from public.user_spaces where user_id = auth.uid()))
      with check(app_id in (select app_id from public.user_spaces where user_id = auth.uid()));
    grant usage on schema auth to authenticated;
    grant select on public.user_spaces to authenticated;
    grant select, insert, update on public.app_data to authenticated;
    insert into public.user_spaces values('${user}', 'invitee-space');
  `);
  sql(readFileSync(new URL('../../supabase/migrations/20261203143614_initialize_empty_customer_space.sql', import.meta.url), 'utf8'));

  const first = { id: 'contact-1', nickname: '新客户', remarkName: '新客户', tags: ['潜在客户'], progressHistory: [] };
  const firstResult = sql(asUser(`select public.save_customer_profile_v1('invitee-space', '${JSON.stringify(first)}'::jsonb)->>'id';`));
  assert.equal(firstResult, first.id);
  const firstRows = sql(asUser("select jsonb_array_length(data)::text || ':' || (data->0->>'id') from public.app_data where app_id='invitee-space' and data_type='contacts';"));
  assert.equal(firstRows, '1:contact-1');

  const second = { ...first, id: 'contact-2', nickname: '第二位', remarkName: '第二位' };
  sql(asUser(`select public.save_customer_profile_v1('invitee-space', '${JSON.stringify(second)}'::jsonb);`));
  const bothRows = sql(asUser("select jsonb_array_length(data)::text || ':' || (data->0->>'id') || ':' || (data->1->>'id') from public.app_data where app_id='invitee-space' and data_type='contacts';"));
  assert.equal(bothRows, '2:contact-1:contact-2');

  fail(asUser(`select public.save_customer_profile_v1('other-space', '${JSON.stringify({ ...first, id: 'unauthorized' })}'::jsonb);`), /row-level security/);
  console.log('PASS database: first customer initializes an invitee space, appends later contacts, and remains RLS isolated');
} finally {
  if (started) pg('pg_ctl', ['-D', data, '-m', 'immediate', '-w', 'stop']);
  rmSync(dir, { recursive: true, force: true });
}
