import mongoose from 'mongoose';

// Atomic counters for human-readable order and invoice numbers (SJ-100001, INV-2026-000001).
const counterSchema = new mongoose.Schema({ _id: String, seq: { type: Number, default: 0 } });
export const Counter = mongoose.model('Counter', counterSchema);

export async function nextSeq(name) {
  const doc = await Counter.findOneAndUpdate({ _id: name }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: 'after' });
  return doc.seq;
}

// One row per email / SMS / WhatsApp message, sent or simulated, so the admin can see what went out.
const notificationSchema = new mongoose.Schema(
  {
    channel: { type: String, enum: ['email', 'sms', 'whatsapp'], required: true },
    to: String,
    event: String,
    subject: String,
    body: String,
    status: { type: String, enum: ['sent', 'simulated', 'failed', 'skipped'], required: true },
    error: String,
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order' },
  },
  { timestamps: true },
);
export const Notification = mongoose.model('Notification', notificationSchema);

// Tracks how many times each user used each coupon (for per-user limits).
const couponUseSchema = new mongoose.Schema(
  {
    coupon: { type: mongoose.Schema.Types.ObjectId, ref: 'Coupon', required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true },
  },
  { timestamps: true },
);
couponUseSchema.index({ coupon: 1, user: 1 });
export const CouponUse = mongoose.model('CouponUse', couponUseSchema);

// Uploaded product photos, stored in the database so no disk storage is needed.
const imageSchema = new mongoose.Schema(
  {
    data: { type: Buffer, required: true },
    contentType: { type: String, required: true },
    size: Number,
  },
  { timestamps: true },
);
export const Image = mongoose.model('Image', imageSchema);
