const express = require('express');
const bcrypt = require('bcryptjs');
const { query } = require('../db');
const wrap = require('../lib/wrap');
const m = require('../metrics');

const router = express.Router();
const safeNext = (n) => (typeof n === 'string' && n.startsWith('/') && !n.startsWith('//') ? n : '/account');
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

router.get('/register', (req, res) => {
  if (res.locals.user) return res.redirect('/account');
  res.render('register', { title: 'Create account', form: {}, errors: {} });
});

router.post('/register', wrap(async (req, res, next) => {
  const form = { name: String(req.body.name || '').trim(), email: String(req.body.email || '').trim().toLowerCase() };
  const password = String(req.body.password || '');
  const errors = {};
  if (form.name.length < 2) errors.name = 'Enter your name.';
  if (!EMAIL.test(form.email)) errors.email = 'Enter a valid email address.';
  if (password.length < 8) errors.password = 'Use at least 8 characters.';
  if (!errors.email) {
    const { rows } = await query('SELECT 1 FROM users WHERE email = $1', [form.email]);
    if (rows[0]) errors.email = 'An account with this email already exists. Sign in instead.';
  }
  if (Object.keys(errors).length) return res.status(422).render('register', { title: 'Create account', form, errors });

  const hash = await bcrypt.hash(password, 10);
  const { rows } = await query('INSERT INTO users (email, password_hash, name) VALUES ($1,$2,$3) RETURNING id', [form.email, hash, form.name]);
  m.signups.inc();
  req.session.regenerate((err) => {
    if (err) return next(err);
    req.session.userId = rows[0].id;
    req.session.flash = { type: 'ok', text: `Welcome to Pixel Bazaar, ${form.name.split(' ')[0]}.` };
    res.redirect(safeNext(req.body.next));
  });
}));

router.get('/login', (req, res) => {
  if (res.locals.user) return res.redirect('/account');
  res.render('login', { title: 'Sign in', next: safeNext(req.query.next), error: null, email: '' });
});

router.post('/login', wrap(async (req, res, next) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const { rows } = await query('SELECT id, password_hash, name FROM users WHERE email = $1', [email]);
  const ok = rows[0] && (await bcrypt.compare(String(req.body.password || ''), rows[0].password_hash));
  if (!ok) {
    return res.status(401).render('login', { title: 'Sign in', next: safeNext(req.body.next), error: 'Email or password is incorrect.', email });
  }
  const cart = req.session.cart;
  req.session.regenerate((err) => {
    if (err) return next(err);
    req.session.userId = rows[0].id;
    if (cart) req.session.cart = cart;
    req.session.flash = { type: 'ok', text: `Welcome back, ${rows[0].name.split(' ')[0]}.` };
    res.redirect(safeNext(req.body.next));
  });
}));

router.post('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/'));
});

module.exports = router;
