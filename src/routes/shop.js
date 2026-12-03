const express = require('express');
const { query } = require('../db');
const wrap = require('../lib/wrap');
const { productArt } = require('../lib/art');

const router = express.Router();

const SELECT = `SELECT p.*, c.slug AS cat_slug, c.name AS cat_name
                  FROM products p JOIN categories c ON c.id = p.category_id`;

router.get('/', wrap(async (_req, res) => {
  const featured = (await query(`${SELECT} WHERE p.featured ORDER BY p.id LIMIT 8`)).rows;
  const deals = (await query(`${SELECT} ORDER BY (p.mrp_paise - p.price_paise)::float / p.mrp_paise DESC LIMIT 4`)).rows;
  const newest = (await query(`${SELECT} ORDER BY p.created_at DESC, p.id DESC LIMIT 4`)).rows;
  res.render('home', { title: 'Games, keyboards, figures and anime merch', featured, deals, newest });
}));

const SORTS = {
  new: 'p.created_at DESC, p.id DESC',
  'price-asc': 'p.price_paise ASC',
  'price-desc': 'p.price_paise DESC',
  discount: '(p.mrp_paise - p.price_paise)::float / p.mrp_paise DESC'
};

router.get('/shop', wrap(async (req, res) => {
  const cat = String(req.query.cat || '');
  const q = String(req.query.q || '').trim().slice(0, 60);
  const sort = SORTS[req.query.sort] ? req.query.sort : 'new';
  const where = [];
  const params = [];
  if (cat) { params.push(cat); where.push(`c.slug = $${params.length}`); }
  if (q) {
    params.push('%' + q.replace(/[%_\\]/g, '\\$&') + '%');
    where.push(`(p.name ILIKE $${params.length} OR p.brand ILIKE $${params.length} OR p.description ILIKE $${params.length})`);
  }
  const sql = `${SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY ${SORTS[sort]}`;
  const products = (await query(sql, params)).rows;
  const active = res.locals.categories.find((c) => c.slug === cat) || null;
  res.render('shop', { title: active ? active.name : q ? `Search: ${q}` : 'All products', products, active, q, sort, cat });
}));

router.get('/product/:slug', wrap(async (req, res, next) => {
  const { rows } = await query(`${SELECT} WHERE p.slug = $1`, [req.params.slug]);
  if (!rows[0]) return next();
  const related = (await query(`${SELECT} WHERE p.category_id = $1 AND p.id <> $2 ORDER BY p.featured DESC, p.id LIMIT 4`, [rows[0].category_id, rows[0].id])).rows;
  res.render('product', { title: rows[0].name, p: rows[0], related });
}));

router.get('/img/:slug.svg', wrap(async (req, res, next) => {
  const { rows } = await query(
    'SELECT c.slug AS cat FROM products p JOIN categories c ON c.id = p.category_id WHERE p.slug = $1',
    [req.params.slug]
  );
  if (!rows[0]) return next();
  res.set({ 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=86400' });
  res.send(productArt(req.params.slug, rows[0].cat));
}));

module.exports = router;
