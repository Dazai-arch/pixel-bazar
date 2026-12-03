// "Chaos mode": lets you inject errors and latency from the /chaos page so you
// can watch Grafana spike and Alertmanager fire. State is stored in Postgres
// so every replica behaves the same.
const { pool } = require('./db');

const enabled = () => process.env.CHAOS_ENABLED === 'true';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OFF = { errorRate: 0, latencyMs: 0 };

let cache = { at: 0, value: OFF };

async function get() {
  if (Date.now() - cache.at < 2000) return cache.value;
  try {
    const { rows } = await pool.query("SELECT value FROM settings WHERE key = 'chaos'");
    cache = { at: Date.now(), value: rows[0] ? { ...OFF, ...rows[0].value } : OFF };
  } catch (_e) {
    cache = { at: Date.now(), value: OFF };
  }
  return cache.value;
}

async function set(errorRate, latencyMs) {
  const value = {
    errorRate: Math.min(100, Math.max(0, Number(errorRate) || 0)),
    latencyMs: Math.min(5000, Math.max(0, Number(latencyMs) || 0))
  };
  await pool.query(
    "INSERT INTO settings (key, value) VALUES ('chaos', $1) ON CONFLICT (key) DO UPDATE SET value = $1",
    [JSON.stringify(value)]
  );
  cache = { at: Date.now(), value };
  return value;
}

async function middleware(req, res, next) {
  if (!enabled() || req.path.startsWith('/chaos')) return next();
  const s = await get();
  if (s.latencyMs > 0) await sleep(s.latencyMs);
  if (s.errorRate > 0 && Math.random() * 100 < s.errorRate) {
    const err = new Error('Chaos mode injected a failure');
    err.status = 500;
    return next(err);
  }
  next();
}

module.exports = { enabled, get, set, middleware };
