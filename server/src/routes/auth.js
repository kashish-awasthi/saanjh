import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { User } from '../models/User.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, issueToken, clearToken } from '../middleware/auth.js';
import { unauthorized, badRequest } from '../lib/errors.js';
import { config } from '../config.js';

const router = Router();

// 10 login/register attempts per 15 minutes per IP slows down password guessing.
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: config.isProd ? 10 : 1000, standardHeaders: true, legacyHeaders: false });

const phone = z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit Indian mobile number');
const password = z.string().min(8, 'Password must be at least 8 characters').max(72);

const registerSchema = z.object({
  name: z.string().trim().min(2).max(60),
  email: z.email().max(120),
  phone,
  password,
});

router.post('/register', authLimiter, validate(registerSchema), async (req, res) => {
  const { name, email, phone: ph, password: pw } = req.valid;
  const user = await User.create({ name, email, phone: ph, passwordHash: await bcrypt.hash(pw, 10) });
  issueToken(res, user);
  res.status(201).json({ user: user.toPublic() });
});

const loginSchema = z.object({ email: z.email(), password: z.string().min(1) });

router.post('/login', authLimiter, validate(loginSchema), async (req, res) => {
  const user = await User.findOne({ email: req.valid.email.toLowerCase() }).select('+passwordHash');
  // Same message for "no such email" and "wrong password", so attackers can't discover accounts.
  const ok = user && (await bcrypt.compare(req.valid.password, user.passwordHash));
  if (!ok) throw unauthorized('Wrong email or password');
  if (user.blocked) throw unauthorized('This account has been blocked. Please contact support.');
  issueToken(res, user);
  res.json({ user: user.toPublic() });
});

router.post('/logout', (req, res) => {
  clearToken(res);
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => res.json({ user: req.user.toPublic() }));

const profileSchema = z.object({ name: z.string().trim().min(2).max(60).optional(), phone: phone.optional(), notifyWhatsapp: z.boolean().optional() });
router.patch('/me', requireAuth, validate(profileSchema), async (req, res) => {
  Object.assign(req.user, req.valid);
  await req.user.save();
  res.json({ user: req.user.toPublic() });
});

router.post('/change-password', requireAuth, validate(z.object({ current: z.string(), next: password })), async (req, res) => {
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!(await bcrypt.compare(req.valid.current, user.passwordHash))) throw badRequest('Current password is wrong');
  user.passwordHash = await bcrypt.hash(req.valid.next, 10);
  user.tokenVersion += 1; // logs out every other device
  await user.save();
  issueToken(res, user);
  res.json({ ok: true });
});

export const addressSchema = z.object({
  name: z.string().trim().min(2).max(60),
  phone,
  line1: z.string().trim().min(3).max(120),
  line2: z.string().trim().max(120).optional().default(''),
  city: z.string().trim().min(2).max(60),
  state: z.string().trim().min(2).max(60),
  pincode: z.string().trim().regex(/^[1-9]\d{5}$/, 'Enter a valid 6-digit pincode'),
  isDefault: z.boolean().optional().default(false),
});

router.post('/addresses', requireAuth, validate(addressSchema), async (req, res) => {
  if (req.user.addresses.length >= 5) throw badRequest('You can save up to 5 addresses');
  const makeDefault = req.valid.isDefault || req.user.addresses.length === 0;
  if (makeDefault) req.user.addresses.forEach((a) => (a.isDefault = false));
  req.user.addresses.push({ ...req.valid, isDefault: makeDefault });
  await req.user.save();
  res.status(201).json({ addresses: req.user.addresses });
});

router.delete('/addresses/:id', requireAuth, async (req, res) => {
  req.user.addresses.pull({ _id: req.params.id });
  if (req.user.addresses.length && !req.user.addresses.some((a) => a.isDefault)) req.user.addresses[0].isDefault = true;
  await req.user.save();
  res.json({ addresses: req.user.addresses });
});

export default router;
