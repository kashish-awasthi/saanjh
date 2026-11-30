import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app, setup, teardown, login, newCustomer, address, variantWithStock, stockOf } from './helpers.js';
import { Coupon } from '../src/models/Coupon.js';
import { Order } from '../src/models/Order.js';
import { Notification } from '../src/models/Misc.js';
import { expireUnpaidOrders } from '../src/services/orders.js';
import { config } from '../src/config.js';

before(setup);
after(teardown);

test('cart is priced on the server: coupon, free-shipping threshold and COD fee', async () => {
  const { productId, sku } = await variantWithStock(20, 1200);
  const agent = await newCustomer();
  await agent.post('/api/cart').send({ productId, sku, qty: 2 }).expect(201);

  const plain = await agent.get('/api/cart');
  assert.equal(plain.body.pricing.subtotal, 2400);
  assert.equal(plain.body.pricing.shipping, 0); // above the free-shipping line

  const withCoupon = await agent.get('/api/cart?coupon=WELCOME10&payment=cod');
  assert.equal(withCoupon.body.pricing.discount, 240); // 10% of 2400, under the ₹300 cap
  assert.equal(withCoupon.body.pricing.codFee, config.codFee);
  assert.equal(withCoupon.body.pricing.total, 2400 - 240 + config.codFee);
  // 1200 is under ₹2,500 so 5% GST, included in the discounted price
  assert.equal(withCoupon.body.pricing.gst, Math.round(((2160 * 5) / 105) * 100) / 100);

  const expired = await agent.post('/api/cart/coupon').send({ code: 'MONSOON15' });
  assert.equal(expired.status, 400);
  assert.match(expired.body.error, /expired/);
});

test('cannot add more than the stock', async () => {
  const { productId, sku } = await variantWithStock(2);
  const agent = await newCustomer();
  const res = await agent.post('/api/cart').send({ productId, sku, qty: 3 });
  assert.equal(res.status, 400);
  assert.match(res.body.error, /Only 2 left/);
});

test('RACE: four customers buy the last piece at the same moment — exactly one succeeds', async () => {
  const { productId, sku } = await variantWithStock(5);
  const buyers = [await newCustomer(), await newCustomer(), await newCustomer(), await newCustomer()];
  for (const b of buyers) await b.post('/api/cart').send({ productId, sku, qty: 1 }).expect(201);
  // Stock drops to 1 after everyone has it in their cart.
  await variantWithStock(1);

  const results = await Promise.all(buyers.map((b) => b.post('/api/orders').send({ address, paymentMethod: 'cod' })));
  const codes = results.map((r) => r.status).sort();
  assert.deepEqual(codes, [201, 409, 409, 409]);
  assert.equal(await stockOf(sku), 0); // never negative
});

test('RACE: a coupon limited to 1 use cannot be used twice by simultaneous orders', async () => {
  await Coupon.create({ code: 'ONLYONE', type: 'flat', value: 100, usageLimit: 1, perUserLimit: 1 });
  const { productId, sku } = await variantWithStock(50);
  const a = await newCustomer();
  const b = await newCustomer();
  for (const x of [a, b]) await x.post('/api/cart').send({ productId, sku, qty: 1 }).expect(201);
  const before = await stockOf(sku);

  const [r1, r2] = await Promise.all([a, b].map((x) => x.post('/api/orders').send({ address, paymentMethod: 'cod', couponCode: 'ONLYONE' })));
  assert.deepEqual([r1.status, r2.status].sort(), [201, 409]);
  assert.equal((await Coupon.findOne({ code: 'ONLYONE' })).usedCount, 1);
  assert.equal(await stockOf(sku), before - 1); // the failed order gave its stock back
});

test('online payment: forged signature is rejected, real one confirms once, invoice is a PDF', async () => {
  const { productId, sku } = await variantWithStock(10);
  const agent = await newCustomer();
  await agent.post('/api/cart').send({ productId, sku, qty: 1 }).expect(201);
  const placed = await agent.post('/api/orders').send({ address, paymentMethod: 'online' });
  assert.equal(placed.status, 201);
  const { order, payment } = placed.body;
  assert.equal(order.status, 'pending_payment');
  assert.equal(payment.provider, 'test');

  const forged = await agent.post(`/api/orders/${order._id}/verify-payment`).send({ providerOrderId: payment.providerOrderId, paymentId: 'pay_fake', signature: 'deadbeef' });
  assert.equal(forged.status, 400);

  const paid = await agent.post(`/api/orders/${order._id}/test-pay`).send({ outcome: 'success' });
  assert.equal(paid.body.order.status, 'confirmed');
  assert.match(paid.body.order.invoiceNumber, /^INV-\d{4}-\d{6}$/);

  const invoice = await agent.get(`/api/orders/${order._id}/invoice`).buffer(true).parse((res, cb) => {
    const chunks = [];
    res.on('data', (c) => chunks.push(c));
    res.on('end', () => cb(null, Buffer.concat(chunks)));
  });
  assert.equal(invoice.headers['content-type'], 'application/pdf');
  assert.equal(invoice.body.subarray(0, 4).toString(), '%PDF');

  const notes = await Notification.find({ order: order._id, event: 'order_confirmed' });
  assert.deepEqual(notes.map((n) => n.channel).sort(), ['email', 'sms', 'whatsapp']);
  assert.ok(notes.every((n) => n.status === 'simulated'));
});

