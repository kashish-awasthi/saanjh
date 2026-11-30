// Entry point for Vercel (serverless). Each request runs the same Express app as the VPS
// build; the database connection is created once and reused while the function stays warm.
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { config } from '../src/config.js';

const app = createApp();
let connecting = null;

export default async function handler(req, res) {
  if (mongoose.connection.readyState !== 1) {
    connecting ||= mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 8000, maxPoolSize: 5 }).catch((err) => {
      connecting = null;
      throw err;
    });
    await connecting;
  }
  return app(req, res);
}
