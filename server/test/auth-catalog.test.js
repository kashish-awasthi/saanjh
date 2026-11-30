import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app, setup, teardown, login, newCustomer } from './helpers.js';
import { DEMO } from '../src/seed.js';

before(setup);
after(teardown);

test('register sets an httpOnly cookie and /me works with it', async () => {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({ name: 'Asha', email: 'asha@example.test', phone: '9123456780', password: 'password123' });
  assert.equal(res.status, 201);
  const cookie = res.headers['set-cookie'][0];
  assert.match(cookie, /HttpOnly/i);
  assert.equal(res.body.user.passwordHash, undefined);
  const me = await agent.get('/api/auth/me');
  assert.equal(me.body.user.email, 'asha@example.test');
});

test('duplicate email is 409, bad input is 400 with field details', async () => {
  const dup = await request(app).post('/api/auth/register').send({ name: 'X Y', email: DEMO.customer.email, phone: '9123456781', password: 'password123' });
  assert.equal(dup.status, 409);
  const bad = await request(app).post('/api/auth/register').send({ name: 'X', email: 'nope', phone: '12', password: 'short' });
  assert.equal(bad.status, 400);
  assert.ok(bad.body.details.some((d) => d.field === 'phone'));
});

test('wrong password gives the same message as an unknown email', async () => {
  const a = await request(app).post('/api/auth/login').send({ email: DEMO.customer.email, password: 'wrong-password' });
  const b = await request(app).post('/api/auth/login').send({ email: 'nobody@example.test', password: 'wrong-password' });
  assert.equal(a.status, 401);
  assert.equal(a.body.error, b.body.error);
});

test('customers cannot reach admin routes; admins can', async () => {
  const anon = await request(app).get('/api/admin/dashboard');
  assert.equal(anon.status, 401);
  const customer = await login('customer');
  assert.equal((await customer.get('/api/admin/dashboard')).status, 403);
  const admin = await login('admin');
  const dash = await admin.get('/api/admin/dashboard');
  assert.equal(dash.status, 200);
  assert.equal(dash.body.integrations.payments, 'test');
});

test('blocking a customer invalidates their existing session', async () => {
  const agent = await newCustomer();
  const me = await agent.get('/api/auth/me');
  const admin = await login('admin');
  await admin.patch(`/api/admin/customers/${me.body.user.id}`).send({ blocked: true }).expect(200);
  assert.equal((await agent.get('/api/auth/me')).status, 401);
});

test('size + colour filter matches a single variant that has both', async () => {
  const res = await request(app).get('/api/products?sizes=XXL&colors=Ivory');
  assert.equal(res.status, 200);
  for (const p of res.body.items) assert.ok(p.variants.some((v) => v.size === 'XXL' && v.color === 'Ivory'));
});

test('search, category, price range and sort', async () => {
  const q = await request(app).get('/api/products?q=linen');
  assert.ok(q.body.total > 0);
  assert.ok(q.body.items.every((p) => /linen/i.test(`${p.name} ${p.fabric} ${p.tags.join(' ')}`)));

  const r = await request(app).get('/api/products?category=kurtas&minPrice=1500&maxPrice=2500&sort=price_asc');
  const prices = r.body.items.map((p) => p.price);
  assert.ok(prices.every((x) => x >= 1500 && x <= 2500));
  assert.deepEqual(prices, [...prices].sort((a, b) => a - b));
  assert.ok(r.body.items.every((p) => p.category.slug === 'kurtas'));
});

test('product page and pincode check', async () => {
  const list = await request(app).get('/api/products?limit=1');
  const slug = list.body.items[0].slug;
  const res = await request(app).get(`/api/products/${slug}`);
  assert.equal(res.status, 200);
  assert.ok(res.body.product.description.length > 20);
  assert.equal((await request(app).get('/api/products/does-not-exist')).status, 404);
  assert.equal((await request(app).get('/api/pincode/560066')).body.serviceable, true);
  assert.equal((await request(app).get('/api/pincode/12345')).body.serviceable, false);
});
