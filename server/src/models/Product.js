import mongoose from 'mongoose';

// One product (e.g. "Indigo Block-Print Kurta") has many variants (size + colour),
// and stock is tracked per variant SKU, because "M / Indigo" can sell out while "L" has stock.
const variantSchema = new mongoose.Schema(
  {
    sku: { type: String, required: true },
    size: { type: String, required: true },
    color: { type: String, required: true },
    colorHex: { type: String, default: '#888888' },
    stock: { type: Number, required: true, min: 0, default: 0 },
  },
  { _id: false },
);

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true },
    description: { type: String, default: '' },
    category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
    gender: { type: String, enum: ['women', 'men', 'unisex'], default: 'unisex' },
    price: { type: Number, required: true, min: 0 }, // selling price in rupees, GST inclusive
    mrp: { type: Number, required: true, min: 0 },
    images: [String],
    fabric: String,
    tags: [String],
    variants: { type: [variantSchema], validate: (v) => v.length > 0 },
    featured: { type: Boolean, default: false },
    active: { type: Boolean, default: true },
    soldCount: { type: Number, default: 0 },
    // Shipping weight in kg, sent to the courier.
    weightKg: { type: Number, default: 0.4 },
  },
  { timestamps: true },
);

productSchema.index({ name: 'text', description: 'text', tags: 'text', fabric: 'text' });
productSchema.index({ category: 1, active: 1, price: 1 });
productSchema.index({ 'variants.sku': 1 }, { unique: true });

productSchema.virtual('totalStock').get(function totalStock() {
  return this.variants.reduce((sum, v) => sum + v.stock, 0);
});
productSchema.set('toJSON', { virtuals: true });

export const Product = mongoose.model('Product', productSchema);
