const client = require('prom-client');
const { pool } = require('./db');

const register = new client.Registry();
client.collectDefaultMetrics({ register });

const httpRequests = new client.Counter({
  name: 'store_http_requests_total',
  help: 'HTTP requests handled',
  labelNames: ['method', 'route', 'status'],
  registers: [register]
});
const httpDuration = new client.Histogram({
  name: 'store_http_request_duration_seconds',
  help: 'HTTP request latency',
  labelNames: ['method', 'route', 'status'],
  buckets: [0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
  registers: [register]
});
const ordersTotal = new client.Counter({
  name: 'store_orders_total', help: 'Orders placed', labelNames: ['payment_method'], registers: [register]
});
const ordersCancelled = new client.Counter({
  name: 'store_orders_cancelled_total', help: 'Orders cancelled', registers: [register]
});
const revenueTotal = new client.Counter({
  name: 'store_revenue_rupees_total', help: 'Revenue from placed orders in rupees', registers: [register]
});
const checkoutFailures = new client.Counter({
  name: 'store_checkout_failures_total', help: 'Failed checkouts', labelNames: ['reason'], registers: [register]
});
const cartAdds = new client.Counter({
  name: 'store_cart_adds_total', help: 'Items added to cart', labelNames: ['category'], registers: [register]
});
const signups = new client.Counter({
  name: 'store_signups_total', help: 'New accounts', registers: [register]
});

new client.Gauge({
  name: 'store_db_pool_connections', help: 'Postgres pool connections by state', labelNames: ['state'], registers: [register],
  collect() {
    this.set({ state: 'total' }, pool.totalCount);
    this.set({ state: 'idle' }, pool.idleCount);
    this.set({ state: 'waiting' }, pool.waitingCount);
  }
});
new client.Gauge({
  name: 'store_products_low_stock', help: 'Products with 5 or fewer units left', registers: [register],
  async collect() {
    try {
      const { rows } = await pool.query('SELECT count(*)::int AS n FROM products WHERE stock <= 5');
      this.set(rows[0].n);
    } catch (_e) { /* keep last value */ }
  }
});

function routeLabel(req) {
  if (req.route && req.route.path) return (req.baseUrl || '') + req.route.path;
  return 'unmatched';
}

function metricsMiddleware(req, res, next) {
  const end = httpDuration.startTimer();
  res.on('finish', () => {
    const labels = { method: req.method, route: routeLabel(req), status: String(res.statusCode) };
    httpRequests.inc(labels);
    end(labels);
  });
  next();
}

async function metricsHandler(_req, res) {
  res.set('Content-Type', register.contentType);
  res.end(await register.metrics());
}

module.exports = {
  metricsMiddleware, metricsHandler,
  ordersTotal, ordersCancelled, revenueTotal, checkoutFailures, cartAdds, signups
};
