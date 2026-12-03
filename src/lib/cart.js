const { query } = require('../db');

const FREE_SHIPPING_AT = 99900; // paise
const SHIPPING_FEE = 7900;

function cartMap(req) {
  if (!req.session.cart) req.session.cart = {};
  return req.session.cart;
}

function totals(lines) {
  const subtotal = lines.reduce((s, l) => s + l.price_paise * l.qty, 0);
  const shipping = subtotal === 0 || subtotal >= FREE_SHIPPING_AT ? 0 : SHIPPING_FEE;
  const total = subtotal + shipping;
  const gst = Math.round((subtotal * 18) / 118); // prices include 18% GST
  return { subtotal, shipping, total, gst, freeShippingAt: FREE_SHIPPING_AT };
}

async function loadCart(req) {
  const map = cartMap(req);
  const ids = Object.keys(map).map(Number).filter(Boolean);
  if (!ids.length) return { lines: [], ...totals([]) };
  const { rows } = await query(
    `SELECT p.id, p.slug, p.name, p.brand, p.price_paise, p.mrp_paise, p.stock, c.slug AS cat_slug
       FROM products p JOIN categories c ON c.id = p.category_id WHERE p.id = ANY($1)`,
    [ids]
  );
  const lines = rows
    .map((p) => ({ ...p, qty: Math.min(map[p.id], p.stock) }))
    .filter((l) => l.qty > 0);
  return { lines, ...totals(lines) };
}

module.exports = { cartMap, loadCart, totals };
