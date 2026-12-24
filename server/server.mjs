import pg from 'pg';
import {fileURLToPath} from 'node:url';
import {createApp,run} from './http.mjs';
import {createStore} from './store.mjs';
// Connection: PGHOST, PGUSER, PGDATABASE, PGPASSWORD.
const pool=new pg.Pool({max:5,connectionTimeoutMillis:5000}),store=createStore(pool);
const routes={'GET /api/state':()=>store.get(),'POST /api/state':({body})=>store.put(body)};
await run({pool,init:store.init,app:createApp({root:fileURLToPath(new URL('../dist/',import.meta.url)),routes,ping:store.ping,maxBody:16*1024*1024})});
