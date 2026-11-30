import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { seed, DEMO } from '../src/seed.js';
import { config } from '../src/config.js';
import { Product } from '../src/models/Product.js';

if (!config.mongoUri.includes('test')) throw new Error('Refusing to run tests against a non-test database');

export const app = createApp();

export async function setup() {
  if (mongoose.connection.readyState !== 1) await mongoose.connect(config.mongoUri);
  return seed({ withOrders: false });
}

export async function teardown() {
  await mongoose.disconnect();
}

// A supertest agent keeps cookies between requests, like a browser.
export async function login(who = 'customer') {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send(DEMO[who]);
  if (res.status !== 200) throw new Error(`login failed: ${res.status}`);
  return agent;
}

let n = 0;
export async function newCustomer() {
  n += 1;
  const agent = request.agent(app);
  const res = await agent
    .post('/api/auth/register')
    .send({ name: `Test User ${n}`, email: `t${n}-${Date.now()}@example.test`, phone: `98000${String(10000 + n).slice(-5)}`, password: 'password123' });
  if (res.status !== 201) throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
  return agent;
}

export const address = { name: 'Test User', phone: '9800012345', line1: '1 MG Road', city: 'Bengaluru', state: 'Karnataka', pincode: '560001' };

// A product + variant with an exact stock level, so tests do not depend on random seed stock.
export async function variantWithStock(stock, price) {
  const p = await Product.findOne({ active: true, 'variants.0': { $exists: true } }).sort({ _id: 1 });
  const v = p.variants[0];
  await Product.updateOne({ _id: p._id, 'variants.sku': v.sku }, { $set: { 'variants.$.stock': stock, ...(price ? { price, mrp: price * 2 } : {}) } });
  return { productId: String(p._id), sku: v.sku, price: price || p.price };
}

export async function stockOf(sku) {
  const p = await Product.findOne({ 'variants.sku': sku });
  return p.variants.find((v) => v.sku === sku).stock;
}
