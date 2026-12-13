import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import { Application, Activity, Enquiry, Notification, User } from '../models/index.js';
import { asId, HttpError, limiter, parse } from '../middleware/http.js';
import { clearSession, publicUser, readSession } from '../middleware/session.js';
import { name, phone, reference } from '../utils/validation.js';
import { addNotification, audit, customerApplication, removeApplicationDocuments } from '../services/records.js';
import { FILE_MIMES, upload, validateFile } from '../services/storage.js';

const safeEnquiries = '-notes -notification -__v -consentAt';
const findOr404 = async (req, applicationId, completedAllowed = true) => {
  const filter = { _id: asId(applicationId), customer: req.user._id };
  if (!completedAllowed) filter.status = { $ne: 'Completed' };
  const item = await Application.findOne(filter);
  if (!item) throw new HttpError(404, 'Application not found.');
  return item;
};

export function portalRoutes(config, storage) {
  const router = Router();
  router.use(readSession(config, 'customer'));

  router.get('/me', async (req, res) => {
    const filter = { customer: req.user._id };
    const [enquiries, applications, notifications] = await Promise.all([
      Enquiry.find(filter).sort({ createdAt: -1 }).limit(100).select(safeEnquiries).lean(),
      Application.find(filter).sort({ updatedAt: -1 }).limit(100).lean(),
      Notification.find(filter).sort({ createdAt: -1 }).limit(60).select('-customer -__v -updatedAt').lean(),
    ]);
    res.json({ user: publicUser(req.user), enquiries, applications: applications.map(app => customerApplication(app)), notifications });
  });

  router.patch('/profile', async (req, res) => {
    const input = parse(z.strictObject({ name, phone: z.union([z.literal(''), phone]) }), req.body);
    const user = await User.findByIdAndUpdate(req.user._id, { $set: input }, { returnDocument: 'after' });
    res.json(publicUser(user));
  });

  router.get('/track/:reference', limiter(24, 15 * 60_000), async (req, res) => {
    const ref = parse(reference, req.params.reference);
    if (ref.startsWith('PMO-E-')) {
      const enquiry = await Enquiry.findOne({ reference: ref, customer: req.user._id }).select(safeEnquiries).lean();
      if (!enquiry) throw new HttpError(404, 'No matching reference was found in your account.');
      return res.json({ enquiry });
    }
    const application = await Application.findOne({ reference: ref, customer: req.user._id }).lean();
    if (!application) throw new HttpError(404, 'No matching reference was found in your account.');
    res.json({ application: customerApplication(application) });
  });

  router.patch('/notifications/:id', async (req, res) => {
    const result = await Notification.updateOne({ _id: asId(req.params.id), customer: req.user._id }, { $set: { read: true } });
    if (!result.matchedCount) throw new HttpError(404, 'Notification not found.');
    res.status(204).end();
  });

  const documentLimit = limiter(22, 30 * 60_000);
  async function documentSlot(req, _res, next) {
    const app = await findOr404(req, req.params.appId, req.method === 'GET');
    const slot = app.documentRequests.id(asId(req.params.slotId));
    if (!slot) throw new HttpError(404, 'The requested document slot was not found.');
    req.application = app; req.slot = slot;
    next();
  }

  router.post('/applications/:appId/documents/:slotId', documentLimit, documentSlot, async (req, _res, next) => {
    if (!storage.privateReady) throw new HttpError(503, 'Private document upload is not configured. Please contact your consultant.');
    if (req.slot.document?.key) throw new HttpError(409, 'Remove the existing attachment before uploading a new one.');
    next();
  }, upload, async (req, res) => {
    const file = validateFile(req.file, FILE_MIMES);
    const key = `applications/${req.application._id}/${randomUUID()}`;
    await storage.put(key, file);
    const document = { key, mime: file.mimetype, size: file.size, uploadedAt: new Date() };
    try {
      const result = await Application.updateOne({ _id: req.application._id, customer: req.user._id, status: { $ne: 'Completed' }, documentRequests: { $elemMatch: { _id: req.slot._id, 'document.key': { $exists: false } } } }, { $set: { 'documentRequests.$.document': document }, $inc: { __v: 1 } });
      if (!result.modifiedCount) throw new HttpError(409, 'The document request has changed. Refresh and try again.');
    } catch (error) {
      await storage.remove(key).catch(() => console.error('Unattached private upload requires cleanup.'));
      throw error;
    }
    await audit('Application document uploaded', req.application.reference, req.user._id);
    res.status(201).json({ mime: document.mime, size: document.size, uploadedAt: document.uploadedAt });
  });

  router.get('/applications/:appId/documents/:slotId/link', documentLimit, documentSlot, async (req, res) => {
    const document = req.slot.document;
    if (!document?.key) throw new HttpError(404, 'No file has been uploaded here.');
    await audit('Customer document download link issued', req.application.reference, req.user._id);
    res.json({ url: await storage.signed(document.key, document.mime), expiresIn: 60 });
  });

  router.delete('/applications/:appId/documents/:slotId', documentLimit, documentSlot, async (req, res) => {
    if (req.slot.document?.key) {
      const key = req.slot.document.key;
      await storage.remove(key);
      await Application.updateOne({ _id: req.application._id, documentRequests: { $elemMatch: { _id: req.slot._id, 'document.key': key } } }, { $unset: { 'documentRequests.$.document': '' }, $inc: { __v: 1 } });
      await addNotification(req.user._id, `An attachment was removed for ${req.application.reference}.`);
    }
    res.status(204).end();
  });

  router.delete('/me', limiter(6, 60 * 60_000), async (req, res) => {
    const input = parse(z.strictObject({ password: z.string().min(1).refine(value => Buffer.byteLength(value) <= 72), confirmation: z.literal('DELETE') }), req.body);
    const user = await User.findById(req.user._id).select('+passwordHash');
    if (!user || !await bcrypt.compare(input.password, user.passwordHash)) throw new HttpError(403, 'Your password did not match.');
    const customer = user._id;
    if (await Application.exists({ customer, status: { $ne: 'Completed' } })) throw new HttpError(409, 'An application is still open. Please contact your consultant before deleting this account.');
    await User.updateOne({ _id: customer }, { $set: { active: false }, $inc: { tokenVersion: 1 } });
    try { await removeApplicationDocuments({ customer }, storage); }
    catch {
      await User.updateOne({ _id: customer }, { $set: { active: true } });
      throw new HttpError(503, 'Private files could not be removed. Sign in again and contact the consultancy for assistance.');
    }
    await Promise.all([Application.deleteMany({ customer }), Enquiry.deleteMany({ customer }), Notification.deleteMany({ customer }), Activity.deleteMany({ actor: customer })]);
    await User.deleteOne({ _id: customer });
    clearSession(res, config);
    res.status(204).end();
  });

  return router;
}