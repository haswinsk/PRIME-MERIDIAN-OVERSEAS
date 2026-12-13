import mongoose from 'mongoose';
import { loadConfig } from './config/env.js';
import { connectDatabase } from './config/database.js';
import { Application, Enquiry } from './models/index.js';
import { createStorage } from './services/storage.js';

const apply = process.argv.includes('--apply');
const day = 86_400_000;
const cutoff = days => new Date(Date.now() - days * day);
let documents = 0, applications = 0, enquiries = 0;

try {
  const config = loadConfig();
  const storage = createStorage(config);
  await connectDatabase(config.mongodbUri);
  for await (const item of Application.find({ status: 'Completed', updatedAt: { $lt: cutoff(config.documentRetentionDays) } }).cursor()) {
    for (const slot of item.documentRequests) {
      if (!slot.document?.key) continue;
      documents++;
      if (apply) {
        const key = slot.document.key;
        await storage.remove(key);
        await Application.updateOne({ _id: item._id, status: 'Completed', documentRequests: { $elemMatch: { _id: slot._id, 'document.key': key } } }, { $unset: { 'documentRequests.$.document': '' }, $inc: { __v: 1 } }, { timestamps: false });
      }
    }
  }
  const apps = { status: 'Completed', updatedAt: { $lt: cutoff(config.closedRetentionDays) }, documentRequests: { $not: { $elemMatch: { 'document.key': { $exists: true } } } } };
  applications = apply ? (await Application.deleteMany(apps)).deletedCount : await Application.countDocuments(apps);
  for await (const item of Enquiry.find({ status: 'Closed', updatedAt: { $lt: cutoff(config.closedRetentionDays) } }).select('_id').cursor()) {
    if (await Application.exists({ enquiry: item._id })) continue;
    enquiries++;
    if (apply) await Enquiry.deleteOne({ _id: item._id, status: 'Closed' });
  }
  console.log(`${apply ? 'Removed' : 'Dry run candidates:'} ${documents} private files, ${applications} completed applications, ${enquiries} closed enquiries.`);
} catch (error) {
  console.error('Retention did not finish:', error.name);
  process.exitCode = 1;
} finally { await mongoose.disconnect(); }