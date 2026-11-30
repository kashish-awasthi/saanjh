import mongoose from 'mongoose';
import { createApp } from './app.js';
import { config, paymentsLive, shippingLive } from './config.js';
import { startJobs } from './jobs.js';

if (config.isProd && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)) {
  console.error('JWT_SECRET must be set to a long random value in production (openssl rand -hex 32)');
  process.exit(1);
}

await mongoose.connect(config.mongoUri);
const app = createApp();
const server = app.listen(config.port, () => {
  console.log(`Saanjh API on http://localhost:${config.port}`);
  console.log(`Payments: ${paymentsLive() ? 'Razorpay LIVE keys' : 'test mode'} | Shipping: ${shippingLive() ? 'Shiprocket' : 'test mode'}`);
});
startJobs();

// Finish in-flight requests before exiting (PM2 restarts, deploys).
for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    server.close(async () => {
      await mongoose.disconnect();
      process.exit(0);
    });
  });
}
