import mongoose from 'mongoose';
import { createApp } from './app.js';
import { loadConfig } from './config/env.js';
import { connectDatabase } from './config/database.js';

try {
  const config = loadConfig();
  await connectDatabase(config.mongodbUri);
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  const application = await createApp({ config });
  const server = application.listen(config.port, '0.0.0.0', () => console.log(`Consultancy API is listening on ${config.port}.`));
  server.requestTimeout = 30_000;
  server.headersTimeout = 10_000;
  const shutdown = () => {
    setTimeout(() => process.exit(1), 10_000).unref();
    server.close(async () => { await mongoose.disconnect(); process.exit(0); });
  };
  process.once('SIGTERM', shutdown); process.once('SIGINT', shutdown);
} catch (error) {
  console.error('API startup failed:', /^(Mongo|Mongoose)/.test(error.name) ? 'Could not connect to MongoDB. Check the URI and network access.' : error.message);
  await mongoose.disconnect();
  process.exitCode = 1;
}