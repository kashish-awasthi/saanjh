import mongoose from 'mongoose';

export const ORDER_STATUSES = [
  'pending_payment', // created, waiting for online payment
  'confirmed', // paid (or COD accepted)
  'packed',
  'shipped',
  'out_for_delivery',
  'delivered',
  'cancelled',
  'returned',
];

const orderItemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    name: String, // copied at order time so later product edits don't change old orders
    sku: String,
    size: String,
    color: String,
    image: String,
    price: Number,
    qty: Number,
    lineTotal: Number,
  },
  { _id: false },
);

const orderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, required: true, unique: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    items: [orderItemSchema],
    shippingAddress: {
      name: String,
      phone: String,
      line1: String,
      line2: String,
      city: String,
      state: String,
      pincode: String,
    },
    pricing: {
      subtotal: Number,
      discount: Number,
      shipping: Number,
      codFee: Number,
      total: Number,
      gst: Number, // GST included in total (prices are GST inclusive)
    },
    coupon: { code: String, discount: Number },
    paymentMethod: { type: String, enum: ['online', 'cod'], required: true },
    payment: {
      status: { type: String, enum: ['pending', 'paid', 'failed', 'refunded', 'cod'], default: 'pending' },
      provider: String, // 'razorpay' or 'test'
      providerOrderId: String,
      paymentId: String,
      paidAt: Date,
    },
    status: { type: String, enum: ORDER_STATUSES, default: 'pending_payment' },
    history: [{ status: String, note: String, at: { type: Date, default: Date.now } }],
    shipment: {
      provider: String,
      shipmentId: String,
      awb: String,
      courier: String,
      trackingUrl: String,
      events: [{ status: String, location: String, at: Date }],
    },
    invoiceNumber: String,
    stockReleased: { type: Boolean, default: false },
    expiresAt: Date, // unpaid online orders are cancelled after this
  },
  { timestamps: true },
);

orderSchema.index({ user: 1, createdAt: -1 });
orderSchema.index({ status: 1, expiresAt: 1 });
orderSchema.index({ 'payment.providerOrderId': 1 });

export const Order = mongoose.model('Order', orderSchema);
