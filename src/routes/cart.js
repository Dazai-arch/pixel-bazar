const express = require('express');
const { pool, query } = require('../db');
const wrap = require('../lib/wrap');
const { cartMap, loadCart } = require('../lib/cart');
const m = require('../metrics');

const router = express.Router();
const requireLogin = (req, res, next) => {
  if (res.locals.user) return next();
  req.session.flash = { type: 'info', text: 'Sign in to check out. Your cart will be waiting.' };
  res.redirect('/login?next=/checkout');
};

router.get('/cart', wrap(async (req, res) => {
  res.render('cart', { title: 'Your cart', cart: await loadCart(req) });
}));

router.post('/cart/add', wrap(async (req, res) => {
  const id = Number(req.body.productId);
  const qty = Math.min(10, Math.max(1, Number(req.body.qty) || 1));
  const { rows } = await query('SELECT p.id, p.name, p.stock, c.slug AS cat FROM products p JOIN categories c ON c.id = p.category_id WHERE p.id = $1', [id]);
  const p = rows[0];
  if (!p) return res.redirect('/shop');
  const cart = cartMap(req);
  const next = Math.min((cart[id] || 0) + qty, p.stock, 10);
  if (next <= (cart[id] || 0)) {
    req.session.flash = { type: 'error', text: p.stock === 0 ? `${p.name} is sold out.` : `Only ${p.stock} of ${p.name} in stock.` };
  } else {
    cart[id] = next;
    m.cartAdds.inc({ category: p.cat });
    req.session.flash = { type: 'ok', text: `${p.name} added to your cart.` };
  }
  res.redirect(req.body.back && req.body.back.startsWith('/') && !req.body.back.startsWith('//') ? req.body.back : '/cart');
}));

router.post('/cart/update', wrap(async (req, res) => {
  const cart = cartMap(req);
  const id = Number(req.body.productId);
  const qty = Number(req.body.qty);
  if (cart[id]) { if (qty <= 0) delete cart[id]; else cart[id] = Math.min(qty, 10); }
  res.redirect('/cart');
}));

router.post('/cart/remove', (req, res) => {
  delete cartMap(req)[Number(req.body.productId)];
  res.redirect('/cart');
});

router.get('/checkout', requireLogin, wrap(async (req, res) => {
  const cart = await loadCart(req);
  if (!cart.lines.length) return res.redirect('/cart');
  res.render('checkout', { title: 'Checkout', cart, form: res.locals.user, errors: {} });
}));

const PAYMENTS = ['upi', 'card', 'cod'];

router.post('/checkout', requireLogin, wrap(async (req, res) => {
  const cart = await loadCart(req);
  if (!cart.lines.length) return res.redirect('/cart');

  const f = {
    name: String(req.body.name || '').trim(), phone: String(req.body.phone || '').trim(),
    address: String(req.body.address || '').trim(), city: String(req.body.city || '').trim(),
    state: String(req.body.state || '').trim(), pincode: String(req.body.pincode || '').trim(),
    payment: String(req.body.payment || '')
  };
  const errors = {};
  if (f.name.length < 2) errors.name = 'Enter the name for delivery.';
  if (!/^[6-9]\d{9}$/.test(f.phone)) errors.phone = 'Enter a 10-digit mobile number.';
  if (f.address.length < 8) errors.address = 'Enter the full street address.';
  if (!f.city) errors.city = 'Enter a city.';
  if (!f.state) errors.state = 'Enter a state.';
  if (!/^\d{6}$/.test(f.pincode)) errors.pincode = 'Enter a 6-digit pincode.';
  if (!PAYMENTS.includes(f.payment)) errors.payment = 'Choose a payment method.';
  if (Object.keys(errors).length) {
    m.checkoutFailures.inc({ reason: 'validation' });
    return res.status(422).render('checkout', { title: 'Checkout', cart, form: f, errors });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const l of cart.lines) {
      const r = await client.query('UPDATE products SET stock = stock - $1 WHERE id = $2 AND stock >= $1', [l.qty, l.id]);
      if (r.rowCount === 0) {
        await client.query('ROLLBACK');
        m.checkoutFailures.inc({ reason: 'out_of_stock' });
        req.session.flash = { type: 'error', text: `${l.name} just sold out. We updated your cart.` };
        return res.redirect('/cart');
      }
    }
    const o = await client.query(
      `INSERT INTO orders (user_id, subtotal_paise, shipping_paise, total_paise, payment_method, ship_name, ship_phone, ship_address, ship_city, ship_state, ship_pincode)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
      [res.locals.user.id, cart.subtotal, cart.shipping, cart.total, f.payment, f.name, f.phone, f.address, f.city, f.state, f.pincode]
    );
    for (const l of cart.lines) {
      await client.query(
        'INSERT INTO order_items (order_id, product_id, name, slug, unit_price_paise, qty) VALUES ($1,$2,$3,$4,$5,$6)',
        [o.rows[0].id, l.id, l.name, l.slug, l.price_paise, l.qty]
      );
    }
    // Remember the address for next time.
    await client.query('UPDATE users SET phone=$1, address=$2, city=$3, state=$4, pincode=$5 WHERE id=$6',
      [f.phone, f.address, f.city, f.state, f.pincode, res.locals.user.id]);
    await client.query('COMMIT');

    m.ordersTotal.inc({ payment_method: f.payment });
    m.revenueTotal.inc(cart.total / 100);
    req.session.cart = {};
    res.redirect(`/orders/${o.rows[0].id}?placed=1`);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    m.checkoutFailures.inc({ reason: 'error' });
    throw err;
  } finally {
    client.release();
  }
}));

module.exports = router;
