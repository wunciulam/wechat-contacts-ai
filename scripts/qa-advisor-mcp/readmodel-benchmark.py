import pathlib,subprocess,tempfile,os,json,re,statistics,uuid,shutil
# Run in a checkout or use paths via environment. No deployment or remote connections.
D=pathlib.Path(__file__).resolve().parents[2]
B=pathlib.Path(os.environ.get('BB_PG_BIN') or pathlib.Path(shutil.which('postgres') or '/usr/lib/postgresql/17/bin/postgres').parent)
share=pathlib.Path(os.environ.get('BB_PG_SHARE') or '/usr/share/postgresql/17')
read_override=os.environ.get('BB_READMODEL_SQL')
trials=max(2,min(20,int(os.environ.get('BB_BENCH_TRIALS','6'))))
jit_off=os.environ.get('BB_BENCH_JIT','')=='off'
names=['20261122024337','20261122030239','20261123021900','20261123053532','20261216133800','20261217012600','20261223060831','agent_reads']
with tempfile.TemporaryDirectory(prefix='bb-readbench-') as temp:
 t=pathlib.Path(temp); (t/'sock').mkdir(mode=0o700);import socket,secrets
 with socket.socket() as sock: sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
 print('Postgres:',subprocess.check_output([str(B/'postgres'),'--version'],text=True).strip(),flush=True)
 subprocess.run([str(B/'initdb'),'-D',str(t/'pgdata'),'-L',str(share),'-U','postgres','--auth=trust','--encoding=UTF8','--locale=C.UTF-8'],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
 p=subprocess.Popen([str(B/'postgres'),'-D',str(t/'pgdata'),'-h','127.0.0.1','-c','unix_socket_directories=','-p',str(port)],stdout=(t/'pg.log').open('w'),stderr=subprocess.STDOUT)
 try:
  import time
  for _ in range(50):
   try:
    with socket.create_connection(('127.0.0.1',port),.2): break
   except OSError: pass
   if p.poll()!=None: raise RuntimeError('postgres failed '+(t/'pg.log').read_text()[-300:] )
   time.sleep(.2)
  def q(s):
   z=subprocess.run([str(B/'psql'),'-XAtq','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-p',str(port),'-U','postgres','-d','postgres'],input=s,text=True,capture_output=True)
   if z.returncode: raise RuntimeError(z.stderr[:1000])
   return z.stdout
  q("""create role anon;create role authenticated;create schema auth;
create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
create table public.user_spaces(user_id uuid primary key references auth.users(id),app_id text not null unique);
create table public.app_data(id uuid primary key default gen_random_uuid(),app_id text not null,data_type text not null,data jsonb,updated_at timestamptz,unique(app_id,data_type));""")
  for n in names: q(pathlib.Path(read_override).read_text() if n=='agent_reads' and read_override else next((D/'supabase/migrations').glob('*_agent_reads.sql' if n=='agent_reads' else n+'*')).read_text())
  q("insert into auth.users values('10000000-0000-4000-8000-000000000001');insert into public.user_spaces values('10000000-0000-4000-8000-000000000001','bench');")
  q("""insert into public.app_data(app_id,data_type,data)
select 'bench','contacts',jsonb_agg(jsonb_build_object('id','client-'||i,'remarkName','客户'||i,'followUpStatus',case when i%2=0 then 'following' else 'idle' end,'tags',array['养老'],'progressHistory',
 (select jsonb_agg(jsonb_build_object('id','record-'||i||'-'||j,'kind',case when j%3=0 then 'task' else 'communication' end,'date',((now() at time zone 'Asia/Shanghai')::date+(j%5)-3)::text,'content',repeat('合成沟通记录',10),'completed',false)) from generate_series(1,case when i<=100 then 8 else 7 end)j),
 'policies',(select jsonb_agg(jsonb_build_object('id','policy-'||x,'productName','合成保单产品','company','测试公司','applicantId','client-'||i,'insuredId','client-'||i,'policyNumber','BB'||x,'effectiveDate','2025-01-01','status','有效')) from generate_series(i,500,200)x)))from generate_series(1,200)i;
insert into public.app_data(app_id,data_type,data)
select 'bench','renewal_v1',jsonb_build_object('policies',jsonb_agg(jsonb_build_object('id','policy-'||i,'productName','合成保单产品','company','测试公司','applicantId','client-'||((i-1)%200+1),'insuredId','client-'||((i-1)%200+1),'policyNumber','BB'||i,'effectiveDate','2025-01-01','status','有效','nextPayDate',((now() at time zone 'Asia/Shanghai')::date+(i%50)-10)::text,'payments',jsonb_build_array(jsonb_build_object('date','2025-01-01','status','已缴费')))))
from generate_series(1,500)i;
analyze public.app_data;
""")
  print('JIT enabled setting',q('show jit;').strip(),'available',q('select pg_jit_available()').strip(),flush=True)
  rows=q("select count(*) from public.app_data where app_id='bench';")
  print('Fixture: 200 contacts, 500 canonical/500 projected policies, 1500 records, all synthetic; isolated loopback only, no remote access.',flush=True)
  cases=[('overview',{}),('contacts',{'status':'due_tasks'}),('policies',{'status':'due'}),('contact',{'contactId':'client-11'}),('followups',{'contactId':'client-11','includeText':True})]
  for domain,args in cases:
   query="select buddy_capture.read_business_v2('bench','"+domain+"','"+json.dumps(args)+"'::jsonb);"
   ex='explain (analyze,format json) '+query
   timings=[]
   for n in range(trials):
    plan=json.loads(q(('set jit=off;' if jit_off else '')+ex))[0];ms=plan['Execution Time'];timings.append(ms)
   print(domain,str(args),f'{trials-1} warm trials (ms):', ','.join(f'{x:.2f}' for x in timings[1:]),'median',round(statistics.median(timings[1:]),2),'cold',round(timings[0],2),flush=True)
 finally:
  p.terminate()
  try: p.wait(timeout=10)
  except subprocess.TimeoutExpired: p.kill();p.wait()
