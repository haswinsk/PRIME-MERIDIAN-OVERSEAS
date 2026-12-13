import { randomBytes } from 'node:crypto';
import { Activity, Application, Country, Notification } from '../models/index.js';
import { HttpError } from '../middleware/http.js';

export const nextReference = type => `PMO-${type}-${randomBytes(8).toString('hex').toUpperCase()}`;
export const audit = (action, reference, actor) => Activity.create({ action, reference, actor }).catch(error => console.error('Activity record not written:', error.name));

export async function assertRoute(country, visa, allowUnknown = false) {
  if (allowUnknown && country === 'not-sure' && visa === 'tourist') return;
  const item = await Country.findOne({ slug: country, published: true }).lean();
  if (!item || visa !== 'tourist' || !item.visas.some(type => type.key === 'tourist' && type.published)) {
    throw new HttpError(422, 'Choose a published destination with tourist visa guidance, or select Other / not sure.');
  }
}

export function customerApplication(app, isAdmin = false) {
  const record = typeof app.toObject === 'function' ? app.toObject() : app;
  const { _id, reference, customer, enquiry, destinationCountry, visaCategory, status, createdAt, updatedAt, history, customerUpdates, appointment, documentRequests, notes } = record;
  return {
    _id, reference, customer, enquiry, destinationCountry, visaCategory: isAdmin || visaCategory === 'tourist' ? visaCategory : 'visa application', status, createdAt, updatedAt, history, customerUpdates, appointment,
    documentRequests: (documentRequests ?? []).map(({ _id: requestId, title, description, document }) => ({ _id: requestId, title, description, document: document?.key ? { mime: document.mime, size: document.size, uploadedAt: document.uploadedAt } : undefined })),
    ...(isAdmin ? { notes } : {}),
  };
}

export async function addNotification(customer, message) {
  await Notification.create({ customer, message });
}

export async function removeApplicationDocuments(filter, storage) {
  const applications = await Application.find(filter).select('documentRequests').lean();
  for (const application of applications) {
    for (const item of application.documentRequests) {
      if (item.document?.key) await storage.remove(item.document.key);
    }
  }
}