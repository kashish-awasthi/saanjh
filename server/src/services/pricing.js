import { Product } from '../models/Product.js';
import { Coupon } from '../models/Coupon.js';
import { CouponUse } from '../models/Misc.js';
import { config } from '../config.js';
import { badRequest } from '../lib/errors.js';

const round2 = (n) => Math.round(n * 100) / 100;

// Apparel GST in India (from 22 Sept 2025): 5% when the item price is up to ₹2,500, 18% above.
// Our prices are GST inclusive, so the tax inside a price p at rate r is p * r / (100 + r).
export function gstRateFor(unitPrice) {
  return unitPrice <= 2500 ? 5 : 18;
}
export function gstIncluded(amount, rate) {
  return round2((amount * rate) / (100 + rate));
}

// Turn cart rows [{product, sku, qty}] into priced lines using the CURRENT database prices.
// The browser never sends prices; it only says what it wants.
export async function buildLines(cartItems) {
  if (!cartItems.length) return { lines: [], problems: [] };
  const ids = [...new Set(cartItems.map((c) => String(c.product)))];
  const products = await Product.find({ _id: { $in: ids } }).lean();
  const byId = new Map(products.map((p) => [String(p._id), p]));

  const lines = [];
  const problems = [];
  for (const item of cartItems) {
    const product = byId.get(String(item.product));
    const variant = product?.variants.find((v) => v.sku === item.sku);
    if (!product || !product.active || !variant) {
      problems.push({ sku: item.sku, message: 'This item is no longer available' });
      continue;
    }
    const line = {
      product: product._id,
      slug: product.slug,
      name: product.name,
      sku: variant.sku,
      size: variant.size,
      color: variant.color,
      colorHex: variant.colorHex,
      image: product.images?.[0] || '',
      price: product.price,
      mrp: product.mrp,
      qty: item.qty,
      stock: variant.stock,
      lineTotal: product.price * item.qty,
    };
    if (variant.stock < item.qty) {
      problems.push({
        sku: variant.sku,
        message: variant.stock === 0 ? `${product.name} (${variant.size}) is out of stock` : `Only ${variant.stock} left of ${product.name} (${variant.size})`,
      });
    }
    lines.push(line);
  }
  return { lines, problems };
}

// Checks a coupon for this user and order value. Returns { coupon, discount } or throws a 400.
export async function evaluateCoupon(code, userId, subtotal) {
  const coupon = await Coupon.findOne({ code: String(code).toUpperCase().trim() });
  const now = new Date();
  if (!coupon || !coupon.active) throw badRequest('This coupon code is not valid');
  if (coupon.startsAt && coupon.startsAt > now) throw badRequest('This coupon is not active yet');
  if (coupon.expiresAt && coupon.expiresAt < now) throw badRequest('This coupon has expired');
  if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) throw badRequest('This coupon has been fully used');
  if (subtotal < coupon.minOrder) throw badRequest(`Add items worth ₹${coupon.minOrder - subtotal} more to use this coupon`);
  if (coupon.perUserLimit) {
    const used = await CouponUse.countDocuments({ coupon: coupon._id, user: userId });
    if (used >= coupon.perUserLimit) throw badRequest('You have already used this coupon');
  }
  let discount = coupon.type === 'percent' ? Math.floor((subtotal * coupon.value) / 100) : coupon.value;
  if (coupon.type === 'percent' && coupon.maxDiscount) discount = Math.min(discount, coupon.maxDiscount);
  discount = Math.min(discount, subtotal);
  return { coupon, discount };
}

// Full price breakdown for a cart. Used by the cart page, checkout preview and order creation,
// so the number the customer sees is exactly the number they are charged.
export async function priceCart(cartItems, { userId, couponCode, paymentMethod = 'online' } = {}) {
  const { lines, problems } = await buildLines(cartItems);
  const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);

  let discount = 0;
  let coupon = null;
  let couponError = null;
  if (couponCode && subtotal > 0) {
    try {
      ({ coupon, discount } = await evaluateCoupon(couponCode, userId, subtotal));
    } catch (err) {
      couponError = err.message;
    }
  }

  const afterDiscount = subtotal - discount;
  const shipping = subtotal === 0 || afterDiscount >= config.freeShippingAbove ? 0 : config.shippingFee;
  const codFee = paymentMethod === 'cod' && subtotal > 0 ? config.codFee : 0;
  const total = afterDiscount + shipping + codFee;

  // GST per line on its share of the discount (discount spread in proportion to line value).
  let gst = 0;
  for (const l of lines) {
    const share = subtotal ? l.lineTotal - (discount * l.lineTotal) / subtotal : 0;
    gst += gstIncluded(share, gstRateFor(l.price));
  }

  return {
    lines,
    problems,
    coupon: coupon ? { code: coupon.code, discount, description: coupon.description } : null,
    couponError,
    pricing: { subtotal, discount, shipping, codFee, total, gst: round2(gst) },
    freeShippingAbove: config.freeShippingAbove,
  };
}
