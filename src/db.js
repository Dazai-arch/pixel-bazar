const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgres://store:store@localhost:5432/store',
  max: Number(process.env.PG_POOL_MAX || 10)
});

const query = (text, params) => pool.query(text, params);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForDb(retries = 30) {
  for (let i = 1; i <= retries; i++) {
    try {
      await pool.query('SELECT 1');
      return;
    } catch (err) {
      console.log(`[db] waiting for database (${i}/${retries}): ${err.message}`);
      await sleep(2000);
    }
  }
  throw new Error('Database never became reachable');
}

// Runs fn while holding a Postgres advisory lock so that several replicas
// starting at once do not run migrations/seed at the same time.
async function withStartupLock(fn) {
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock(727001)');
    return await fn();
  } finally {
    await client.query('SELECT pg_advisory_unlock(727001)').catch(() => {});
    client.release();
  }
}

async function migrate() {
  const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await pool.query(sql);
}

module.exports = { pool, query, waitForDb, withStartupLock, migrate };
