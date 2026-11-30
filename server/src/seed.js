// npm run seed — wipes the database named in MONGO_URI and fills it with demo data.
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { config } from './config.js';
import { User } from './models/User.js';
import { Product } from './models/Product.js';
import { Category } from './models/Category.js';
import { Coupon } from './models/Coupon.js';
import { Order } from './models/Order.js';
import { Counter, Notification, CouponUse } from './models/Misc.js';
import { gstRateFor, gstIncluded } from './services/pricing.js';

export const DEMO = {
  admin: { email: 'admin@saanjh.test', password: 'SaanjhAdmin#2026' },
  customer: { email: 'priya@saanjh.test', password: 'SaanjhDemo#2026' },
};

const COLORS = {
  Indigo: '#33407a', Rust: '#b4532a', Ivory: '#efe7d6', Black: '#1d1d1f', Mustard: '#d1a124', Sage: '#8fa58a',
  Maroon: '#6e1f2c', Teal: '#1f6f6c', Blush: '#e8b4b0', Olive: '#6b6b2f', White: '#f7f7f5', Navy: '#1f2a44', Beige: '#d8c3a5',
};

const CATEGORIES = [
  ['Kurtas', 'Everyday and festive kurtas in handblock prints and soft cottons'],
  ['Sarees', 'Handloom and printed sarees for every occasion'],
  ['Dresses', 'Easy, breathable dresses with Indian craft details'],
  ['Co-ord Sets', 'Matching sets you can wear together or apart'],
  ['Shirts', 'Linen and cotton shirts for men'],
  ['Accessories', 'Dupattas, stoles and bags to finish the look'],
];

// [name, category, gender, price, mrp, fabric, colours, sizes, tags, featured]
const PRODUCTS = [
  ['Indigo Dabu Print Straight Kurta', 'Kurtas', 'women', 1499, 2199, 'Cotton', ['Indigo', 'Rust'], ['XS', 'S', 'M', 'L', 'XL'], ['dabu', 'handblock', 'office'], true],
  ['Mustard Chanderi Festive Kurta', 'Kurtas', 'women', 2299, 3299, 'Chanderi silk', ['Mustard', 'Maroon'], ['S', 'M', 'L', 'XL'], ['festive', 'zari'], true],
  ['Sage Mulmul A-Line Kurta', 'Kurtas', 'women', 1199, 1599, 'Mulmul cotton', ['Sage', 'Ivory'], ['XS', 'S', 'M', 'L', 'XL', 'XXL'], ['summer', 'everyday'], false],
  ['Black Kalamkari Anarkali Kurta', 'Kurtas', 'women', 2799, 3999, 'Cotton', ['Black'], ['S', 'M', 'L', 'XL'], ['kalamkari', 'festive'], false],
  ['Ivory Chikankari Short Kurta', 'Kurtas', 'women', 1899, 2499, 'Cotton', ['Ivory', 'Blush'], ['XS', 'S', 'M', 'L'], ['chikankari', 'lucknow'], true],
  ['Rust Ajrakh Men Kurta', 'Kurtas', 'men', 1699, 2299, 'Cotton', ['Rust', 'Indigo'], ['S', 'M', 'L', 'XL', 'XXL'], ['ajrakh', 'handblock'], true],
  ['Ivory Linen Mandarin Kurta', 'Kurtas', 'men', 1999, 2799, 'Linen', ['Ivory', 'Sage'], ['M', 'L', 'XL', 'XXL'], ['linen', 'wedding'], false],
  ['Maroon Banarasi Silk Saree', 'Sarees', 'women', 6499, 8999, 'Banarasi silk', ['Maroon', 'Teal'], ['Free'], ['wedding', 'zari', 'banarasi'], true],
  ['Indigo Handloom Cotton Saree', 'Sarees', 'women', 2499, 3299, 'Handloom cotton', ['Indigo', 'Mustard'], ['Free'], ['handloom', 'office'], false],
  ['Sage Linen Saree with Tassels', 'Sarees', 'women', 3299, 4499, 'Linen', ['Sage', 'Blush'], ['Free'], ['linen', 'summer'], false],
  ['Black Bandhani Georgette Saree', 'Sarees', 'women', 2899, 3999, 'Georgette', ['Black', 'Maroon'], ['Free'], ['bandhani', 'party'], false],
  ['Blush Tiered Maxi Dress', 'Dresses', 'women', 1799, 2499, 'Cotton voile', ['Blush', 'Ivory'], ['XS', 'S', 'M', 'L', 'XL'], ['maxi', 'vacation'], true],
  ['Teal Block Print Wrap Dress', 'Dresses', 'women', 1599, 2199, 'Cotton', ['Teal', 'Indigo'], ['S', 'M', 'L', 'XL'], ['wrap', 'handblock'], false],
  ['Mustard Smocked Midi Dress', 'Dresses', 'women', 1399, 1899, 'Rayon', ['Mustard', 'Sage'], ['XS', 'S', 'M', 'L'], ['midi', 'everyday'], false],
  ['Indigo Shibori Shirt Dress', 'Dresses', 'women', 1899, 2599, 'Cotton', ['Indigo'], ['S', 'M', 'L', 'XL'], ['shibori', 'office'], false],
  ['Rust Kurta & Palazzo Co-ord', 'Co-ord Sets', 'women', 2499, 3499, 'Cotton', ['Rust', 'Olive'], ['XS', 'S', 'M', 'L', 'XL'], ['co-ord', 'festive'], true],
  ['Ivory Linen Shirt & Pant Set', 'Co-ord Sets', 'women', 2999, 3999, 'Linen', ['Ivory', 'Beige'], ['S', 'M', 'L', 'XL'], ['linen', 'resort'], false],
  ['Black Printed Lounge Co-ord', 'Co-ord Sets', 'women', 1699, 2299, 'Modal', ['Black', 'Navy'], ['S', 'M', 'L', 'XL', 'XXL'], ['lounge', 'travel'], false],
  ['White Pure Linen Shirt', 'Shirts', 'men', 1799, 2499, 'Linen', ['White', 'Beige', 'Sage'], ['S', 'M', 'L', 'XL', 'XXL'], ['linen', 'summer'], true],
  ['Navy Indigo-Dyed Oxford Shirt', 'Shirts', 'men', 1499, 1999, 'Cotton oxford', ['Navy', 'Indigo'], ['M', 'L', 'XL', 'XXL'], ['office', 'indigo'], false],
  ['Olive Mandarin Collar Short Kurta Shirt', 'Shirts', 'men', 1299, 1799, 'Cotton', ['Olive', 'Black'], ['S', 'M', 'L', 'XL'], ['casual'], false],
  ['Maroon Bandhani Silk Dupatta', 'Accessories', 'women', 999, 1499, 'Art silk', ['Maroon', 'Mustard'], ['Free'], ['dupatta', 'bandhani'], false],
  ['Indigo Ajrakh Cotton Stole', 'Accessories', 'unisex', 699, 999, 'Cotton', ['Indigo', 'Rust'], ['Free'], ['stole', 'ajrakh'], false],
  ['Beige Jute Tote with Block Print', 'Accessories', 'unisex', 899, 1199, 'Jute', ['Beige'], ['Free'], ['bag', 'eco'], false],
];

