const express = require('express');
const { pool, query } = require('../db');
const wrap = require('../lib/wrap');
const m = require('../metrics');

const router = express.Router();
const requireLogin = (req, res, next) => {
  if (res.locals.user) return next();
  res.redirect('/login?next=' + encodeURIComponent(req.originalUrl));
};

router.get('/account', requireLogin, wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT o.*, (SELECT sum(qty)::int FROM order_items WHERE order_id = o.id) AS items
       FROM orders o WHERE user_id = $1 ORDER BY o.created_at DESC LIMIT 3`, [res.locals.user.id]);
  const stats = (await query('SELECT count(*)::int AS orders, coalesce(sum(total_paise) FILTER (WHERE status <> \'cancelled\'),0)::bigint AS spent FROM orders WHERE user_id = $1', [res.locals.user.id])).rows[0];
  res.render('account', { title: 'My account', recent: rows, stats, errors: {}, form: res.locals.user });
}));

router.post('/account', requireLogin, wrap(async (req, res) => {
  const f = {};
  for (const k of ['name', 'phone', 'address', 'city', 'state', 'pincode']) f[k] = String(req.body[k] || '').trim();
  const errors = {};
  if (f.name.length < 2) errors.name = 'Enter your name.';
  if (f.phone && !/^[6-9]\d{9}$/.test(f.phone)) errors.phone = 'Enter a 10-digit mobile number.';
  if (f.pincode && !/^\d{6}$/.test(f.pincode)) errors.pincode = 'Enter a 6-digit pincode.';
  if (Object.keys(errors).length) {
    const { rows } = await query('SELECT * FROM orders WHERE user_id = $1 ORDER BY created_at DESC LIMIT 3', [res.locals.user.id]);
    const stats = { orders: rows.length, spent: 0 };
    return res.status(422).render('account', { title: 'My account', recent: rows, stats, errors, form: f });
  }
  await query('UPDATE users SET name=$1, phone=$2, address=$3, city=$4, state=$5, pincode=$6 WHERE id=$7',
    [f.name, f.phone || null, f.address || null, f.city || null, f.state || null, f.pincode || null, res.locals.user.id]);
  req.session.flash = { type: 'ok', text: 'Profile saved.' };
  res.redirect('/account');
}));

router.get('/orders', requireLogin, wrap(async (req, res) => {
  const { rows } = await query(
    `SELECT o.*, (SELECT sum(qty)::int FROM order_items WHERE order_id = o.id) AS items
       FROM orders o WHERE user_id = $1 ORDER BY o.created_at DESC`, [res.locals.user.id]);
  res.render('orders', { title: 'My orders', orders: rows });
}));

async function loadOrder(id, userId) {
  const o = (await query('SELECT * FROM orders WHERE id = $1 AND user_id = $2', [id, userId])).rows[0];
  if (!o) return null;
  const items = (await query(
    `SELECT oi.*, c.slug AS cat_slug FROM order_items oi
       JOIN products p ON p.id = oi.product_id JOIN categories c ON c.id = p.category_id
      WHERE oi.order_id = $1 ORDER BY oi.id`, [id])).rows;
  return { ...o, items, gst: Math.round((o.subtotal_paise * 18) / 118) };
}

router.get('/orders/:id(\\d+)', requireLogin, wrap(async (req, res, next) => {
  const order = await loadOrder(req.params.id, res.locals.user.id);
  if (!order) return next();
  res.render('order', { title: `Order ${res.locals.orderNo(order.id)}`, order, placed: req.query.placed === '1' });
}));

router.post('/orders/:id(\\d+)/cancel', requireLogin, wrap(async (req, res, next) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const o = (await client.query("UPDATE orders SET status = 'cancelled' WHERE id = $1 AND user_id = $2 AND status = 'placed' RETURNING id", [req.params.id, res.locals.user.id])).rows[0];
    if (!o) { await client.query('ROLLBACK'); return next(); }
    await client.query('UPDATE products p SET stock = p.stock + oi.qty FROM order_items oi WHERE oi.order_id = $1 AND oi.product_id = p.id', [o.id]);
    await client.query('COMMIT');
    m.ordersCancelled.inc();
    req.session.flash = { type: 'ok', text: 'Order cancelled. Items are back in stock.' };
    res.redirect(`/orders/${o.id}`);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}));

module.exports = router;
