import { Router } from 'express';
import crypto from 'node:crypto';
import multer from 'multer';
import { z } from 'zod';
import { Product } from '../models/Product.js';
import { Category } from '../models/Category.js';
import { Coupon } from '../models/Coupon.js';
import { Order, ORDER_STATUSES } from '../models/Order.js';
import { User } from '../models/User.js';
import { Notification, Image } from '../models/Misc.js';
import { requireAdmin } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { badRequest, notFound } from '../lib/errors.js';
import { advanceOrder, sweepExpiredOrders } from '../services/orders.js';
import { config, paymentsLive, shippingLive } from '../config.js';

const router = Router();
router.use(requireAdmin);

export const slugify = (s) =>
  String(s).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);

// ---------- Dashboard analytics ----------
router.get('/dashboard', async (req, res) => {
  await sweepExpiredOrders();
  const days = Math.min(90, Math.max(7, Number(req.query.days) || 30));
  const since = new Date(Date.now() - days * 24 * 3600 * 1000);
  const counted = { status: { $nin: ['pending_payment', 'cancelled'] } };

  const [totals] = await Order.aggregate([
    { $match: { ...counted, createdAt: { $gte: since } } },
    { $group: { _id: null, revenue: { $sum: '$pricing.total' }, orders: { $sum: 1 }, items: { $sum: { $sum: '$items.qty' } } } },
  ]);
  const byDay = await Order.aggregate([
    { $match: { ...counted, createdAt: { $gte: since } } },
    { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'Asia/Kolkata' } }, revenue: { $sum: '$pricing.total' }, orders: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ]);
  const byStatus = await Order.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]);
  const topProducts = await Order.aggregate([
    { $match: { ...counted, createdAt: { $gte: since } } },
    { $unwind: '$items' },
    { $group: { _id: '$items.product', name: { $first: '$items.name' }, qty: { $sum: '$items.qty' }, revenue: { $sum: '$items.lineTotal' } } },
    { $sort: { qty: -1 } },
    { $limit: 5 },
  ]);
  const byCategory = await Order.aggregate([
    { $match: { ...counted, createdAt: { $gte: since } } },
    { $unwind: '$items' },
    { $lookup: { from: 'products', localField: 'items.product', foreignField: '_id', as: 'p' } },
    { $unwind: '$p' },
    { $lookup: { from: 'categories', localField: 'p.category', foreignField: '_id', as: 'c' } },
    { $unwind: '$c' },
    { $group: { _id: '$c.name', revenue: { $sum: '$items.lineTotal' } } },
    { $sort: { revenue: -1 } },
  ]);
  const lowStock = await Product.aggregate([
    { $match: { active: true } },
    { $unwind: '$variants' },
    { $match: { 'variants.stock': { $lte: config.lowStockThreshold } } },
    { $project: { name: 1, slug: 1, sku: '$variants.sku', size: '$variants.size', color: '$variants.color', stock: '$variants.stock' } },
    { $sort: { stock: 1 } },
    { $limit: 10 },
  ]);
  const newCustomers = await User.countDocuments({ role: 'customer', createdAt: { $gte: since } });
  const recentOrders = await Order.find().sort({ createdAt: -1 }).limit(6).populate('user', 'name').lean();

  const t = totals || { revenue: 0, orders: 0, items: 0 };
  res.json({
    days,
    totals: { ...t, avgOrderValue: t.orders ? Math.round(t.revenue / t.orders) : 0, newCustomers },
    byDay,
    byStatus: Object.fromEntries(byStatus.map((s) => [s._id, s.n])),
    topProducts,
    byCategory,
    lowStock,
    recentOrders,
    integrations: {
      payments: paymentsLive() ? 'live' : 'test',
      shipping: shippingLive() ? 'live' : 'test',
      email: config.smtp.host ? 'live' : 'test',
      sms: config.sms.fast2smsKey ? 'live' : 'test',
      whatsapp: config.whatsapp.token ? 'live' : 'test',
    },
  });
});

