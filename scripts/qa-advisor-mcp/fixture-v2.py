"""Actual isolated QA: V1 legacy key is created before V2 migrations; no network or prod data."""
import os,subprocess,pathlib,time,socket,secrets,tempfile,shutil
root=pathlib.Path.cwd()
pg=root/'pg/usr/lib/postgresql/17/bin'
repo=pathlib.Path(os.environ.get('QA_REPO_DIR',str(root/'repo'))).resolve()
ports=[]
def freeport():
 with socket.socket() as s:
  s.bind(('127.0.0.1',0));port=s.getsockname()[1]
  if port in ports:return freeport()
  ports.append(port);return port
dbp,authp,restp,workerp=[freeport() for _ in range(4)]
def q(sql):
 p=subprocess.run([str(pg/'psql'),'-XAtq','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-p',str(dbp),'-U','postgres','-d','postgres'],input=sql,text=True,capture_output=True)
 if p.returncode:raise RuntimeError(p.stderr)
 return p.stdout.strip()
procs=[]
def launch(args,env,out,cwd=root):
 proc=subprocess.Popen(args,env={**os.environ,**env},cwd=cwd,stdout=(root/out).open('w'),stderr=subprocess.STDOUT)
 procs.append(proc);return proc
def ready(proc,port):
 for _ in range(120):
  if proc.poll()!=None:raise RuntimeError('process exited: '+str(proc.returncode))
  try:
   with socket.create_connection(('127.0.0.1',port),.5):return
  except OSError:time.sleep(.3)
 raise RuntimeError('readiness timeout')
def shutdown(p):
 p.terminate()
 try:p.wait(timeout=8)
 except subprocess.TimeoutExpired:p.kill();p.wait(timeout=5)
with tempfile.TemporaryDirectory(prefix='pg17-scoped-',dir=root) as temp:
 tmp=pathlib.Path(temp);jwt=secrets.token_hex(32)
 subprocess.run([str(pg/'initdb'),'-D',str(tmp/'data'),'-U','postgres','--auth=trust','--no-locale','--encoding=UTF8','-L',str(root/'pg/usr/share/postgresql/17')],stdout=subprocess.DEVNULL,check=True)
 stageEnv={**os.environ,'QA_DB_PORT':str(dbp),'QA_AUTH_PORT':str(authp),'QA_REST_PORT':str(restp),'QA_WORKER_PORT':str(workerp),'QA_STATE_FILE':str(tmp/'session.json'),'QA_REPO_DIR':str(repo)}
 def start_rest():
  proc=launch([str(root/'bin/postgrest')],{'PGRST_DB_URI':f'postgres://authenticator@127.0.0.1:{dbp}/postgres','PGRST_DB_SCHEMAS':'public','PGRST_DB_ANON_ROLE':'anon','PGRST_JWT_SECRET':jwt,'PGRST_SERVER_HOST':'127.0.0.1','PGRST_SERVER_PORT':str(restp)},'postgrest-v2.log')
  ready(proc,restp)
  return proc
 def run_sql(f):
  q(f.read_text());print('APPLIED',f.name,flush=True)
 try:
  ready(launch([str(pg/'postgres'),'-D',str(tmp/'data'),'-h','127.0.0.1','-p',str(dbp),'-c','unix_socket_directories=','-c','timezone=Asia/Shanghai'],{},'postgres-v2.log'),dbp)
  q("""create role anon nologin;create role authenticated nologin;create role service_role nologin bypassrls;create role authenticator login noinherit;grant anon,authenticated to authenticator;create extension pgcrypto;create extension "uuid-ossp";create schema auth;""")
  authroot=f'http://127.0.0.1:{authp}';dburi=f'postgres://postgres@127.0.0.1:{dbp}/postgres?sslmode=disable&options=-csearch_path%3Dauth%2Cpublic'
  ready(launch([str(root/'bin/auth')],{'API_EXTERNAL_URL':authroot,'GOTRUE_API_HOST':'127.0.0.1','GOTRUE_API_PORT':str(authp),'PORT':str(authp),'GOTRUE_DB_DRIVER':'postgres','DATABASE_URL':dburi,'GOTRUE_DB_DATABASE_URL':dburi,'GOTRUE_DB_NAMESPACE':'auth','GOTRUE_SITE_URL':authroot,'GOTRUE_JWT_SECRET':jwt,'GOTRUE_JWT_EXP':'3600','GOTRUE_JWT_DEFAULT_GROUP_NAME':'authenticated','GOTRUE_JWT_AUD':'authenticated','GOTRUE_JWT_ADMIN_ROLES':'service_role','GOTRUE_EXTERNAL_EMAIL_ENABLED':'true','GOTRUE_MAILER_AUTOCONFIRM':'true','GOTRUE_DISABLE_SIGNUP':'false','GOTRUE_RATE_LIMIT_EMAIL_SENT':'50','GOTRUE_RATE_LIMIT_SIGN_UP_SIGN_INS':'100'},'auth-v2.log',root/'bin'),authp)
  q("""create or replace function auth.uid() returns uuid language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub'))::uuid$$;
 create table public.user_spaces(user_id uuid primary key references auth.users(id),app_id text not null unique);
 create table public.app_data(id uuid primary key default gen_random_uuid(),app_id text not null,data_type text not null,data jsonb,updated_at timestamptz,unique(app_id,data_type));
 alter table public.user_spaces enable row level security;alter table public.app_data enable row level security;
 grant select on public.user_spaces to authenticated;grant select,insert,update,delete on public.app_data to authenticated;
 create policy qa_owner_space on public.user_spaces for select to authenticated using (user_id=auth.uid());
 create policy qa_owner_data on public.app_data for all to authenticated using(app_id in(select app_id from public.user_spaces where user_id=auth.uid())) with check(app_id in(select app_id from public.user_spaces where user_id=auth.uid()));""")
  files=sorted((repo/'supabase/migrations').glob('*.sql'))
  baseline=[f for f in files if f.name[:14]<='20261223060831' and not ('invite' in f.name or 'registration_invitation' in f.name)]
  for f in baseline:run_sql(f)
  pre=start_rest()
  subprocess.run(['node','e2e-v2.mjs','prepare'],env=stageEnv,check=True)
  # The legacy row created through real V1 auth survives the proposed scope migration.
  shutdown(pre)
  new=[f for f in files if f.name[:14]>'20261223060831' and 'agent' in f.name]
  if len(new)<3:raise RuntimeError('V2 migration files not yet ready')
  for f in new:run_sql(f)
  start_rest()
  subprocess.run(['node','e2e-v2.mjs','test'],env=stageEnv,check=True)
 finally:
  for proc in procs[::-1]:
   if proc.poll() is None:shutdown(proc)
