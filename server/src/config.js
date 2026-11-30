// All settings come from environment variables (.env in development).
// Every third-party integration is optional: when its keys are missing the
// service runs in "test mode" so the whole shop works on a laptop with no accounts.

const env = process.env;

export const config = {
  port: Number(env.PORT || 4000),
  // MONGODB_URI / STORAGE_URL are the names Vercel's MongoDB Atlas integration sets automatically.
  mongoUri: env.MONGO_URI || env.MONGODB_URI || env.STORAGE_URL || 'mongodb://127.0.0.1:27017/saanjh',
  jwtSecret: env.JWT_SECRET || 'dev-only-secret-change-me',
  isProd: env.NODE_ENV === 'production',
  clientUrl: env.CLIENT_URL || 'http://localhost:3000',
  storeName: env.STORE_NAME || 'Saanjh',
  storeGstin: env.STORE_GSTIN || '29ABCDE1234F1Z5',
  storeAddress: env.STORE_ADDRESS || 'Whitefield, Bengaluru, Karnataka 560066',

  // Orders left unpaid this long are cancelled and their stock is released.
  paymentWindowMinutes: Number(env.PAYMENT_WINDOW_MINUTES || 30),
  freeShippingAbove: Number(env.FREE_SHIPPING_ABOVE || 999),
  shippingFee: Number(env.SHIPPING_FEE || 79),
  codFee: Number(env.COD_FEE || 49),
  lowStockThreshold: Number(env.LOW_STOCK_THRESHOLD || 5),

  razorpay: {
    keyId: env.RAZORPAY_KEY_ID || '',
    keySecret: env.RAZORPAY_KEY_SECRET || '',
    webhookSecret: env.RAZORPAY_WEBHOOK_SECRET || '',
  },
  shiprocket: {
    email: env.SHIPROCKET_EMAIL || '',
    password: env.SHIPROCKET_PASSWORD || '',
    pickupLocation: env.SHIPROCKET_PICKUP || 'Primary',
    pickupPincode: env.SHIPROCKET_PICKUP_PINCODE || '560066',
  },
  smtp: {
    host: env.SMTP_HOST || '',
    port: Number(env.SMTP_PORT || 587),
    user: env.SMTP_USER || '',
    pass: env.SMTP_PASS || '',
    from: env.SMTP_FROM || 'Saanjh <orders@saanjh.test>',
  },
  // SMS through Fast2SMS (Indian provider, simple REST API).
  sms: { fast2smsKey: env.FAST2SMS_API_KEY || '' },
  // WhatsApp Business Cloud API (Meta).
  whatsapp: {
    token: env.WHATSAPP_TOKEN || '',
    phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID || '',
  },
};

export const paymentsLive = () => Boolean(config.razorpay.keyId && config.razorpay.keySecret);
export const shippingLive = () => Boolean(config.shiprocket.email && config.shiprocket.password);
