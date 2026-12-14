import 'dotenv/config';
import { z } from 'zod';

const https = value => { try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password; } catch { return false; } };
const productionFrontendOrigin = 'https://prime-meridian-overseas.vercel.app';
const vercelPreviewHost = /^prime-meridian-overseas-[a-z0-9-]+-skhaswin-3769s-projects\.vercel\.app$/i;

export function isAllowedOrigin(config, origin) {
  if (config.origins.has(origin)) return true;
  try {
    const url = new URL(origin);
    return url.protocol === 'https:' && url.origin === origin && vercelPreviewHost.test(url.hostname);
  } catch { return false; }
}

export function loadConfig(env = process.env) {
  const production = env.NODE_ENV === 'production';
  const frontendUrl = new URL(env.FRONTEND_URL || 'http://localhost:5173').origin;
  const origins = new Set([frontendUrl, productionFrontendOrigin, ...(env.CORS_ORIGINS || '').split(',').map(item => item.trim()).filter(Boolean).map(item => new URL(item).origin)]);
  const secret = z.string().min(32).safeParse(env.JWT_SECRET);
  if (!secret.success) throw new Error('JWT_SECRET must be set and contain at least 32 characters.');
  if (production && [...origins].some(origin => !https(origin))) throw new Error('Production frontend origins must use HTTPS.');
  if (!/^mongodb(?:\+srv)?:\/\//.test(env.MONGODB_URI || '')) throw new Error('Set MONGODB_URI to a MongoDB connection string.');
  const cookieSecure = production || env.COOKIE_SECURE === 'true';
  const cookieSameSite = env.COOKIE_SAME_SITE
    ? z.enum(['lax', 'strict', 'none']).parse(env.COOKIE_SAME_SITE.trim().toLowerCase())
    : production ? 'none' : 'lax';
  if (cookieSameSite === 'none' && !cookieSecure) throw new Error('SameSite=None cookies require Secure.');
  const number = (name, fallback, low, high) => env[name] ? z.coerce.number().int().min(low).max(high).parse(env[name]) : fallback;
  const pair = (a, b) => { if (!!env[a] !== !!env[b]) throw new Error(`Set ${a} and ${b} together.`); };
  pair('S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY'); pair('SMTP_USER', 'SMTP_PASSWORD');
  if (env.S3_ENDPOINT && !https(env.S3_ENDPOINT) && production) throw new Error('S3_ENDPOINT must be HTTPS in production.');
  const email = key => env[key] ? z.email().parse(env[key]) : '';
  const digits = (env.WHATSAPP_NUMBER || '').replace(/^\+/, '');
  if (digits && !/^[1-9][0-9]{7,14}$/.test(digits)) throw new Error('Set WHATSAPP_NUMBER to an international phone number without spaces.');
  if (production && env.COOKIE_SECURE === 'false') throw new Error('Secure session cookies are required in production.');
  return {
    production, frontendUrl, origins, jwtSecret: secret.data, mongodbUri: env.MONGODB_URI,
    port: number('PORT', 8787, 1, 65535), proxyHops: number('TRUST_PROXY_HOPS', 0, 0, 5),
    cookieSecure, cookieSameSite, passwordCost: number('BCRYPT_COST', 12, production ? 12 : 10, 15),
    storage: env.S3_BUCKET ? { bucket: env.S3_BUCKET, endpoint: env.S3_ENDPOINT, region: env.S3_REGION || 'us-east-1', accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY, forcePathStyle: env.S3_PATH_STYLE === 'true', encryption: env.S3_ENCRYPTION || undefined } : null,
    cloudinary: env.CLOUDINARY_URL || '',
    smtp: env.SMTP_HOST && env.MAIL_FROM ? { host: env.SMTP_HOST, port: number('SMTP_PORT', 587, 1, 65535), secure: env.SMTP_SECURE === 'true', allowPlaintext: !production && env.SMTP_ALLOW_PLAINTEXT === 'true', from: email('MAIL_FROM'), user: env.SMTP_USER, password: env.SMTP_PASSWORD } : null,
    adminEmail: email('ADMIN_NOTIFY_EMAIL'), contactEmail: email('PUBLIC_CONTACT_EMAIL'), whatsapp: digits,
    closedRetentionDays: number('CLOSED_RETENTION_DAYS', 365, 7, 3650), documentRetentionDays: number('DOCUMENT_RETENTION_DAYS', 90, 1, 3650),
  };
}