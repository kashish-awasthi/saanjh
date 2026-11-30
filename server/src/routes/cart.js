import { Router } from 'express';
import { z } from 'zod';
import { Product } from '../models/Product.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { badRequest, notFound } from '../lib/errors.js';
import { priceCart, evaluateCoupon, buildLines } from '../services/pricing.js';

const router = Router();
router.use(requireAuth);

// The cart lives on the user document, so it follows the customer across devices.
async function cartResponse(user, query = {}) {
  return priceCart(user.cart, { userId: user._id, couponCode: query.coupon, paymentMethod: query.payment });
}

router.get('/cart', async (req, res) => {
  res.json(await cartResponse(req.user, req.query));
});

const addSchema = z.object({ productId: z.string(), sku: z.string(), qty: z.number().int().min(1).max(10).default(1) });
router.post('/cart', validate(addSchema), async (req, res) => {
  const { productId, sku, qty } = req.valid;
  const product = await Product.findOne({ _id: productId, active: true, 'variants.sku': sku });
  if (!product) throw notFound('Product not found');
  const variant = product.variants.find((v) => v.sku === sku);
  const existing = req.user.cart.find((c) => c.sku === sku);
  const want = Math.min(10, (existing?.qty || 0) + qty);
  if (variant.stock < want) throw badRequest(variant.stock ? `Only ${variant.stock} left in this size` : 'This size is out of stock');
  if (existing) existing.qty = want;
  else req.user.cart.push({ product: product._id, sku, qty });
  await req.user.save();
  res.status(201).json(await cartResponse(req.user));
});

router.patch('/cart/:sku', validate(z.object({ qty: z.number().int().min(1).max(10) })), async (req, res) => {
  const item = req.user.cart.find((c) => c.sku === req.params.sku);
  if (!item) throw notFound('Item is not in your cart');
  item.qty = req.valid.qty;
  await req.user.save();
  res.json(await cartResponse(req.user));
});

router.delete('/cart/:sku', async (req, res) => {
  req.user.cart = req.user.cart.filter((c) => c.sku !== req.params.sku);
  await req.user.save();
  res.json(await cartResponse(req.user));
});

// Check a coupon against the current cart (the checkout page calls this when you press Apply).
router.post('/cart/coupon', validate(z.object({ code: z.string().min(1).max(30) })), async (req, res) => {
  const { lines } = await buildLines(req.user.cart);
  const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
  const { coupon, discount } = await evaluateCoupon(req.valid.code, req.user._id, subtotal);
  res.json({ code: coupon.code, discount, description: coupon.description });
});

// ---- Wishlist ----
router.get('/wishlist', async (req, res) => {
  await req.user.populate({ path: 'wishlist', match: { active: true }, select: '-description' });
  res.json({ items: req.user.wishlist.filter(Boolean) });
});

router.post('/wishlist/:productId', async (req, res) => {
  const exists = await Product.exists({ _id: req.params.productId, active: true });
  if (!exists) throw notFound('Product not found');
  await req.user.updateOne({ $addToSet: { wishlist: req.params.productId } });
  res.status(201).json({ ok: true });
});

router.delete('/wishlist/:productId', async (req, res) => {
  await req.user.updateOne({ $pull: { wishlist: req.params.productId } });
  res.json({ ok: true });
});

export default router;
