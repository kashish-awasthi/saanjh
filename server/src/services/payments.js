import crypto from 'node:crypto';
import { config, paymentsLive } from '../config.js';
import { HttpError } from '../lib/errors.js';

// Razorpay integration. Flow:
// 1. Server creates a Razorpay "order" for the amount (so the browser cannot change the amount).
// 2. Browser opens Razorpay Checkout with that order id; customer pays.
// 3. Razorpay returns payment_id + signature = HMAC_SHA256(order_id + "|" + payment_id, key_secret).
// 4. Server recomputes the signature with its secret. Only a match marks the order as paid.
// A webhook (payment.captured) is the backup in case the browser closes before step 3 reaches us.
//
// Without keys we run "test" mode: same steps and same signature check, signed with a local secret.

const API = 'https://api.razorpay.com/v1';
const testSecret = () => `test-${config.jwtSecret}`;
const secret = () => (paymentsLive() ? config.razorpay.keySecret : testSecret());

async function razorpay(path, body) {
  const auth = Buffer.from(`${config.razorpay.keyId}:${config.razorpay.keySecret}`).toString('base64');
  const res = await fetch(`${API}${path}`, {
    method: 'POST',
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new HttpError(502, `Payment provider error: ${data?.error?.description || res.status}`);
  return data;
}

export async function createPaymentOrder(order) {
  const amountPaise = Math.round(order.pricing.total * 100);
  if (!paymentsLive()) {
    return { provider: 'test', providerOrderId: `test_order_${crypto.randomBytes(8).toString('hex')}`, amountPaise };
  }
  const rp = await razorpay('/orders', {
    amount: amountPaise,
    currency: 'INR',
    receipt: order.orderNumber,
    notes: { orderId: String(order._id) },
  });
  return { provider: 'razorpay', providerOrderId: rp.id, amountPaise, keyId: config.razorpay.keyId };
}

export function sign(providerOrderId, paymentId) {
  return crypto.createHmac('sha256', secret()).update(`${providerOrderId}|${paymentId}`).digest('hex');
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export function verifyPaymentSignature(providerOrderId, paymentId, signature) {
  return safeEqual(sign(providerOrderId, paymentId), signature);
}

export function verifyWebhookSignature(rawBody, signature) {
  if (!config.razorpay.webhookSecret || !signature) return false;
  const expected = crypto.createHmac('sha256', config.razorpay.webhookSecret).update(rawBody).digest('hex');
  return safeEqual(expected, signature);
}

// Test mode only: what Razorpay Checkout would hand back after a successful payment.
export function simulateTestPayment(providerOrderId) {
  if (paymentsLive()) throw new HttpError(400, 'Test payments are disabled when Razorpay keys are set');
  const paymentId = `test_pay_${crypto.randomBytes(8).toString('hex')}`;
  return { paymentId, signature: sign(providerOrderId, paymentId) };
}

export async function refundPayment(paymentId, amountRupees) {
  if (!paymentsLive() || !paymentId || paymentId.startsWith('test_')) return { id: `test_refund_${Date.now()}` };
  return razorpay(`/payments/${paymentId}/refund`, { amount: Math.round(amountRupees * 100) });
}
