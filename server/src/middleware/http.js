import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { isAllowedOrigin } from '../config/env.js';

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export const parse = (schema, data) => {
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new HttpError(422, `${first?.path?.length ? `${first.path.join('.')}: ` : ''}${first?.message || 'Check the supplied information.'}`);
  }
  return parsed.data;
};

export const idSchema = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid record ID.');
export const asId = value => parse(idSchema, value);
export const escapeSearch = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const limiter = (limit, windowMs) => rateLimit({
  windowMs, limit, standardHeaders: 'draft-8', legacyHeaders: false,
  message: { message: 'Too many requests. Please wait before trying again.' },
});

export function rejectUntrustedOrigin(config) {
  return (req, _res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const origin = req.get('origin');
    if ((origin && !isAllowedOrigin(config, origin)) || (!origin && req.get('sec-fetch-site') === 'cross-site'))
      return next(new HttpError(403, 'This request origin is not authorized.'));
    next();
  };
}

export function errorHandler(error, _req, res, next) {
  if (res.headersSent) return next(error);
  if (error instanceof HttpError) return res.status(error.status).json({ message: error.message });
  if (error instanceof SyntaxError && error.type === 'entity.parse.failed') return res.status(400).json({ message: 'Invalid JSON.' });
  if (error.type === 'entity.too.large' || error.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ message: 'This file or request exceeds the size limit.' });
  if (error.name === 'MulterError') return res.status(400).json({ message: 'Send one file in the expected upload field.' });
  if (error.code === 11000 || error.name === 'VersionError') return res.status(409).json({ message: 'This record already exists or was changed. Refresh and try again.' });
  if (error.name === 'ValidationError' || error.name === 'CastError') return res.status(422).json({ message: 'The submitted data is invalid.' });
  if (/^(MongoNetwork|MongoServerSelection|MongooseServerSelection|MongoNotConnected)/.test(error.name)) return res.status(503).json({ message: 'The service is temporarily unavailable. Please try again later.' });
  console.error('Unhandled API error:', error.name);
  return res.status(500).json({ message: 'An unexpected error occurred. Please try again later.' });
}