// ---------- Products ----------
const variantSchema = z.object({
  sku: z.string().trim().min(2).max(40),
  size: z.string().trim().min(1).max(10),
  color: z.string().trim().min(1).max(30),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#888888'),
  stock: z.number().int().min(0).max(100000),
});
const productSchema = z
  .object({
    name: z.string().trim().min(3).max(120),
    description: z.string().max(4000).default(''),
    category: z.string(),
    gender: z.enum(['women', 'men', 'unisex']).default('unisex'),
    price: z.number().min(1),
    mrp: z.number().min(1),
    images: z.array(z.string().max(300)).max(8).default([]),
    fabric: z.string().max(80).optional(),
    tags: z.array(z.string().max(30)).max(15).default([]),
    variants: z.array(variantSchema).min(1, 'Add at least one size / colour'),
    featured: z.boolean().default(false),
    active: z.boolean().default(true),
    weightKg: z.number().min(0.05).max(30).default(0.4),
  })
  .refine((p) => p.price <= p.mrp, { message: 'Price cannot be more than MRP', path: ['price'] })
  .refine((p) => new Set(p.variants.map((v) => v.sku)).size === p.variants.length, { message: 'SKUs must be unique', path: ['variants'] });

router.get('/products', async (req, res) => {
  const q = req.query.q ? { name: { $regex: String(req.query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } } : {};
  const products = await Product.find(q).populate('category', 'name').sort({ updatedAt: -1 }).limit(200);
  res.json({ products });
});

router.get('/products/:id', async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) throw notFound();
  res.json({ product });
});

router.post('/products', validate(productSchema), async (req, res) => {
  if (!(await Category.exists({ _id: req.valid.category }))) throw badRequest('Category not found');
  let slug = slugify(req.valid.name);
  if (await Product.exists({ slug })) slug = `${slug}-${crypto.randomBytes(2).toString('hex')}`;
  const product = await Product.create({ ...req.valid, slug });
  res.status(201).json({ product });
});

router.put('/products/:id', validate(productSchema), async (req, res) => {
  const product = await Product.findByIdAndUpdate(req.params.id, req.valid, { returnDocument: 'after', runValidators: true });
  if (!product) throw notFound();
  res.json({ product });
});

// Soft delete: old orders still reference the product.
router.delete('/products/:id', async (req, res) => {
  await Product.updateOne({ _id: req.params.id }, { active: false });
  res.json({ ok: true });
});

// Quick stock edit from the inventory screen: set (not add) the count for one SKU.
router.patch('/inventory/:sku', validate(z.object({ stock: z.number().int().min(0).max(100000) })), async (req, res) => {
  const r = await Product.updateOne({ 'variants.sku': req.params.sku }, { $set: { 'variants.$.stock': req.valid.stock } });
  if (!r.matchedCount) throw notFound('SKU not found');
  res.json({ ok: true });
});

router.get('/inventory', async (req, res) => {
  const rows = await Product.aggregate([
    { $match: { active: true } },
    { $unwind: '$variants' },
    { $project: { name: 1, slug: 1, sku: '$variants.sku', size: '$variants.size', color: '$variants.color', stock: '$variants.stock', soldCount: 1 } },
    { $sort: { stock: 1, name: 1 } },
  ]);
  res.json({ rows, lowStockThreshold: config.lowStockThreshold });
});

// Image upload: jpg/png/webp up to 3 MB. Stored in MongoDB (not on disk) so it works the same
// on a VPS and on serverless hosting, where the disk is wiped. Served at /uploads/<id>.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)),
});
router.post('/uploads', upload.single('image'), async (req, res) => {
  if (!req.file) throw badRequest('Upload a JPG, PNG or WebP image under 3 MB');
  const image = await Image.create({ data: req.file.buffer, contentType: req.file.mimetype, size: req.file.size });
  res.status(201).json({ url: `/uploads/${image._id}` });
});

// ---------- Categories ----------
const categorySchema = z.object({ name: z.string().trim().min(2).max(40), description: z.string().max(300).optional(), sortOrder: z.number().int().default(0) });
router.post('/categories', validate(categorySchema), async (req, res) => {
  const category = await Category.create({ ...req.valid, slug: slugify(req.valid.name) });
  res.status(201).json({ category });
});
router.put('/categories/:id', validate(categorySchema), async (req, res) => {
  const category = await Category.findByIdAndUpdate(req.params.id, { ...req.valid, slug: slugify(req.valid.name) }, { returnDocument: 'after' });
  if (!category) throw notFound();
  res.json({ category });
});
router.delete('/categories/:id', async (req, res) => {
  if (await Product.exists({ category: req.params.id, active: true })) throw badRequest('Move or remove the products in this category first');
  await Category.deleteOne({ _id: req.params.id });
  res.json({ ok: true });
});

