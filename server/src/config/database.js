import mongoose from 'mongoose';

export async function connectDatabase(uri) {
  mongoose.set('bufferCommands', false);
  return mongoose.connect(uri, { serverSelectionTimeoutMS: 7500, maxPoolSize: 20 });
}