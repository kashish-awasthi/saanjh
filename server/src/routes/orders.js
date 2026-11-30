import { Router } from 'express';
import { z } from 'zod';
import { Order } from '../models/Order.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { badRequest, notFound } from '../lib/errors.js';
import { addressSchema } from './auth.js';
import { placeOrder, cancelOrder, markPaid, sweepExpiredOrders, CUSTOMER_CANCELLABLE } from '../services/orders.js';
import { verifyPaymentSignature, simulateTestPayment } from '../services/payments.js';
import { trackShipment } from '../services/shipping.js';
import { writeInvoice } from '../services/invoice.js';
import { config } from '../config.js';

const router = Router();
router.use(requireAuth);

async function ownOrder(req) {
  const order = await Order.findById(req.params.id);
  // Admins may open any order; customers only their own (404 rather than 403, to not reveal it exists).
  if (!order || (String(order.user) !== String(req.user._id) && req.user.role !== 'admin')) throw notFound('Order not found');
  return order;
}

const checkoutSchema = z
  .object({
    addressId: z.string().optional(),
    address: addressSchema.optional(),
    paymentMethod: z.enum(['online', 'cod']),
    couponCode: z.string().trim().max(30).optional(),
  })
  .refine((d) => d.addressId || d.address, { message: 'Choose a delivery address', path: ['addressId'] });

router.post('/orders', validate(checkoutSchema), async (req, res) => {
  const { addressId, paymentMethod, couponCode } = req.valid;
  let address = req.valid.address;
  if (addressId) {
    const saved = req.user.addresses.id(addressId);
    if (!saved) throw badRequest('Address not found');
    address = saved.toObject();
  }
  await sweepExpiredOrders(); // frees stock held by abandoned checkouts before we check availability
  const order = await placeOrder(req.user, { address, paymentMethod, couponCode: couponCode || undefined });
  res.status(201).json({
    order,
    payment:
      paymentMethod === 'online'
        ? {
            provider: order.payment.provider,
            providerOrderId: order.payment.providerOrderId,
            amountPaise: Math.round(order.pricing.total * 100),
            keyId: order.payment.provider === 'razorpay' ? config.razorpay.keyId : undefined,
            name: config.storeName,
            prefill: { name: req.user.name, email: req.user.email, contact: address.phone },
          }
        : null,
  });
});

router.get('/orders', async (req, res) => {
  const orders = await Order.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(50).lean();
  res.json({ orders });
});

router.get('/orders/:id', async (req, res) => {
  const order = await ownOrder(req);
  // keyId is public (it is shown to every buyer in Razorpay Checkout); the secret never leaves the server.
  res.json({ order, canCancel: CUSTOMER_CANCELLABLE.includes(order.status), razorpayKeyId: config.razorpay.keyId || undefined });
});

// Razorpay Checkout success handler posts here.
const verifySchema = z.object({ providerOrderId: z.string(), paymentId: z.string(), signature: z.string() });
router.post('/orders/:id/verify-payment', validate(verifySchema), async (req, res) => {
  const order = await ownOrder(req);
  const { providerOrderId, paymentId, signature } = req.valid;
  if (order.payment.providerOrderId !== providerOrderId) throw badRequest('Payment does not belong to this order');
  if (!verifyPaymentSignature(providerOrderId, paymentId, signature)) throw badRequest('Payment verification failed');
  const { order: updated } = await markPaid(providerOrderId, paymentId);
  res.json({ order: updated });
});

// Test mode only: stands in for the Razorpay popup. outcome=success signs a fake payment
// and runs it through the exact same verification as a real one.
router.post('/orders/:id/test-pay', validate(z.object({ outcome: z.enum(['success', 'failure']) })), async (req, res) => {
  const order = await ownOrder(req);
  if (order.payment.provider !== 'test') throw badRequest('Not a test-mode order');
  if (req.valid.outcome === 'failure') {
    order.history.push({ status: order.status, note: 'Payment attempt failed' });
    await order.save();
    return res.json({ order, paid: false });
  }
  const { paymentId, signature } = simulateTestPayment(order.payment.providerOrderId);
  if (!verifyPaymentSignature(order.payment.providerOrderId, paymentId, signature)) throw badRequest('Payment verification failed');
  const { order: updated } = await markPaid(order.payment.providerOrderId, paymentId);
  res.json({ order: updated, paid: true });
});

router.post('/orders/:id/cancel', validate(z.object({ reason: z.string().max(200).optional() })), async (req, res) => {
  const order = await ownOrder(req);
  const cancelled = await cancelOrder(order, { by: 'customer', reason: req.valid.reason || 'Cancelled by customer' });
  res.json({ order: cancelled });
});

router.get('/orders/:id/tracking', async (req, res) => {
  const order = await ownOrder(req);
  const events = await trackShipment(order);
  res.json({ shipment: order.shipment || null, events });
});

router.get('/orders/:id/invoice', async (req, res) => {
  const order = await ownOrder(req);
  if (!order.invoiceNumber) throw badRequest('The invoice is ready once the order is confirmed');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${order.invoiceNumber}.pdf"`);
  await order.populate('user', 'email name');
  writeInvoice(order, order.user, res);
});

export default router;
