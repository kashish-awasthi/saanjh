import { config, shippingLive } from '../config.js';
import { HttpError } from '../lib/errors.js';

// Shiprocket integration (India's common shipping aggregator).
// Live mode: log in for a token, create the order, assign a courier + AWB, then track by AWB.
// Test mode (no credentials): returns realistic fake AWBs and tracking so the full flow can be demoed.

const API = 'https://apiv2.shiprocket.in/v1/external';
let cachedToken = null; // { token, expires }

async function token() {
  if (cachedToken && cachedToken.expires > Date.now()) return cachedToken.token;
  const res = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: config.shiprocket.email, password: config.shiprocket.password }),
    signal: AbortSignal.timeout(10_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.token) throw new HttpError(502, 'Could not log in to Shiprocket');
  cachedToken = { token: data.token, expires: Date.now() + 8 * 24 * 3600 * 1000 }; // tokens last 10 days
  return data.token;
}

async function sr(method, path, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new HttpError(502, `Shiprocket error: ${data?.message || res.status}`);
  return data;
}

export const isValidPincode = (p) => /^[1-9][0-9]{5}$/.test(String(p));

// Delivery estimate for a pincode (shown on the product page).
export async function checkPincode(pincode, { weightKg = 0.5, cod = false } = {}) {
  if (!isValidPincode(pincode)) return { serviceable: false, message: 'Enter a valid 6-digit pincode' };
  if (!shippingLive()) {
    // Rough test-mode estimate: further from Bengaluru's zone (5) = more days.
    const days = 2 + Math.min(4, Math.abs(Number(String(pincode)[0]) - 5));
    return { serviceable: true, etaDays: days, courier: 'Test Courier', codAvailable: true, mode: 'test' };
  }
  const q = new URLSearchParams({
    pickup_postcode: config.shiprocket.pickupPincode,
    delivery_postcode: pincode,
    weight: String(weightKg),
    cod: cod ? '1' : '0',
  });
  const data = await sr('GET', `/courier/serviceability/?${q}`);
  const couriers = data?.data?.available_courier_companies || [];
  if (!couriers.length) return { serviceable: false, message: 'We do not deliver to this pincode yet' };
  const best = couriers.reduce((a, b) => (Number(a.estimated_delivery_days) <= Number(b.estimated_delivery_days) ? a : b));
  return {
    serviceable: true,
    etaDays: Number(best.estimated_delivery_days),
    courier: best.courier_name,
    codAvailable: couriers.some((c) => c.cod === 1),
    mode: 'live',
  };
}

export async function createShipment(order) {
  if (!shippingLive()) {
    const awb = `SRTEST${String(Date.now()).slice(-8)}`;
    return {
      provider: 'test',
      shipmentId: `test_ship_${order.orderNumber}`,
      awb,
      courier: 'Test Courier',
      trackingUrl: `/orders/${order._id}`,
    };
  }
  const a = order.shippingAddress;
  const weight = order.items.reduce((s, i) => s + (i.weightKg || 0.4) * i.qty, 0);
  const created = await sr('POST', '/orders/create/adhoc', {
    order_id: order.orderNumber,
    order_date: new Date(order.createdAt).toISOString().slice(0, 16).replace('T', ' '),
    pickup_location: config.shiprocket.pickupLocation,
    billing_customer_name: a.name,
    billing_last_name: '',
    billing_address: a.line1,
    billing_address_2: a.line2 || '',
    billing_city: a.city,
    billing_pincode: a.pincode,
    billing_state: a.state,
    billing_country: 'India',
    billing_phone: a.phone,
    shipping_is_billing: true,
    order_items: order.items.map((i) => ({ name: `${i.name} ${i.size}/${i.color}`, sku: i.sku, units: i.qty, selling_price: i.price })),
    payment_method: order.paymentMethod === 'cod' ? 'COD' : 'Prepaid',
    sub_total: order.pricing.total,
    length: 30,
    breadth: 25,
    height: 5,
    weight: Math.max(0.5, Math.round(weight * 10) / 10),
  });
  const awbRes = await sr('POST', '/courier/assign/awb', { shipment_id: created.shipment_id });
  const awb = awbRes?.response?.data?.awb_code;
  return {
    provider: 'shiprocket',
    shipmentId: String(created.shipment_id),
    awb,
    courier: awbRes?.response?.data?.courier_name,
    trackingUrl: awb ? `https://shiprocket.co/tracking/${awb}` : '',
  };
}

export async function trackShipment(order) {
  const s = order.shipment;
  if (!s?.awb) return [];
  if (s.provider !== 'shiprocket') return s.events || [];
  const data = await sr('GET', `/courier/track/awb/${s.awb}`);
  const acts = data?.tracking_data?.shipment_track_activities || [];
  return acts.map((x) => ({ status: x.activity, location: x.location, at: new Date(x.date) }));
}