// ---------- Coupons ----------
const couponSchema = z
  .object({
    code: z.string().trim().min(3).max(20).regex(/^[A-Za-z0-9]+$/, 'Letters and numbers only'),
    description: z.string().max(120).optional(),
    type: z.enum(['percent', 'flat']),
    value: z.number().min(1),
    minOrder: z.number().min(0).default(0),
    maxDiscount: z.number().min(0).default(0),
    startsAt: z.coerce.date().optional(),
    expiresAt: z.coerce.date().optional(),
    usageLimit: z.number().int().min(0).default(0),
    perUserLimit: z.number().int().min(0).default(1),
    active: z.boolean().default(true),
  })
  .refine((c) => c.type !== 'percent' || c.value <= 90, { message: 'Percent discount must be 90 or less', path: ['value'] });

router.get('/coupons', async (_req, res) => res.json({ coupons: await Coupon.find().sort({ createdAt: -1 }) }));
router.post('/coupons', validate(couponSchema), async (req, res) => res.status(201).json({ coupon: await Coupon.create(req.valid) }));
router.put('/coupons/:id', validate(couponSchema), async (req, res) => {
  const coupon = await Coupon.findByIdAndUpdate(req.params.id, req.valid, { returnDocument: 'after' });
  if (!coupon) throw notFound();
  res.json({ coupon });
});
router.delete('/coupons/:id', async (req, res) => {
  await Coupon.updateOne({ _id: req.params.id }, { active: false });
  res.json({ ok: true });
});

// ---------- Orders ----------
router.get('/orders', async (req, res) => {
  await sweepExpiredOrders();
  const filter = {};
  if (ORDER_STATUSES.includes(req.query.status)) filter.status = req.query.status;
  if (req.query.q) filter.orderNumber = { $regex: `^${String(req.query.q).toUpperCase().replace(/[^A-Z0-9]/g, '')}` };
  const page = Math.max(1, Number(req.query.page) || 1);
  const [orders, total] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1 }).skip((page - 1) * 25).limit(25).populate('user', 'name email phone').lean(),
    Order.countDocuments(filter),
  ]);
  res.json({ orders, total, page, pages: Math.ceil(total / 25) });
});

router.get('/orders/:id', async (req, res) => {
  const order = await Order.findById(req.params.id).populate('user', 'name email phone');
  if (!order) throw notFound();
  const notifications = await Notification.find({ order: order._id }).sort({ createdAt: 1 }).lean();
  res.json({ order, notifications });
});

router.post('/orders/:id/status', validate(z.object({ status: z.enum(ORDER_STATUSES), note: z.string().max(200).optional() })), async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) throw notFound();
  res.json({ order: await advanceOrder(order, req.valid.status, req.valid.note) });
});

// ---------- Customers ----------
router.get('/customers', async (_req, res) => {
  const customers = await User.aggregate([
    { $match: { role: 'customer' } },
    { $lookup: { from: 'orders', localField: '_id', foreignField: 'user', as: 'orders', pipeline: [{ $match: { status: { $nin: ['pending_payment', 'cancelled'] } } }, { $project: { total: '$pricing.total' } }] } },
    { $project: { name: 1, email: 1, phone: 1, blocked: 1, createdAt: 1, orderCount: { $size: '$orders' }, spent: { $sum: '$orders.total' } } },
    { $sort: { spent: -1, createdAt: -1 } },
  ]);
  res.json({ customers });
});

router.patch('/customers/:id', validate(z.object({ blocked: z.boolean() })), async (req, res) => {
  const user = await User.findOneAndUpdate({ _id: req.params.id, role: 'customer' }, { blocked: req.valid.blocked, $inc: { tokenVersion: 1 } }, { returnDocument: 'after' });
  if (!user) throw notFound();
  res.json({ ok: true });
});

router.get('/notifications', async (_req, res) => {
  res.json({ notifications: await Notification.find().sort({ createdAt: -1 }).limit(100).lean() });
});

export default router;
