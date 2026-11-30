import nodemailer from 'nodemailer';
import { config } from '../config.js';
import { Notification } from '../models/Misc.js';

// Email (SMTP), SMS (Fast2SMS) and WhatsApp (Meta Cloud API).
// A channel without keys is "simulated": the message is still built and saved to the
// notifications log (visible in the admin panel) but nothing leaves the server.

let transporter = null;
function mailer() {
  if (!config.smtp.host) return null;
  transporter ||= nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.port === 465,
    auth: { user: config.smtp.user, pass: config.smtp.pass },
  });
  return transporter;
}

const rupees = (n) => `₹${Number(n).toLocaleString('en-IN')}`;

// What each event says. Short text for SMS/WhatsApp, a little more for email.
function compose(event, order, extra = {}) {
  const n = order.orderNumber;
  const link = `${config.clientUrl}/orders/${order._id}`;
  switch (event) {
    case 'order_confirmed':
      return {
        subject: `Order ${n} confirmed`,
        text: `Thank you for shopping with ${config.storeName}! Your order ${n} of ${rupees(order.pricing.total)} is confirmed. Track it: ${link}`,
      };
    case 'order_shipped':
      return {
        subject: `Order ${n} has shipped`,
        text: `Your ${config.storeName} order ${n} is on its way with ${order.shipment?.courier || 'our courier'} (AWB ${order.shipment?.awb}). Track: ${link}`,
      };
    case 'order_out_for_delivery':
      return { subject: `Order ${n} is out for delivery`, text: `Your ${config.storeName} order ${n} is out for delivery today.` };
    case 'order_delivered':
      return { subject: `Order ${n} delivered`, text: `Your ${config.storeName} order ${n} has been delivered. We hope you love it!` };
    case 'order_cancelled':
      return {
        subject: `Order ${n} cancelled`,
        text: `Your ${config.storeName} order ${n} was cancelled.${extra.refund ? ` A refund of ${rupees(order.pricing.total)} has been started.` : ''}`,
      };
    case 'low_stock':
      return { subject: 'Low stock alert', text: extra.text };
    default:
      return { subject: event, text: extra.text || '' };
  }
}

async function sendEmail(to, subject, text) {
  const t = mailer();
  if (!t) return 'simulated';
  await t.sendMail({ from: config.smtp.from, to, subject, text });
  return 'sent';
}

async function sendSms(phone, text) {
  if (!config.sms.fast2smsKey) return 'simulated';
  const res = await fetch('https://www.fast2sms.com/dev/bulkV2', {
    method: 'POST',
    headers: { authorization: config.sms.fast2smsKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ route: 'q', message: text, numbers: phone }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Fast2SMS ${res.status}`);
  return 'sent';
}

async function sendWhatsapp(phone, text) {
  const { token, phoneNumberId } = config.whatsapp;
  if (!token || !phoneNumberId) return 'simulated';
  // Note: outside a 24-hour customer chat window Meta only allows pre-approved templates.
  const res = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to: `91${phone}`, type: 'text', text: { body: text } }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`WhatsApp ${res.status}`);
  return 'sent';
}

async function deliver(channel, to, event, subject, body, orderId) {
  if (!to) return Notification.create({ channel, to: '', event, subject, body, status: 'skipped', order: orderId });
  try {
    const status =
      channel === 'email' ? await sendEmail(to, subject, body) : channel === 'sms' ? await sendSms(to, body) : await sendWhatsapp(to, body);
    return Notification.create({ channel, to, event, subject, body, status, order: orderId });
  } catch (err) {
    return Notification.create({ channel, to, event, subject, body, status: 'failed', error: err.message, order: orderId });
  }
}

// Sends one order event on all channels. Never throws: a failed SMS must not break checkout.
export async function notifyOrder(order, user, event, extra) {
  const { subject, text } = compose(event, order, extra);
  const phone = (order.shippingAddress?.phone || user?.phone || '').replace(/\D/g, '').slice(-10);
  const jobs = [deliver('email', user?.email, event, subject, text, order._id), deliver('sms', phone, event, subject, text, order._id)];
  if (user?.notifyWhatsapp !== false) jobs.push(deliver('whatsapp', phone, event, subject, text, order._id));
  await Promise.allSettled(jobs);
}

export async function notifyAdmin(event, text, adminEmail) {
  const { subject } = compose(event, {}, { text });
  await deliver('email', adminEmail, event, subject, text);
}
