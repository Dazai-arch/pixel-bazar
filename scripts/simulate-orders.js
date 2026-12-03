#!/usr/bin/env node
// Generates realistic traffic: browses, signs up, fills a cart and checks out, in a loop.
// Usage: node scripts/simulate-orders.js [baseUrl] [seconds]
const base = process.argv[2] || 'http://localhost:8080';
const seconds = Number(process.argv[3] || 120);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const slugs = ['starfall-tactics', 'nimbus-75', 'sakura-keycaps', 'glide-pro-mouse', 'pixel-heart-tee', 'respawn-mug', 'acrylic-stand-duo', 'pocket-farmers'];

async function shopper(n) {
  let cookie = '';
  const call = async (path, opts = {}) => {
    const res = await fetch(base + path, { redirect: 'manual', ...opts, headers: { cookie, 'content-type': 'application/x-www-form-urlencoded', ...(opts.headers || {}) } });
    const set = res.headers.getSetCookie?.() || [];
    if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
    return res;
  };
  const form = (o) => new URLSearchParams(o).toString();
  const csrf = (html) => (html.match(/name="_csrf" value="([a-f0-9]+)"/) || [])[1];

  let html = await (await call('/register')).text();
  await call('/register', { method: 'POST', body: form({ _csrf: csrf(html), name: `Sim Shopper ${n}`, email: `sim${n}-${Date.now()}@example.com`, password: 'password123' }) });
  for (let i = 0; i < 2; i++) {
    const slug = slugs[Math.floor(Math.random() * slugs.length)];
    html = await (await call(`/product/${slug}`)).text();
    const id = (html.match(/name="productId" value="(\d+)"/) || [])[1];
    if (id) await call('/cart/add', { method: 'POST', body: form({ _csrf: csrf(html), productId: id, qty: 1 }) });
  }
  html = await (await call('/checkout')).text();
  const res = await call('/checkout', { method: 'POST', body: form({ _csrf: csrf(html), name: 'Sim Shopper', phone: '9876543210', address: '1 Demo Street, Koramangala', city: 'Bengaluru', state: 'Karnataka', pincode: '560034', payment: ['upi', 'card', 'cod'][n % 3] }) });
  return res.status;
}

(async () => {
  const end = Date.now() + seconds * 1000;
  let n = 0, ok = 0, bad = 0;
  while (Date.now() < end) {
    n++;
    try { (await shopper(n)) === 302 ? ok++ : bad++; } catch { bad++; }
    await fetch(base + '/shop?cat=keyboards').catch(() => {});
    process.stdout.write(`\rshoppers: ${n}  orders ok: ${ok}  failed: ${bad}   `);
    await sleep(1500);
  }
  console.log('\ndone');
})();