test('another customer cannot see or cancel my order', async () => {
  const { productId, sku } = await variantWithStock(10);
  const me = await newCustomer();
  const other = await newCustomer();
  await me.post('/api/cart').send({ productId, sku, qty: 1 });
  const { body } = await me.post('/api/orders').send({ address, paymentMethod: 'cod' });
  assert.equal((await other.get(`/api/orders/${body.order._id}`)).status, 404);
  assert.equal((await other.post(`/api/orders/${body.order._id}/cancel`).send({})).status, 404);
});

test('cancelling restores stock and the coupon use, and only once', async () => {
  const { productId, sku } = await variantWithStock(10, 2000);
  const agent = await newCustomer();
  await agent.post('/api/cart').send({ productId, sku, qty: 2 });
  const { body } = await agent.post('/api/orders').send({ address, paymentMethod: 'online', couponCode: 'FLAT250' });
  assert.equal(await stockOf(sku), 8);
  assert.equal(body.order.pricing.discount, 250);
  await agent.post(`/api/orders/${body.order._id}/test-pay`).send({ outcome: 'success' });

  const used = (await Coupon.findOne({ code: 'FLAT250' })).usedCount;
  const [c1, c2] = await Promise.all([1, 2].map(() => agent.post(`/api/orders/${body.order._id}/cancel`).send({})));
  // Double-click "Cancel": one request wins, the other is refused, stock is returned once.
  assert.equal([c1, c2].filter((r) => r.status === 200).length, 1);
  assert.equal(await stockOf(sku), 10);
  assert.equal((await Coupon.findOne({ code: 'FLAT250' })).usedCount, used - 1);
  assert.equal((await Order.findById(body.order._id)).payment.status, 'refunded');
});

test('unpaid online orders expire and release their stock', async () => {
  const { productId, sku } = await variantWithStock(3);
  const agent = await newCustomer();
  await agent.post('/api/cart').send({ productId, sku, qty: 3 });
  const { body } = await agent.post('/api/orders').send({ address, paymentMethod: 'online' });
  assert.equal(await stockOf(sku), 0);

  const later = new Date(Date.now() + (config.paymentWindowMinutes + 1) * 60_000);
  assert.ok((await expireUnpaidOrders(later)) >= 1);
  assert.equal(await stockOf(sku), 3);
  assert.equal((await Order.findById(body.order._id)).status, 'cancelled');
});

test('admin ships an order: AWB is created, tracking works, bad transitions are refused', async () => {
  const { productId, sku } = await variantWithStock(10);
  const agent = await newCustomer();
  await agent.post('/api/cart').send({ productId, sku, qty: 1 });
  const { body } = await agent.post('/api/orders').send({ address, paymentMethod: 'cod' });
  const admin = await login('admin');
  const id = body.order._id;

  assert.equal((await admin.post(`/api/admin/orders/${id}/status`).send({ status: 'delivered' })).status, 400);
  await admin.post(`/api/admin/orders/${id}/status`).send({ status: 'packed' }).expect(200);
  const shipped = await admin.post(`/api/admin/orders/${id}/status`).send({ status: 'shipped' });
  assert.match(shipped.body.order.shipment.awb, /^SRTEST/);

  const tracking = await agent.get(`/api/orders/${id}/tracking`);
  assert.equal(tracking.body.events[0].status, 'Picked up by courier');
  // Shipped orders can no longer be cancelled by the customer.
  assert.equal((await agent.post(`/api/orders/${id}/cancel`).send({})).status, 400);

  const delivered = await admin.post(`/api/admin/orders/${id}/status`).send({ status: 'delivered' });
  assert.equal(delivered.body.order.payment.status, 'paid'); // COD collected on delivery
});

test('Razorpay webhook with a bad signature is rejected', async () => {
  const res = await request(app).post('/api/webhooks/razorpay').set('Content-Type', 'application/json').set('x-razorpay-signature', 'nope').send('{"event":"payment.captured"}');
  assert.equal(res.status, 400);
});
