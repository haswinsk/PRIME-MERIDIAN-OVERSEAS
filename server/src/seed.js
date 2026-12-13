import mongoose from 'mongoose';
import { loadConfig } from './config/env.js';
import { connectDatabase } from './config/database.js';
import { Country, Site } from './models/index.js';
import { initialCatalog, retiredCountrySlugs } from './routes/public.js';
import { countryInput, siteInput } from './utils/validation.js';

try {
  const config = loadConfig();
  await connectDatabase(config.mongodbUri);
  await Promise.all([Country.init(), Site.init()]);
  for (const item of initialCatalog.countries) {
    const parsed = countryInput.parse(item);
    const { featured, ...countryDefaults } = parsed;
    await Country.updateOne({ slug: item.slug }, { $setOnInsert: { ...countryDefaults, updatedAt: new Date() }, $set: { featured } }, { upsert: true, timestamps: { createdAt: true, updatedAt: false } });
  }
  await Country.updateMany({ slug: { $in: retiredCountrySlugs } }, { $set: { featured: false, published: false } }, { timestamps: false });
  await Site.updateOne({ key: 'homepage' }, { $setOnInsert: { ...siteInput.parse(initialCatalog.site), updatedAt: new Date() } }, { upsert: true, timestamps: { createdAt: true, updatedAt: false } });
  console.log('Initial country and editorial content is available. Existing edits were preserved.');
} catch (error) {
  console.error('Catalog seed failed:', error.name);
  process.exitCode = 1;
} finally { await mongoose.disconnect(); }