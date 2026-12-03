const path = require('path');
const crypto = require('crypto');
const express = require('express');
const session = require('express-session');
const PgStore = require('connect-pg-simple')(session);
const helmet = require('helmet');
const { pool, query } = require('./db');
const { metricsMiddleware, metricsHandler } = require('./metrics');
const chaos = require('./chaos');
const { inr, orderNo, discountPct, dateFmt } = require('./lib/format');
const wrap = require('./lib/wrap');

let catCache = { at: 0, rows: [] };
async function categories() {
  if (Date.now() - catCache.at < 30000 && catCache.rows.length) return catCache.rows;
  const { rows } = await query(
    `SELECT c.*, count(p.id)::int AS n FROM categories c LEFT JOIN products p ON p.category_id = c.id GROUP BY c.id ORDER BY c.sort`
  );
  catCache = { at: Date.now(), rows };
  return rows;
}

function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, '..', 'views'));
  app.disable('x-powered-by');

  app.use(
    helmet({
      hsts: false,
      crossOriginEmbedderPolicy: false,
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          styleSrc: ["'self'", 'https://fonts.googleapis.com'],
          fontSrc: ['https://fonts.gstatic.com'],
          imgSrc: ["'self'", 'data:'],
          scriptSrc: ["'self'"],
          formAction: ["'self'"],
          frameAncestors: ["'none'"],
          upgradeInsecureRequests: null
        }
      }
    })
  );
  app.use(express.static(path.join(__dirname, '..', 'public'), { maxAge: '1h' }));

  // Probes and metrics come before sessions so they never create session rows.
  app.get('/healthz', (_req, res) => res.json({ status: 'ok' }));
  app.get('/readyz', async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ status: 'ready' });
    } catch (_e) {
      res.status(503).json({ status: 'database_unavailable' });
    }
  });
  app.get('/metrics', wrap(metricsHandler));

  app.use(metricsMiddleware);
  app.use(express.urlencoded({ extended: false }));
  app.use(
    session({
      store: new PgStore({ pool, createTableIfMissing: true }),
      secret: process.env.SESSION_SECRET || 'dev-secret-change-me',
      resave: false,
      saveUninitialized: false,
      cookie: { httpOnly: true, sameSite: 'lax', secure: process.env.SESSION_SECURE === 'true', maxAge: 7 * 24 * 3600 * 1000 }
    })
  );

  app.use(
    wrap(async (req, res, next) => {
      if (!req.session.csrf) req.session.csrf = crypto.randomBytes(16).toString('hex');
      res.locals.csrf = req.session.csrf;
      res.locals.inr = inr;
      res.locals.orderNo = orderNo;
      res.locals.discountPct = discountPct;
      res.locals.dateFmt = dateFmt;
      res.locals.currentPath = req.path;
      res.locals.flash = req.session.flash || null;
      delete req.session.flash;
      res.locals.cartCount = Object.values(req.session.cart || {}).reduce((a, b) => a + b, 0);
      res.locals.chaosEnabled = chaos.enabled();
      res.locals.user = null;
      if (req.session.userId) {
        const { rows } = await query('SELECT id, email, name, phone, address, city, state, pincode FROM users WHERE id = $1', [req.session.userId]);
        if (rows[0]) res.locals.user = rows[0];
        else delete req.session.userId;
      }
      res.locals.categories = await categories();
      if (req.method === 'POST' && req.body._csrf !== req.session.csrf) {
        return res.status(403).render('error', {
          title: 'Page expired',
          status: 403,
          message: 'This form is out of date. Go back, refresh the page and try again.'
        });
      }
      next();
    })
  );

  app.use(wrap(chaos.middleware));

  app.use(require('./routes/shop'));
  app.use(require('./routes/cart'));
  app.use(require('./routes/auth'));
  app.use(require('./routes/account'));
  app.use(require('./routes/ops'));

  app.use((_req, res) => res.status(404).render('error', { title: 'Not found', status: 404, message: 'We could not find that page.' }));

  app.use((err, req, res, next) => {
    console.error(`[error] ${req.method} ${req.originalUrl}: ${err.message}`);
    if (res.headersSent) return next(err);
    const status = err.status || 500;
    res.status(status).render('error', {
      title: 'Something went wrong',
      status,
      message: status === 500 ? 'The store hit an unexpected error. Try again in a moment.' : err.message
    });
  });

  return app;
}

module.exports = { createApp };
