import { readFileSync } from 'node:fs';
import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { loadConfig } from './config/env.js';
import { connectDatabase } from './config/database.js';
import { User } from './models/index.js';
import { email, name, password } from './utils/validation.js';

try {
  const [, , address, displayName] = process.argv;
  if (process.stdin.isTTY || !address || !displayName) throw new Error('Provide the staff email and display name as arguments, and pipe the password via stdin. See README.md.');
  const person = { email: email.parse(address.trim()), name: name.parse(displayName) };
  const secret = password.parse(readFileSync(0, 'utf8').replace(/\r?\n$/, ''));
  const config = loadConfig();
  await connectDatabase(config.mongodbUri);
  await User.init();
  if (await User.exists({ email: person.email })) throw new Error('An account with this email already exists.');
  await User.create({ ...person, role: 'admin', passwordHash: await bcrypt.hash(secret, config.passwordCost) });
  console.log('Staff account created. Sign in via /admin/login.');
} catch (error) {
  console.error('Staff provisioning failed:', error.name === 'Error' ? error.message : error.name);
  process.exitCode = 1;
} finally { await mongoose.disconnect(); }