import cron from 'node-cron';
import { expireUnpaidOrders } from './services/orders.js';
import { Product } from './models/Product.js';
import { User } from './models/User.js';
import { notifyAdmin } from './services/notify.js';
import { config } from './config.js';

export function startJobs() {
  // Every 5 minutes: cancel online orders not paid within the payment window, freeing their stock.
  cron.schedule('*/5 * * * *', async () => {
    const n = await expireUnpaidOrders();
    if (n) console.log(`[jobs] cancelled ${n} unpaid order(s)`);
  });

  // Every day at 9 AM IST: email the admins a list of variants that are running out.
  cron.schedule(
    '0 9 * * *',
    async () => {
      const rows = await Product.aggregate([
        { $match: { active: true } },
        { $unwind: '$variants' },
        { $match: { 'variants.stock': { $lte: config.lowStockThreshold } } },
        { $project: { _id: 0, line: { $concat: ['$name', ' – ', '$variants.size', '/', '$variants.color', ': ', { $toString: '$variants.stock' }, ' left'] } } },
      ]);
      if (!rows.length) return;
      const admins = await User.find({ role: 'admin' }, 'email').lean();
      const text = `These items are low on stock:\n${rows.map((r) => `• ${r.line}`).join('\n')}`;
      for (const a of admins) await notifyAdmin('low_stock', text, a.email);
    },
    { timezone: 'Asia/Kolkata' },
  );
}
