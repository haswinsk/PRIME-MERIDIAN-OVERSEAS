import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { v2 as cloudinary } from 'cloudinary';
import multer from 'multer';
import { HttpError } from '../middleware/http.js';

const BYTE_LIMIT = 8 * 1024 * 1024;
export const FILE_MIMES = ['application/pdf', 'image/jpeg', 'image/png'];
export const IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp'];

export function fileSignature(buffer) {
  if (!buffer || buffer.length < 14) return '';
  if (buffer.subarray(0, 5).toString() === '%PDF-') return 'application/pdf';
  if (buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg';
  if (buffer.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'image/png';
  if (buffer.subarray(0, 4).toString() === 'RIFF' && buffer.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  return '';
}

export const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: BYTE_LIMIT, files: 1, fields: 0, parts: 2 } }).single('file');
export function validateFile(file, list) {
  if (!file) throw new HttpError(422, 'Select a file to upload.');
  const mime = fileSignature(file.buffer);
  if (!list.includes(mime) || mime !== file.mimetype) throw new HttpError(415, 'The file content does not match an accepted file type.');
  if (file.size > BYTE_LIMIT) throw new HttpError(413, 'The maximum file size is 8 MB.');
  return file;
}

export function createStorage(config) {
  const data = config.storage;
  const client = data ? new S3Client({
    region: data.region, endpoint: data.endpoint, forcePathStyle: data.forcePathStyle,
    credentials: data.accessKeyId ? { accessKeyId: data.accessKeyId, secretAccessKey: data.secretAccessKey } : undefined,
    maxAttempts: 2,
  }) : null;
  const privateClient = () => {
    if (!client) throw new HttpError(503, 'Private document storage is not configured. Contact the consultancy before sending documents.');
    return client;
  };
  if (config.cloudinary) {
    const parsed = new URL(config.cloudinary);
    if (parsed.protocol !== 'cloudinary:' || !parsed.hostname || !parsed.username || !parsed.password) throw new Error('Invalid CLOUDINARY_URL.');
    cloudinary.config({ cloud_name: parsed.hostname, api_key: decodeURIComponent(parsed.username), api_secret: decodeURIComponent(parsed.password), secure: true });
  }
  return {
    privateReady: !!client,
    mediaReady: !!config.cloudinary,
    async put(key, file) {
      const s3 = privateClient();
      await s3.send(new PutObjectCommand({ Bucket: data.bucket, Key: key, Body: file.buffer, ContentType: file.mimetype, ServerSideEncryption: data.encryption }), { abortSignal: AbortSignal.timeout(18000) });
    },
    async signed(key, mime) {
      const s3 = privateClient();
      const extension = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' }[mime] || 'bin';
      return getSignedUrl(s3, new GetObjectCommand({ Bucket: data.bucket, Key: key, ResponseContentType: 'application/octet-stream', ResponseContentDisposition: `attachment; filename="application-document.${extension}"`, ResponseCacheControl: 'private, no-store' }), { expiresIn: 60 });
    },
    async remove(key) { const s3 = privateClient(); await s3.send(new DeleteObjectCommand({ Bucket: data.bucket, Key: key }), { abortSignal: AbortSignal.timeout(15000) }); },
    async publicImage(file) {
      if (!config.cloudinary) throw new HttpError(503, 'Cloudinary media uploads are not configured.');
      return new Promise((resolve, reject) => {
        cloudinary.uploader.upload_stream({ folder: 'meridian-public-destinations', resource_type: 'image', type: 'upload', format: 'webp', transformation: [{ width: 1600, height: 1600, crop: 'limit', quality: 'auto' }], timeout: 18000, unique_filename: true }, (error, result) => {
          if (error || !result?.secure_url) reject(new HttpError(502, 'The media host could not process the image.'));
          else resolve(result.secure_url);
        }).end(file.buffer);
      });
    },
  };
}