const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const pick = (arr) => arr[rand(0, arr.length - 1)];

function describe(name, fabric, tags) {
  return `${name} in ${fabric.toLowerCase()}, made in small batches with artisan partners across India. ` +
    `Relaxed fit, breathable fabric and finished seams for everyday comfort. ` +
    `Care: gentle hand wash in cold water, dry in shade, iron on reverse. ` +
    `Natural dyes may vary slightly from piece to piece, which is part of the craft. Tags: ${tags.join(', ')}.`;
}

export async function seed({ withOrders = true } = {}) {
  await Promise.all([User, Product, Category, Coupon, Order, Counter, Notification, CouponUse].map((m) => m.deleteMany({})));
  await Product.syncIndexes();

  const cats = {};
  for (const [i, [name, description]] of CATEGORIES.entries()) {
    cats[name] = await Category.create({ name, slug: slugify(name), description, sortOrder: i });
  }

  const products = [];
  for (const [name, cat, gender, price, mrp, fabric, colors, sizes, tags, featured] of PRODUCTS) {
    const code = name.split(/\s+/).map((w) => w[0]).join('').toUpperCase().slice(0, 5);
    const variants = colors.flatMap((color) =>
      sizes.map((size) => ({ sku: `SJ-${code}-${color.slice(0, 3).toUpperCase()}-${size}`, size, color, colorHex: COLORS[color], stock: rand(0, 25) < 2 ? rand(0, 3) : rand(4, 30) })),
    );
    products.push(
      await Product.create({
        name, slug: slugify(name), description: describe(name, fabric, tags), category: cats[cat]._id, gender, price, mrp,
        images: [], fabric, tags, variants, featured, weightKg: cat === 'Sarees' ? 0.7 : 0.4,
        // Spread "created" dates so "newest" sort looks natural.
        createdAt: new Date(Date.now() - rand(1, 60) * 86400000),
      }),
    );
  }

  const admin = await User.create({ name: 'Store Admin', email: DEMO.admin.email, phone: '9876500001', role: 'admin', passwordHash: await bcrypt.hash(DEMO.admin.password, 10) });
  const priya = await User.create({
    name: 'Priya Sharma', email: DEMO.customer.email, phone: '9876500002', passwordHash: await bcrypt.hash(DEMO.customer.password, 10),
    addresses: [{ name: 'Priya Sharma', phone: '9876500002', line1: '42, 3rd Cross, Indiranagar', line2: 'Near 100 Feet Road', city: 'Bengaluru', state: 'Karnataka', pincode: '560038', isDefault: true }],
  });

  const day = 86400000;
  await Coupon.create([
    { code: 'WELCOME10', description: '10% off your first order (up to ₹300)', type: 'percent', value: 10, maxDiscount: 300, minOrder: 999, perUserLimit: 1 },
    { code: 'FLAT250', description: '₹250 off on orders above ₹2,499', type: 'flat', value: 250, minOrder: 2499, perUserLimit: 3 },
    { code: 'FESTIVE20', description: '20% off festive wear (up to ₹1,000), first 100 orders', type: 'percent', value: 20, maxDiscount: 1000, minOrder: 1999, usageLimit: 100, perUserLimit: 1, expiresAt: new Date(Date.now() + 30 * day) },
    { code: 'MONSOON15', description: 'Expired monsoon sale', type: 'percent', value: 15, expiresAt: new Date(Date.now() - 10 * day) },
  ]);

  if (withOrders) await seedOrders(products, [priya], admin);
  return { admin, priya, products, cats };
}

