'use strict';
require('dotenv').config({ path: require('node:path').resolve(__dirname, '../.env') });
const fs=require('node:fs'); const path=require('node:path'); const crypto=require('node:crypto');
const {getPool,closePool}=require('../services/database');
const ROOT=path.resolve(__dirname,'../../database/postgresql/migrations');
async function main(){
 const db=getPool();
 await db.query(`CREATE TABLE IF NOT EXISTS schema_migrations (filename text PRIMARY KEY, checksum char(64) NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())`);
 const lock=await db.connect();
 try {
  await lock.query('SELECT pg_advisory_lock($1,$2)',[74123,31001]);
  const files=fs.readdirSync(ROOT).filter(f=>/^\d+_[a-z0-9_-]+\.sql$/i.test(f)).sort();
  for(const filename of files){
   const sql=fs.readFileSync(path.join(ROOT,filename),'utf8'); const checksum=crypto.createHash('sha256').update(sql).digest('hex');
   const prior=await lock.query('SELECT checksum FROM schema_migrations WHERE filename=$1',[filename]);
   if(prior.rowCount){if(prior.rows[0].checksum!==checksum)throw new Error(`Applied migration checksum changed: ${filename}`);console.log(`skip ${filename}`);continue;}
   await lock.query('BEGIN');
   try{await lock.query(sql);await lock.query('INSERT INTO schema_migrations(filename,checksum) VALUES($1,$2)',[filename,checksum]);await lock.query('COMMIT');console.log(`applied ${filename}`);}catch(e){await lock.query('ROLLBACK');throw e;}
  }
 } finally { try{await lock.query('SELECT pg_advisory_unlock($1,$2)',[74123,31001]);}catch{} lock.release(); await closePool(); }
}
main().catch(async e=>{console.error(`Migration failed: ${e.message}`);await closePool().catch(()=>{});process.exitCode=1;});
