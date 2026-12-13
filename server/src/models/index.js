import mongoose from 'mongoose';

const { Schema, model } = mongoose;
const id = Schema.Types.ObjectId;
const str = (extra = {}) => ({ type: String, ...extra });
const time = { type: Date, default: Date.now };
const embedded = { _id: false };

export const trackStatuses = ['Enquiry Received', 'Consultation Scheduled', 'Documents Pending', 'Documents Under Review', 'Application Preparation', 'Under Review', 'Submitted to Relevant Authority', 'Decision Received', 'Completed'];
export const enquiryStatuses = ['New', 'Contacted', 'Consultation Scheduled', 'Closed'];

const userSchema = new Schema({
  name: str({ required: true }), email: str({ required: true, unique: true }), phone: str({ default: '' }),
  passwordHash: str({ required: true, select: false }), role: str({ enum: ['customer', 'admin'], default: 'customer' }),
  active: { type: Boolean, default: true }, tokenVersion: { type: Number, default: 0, select: false },
  resetHash: str({ select: false }), resetExpires: { type: Date, select: false },
}, { timestamps: true });
userSchema.index({ resetHash: 1 }, { sparse: true });
export const User = model('User', userSchema);

const visa = new Schema({
  key: String, label: String, overview: String, eligibility: String, officialUrl: String,
  documents: [String], steps: [String], processingText: String, processingSource: String, verifiedAt: String, published: Boolean,
}, embedded);
export const Country = model('Country', new Schema({
  name: str({ required: true }), slug: str({ required: true, unique: true }), code: String, geoId: String, region: String, latitude: Number, longitude: Number,
  image: String, imageAlt: String, intro: String, officialUrl: String, featured: Boolean, published: Boolean, visas: [visa],
}, { timestamps: true }));

const faq = new Schema({ question: String, answer: String }, embedded);
const testimonial = new Schema({ quote: String, name: String, description: String }, embedded);
export const Site = model('Site', new Schema({
  key: str({ unique: true, required: true }), heroLead: String, heroEmphasis: String, heroDescription: String, serviceDescription: String, contactHeading: String,
  contactDescription: String, aboutOverview: String, aboutMission: String, aboutVision: String, aboutApproach: String, aboutWhyChoose: String,
  contactEmail: String, contactPhone: String, whatsappNumber: String, officeAddress: String, businessHours: String,
  socialLinks: [new Schema({ label: String, url: String }, embedded)], faqs: [faq], testimonials: [testimonial],
}, { timestamps: true }));

const note = new Schema({ text: String, createdAt: time, author: { type: id, ref: 'User' } }, embedded);
const enquirySchema = new Schema({
  reference: str({ required: true, unique: true }), customer: { type: id, ref: 'User', index: true }, fullName: String, email: String,
  phone: String, nationality: String, currentCountry: String, destinationCountry: String, visaCategory: String, travellerCount: Number, travelPurpose: String, travelDate: String, message: String,
  consentAt: time, status: str({ enum: enquiryStatuses, default: 'New' }), notification: str({ default: 'pending' }), notes: [note],
}, { timestamps: true, optimisticConcurrency: true });
enquirySchema.index({ status: 1, updatedAt: -1 });
enquirySchema.index({ createdAt: -1 });
export const Enquiry = model('Enquiry', enquirySchema);

const document = new Schema({ key: String, mime: String, size: Number, uploadedAt: time }, embedded);
const request = new Schema({ title: String, description: String, document }, { id: false });
const history = new Schema({ status: String, createdAt: time }, embedded);
const customerUpdate = new Schema({ message: String, createdAt: time }, embedded);
const appointment = new Schema({ at: Date, location: String, note: String }, embedded);
const applicationSchema = new Schema({
  reference: str({ required: true, unique: true }), customer: { type: id, ref: 'User', required: true, index: true },
  enquiry: { type: id, ref: 'Enquiry', unique: true, sparse: true },
  destinationCountry: String, visaCategory: String,
  status: str({ enum: trackStatuses, default: trackStatuses[0] }), history: [history], customerUpdates: [customerUpdate], appointment, notes: [note], documentRequests: [request],
}, { timestamps: true, optimisticConcurrency: true });
applicationSchema.index({ status: 1, updatedAt: -1 });
export const Application = model('Application', applicationSchema);

const notificationSchema = new Schema({ customer: { type: id, ref: 'User', required: true }, message: String, read: { type: Boolean, default: false } }, { timestamps: true });
notificationSchema.index({ customer: 1, createdAt: -1 });
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 365 });
export const Notification = model('Notification', notificationSchema);

const eventSchema = new Schema({ actor: { type: id, ref: 'User' }, action: String, reference: String }, { timestamps: true });
eventSchema.index({ createdAt: -1 });
eventSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 180 });
export const Activity = model('Activity', eventSchema);