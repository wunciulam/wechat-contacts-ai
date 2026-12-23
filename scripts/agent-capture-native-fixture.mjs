// Optional real, multi-connection PostgreSQL, bound only to loopback with ephemeral credentials.
import {mkdtemp} from 'node:fs/promises';import {join} from 'node:path';import {tmpdir} from 'node:os';import {createServer} from 'node:net';import {randomBytes} from 'node:crypto';
export async function makeFixtureDb(req){
 const {default:EmbeddedPostgres}=await import(req.resolve('embedded-postgres'));const {Pool}=req('pg');
 const probe=createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
 const dir=await mkdtemp(join(tmpdir(),'bb-fixture-pg-')),password=randomBytes(24).toString('hex');
 const instance=new EmbeddedPostgres({databaseDir:dir,port,user:'postgres',password,persistent:false,authMethod:'scram-sha-256',autoRehydrateSymlinks:true,postgresFlags:['-c','listen_addresses=127.0.0.1','-c','unix_socket_directories='],onLog:m=>{if(/FATAL|PANIC/i.test(String(m)))console.error(String(m).slice(0,350));},onError:e=>console.error(String(e).slice(0,350))});
 await instance.initialise();await instance.start();const pool=new Pool({host:'127.0.0.1',port,user:'postgres',database:'postgres',password,max:8});
 const query=pool.query.bind(pool);return {query,exec:query,transaction:async fn=>{const c=await pool.connect();try{await c.query('begin');const result=await fn({query:c.query.bind(c),exec:c.query.bind(c)});await c.query('commit');return result;}catch(e){await c.query('rollback');throw e;}finally{c.release();}},close:async()=>{await pool.end();await instance.stop();}};
}
