import { Product } from '../models/Product.js';
import { conflict } from '../lib/errors.js';

// Reserve stock for every line, or none of them.
//
// Each decrement is a single atomic MongoDB update that only matches if the variant
// still has enough stock ("stock >= qty"). Two customers buying the last unit at the
// same moment: exactly one update matches, the other gets modifiedCount 0 and fails.
// If a later line fails we put back the earlier ones, so a failed order never holds stock.
export async function reserveStock(lines) {
  const done = [];
  for (const line of lines) {
    const res = await Product.updateOne(
      { _id: line.product, active: true, variants: { $elemMatch: { sku: line.sku, stock: { $gte: line.qty } } } },
      { $inc: { 'variants.$.stock': -line.qty, soldCount: line.qty } },
    );
    if (res.modifiedCount !== 1) {
      await releaseStock(done);
      throw conflict(`Sorry, ${line.name} (${line.size}, ${line.color}) just sold out or has fewer pieces left`, {
        sku: line.sku,
      });
    }
    done.push(line);
  }
}

export async function releaseStock(lines) {
  for (const line of lines) {
    await Product.updateOne(
      { _id: line.product },
      { $inc: { 'variants.$[v].stock': line.qty, soldCount: -line.qty } },
      { arrayFilters: [{ 'v.sku': line.sku }] },
    );
  }
}
