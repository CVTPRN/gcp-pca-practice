// The practice state is one document. A revision number stops a stale tab or second device from overwriting newer results.
import {HttpError} from './http.mjs';
export function validState(s){
  const attempt=a=>a&&typeof a.id==='string'&&Array.isArray(a.ids)&&a.ids.length>0&&a.answers&&typeof a.answers==='object'&&!Array.isArray(a.answers);
  return Boolean(s)&&Array.isArray(s.attempts)&&s.attempts.length<=10000&&s.attempts.every(a=>attempt(a)&&a.finished)&&(s.active===null||attempt(s.active));
}
export function createStore(pool){
  const get=async()=>{const {rows:[row]}=await pool.query('SELECT rev,data FROM practice_state WHERE id=1');return {rev:row.rev,state:row.data};};
  return {
    ping:()=>pool.query('SELECT 1'),
    init:async()=>{
      await pool.query(`CREATE TABLE IF NOT EXISTS practice_state(id integer PRIMARY KEY CHECK(id=1), rev integer NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(), data jsonb NOT NULL)`);
      await pool.query(`INSERT INTO practice_state(id,rev,data) VALUES(1,0,'{"attempts":[],"active":null}') ON CONFLICT DO NOTHING`);
    },
    get,
    async put(input){
      if(!Number.isInteger(input?.rev)||!validState(input.state))throw Error('Invalid practice data.');
      const {rows}=await pool.query('UPDATE practice_state SET rev=rev+1,updated_at=now(),data=$2 WHERE id=1 AND rev=$1 RETURNING rev',[input.rev,JSON.stringify({attempts:input.state.attempts,active:input.state.active})]);
      if(!rows.length)throw new HttpError(409,'Changed on another device.',await get());
      return {rev:rows[0].rev};
    }
  };
}
