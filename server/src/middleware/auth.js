import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { User } from '../models/User.js';
import { unauthorized, forbidden } from '../lib/errors.js';

export const COOKIE = 'saanjh_token';

export function issueToken(res, user) {
  const token = jwt.sign({ sub: String(user._id), role: user.role, v: user.tokenVersion }, config.jwtSecret, {
    expiresIn: '7d',
  });
  // httpOnly: JavaScript in the browser cannot read it, so an XSS bug cannot steal the session.
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.isProd,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
  return token;
}

export function clearToken(res) {
  res.clearCookie(COOKIE, { path: '/' });
}

async function loadUser(req) {
  // Cookie for the website; Bearer header also accepted for Postman / mobile clients.
  const header = req.headers.authorization;
  const token = req.cookies?.[COOKIE] || (header?.startsWith('Bearer ') ? header.slice(7) : null);
  if (!token) return null;
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    const user = await User.findById(payload.sub);
    // tokenVersion lets "log out everywhere" and blocking a customer invalidate old tokens.
    if (!user || user.blocked || user.tokenVersion !== payload.v) return null;
    return user;
  } catch {
    return null;
  }
}

export async function optionalAuth(req, _res, next) {
  req.user = await loadUser(req);
  next();
}

export async function requireAuth(req, _res, next) {
  req.user = await loadUser(req);
  if (!req.user) return next(unauthorized());
  next();
}

export const requireAdmin = [
  requireAuth,
  (req, _res, next) => (req.user.role === 'admin' ? next() : next(forbidden('Admins only'))),
];
