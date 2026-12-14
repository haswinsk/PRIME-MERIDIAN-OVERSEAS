import jwt from 'jsonwebtoken';
import { User } from '../models/index.js';
import { HttpError } from './http.js';

const ttl = 60 * 60 * 3;
const issuer = 'prime-meridian-overseas';
const audience = 'meridian-customer-workspace';
const name = config => config.cookieSecure ? '__Host-meridian-session' : 'meridian-session';
const flags = config => ({ httpOnly: true, secure: config.cookieSecure, sameSite: config.cookieSameSite, path: '/' });

export function clearSession(res, config) { res.clearCookie(name(config), flags(config)); }

export function issueSession(res, user, config) {
  const token = jwt.sign({ ver: user.tokenVersion || 0 }, config.jwtSecret, { subject: String(user._id), expiresIn: ttl, issuer, audience, algorithm: 'HS256' });
  res.cookie(name(config), token, { ...flags(config), maxAge: ttl * 1000 });
}

export function publicUser(user) {
  return { _id: user._id, name: user.name, email: user.email, phone: user.phone, role: user.role, active: user.active, createdAt: user.createdAt };
}

export function readSession(config, role = null, required = true) {
  return async (req, res, next) => {
    const token = req.cookies[name(config)];
    let payload;
    try {
      if (token) payload = jwt.verify(token, config.jwtSecret, { issuer, audience, algorithms: ['HS256'] });
    } catch { clearSession(res, config); }
    if (payload && typeof payload === 'object' && /^[a-f0-9]{24}$/i.test(payload.sub)) {
      const user = await User.findById(payload.sub).select('+tokenVersion');
      if (user?.active && user.tokenVersion === payload.ver) req.user = user;
      else clearSession(res, config);
    }
    if (!req.user && required) throw new HttpError(401, 'Sign in to continue.');
    if (req.user && role && req.user.role !== role) throw new HttpError(403, 'This account cannot access this workspace.');
    next();
  };
}