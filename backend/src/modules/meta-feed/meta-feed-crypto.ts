import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import { env } from '../../config/env';

const ALGORITHM = 'aes-256-gcm';
const VERSION = 'v1';

function decodeKey(raw: string): Buffer {
  const value = raw.trim();
  if (/^[0-9a-f]{64}$/i.test(value)) {
    return Buffer.from(value, 'hex');
  }
  const base64 = Buffer.from(value, 'base64');
  if (base64.length === 32) {
    return base64;
  }
  const utf8 = Buffer.from(value, 'utf8');
  if (utf8.length === 32) {
    return utf8;
  }
  if (utf8.length >= 32) {
    return createHash('sha256').update(value, 'utf8').digest();
  }
  throw new Error(
    'META_FEED_ENCRYPTION_KEY inválida: usa al menos 32 caracteres.'
  );
}

function getKey(): Buffer {
  if (env.META_FEED_ENCRYPTION_KEY) {
    return decodeKey(env.META_FEED_ENCRYPTION_KEY);
  }
  return createHash('sha256')
    .update(`uny-erp:meta-feed:${env.JWT_REFRESH_SECRET}`)
    .digest();
}

export function encryptMetaFeedSecret(plainText: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, getKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(plainText, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return [
    VERSION,
    iv.toString('base64url'),
    tag.toString('base64url'),
    encrypted.toString('base64url'),
  ].join(':');
}

export function decryptMetaFeedSecret(payload: string): string {
  const [version, ivB64, tagB64, dataB64] = payload.split(':');
  if (version !== VERSION || !ivB64 || !tagB64 || !dataB64) {
    throw new Error('Formato de secreto del feed Meta inválido.');
  }
  const decipher = createDecipheriv(
    ALGORITHM,
    getKey(),
    Buffer.from(ivB64, 'base64url')
  );
  decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
  return Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64url')),
    decipher.final(),
  ]).toString('utf8');
}

export function generateMetaFeedPassword(): string {
  return randomBytes(24).toString('base64url');
}

export function hashMetaFeedCsv(csv: string): string {
  return createHash('sha256').update(csv, 'utf8').digest('hex');
}

export function safeEqualText(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left, 'utf8');
  const rightBuffer = Buffer.from(right, 'utf8');
  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }
  return timingSafeEqual(leftBuffer, rightBuffer);
}
