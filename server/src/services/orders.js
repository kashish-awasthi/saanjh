import { Order } from '../models/Order.js';
import { Coupon } from '../models/Coupon.js';
import { User } from '../models/User.js';
import { CouponUse, nextSeq } from '../models/Misc.js';
import { priceCart } from './pricing.js';
import { reserveStock, releaseStock } from './stock.js';
import { createPaymentOrder, refundPayment } from './payments.js';
import { createShipment } from './shipping.js';
import { notifyOrder } from './notify.js';
import { config } from '../config.js';
import { badRequest, conflict } from '../lib/errors.js';

// Which status can move to which. Anything else is rejected.
const TRANSITIONS = {
  pending_payment: ['confirmed', 'cancelled'],
  confirmed: ['packed', 'cancelled'],
  packed: ['shipped', 'cancelled'],
  shipped: ['out_for_delivery', 'delivered', 'returned'],
  out_for_delivery: ['delivered', 'returned'],
  delivered: ['returned'],
  cancelled: [],
  returned: [],
};
export const canMove = (from, to) => TRANSITIONS[from]?.includes(to) ?? false;
export const CUSTOMER_CANCELLABLE = ['pending_payment', 'confirmed', 'packed'];

async function redeemCoupon(code, userId) {
  // Atomic: only increments if the global limit is not reached yet.
  const coupon = await Coupon.findOneAndUpdate(
    { code, active: true, $or: [{ usageLimit: 0 }, { $expr: { $lt: ['$usedCount', '$usageLimit'] } }] },
    { $inc: { usedCount: 1 } },
    { returnDocument: 'after' },
  );
  if (!coupon) throw conflict('This coupon was just used up. Please remove it and try again.');
  return coupon;
}

// Creates an order from the user's cart.
// Order of steps matters: price on the server -> reserve stock atomically -> redeem coupon
// -> save order. If any step fails, the earlier steps are undone.
export async function placeOrder(user, { address, paymentMethod, couponCode }) {
  const quote = await priceCart(user.cart, { userId: user._id, couponCode, paymentMethod });
  if (!quote.lines.length) throw badRequest('Your cart is empty');
  if (quote.problems.length) throw conflict('Some items in your cart need attention', quote.problems);
  if (couponCode && !quote.coupon) throw badRequest(quote.couponError || 'Coupon not valid');
  if (paymentMethod === 'cod' && quote.pricing.total > 10000) throw badRequest('Cash on delivery is available for orders up to ₹10,000');

  await reserveStock(quote.lines);
  let coupon = null;
  try {
    if (quote.coupon) coupon = await redeemCoupon(quote.coupon.code, user._id);

    const isCod = paymentMethod === 'cod';
    const order = new Order({
      orderNumber: `SJ${100000 + (await nextSeq('order'))}`,
      user: user._id,
      items: quote.lines.map(({ product, name, sku, size, color, image, price, qty, lineTotal }) => ({
        product, name, sku, size, color, image, price, qty, lineTotal,
      })),
      shippingAddress: address,
      pricing: quote.pricing,
      coupon: quote.coupon ? { code: quote.coupon.code, discount: quote.coupon.discount } : undefined,
      paymentMethod,
      payment: { status: isCod ? 'cod' : 'pending' },
      status: isCod ? 'confirmed' : 'pending_payment',
      history: [{ status: isCod ? 'confirmed' : 'pending_payment', note: isCod ? 'Cash on delivery order placed' : 'Waiting for payment' }],
      expiresAt: isCod ? undefined : new Date(Date.now() + config.paymentWindowMinutes * 60_000),
    });
    if (isCod) order.invoiceNumber = await newInvoiceNumber();
    else {
      const p = await createPaymentOrder(order);
      order.payment.provider = p.provider;
      order.payment.providerOrderId = p.providerOrderId;
    }
    await order.save();
    if (coupon) await CouponUse.create({ coupon: coupon._id, user: user._id, order: order._id });

    await User.updateOne({ _id: user._id }, { $set: { cart: [] } });
    if (isCod) await notifyOrder(order, user, 'order_confirmed');
    return order;
  } catch (err) {
    await releaseStock(quote.lines);
    if (coupon) await Coupon.updateOne({ _id: coupon._id }, { $inc: { usedCount: -1 } });
    throw err;
  }
}

async function newInvoiceNumber() {
  return `INV-${new Date().getFullYear()}-${String(await nextSeq('invoice')).padStart(6, '0')}`;
}

