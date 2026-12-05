'use strict';
const { Pool } = require('pg');
let pool;
function getPool() {
  if (!process.env.DATABASE_URL) {
    const error = new Error('Database is not configured. Set DATABASE_URL.');
    error.statusCode = 503; error.code = 'DATABASE_NOT_CONFIGURED'; throw error;
  }
  if (!pool) {
    const production = process.env.NODE_ENV === 'production';
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: Number.parseInt(process.env.PG_POOL_MAX || '10', 10),
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
      statement_timeout: 15000,
      application_name: 'medorbits-api',
      ssl: process.env.PGSSL === 'disable' ? false : (production ? { rejectUnauthorized: process.env.PGSSL_REJECT_UNAUTHORIZED !== 'false' } : undefined)
    });
    pool.on('error', (error) => {
      // Do not log connection strings, SQL parameters or records.
      console.error(JSON.stringify({ level:'error', event:'postgres_pool_error', code:error.code || 'UNKNOWN' }));
    });
  }
  return pool;
}
async function closePool() { if (pool) { const current=pool; pool=null; await current.end(); } }
async function healthCheck() { await getPool().query('SELECT 1'); return true; }
module.exports = { getPool, closePool, healthCheck };
