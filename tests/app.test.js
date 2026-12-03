process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgres://store:store@localhost:5432/store_test';
process.env.SESSION_SECRET = 'test-secret';
process.env.CHAOS_ENABLED = 'true';

const request = require('supertest');
const { createApp } = require('../src/app');
const { pool, migrate } = require('../src/db');
const { seed } = require('../src/seed');

const csrfFrom = (res) => (res.text.match(/name="_csrf" value="([a-f0-9]+)"/) || [])[1];

let app;
beforeAll(async () => {
  await migrate();
  await seed();
  app = createApp();
});
afterAll(async () => {
  await pool.end();
});

describe('platform endpoints', () => {
  test('healthz and readyz respond', async () => {
    expect((await request(app).get('/healthz')).body.status).toBe('ok');
    expect((await request(app).get('/readyz')).status).toBe(200);
  });

  test('metrics expose store counters', async () => {
    await request(app).get('/');
    const res = await request(app).get('/metrics');
    expect(res.text).toContain('store_http_requests_total');
    expect(res.text).toContain('store_http_request_duration_seconds_bucket');
    expect(res.text).toContain('store_products_low_stock');
  });
});

describe('catalogue', () => {
  test('homepage lists categories and products', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.text).toContain('Gear for your desk');
    expect(res.text).toContain('Keyboards');
  });

  test('shop filters by category and search', async () => {
    const res = await request(app).get('/shop?cat=keyboards');
    expect(res.text).toContain('Nimbus 75');
    expect(res.text).not.toContain('Starfall Tactics');
    const search = await request(app).get('/shop?q=slime');
    expect(search.text).toContain('Mini Slime');
  });

  test('product page and generated art', async () => {
    expect((await request(app).get('/product/nimbus-75')).text).toContain('Specifications');
    const img = await request(app).get('/img/nimbus-75.svg');
    expect(img.headers['content-type']).toContain('image/svg+xml');
    expect((await request(app).get('/product/does-not-exist')).status).toBe(404);
  });
});

describe('accounts and orders', () => {
  test('rejects posts without a CSRF token', async () => {
    const res = await request(app).post('/login').type('form').send({ email: 'a@b.co', password: 'x' });
    expect(res.status).toBe(403);
  });

  test('register, shop, check out, view order summary, cancel', async () => {
    const agent = request.agent(app);
    const email = `buyer${Date.now()}@example.com`;

    let page = await agent.get('/register');
    let res = await agent.post('/register').type('form').send({ _csrf: csrfFrom(page), name: 'Test Buyer', email, password: 'password123' });
    expect(res.status).toBe(302);

    // Checkout needs items
    page = await agent.get('/product/pocket-farmers');
    const productId = page.text.match(/name="productId" value="(\d+)"/)[1];
    res = await agent.post('/cart/add').type('form').send({ _csrf: csrfFrom(page), productId, qty: 2 });
    expect(res.status).toBe(302);

    page = await agent.get('/cart');
    expect(page.text).toContain('Pocket Farmers');

    page = await agent.get('/checkout');
    expect(page.status).toBe(200);
    const bad = await agent.post('/checkout').type('form').send({ _csrf: csrfFrom(page), name: 'T', payment: 'upi' });
    expect(bad.status).toBe(422);

    res = await agent.post('/checkout').type('form').send({
      _csrf: csrfFrom(page), name: 'Test Buyer', phone: '9876543210', address: '12 MG Road, Indiranagar',
      city: 'Bengaluru', state: 'Karnataka', pincode: '560038', payment: 'upi'
    });
    expect(res.status).toBe(302);
    expect(res.headers.location).toMatch(/^\/orders\/\d+\?placed=1$/);

    const order = await agent.get(res.headers.location);
    expect(order.text).toContain('Order placed');
    expect(order.text).toContain('Pocket Farmers');
    expect(order.text).toContain('₹1,198'); // 2 x 599 = 1198, free shipping not reached? 1198 >= 999 so free
    expect(order.text).toContain('Free');

    const list = await agent.get('/orders');
    expect(list.text).toContain('PB-');

    const orderPage = await agent.get(res.headers.location.split('?')[0]);
    const cancel = await agent.post(`${res.headers.location.split('?')[0]}/cancel`).type('form').send({ _csrf: csrfFrom(orderPage) });
    expect(cancel.status).toBe(302);
    const after = await agent.get(res.headers.location.split('?')[0]);
    expect(after.text).toContain('cancelled');

    const metrics = await request(app).get('/metrics');
    expect(metrics.text).toContain('store_orders_total{payment_method="upi"}');
    expect(metrics.text).toContain('store_orders_cancelled_total');
  });

  test('orders belong to their owner', async () => {
    const res = await request(app).get('/orders/1');
    expect(res.status).toBe(302);
    expect(res.headers.location).toContain('/login');
  });
});

describe('chaos mode', () => {
  test('can inject and clear failures', async () => {
    const page = await request(app).get('/chaos');
    expect(page.status).toBe(200);
    const agent = request.agent(app);
    const form = await agent.get('/chaos');
    await agent.post('/chaos').type('form').send({ _csrf: csrfFrom(form), preset: 'off' });
    expect((await agent.get('/')).status).toBe(200);
  });
});