// Called after a verified payment (from the browser callback or the webhook — whichever comes first).
// Idempotent: the update only matches an order still waiting for payment, so a second call is a no-op.
export async function markPaid(providerOrderId, paymentId) {
  const order = await Order.findOneAndUpdate(
    { 'payment.providerOrderId': providerOrderId, 'payment.status': 'pending', status: 'pending_payment' },
    {
      $set: { status: 'confirmed', 'payment.status': 'paid', 'payment.paymentId': paymentId, 'payment.paidAt': new Date() },
      $unset: { expiresAt: 1 },
      $push: { history: { status: 'confirmed', note: 'Payment received' } },
    },
    { returnDocument: 'after' },
  );
  if (order) {
    // Numbered only after the payment is confirmed, so invoice numbers have no gaps.
    order.invoiceNumber = await newInvoiceNumber();
    await order.save();
    const user = await User.findById(order.user);
    await notifyOrder(order, user, 'order_confirmed');
    return { order, changed: true };
  }

  const existing = await Order.findOne({ 'payment.providerOrderId': providerOrderId });
  if (!existing) return { order: null, changed: false };
  // Money arrived after we had already cancelled the order (payment window ran out). Refund it.
  if (existing.status === 'cancelled' && existing.payment.status === 'pending') {
    await refundPayment(paymentId, existing.pricing.total);
    existing.payment.status = 'refunded';
    existing.payment.paymentId = paymentId;
    existing.history.push({ status: 'cancelled', note: 'Late payment received after cancellation and refunded' });
    await existing.save();
  }
  return { order: existing, changed: false };
}

// Cancel: put stock back exactly once, give the coupon back, refund if it was paid online.
export async function cancelOrder(order, { by, reason }) {
  if (!canMove(order.status, 'cancelled')) throw badRequest(`An order that is ${order.status.replace(/_/g, ' ')} cannot be cancelled`);

  const claimed = await Order.findOneAndUpdate(
    { _id: order._id, status: order.status, stockReleased: false },
    { $set: { status: 'cancelled', stockReleased: true }, $push: { history: { status: 'cancelled', note: reason || `Cancelled by ${by}` } } },
    { returnDocument: 'after' },
  );
  if (!claimed) throw conflict('This order was updated at the same time. Please refresh.');

  await releaseStock(claimed.items);
  if (claimed.coupon?.code) {
    await Coupon.updateOne({ code: claimed.coupon.code, usedCount: { $gt: 0 } }, { $inc: { usedCount: -1 } });
    await CouponUse.deleteOne({ order: claimed._id });
  }
  let refund = false;
  if (claimed.payment.status === 'paid') {
    await refundPayment(claimed.payment.paymentId, claimed.pricing.total);
    claimed.payment.status = 'refunded';
    await claimed.save();
    refund = true;
  }
  if (by !== 'system') {
    const user = await User.findById(claimed.user);
    await notifyOrder(claimed, user, 'order_cancelled', { refund });
  }
  return claimed;
}

// Admin moves an order along: packed -> shipped (creates the courier shipment) -> delivered.
export async function advanceOrder(order, to, note) {
  if (to === 'cancelled') return cancelOrder(order, { by: 'admin', reason: note });
  if (!canMove(order.status, to)) throw badRequest(`Cannot move an order from ${order.status} to ${to}`);

  if (to === 'shipped' && !order.shipment?.awb) {
    const s = await createShipment(order);
    order.shipment = { ...s, events: [{ status: 'Picked up by courier', location: 'Bengaluru', at: new Date() }] };
  }
  if (order.shipment?.provider === 'test' && to !== 'shipped') {
    const label = { out_for_delivery: 'Out for delivery', delivered: 'Delivered', returned: 'Returned to seller' }[to];
    if (label) order.shipment.events.push({ status: label, location: order.shippingAddress.city, at: new Date() });
  }
  if (to === 'delivered' && order.paymentMethod === 'cod') {
    order.payment.status = 'paid';
    order.payment.paidAt = new Date();
  }
  order.status = to;
  order.history.push({ status: to, note });
  await order.save();

  const event = { shipped: 'order_shipped', out_for_delivery: 'order_out_for_delivery', delivered: 'order_delivered' }[to];
  if (event) await notifyOrder(order, await User.findById(order.user), event);
  return order;
}

// Cron job: cancel online orders whose payment window has passed and free their stock.
export async function expireUnpaidOrders(now = new Date()) {
  const stale = await Order.find({ status: 'pending_payment', expiresAt: { $lte: now } });
  let count = 0;
  for (const order of stale) {
    try {
      await cancelOrder(order, { by: 'system', reason: 'Payment not completed in time' });
      count += 1;
    } catch {
      // Paid at the same moment, or already cancelled: nothing to do.
    }
  }
  return count;
}

// Without an always-on server (serverless hosting) there is no 5-minute timer, so this is
// also called on busy order routes. Throttled to at most once a minute per server instance.
let lastSweep = 0;
export async function sweepExpiredOrders() {
  if (Date.now() - lastSweep < 60_000) return;
  lastSweep = Date.now();
  await expireUnpaidOrders().catch(() => undefined);
}
