import { Router } from 'express';
import { z } from 'zod';
import { Product } from '../models/Product.js';
import { Category } from '../models/Category.js';
import { validate } from '../middleware/validate.js';
import { notFound } from '../lib/errors.js';
import { checkPincode } from '../services/shipping.js';

const router = Router();

router.get('/categories', async (_req, res) => {
  const categories = await Category.find().sort({ sortOrder: 1, name: 1 }).lean();
  const counts = await Product.aggregate([{ $match: { active: true } }, { $group: { _id: '$category', n: { $sum: 1 } } }]);
  const byId = new Map(counts.map((c) => [String(c._id), c.n]));
  res.json({ categories: categories.map((c) => ({ ...c, productCount: byId.get(String(c._id)) || 0 })) });
});

const csv = z.string().optional().transform((s) => (s ? s.split(',').map((x) => x.trim()).filter(Boolean) : []));
const listSchema = z.object({
  q: z.string().trim().max(80).optional(),
  category: z.string().optional(), // slug
  gender: z.enum(['women', 'men', 'unisex']).optional(),
  sizes: csv,
  colors: csv,
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  inStock: z.enum(['1', 'true']).optional(),
  featured: z.enum(['1', 'true']).optional(),
  sort: z.enum(['newest', 'price_asc', 'price_desc', 'popular', 'discount']).default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(48).default(12),
});

const SORTS = {
  newest: { createdAt: -1 },
  price_asc: { price: 1 },
  price_desc: { price: -1 },
  popular: { soldCount: -1 },
  discount: { discountPct: -1 },
};

// GET /api/products?q=kurta&category=kurtas&sizes=M,L&colors=Indigo&minPrice=500&sort=price_asc&page=2
router.get('/products', validate(listSchema, 'query'), async (req, res) => {
  const f = req.valid;
  const match = { active: true };
  if (f.category) {
    const cat = await Category.findOne({ slug: f.category }).lean();
    match.category = cat ? cat._id : null;
  }
  if (f.gender) match.gender = { $in: [f.gender, 'unisex'] };
  if (f.q) match.$text = { $search: f.q };
  if (f.minPrice != null || f.maxPrice != null) {
    match.price = {};
    if (f.minPrice != null) match.price.$gte = f.minPrice;
    if (f.maxPrice != null) match.price.$lte = f.maxPrice;
  }
  if (f.featured) match.featured = true;
  // A product matches the size/colour filter only if ONE variant has that size AND colour AND (optionally) stock.
  const variantMatch = {};
  if (f.sizes.length) variantMatch.size = { $in: f.sizes };
  if (f.colors.length) variantMatch.color = { $in: f.colors };
  if (f.inStock) variantMatch.stock = { $gt: 0 };
  if (Object.keys(variantMatch).length) match.variants = { $elemMatch: variantMatch };

  const pipeline = [
    { $match: match },
    { $addFields: { discountPct: { $cond: [{ $gt: ['$mrp', 0] }, { $divide: [{ $subtract: ['$mrp', '$price'] }, '$mrp'] }, 0] } } },
    {
      $facet: {
        items: [
          { $sort: f.q && f.sort === 'newest' ? { score: { $meta: 'textScore' } } : { ...SORTS[f.sort], _id: 1 } },
          { $skip: (f.page - 1) * f.limit },
          { $limit: f.limit },
          { $lookup: { from: 'categories', localField: 'category', foreignField: '_id', as: 'category', pipeline: [{ $project: { name: 1, slug: 1 } }] } },
          { $unwind: '$category' },
          { $project: { description: 0 } },
        ],
        total: [{ $count: 'n' }],
      },
    },
  ];
  const [{ items, total }] = await Product.aggregate(pipeline);
  const n = total[0]?.n || 0;
  res.json({ items, total: n, page: f.page, pages: Math.ceil(n / f.limit) });
});

// Values for the filter sidebar (all sizes/colours that exist, price range).
router.get('/products/facets', async (_req, res) => {
  const [facets] = await Product.aggregate([
    { $match: { active: true } },
    {
      $facet: {
        sizes: [{ $unwind: '$variants' }, { $group: { _id: '$variants.size' } }],
        colors: [{ $unwind: '$variants' }, { $group: { _id: '$variants.color', hex: { $first: '$variants.colorHex' } } }, { $sort: { _id: 1 } }],
        price: [{ $group: { _id: null, min: { $min: '$price' }, max: { $max: '$price' } } }],
      },
    },
  ]);
  const order = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Free'];
  res.json({
    sizes: facets.sizes.map((s) => s._id).sort((a, b) => order.indexOf(a) - order.indexOf(b)),
    colors: facets.colors.map((c) => ({ name: c._id, hex: c.hex })),
    price: facets.price[0] ? { min: facets.price[0].min, max: facets.price[0].max } : { min: 0, max: 0 },
  });
});

// Used by Next.js to pre-render product pages and build the sitemap.
router.get('/products/slugs', async (_req, res) => {
  const items = await Product.find({ active: true }, { slug: 1, updatedAt: 1 }).lean();
  res.json({ items });
});

router.get('/products/:slug', async (req, res) => {
  const product = await Product.findOne({ slug: req.params.slug, active: true }).populate('category', 'name slug');
  if (!product) throw notFound('Product not found');
  const related = await Product.find({ category: product.category._id, active: true, _id: { $ne: product._id } })
    .sort({ soldCount: -1 })
    .limit(4)
    .select('-description')
    .lean({ virtuals: true });
  res.json({ product, related });
});

router.get('/pincode/:pincode', async (req, res) => {
  res.json(await checkPincode(req.params.pincode));
});

export default router;
