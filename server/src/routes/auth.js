import { Router } from 'express';
import bcrypt from 'bcrypt';
import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { User } from '../models/index.js';
import { HttpError, limiter, parse } from '../middleware/http.js';
import { clearSession, issueSession, publicUser, readSession } from '../middleware/session.js';
import { email, name, password } from '../utils/validation.js';
import { audit } from '../services/records.js';

const fingerprint = value => createHash('sha256').update(value).digest('hex');
const register = z.strictObject({ name, email, password });
const login = z.strictObject({ email, password: z.string().min(1).refine(value => Buffer.byteLength(value) <= 72, 'Password is too long.') });
const forgot = z.strictObject({ email });
const reset = z.strictObject({ token: z.string().regex(/^[a-zA-Z0-9_-]{43}$/), password });
const resetMessage = 'If an active account matches that address, password reset instructions will be sent.';

export function authRoutes(config, mail, dummyHash) {
  const router = Router();
  const signInLimit = limiter(18, 15 * 60_000);
  router.post('/register', limiter(8, 60 * 60_000), async (req, res) => {
    const input = parse(register, req.body);
    const user = await User.create({ name: input.name, email: input.email, role: 'customer', passwordHash: await bcrypt.hash(input.password, config.passwordCost) });
    issueSession(res, user, config);
    await audit('Customer account created', undefined, user._id);
    res.status(201).json(publicUser(user));
  });

  const signIn = role => async (req, res) => {
    const input = parse(login, req.body);
    const user = await User.findOne({ email: input.email, role }).select('+passwordHash +tokenVersion');
    const valid = await bcrypt.compare(input.password, user?.passwordHash ?? dummyHash);
    if (!valid || !user?.active) throw new HttpError(401, 'The email or password is incorrect, or this account is unavailable.');
    issueSession(res, user, config);
    await audit(role === 'admin' ? 'Staff sign-in' : 'Customer sign-in', undefined, user._id);
    res.json(publicUser(user));
  };
  router.post('/login', signInLimit, signIn('customer'));
  router.post('/admin-login', signInLimit, signIn('admin'));
  router.get('/session', readSession(config), (req, res) => res.json(publicUser(req.user)));
  router.post('/logout', readSession(config, null, false), async (req, res) => {
    if (req.user) await User.updateOne({ _id: req.user._id }, { $inc: { tokenVersion: 1 } });
    clearSession(res, config);
    res.status(204).end();
  });

  router.post('/forgot-password', limiter(6, 60 * 60_000), async (req, res) => {
    const input = parse(forgot, req.body);
    if (!mail.canReset) throw new HttpError(503, 'Password reset email is not configured. Contact the consultancy for account assistance.');
    const token = randomBytes(32).toString('base64url');
    const hash = fingerprint(token);
    const user = await User.findOneAndUpdate({ email: input.email, role: 'customer', active: true, $or: [{ resetExpires: { $exists: false } }, { resetExpires: { $lte: new Date(Date.now() + 17 * 60_000) } }] }, {
      $set: { resetHash: hash, resetExpires: new Date(Date.now() + 20 * 60_000) },
    });
    res.status(202).json({ message: resetMessage });
    if (user) void Promise.resolve().then(() => mail.resetPassword(user.email, token)).catch(async () => {
      console.error('Password reset email could not be sent.');
      await User.updateOne({ _id: user._id, resetHash: hash }, { $unset: { resetHash: '', resetExpires: '' } });
    }).catch(error => console.error('Password reset cleanup failed:', error.name));
  });

  router.post('/reset-password', limiter(10, 60 * 60_000), async (req, res) => {
    const input = parse(reset, req.body);
    const filter = { resetHash: fingerprint(input.token), resetExpires: { $gt: new Date() }, role: 'customer', active: true };
    const user = await User.findOne(filter).select('_id');
    if (!user) throw new HttpError(422, 'This reset link has expired or is invalid. Request a new link.');
    const passwordHash = await bcrypt.hash(input.password, config.passwordCost);
    const result = await User.updateOne({ _id: user._id, ...filter }, { $set: { passwordHash }, $inc: { tokenVersion: 1 }, $unset: { resetHash: '', resetExpires: '' } });
    if (!result.modifiedCount) throw new HttpError(422, 'This reset link has expired or is invalid. Request a new link.');
    clearSession(res, config);
    res.json({ message: 'Your password was changed. Sign in with the new password.' });
  });
  return router;
}