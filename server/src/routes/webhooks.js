import { Router } from 'express';
import express from 'express';
import { verifyWebhookSignature } from '../services/payments.js';
import { markPaid } from '../services/orders.js';
import { Order } from '../models/Order.js';
import { User } from '../models/User.js';
import { notifyOrder } from '../services/notify.js';

const router = Router();

// Razorpay calls this server-to-server. We need the raw body bytes to check the signature,
// so this route uses express.raw instead of the global JSON parser.
router.post('/razorpay', express.raw({ type: 'application/json', limit: '1mb' }), async (req, res) => {
  if (!verifyWebhookSignature(req.body, req.get('x-razorpay-signature'))) return res.status(400).json({ error: 'Bad signature' });
  const event = JSON.parse(req.body.toString('utf8'));
  if (event.event === 'payment.captured' || event.event === 'order.paid') {
    const p = event.payload?.payment?.entity;
    if (p?.order_id) await markPaid(p.order_id, p.id);
  }
  res.json({ ok: true }); // always 200 quickly so Razorpay does not retry needlessly
});

// Shiprocket status push. Configure the same token in Shiprocket's webhook settings (x-api-key header).
const SR_STATUS = { DELIVERED: 'delivered', 'OUT FOR DELIVERY': 'out_for_delivery', 'RTO DELIVERED': 'returned' };
router.post('/shiprocket', express.json(), async (req, res) => {
  if (!process.env.SHIPROCKET_WEBHOOK_TOKEN || req.get('x-api-key') !== process.env.SHIPROCKET_WEBHOOK_TOKEN) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const { awb, current_status: status, scans = [] } = req.body || {};
  const order = await Order.findOne({ 'shipment.awb': awb });
  if (order) {
    order.shipment.events = scans.map((s) => ({ status: s.activity || s['sr-status-label'], location: s.location, at: new Date(s.date) }));
    const next = SR_STATUS[String(status).toUpperCase()];
    if (next && order.status !== next) {
      order.status = next;
      order.history.push({ status: next, note: `Courier update: ${status}` });
      if (next === 'delivered' && order.paymentMethod === 'cod') order.payment.status = 'paid';
      await order.save();
      const event = { delivered: 'order_delivered', out_for_delivery: 'order_out_for_delivery' }[next];
      if (event) await notifyOrder(order, await User.findById(order.user), event);
    } else await order.save();
  }
  res.json({ ok: true });
});

export default router;