// ~45 past orders over the last 30 days so the admin dashboard has real numbers to show.
async function seedOrders(products, customers) {
  const names = ['Ananya Rao', 'Rohit Verma', 'Meera Iyer', 'Arjun Nair', 'Sneha Kulkarni', 'Kabir Singh', 'Divya Menon', 'Farhan Ali'];
  const cities = [['Bengaluru', 'Karnataka', '560066'], ['Mumbai', 'Maharashtra', '400050'], ['Pune', 'Maharashtra', '411001'], ['Chennai', 'Tamil Nadu', '600017'], ['Hyderabad', 'Telangana', '500034'], ['New Delhi', 'Delhi', '110017']];
  const pool = [...customers];
  for (const [i, n] of names.entries()) {
    pool.push(await User.create({ name: n, email: `${slugify(n)}@example.test`, phone: `98765${String(10010 + i)}`, passwordHash: 'seeded-no-login', createdAt: new Date(Date.now() - rand(5, 60) * 86400000) }));
  }

  const statuses = ['delivered', 'delivered', 'delivered', 'delivered', 'shipped', 'packed', 'confirmed', 'cancelled'];
  for (let i = 0; i < 45; i += 1) {
    const user = pick(pool);
    const createdAt = new Date(Date.now() - rand(0, 29) * 86400000 - rand(0, 86399) * 1000);
    const items = [];
    for (let k = 0; k < rand(1, 3); k += 1) {
      const p = pick(products);
      const v = pick(p.variants);
      if (items.some((x) => x.sku === v.sku)) continue;
      const qty = rand(1, 2);
      items.push({ product: p._id, name: p.name, sku: v.sku, size: v.size, color: v.color, image: '', price: p.price, qty, lineTotal: p.price * qty });
    }
    const subtotal = items.reduce((s, x) => s + x.lineTotal, 0);
    const shipping = subtotal >= config.freeShippingAbove ? 0 : config.shippingFee;
    const cod = Math.random() < 0.3;
    const total = subtotal + shipping + (cod ? config.codFee : 0);
    const gst = items.reduce((s, x) => s + gstIncluded(x.lineTotal, gstRateFor(x.price)), 0);
    const status = pick(statuses);
    const [city, state, pincode] = pick(cities);
    const seq = (await Counter.findOneAndUpdate({ _id: 'order' }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: 'after' })).seq;
    const inv = (await Counter.findOneAndUpdate({ _id: 'invoice' }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: 'after' })).seq;
    const shipped = ['shipped', 'delivered'].includes(status);
    await Order.create({
      orderNumber: `SJ${100000 + seq}`, user: user._id, items,
      shippingAddress: { name: user.name, phone: user.phone, line1: `${rand(1, 200)}, Main Road`, city, state, pincode },
      pricing: { subtotal, discount: 0, shipping, codFee: cod ? config.codFee : 0, total, gst: Math.round(gst * 100) / 100 },
      paymentMethod: cod ? 'cod' : 'online',
      payment: { status: status === 'cancelled' ? (cod ? 'cod' : 'refunded') : cod && status !== 'delivered' ? 'cod' : 'paid', provider: cod ? undefined : 'test', paidAt: createdAt },
      status, stockReleased: status === 'cancelled',
      history: [{ status: 'confirmed', note: 'Order placed', at: createdAt }, ...(status !== 'confirmed' ? [{ status, at: new Date(createdAt.getTime() + 2 * 86400000) }] : [])],
      shipment: shipped ? { provider: 'test', awb: `SRTEST${String(70000000 + seq)}`, courier: 'Test Courier', events: [{ status: 'Picked up by courier', location: 'Bengaluru', at: new Date(createdAt.getTime() + 86400000) }] } : undefined,
      invoiceNumber: `INV-${createdAt.getFullYear()}-${String(inv).padStart(6, '0')}`,
      createdAt, updatedAt: createdAt,
    });
  }
}

// Run directly: node src/seed.js
if (import.meta.url === `file://${process.argv[1]}`) {
  await mongoose.connect(config.mongoUri);
  await seed();
  console.log(`Seeded ${PRODUCTS.length} products. Logins are listed in README.md.`);
  await mongoose.disconnect();
}
