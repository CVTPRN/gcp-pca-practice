// The database part needs a disposable PostgreSQL: TEST_DATABASE_URL=postgresql://postgres:x@127.0.0.1:55432/postgres npm test
import {test} from 'node:test';import assert from 'node:assert/strict';import {once} from 'node:events';
import pg from 'pg';import {createStore,validState} from '../server/store.mjs';import {createApp} from '../server/http.mjs';
const attempt=(id,finished='2026-12-24T10:00:00.000Z')=>({id,mode:'free',day:'2026-12-24',started:'2026-12-24T09:00:00.000Z',finished,ids:['a','b'],answers:{a:[1]},index:0});
test('state validation',()=>{
 assert.ok(validState({attempts:[],active:null}));assert.ok(validState({attempts:[attempt('1')],active:attempt('2',null)}));
 for(const bad of [null,{},{attempts:[]},{attempts:[attempt('1',null)],active:null},{attempts:[],active:{id:1}}])assert.ok(!validState(bad));
});
const url=process.env.TEST_DATABASE_URL;
test('state survives a restart and a stale device cannot overwrite newer results',{skip:!url&&'TEST_DATABASE_URL is not set'},async()=>{
 const admin=new pg.Pool({connectionString:url}),name='pca_test_'+process.pid;await admin.query(`CREATE DATABASE ${name}`);const u=new URL(url);u.pathname='/'+name;const pool=new pg.Pool({connectionString:u.href}),store=createStore(pool);
 const app=createApp({root:'web',ping:store.ping,routes:{'GET /api/state':()=>store.get(),'POST /api/state':({body})=>store.put(body)}});
 try{
  await store.init();app.listen(0);await once(app,'listening');const base=`http://127.0.0.1:${app.address().port}/api/state`;
  const put=async body=>{const r=await fetch(base,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:r.status,body:await r.json()};};
  assert.deepEqual(await (await fetch(base)).json(),{rev:0,state:{attempts:[],active:null}});
  const mine={attempts:[attempt('1')],active:attempt('2',null)};assert.deepEqual(await put({rev:0,state:mine}),{status:200,body:{rev:1}});
  assert.deepEqual(await put({rev:0,state:{attempts:[],active:null}}),{status:409,body:{rev:1,state:mine}});
  assert.equal((await put({rev:1,state:{attempts:'x'}})).status,400);
  await store.init();assert.deepEqual(await store.get(),{rev:1,state:mine});
  assert.deepEqual((await Promise.all([put({rev:1,state:mine}),put({rev:1,state:mine})])).map(r=>r.status).sort(),[200,409]);
 }finally{app.closeAllConnections();app.close();await pool.end();await admin.query(`DROP DATABASE ${name}`);await admin.end();}
});
