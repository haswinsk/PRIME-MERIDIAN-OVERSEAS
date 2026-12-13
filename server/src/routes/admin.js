import { Router } from 'express';
import { z } from 'zod';
import { Activity, Application, Country, Enquiry, Site, User, enquiryStatuses, trackStatuses } from '../models/index.js';
import { asId, escapeSearch, HttpError, idSchema, limiter, parse } from '../middleware/http.js';
import { publicUser, readSession } from '../middleware/session.js';
import { countryInput, email, note, reference, searchInput, siteInput, slug } from '../utils/validation.js';
import { addNotification, assertRoute, audit, customerApplication, nextReference, removeApplicationDocuments } from '../services/records.js';
import { IMAGE_MIMES, upload, validateFile } from '../services/storage.js';
import { currentHomepage, initialCatalog } from './public.js';

const pageSize = 25;
const paginated = async (model, filter, page) => {
  const [items, total] = await Promise.all([
    model.find(filter).sort({ createdAt: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
    model.countDocuments(filter),
  ]);
  return { items, total, page, pages: Math.max(1, Math.ceil(total / pageSize)) };
};
const required = (item, label) => { if (!item) throw new HttpError(404, `${label} not found.`); return item; };
const search = (query, keys) => query ? { $or: keys.map(key => ({ [key]: { $regex: escapeSearch(query), $options: 'i' } })) } : {};
const short = max => z.string().trim().min(2).max(max);
const dateTime = z.iso.datetime({ offset: true });
const appointment = z.strictObject({ at: dateTime, location: short(240), note: z.string().trim().max(600).default('') });
const documentRequest = z.strictObject({ title: short(100), description: short(500) });

export function adminRoutes(config, storage, mail) {
  const router = Router();
  router.use(readSession(config, 'admin'));

  router.get('/overview', async (_req, res) => {
    const [totalEnquiries, newEnquiries, activeApplications, completedApplications, pendingDocuments, activity] = await Promise.all([
      Enquiry.countDocuments(), Enquiry.countDocuments({ status: 'New' }), Application.countDocuments({ status: { $ne: 'Completed' } }),
      Application.countDocuments({ status: 'Completed' }), Application.countDocuments({ status: { $ne: 'Completed' }, documentRequests: { $elemMatch: { 'document.key': { $exists: false } } } }),
      Activity.find().sort({ createdAt: -1 }).select('action reference createdAt').limit(10).lean(),
    ]);
    res.json({ totalEnquiries, newEnquiries, activeApplications, completedApplications, pendingDocuments, activity, integrations: { documents: storage.privateReady, media: storage.mediaReady, email: mail.canAlert } });
  });

  router.get('/countries', async (_req, res) => res.json(await Country.find().sort({ name: 1 }).limit(300).lean()));
  router.post('/countries', async (req, res) => {
    const input = parse(countryInput, req.body);
    const count = await Country.countDocuments();
    if (count >= 300) throw new HttpError(409, 'The country directory has reached its capacity.');
    const item = await Country.create(input);
    await audit('Destination created', item.slug, req.user._id);
    res.status(201).json(item);
  });
  router.put('/countries/:id', async (req, res) => {
    const input = parse(countryInput, req.body);
    const item = required(await Country.findById(asId(req.params.id)), 'Destination');
    if (item.slug !== input.slug && await Application.exists({ destinationCountry: item.slug })) throw new HttpError(409, 'Keep the existing URL slug for a country linked to applications.');
    item.set(input);
    await item.save();
    await audit('Destination updated', item.slug, req.user._id);
    res.json(item);
  });
  router.delete('/countries/:id', async (req, res) => {
    const item = required(await Country.findByIdAndDelete(asId(req.params.id)), 'Destination');
    await audit('Destination removed', item.slug, req.user._id);
    res.status(204).end();
  });
  router.post('/media', limiter(20, 60 * 60_000), upload, async (req, res) => {
    const file = validateFile(req.file, IMAGE_MIMES);
    res.status(201).json({ url: await storage.publicImage(file) });
  });

  router.get('/site', async (_req, res) => res.json(currentHomepage(await Site.findOne({ key: 'homepage' }).select('-_id -key -__v -createdAt -updatedAt').lean()) ?? initialCatalog.site));
  router.put('/site', async (req, res) => {
    const input = parse(siteInput, req.body);
    await Site.updateOne({ key: 'homepage' }, { $set: input }, { upsert: true, runValidators: true });
    await audit('Website content updated', undefined, req.user._id);
    res.json(input);
  });

  router.get('/enquiries', async (req, res) => {
    const { q, page, status, country, customer } = parse(searchInput, req.query);
    const filter = search(q, ['reference', 'fullName', 'email']);
    if (status) filter.status = parse(z.enum(enquiryStatuses), status);
    if (country) filter.destinationCountry = parse(slug, country);
    if (customer) filter.customer = asId(customer);
    res.json(await paginated(Enquiry, filter, page));
  });
  router.patch('/enquiries/:id', async (req, res) => {
    const input = parse(z.strictObject({ status: z.enum(enquiryStatuses).optional(), note: note.optional(), customerEmail: email.optional() }), req.body);
    const item = required(await Enquiry.findById(asId(req.params.id)), 'Enquiry');
    if (input.status) item.status = input.status;
    if (input.note) item.notes.push({ text: input.note, author: req.user._id });
    if (input.customerEmail) {
      const account = required(await User.findOne({ email: input.customerEmail, role: 'customer', active: true }), 'Customer');
      if (item.customer && String(item.customer) !== String(account._id)) throw new HttpError(409, 'This enquiry is already assigned to a different account.');
      if (item.email !== account.email) throw new HttpError(422, 'The confirmed customer email must match the enquiry email.');
      item.customer = account._id;
    }
    await item.save();
    await audit('Enquiry updated', item.reference, req.user._id);
    res.json(item);
  });
  router.delete('/enquiries/:id', async (req, res) => {
    const id = asId(req.params.id);
    if (await Application.exists({ enquiry: id })) throw new HttpError(409, 'Remove the linked completed application before deleting its enquiry.');
    const result = await Enquiry.deleteOne({ _id: id, status: 'Closed' });
    if (!result.deletedCount) throw new HttpError(409, 'Only closed enquiries can be deleted.');
    await audit('Closed enquiry deleted', undefined, req.user._id);
    res.status(204).end();
  });

  router.get('/applications', async (req, res) => {
    const { q, page, status, country, customer } = parse(searchInput, req.query);
    const filter = search(q, ['reference', 'destinationCountry', 'visaCategory']);
    if (status) filter.status = parse(z.enum(trackStatuses), status);
    if (country) filter.destinationCountry = parse(slug, country);
    if (customer) filter.customer = asId(customer);
    const results = await paginated(Application, filter, page);
    res.json({ ...results, items: results.items.map(item => customerApplication(item, true)) });
  });
  router.post('/applications', async (req, res) => {
    const input = parse(z.strictObject({ customerEmail: email, destinationCountry: slug, visaCategory: slug, enquiryReference: reference.optional(), confirmCustomer: z.literal(true) }), req.body);
    await assertRoute(input.destinationCountry, input.visaCategory);
    const person = required(await User.findOne({ email: input.customerEmail, role: 'customer', active: true }), 'Active customer');
    let enquiry;
    if (input.enquiryReference) {
      enquiry = required(await Enquiry.findOne({ reference: input.enquiryReference, customer: person._id }), 'Enquiry assigned to this customer');
    }
    const application = await Application.create({
      customer: person._id, reference: nextReference('A'), ...(enquiry ? { enquiry: enquiry._id } : {}),
      destinationCountry: input.destinationCountry, visaCategory: input.visaCategory, history: [{ status: trackStatuses[0] }],
    });
    await addNotification(person._id, `An application was created: ${application.reference}.`);
    await audit('Application created', application.reference, req.user._id);
    res.status(201).json(customerApplication(application, true));
  });
  router.patch('/applications/:id', async (req, res) => {
    const input = parse(z.strictObject({ status: z.enum(trackStatuses).optional(), confirmSubmission: z.boolean().optional(), note: note.optional(), appointment: appointment.nullable().optional(), documentRequest: documentRequest.optional(), customerMessage: z.string().trim().min(2).max(750).optional(), notifyEmail: z.boolean().optional() }), req.body);
    const item = required(await Application.findById(asId(req.params.id)), 'Application');
    const statusChanged = input.status && item.status !== input.status;
    if (statusChanged && input.status === 'Submitted to Relevant Authority' && input.confirmSubmission !== true) throw new HttpError(422, 'Confirm that the application has actually been submitted before using this status.');
    if (statusChanged) { item.status = input.status; item.history.push({ status: input.status }); }
    if (input.note) item.notes.push({ text: input.note, author: req.user._id });
    if (input.appointment !== undefined) item.appointment = input.appointment ? { ...input.appointment, at: new Date(input.appointment.at) } : undefined;
    if (input.documentRequest) {
      if (item.status === 'Completed') throw new HttpError(409, 'Documents cannot be requested for completed applications.');
      if (!storage.privateReady) throw new HttpError(503, 'Private document storage is not configured.');
      if (item.documentRequests.length >= 12) throw new HttpError(409, 'At most 12 documents may be requested.');
      item.documentRequests.push(input.documentRequest);
    }
    const message = input.customerMessage ?? (statusChanged ? `${item.reference}: ${item.status}.` : input.appointment !== undefined ? `Your appointment information was updated for ${item.reference}.` : input.documentRequest ? `A document was requested for ${item.reference}.` : '');
    if (message) {
      item.customerUpdates.push({ message, createdAt: new Date() });
      if (item.customerUpdates.length > 30) item.customerUpdates = item.customerUpdates.slice(-30);
    }
    await item.save();
    if (message) await addNotification(item.customer, message);
    await audit('Application updated', item.reference, req.user._id);
    let emailStatus;
    if (input.notifyEmail) {
      emailStatus = 'not-configured';
      const customer = await User.findById(item.customer).select('email active');
      if (mail.canReset && customer?.active) {
        try { await mail.applicationUpdate(customer.email, item.reference); emailStatus = 'sent'; }
        catch { emailStatus = 'failed'; }
      }
    }
    res.json({ application: customerApplication(item, true), emailStatus });
  });

  router.get('/applications/:id/documents/:slotId/link', limiter(30, 30 * 60_000), async (req, res) => {
    const item = required(await Application.findById(asId(req.params.id)), 'Application');
    const document = item.documentRequests.id(asId(req.params.slotId))?.document;
    if (!document?.key) throw new HttpError(404, 'No file has been uploaded here.');
    await audit('Staff document download link issued', item.reference, req.user._id);
    res.json({ url: await storage.signed(document.key, document.mime), expiresIn: 60 });
  });
  router.delete('/applications/:id/documents/:slotId', async (req, res) => {
    const item = required(await Application.findById(asId(req.params.id)), 'Application');
    const slot = required(item.documentRequests.id(asId(req.params.slotId)), 'Document request');
    if (slot.document?.key) await storage.remove(slot.document.key);
    slot.deleteOne(); await item.save();
    await audit('Document request removed', item.reference, req.user._id);
    res.status(204).end();
  });
  router.delete('/applications/:id', async (req, res) => {
    const filter = { _id: asId(req.params.id), status: 'Completed' };
    if (!await Application.exists(filter)) throw new HttpError(409, 'Only completed applications can be deleted.');
    await removeApplicationDocuments(filter, storage);
    if (!(await Application.deleteOne(filter)).deletedCount) throw new HttpError(409, 'This application has changed.');
    await audit('Completed application deleted', undefined, req.user._id);
    res.status(204).end();
  });

  router.get('/customers', async (req, res) => {
    const { q, page } = parse(searchInput, req.query);
    const result = await paginated(User, { role: 'customer', ...search(q, ['name', 'email']) }, page);
    res.json({ ...result, items: result.items.map(publicUser) });
  });
  router.get('/customers/:id/history', async (req, res) => {
    const user = required(await User.findOne({ _id: asId(req.params.id), role: 'customer' }), 'Customer');
    const [enquiries, applications] = await Promise.all([
      Enquiry.find({ customer: user._id }).sort({ createdAt: -1 }).limit(100).lean(),
      Application.find({ customer: user._id }).sort({ createdAt: -1 }).limit(100).lean(),
    ]);
    res.json({ user: publicUser(user), enquiries, applications: applications.map(app => customerApplication(app, true)) });
  });
  router.patch('/customers/:id', async (req, res) => {
    const { active } = parse(z.strictObject({ active: z.boolean() }), req.body);
    const user = required(await User.findOneAndUpdate({ _id: parse(idSchema, req.params.id), role: 'customer' }, { $set: { active }, $inc: { tokenVersion: 1 } }, { returnDocument: 'after' }), 'Customer');
    await audit(active ? 'Customer access enabled' : 'Customer access suspended', undefined, req.user._id);
    res.json(publicUser(user));
  });
  return router;
}