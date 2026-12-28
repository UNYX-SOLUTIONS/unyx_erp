import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config();
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
import { z } from 'zod';

const emptyToUndefined = (value: unknown) => (value === '' ? undefined : value);

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1),
  // Rol de aplicación con RLS. Si se omite, el runtime usa DATABASE_URL.
  DATABASE_URL_APP: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  // Escape hatch solo para tests locales que corren con NODE_ENV=production.
  RLS_ALLOW_OWNER: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  JWT_ACCESS_SECRET: z.string().min(16),
  JWT_REFRESH_SECRET: z.string().min(16),
  JWT_ACCESS_EXPIRES: z.string().default('15m'),
  JWT_REFRESH_EXPIRES: z.string().default('7d'),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  TRUST_PROXY: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  APP_PUBLIC_URL: z.preprocess(
    emptyToUndefined,
    z.string().url().default('http://localhost:3000')
  ),
  COOKIE_SECURE: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => (value === undefined ? undefined : value === 'true')),
  SMTP_HOST: z.preprocess(emptyToUndefined, z.string().optional()),
  SMTP_PORT: z.preprocess(emptyToUndefined, z.coerce.number().int().positive().default(587)),
  SMTP_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  SMTP_USER: z.preprocess(emptyToUndefined, z.string().optional()),
  SMTP_PASS: z.preprocess(emptyToUndefined, z.string().optional()),
  SMTP_FROM: z.string().default('Unyx ERP <no-reply@unyxsolutions.com>'),
  ALTOSA_INTEGRATION_MODE: z.preprocess(
    emptyToUndefined,
    z.enum(['auto', 'local', 'altosa']).default('auto')
  ),
  ALTOSA_API_URL: z.preprocess(
    emptyToUndefined,
    z.string().url().default('http://localhost:4100')
  ),
  ALTOSA_API_KEY: z.preprocess(emptyToUndefined, z.string().min(16).optional()),
  CONTIFICO_API_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  CONTIFICO_API_URL: z.preprocess(
    emptyToUndefined,
    z.string().url().default('https://api.contifico.com/sistema/api')
  ),
  CONTIFICO_POS_TOKEN: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  // Clave dedicada para cifrar la contraseña del feed Meta en la BD.
  // Si se omite, se deriva de JWT_REFRESH_SECRET (cambiarlo invalida el secreto
  // cifrado y el feed genera una contraseña nueva automáticamente).
  META_FEED_ENCRYPTION_KEY: z.preprocess(
    emptyToUndefined,
    z.string().min(32).optional()
  ),
  META_FEED_CACHE_TTL_SECONDS: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(60).max(86_400).default(900)
  ),
  BILLING_DUE_DAYS: z.coerce.number().int().min(0).max(90).default(7),
  BILLING_REMINDER_DAYS: z.coerce.number().int().min(1).max(30).default(3),
  BILLING_SUSPEND_AFTER_DAYS: z.coerce.number().int().min(0).max(365).default(0),
  BILLING_WEBHOOK_SECRET: z.preprocess(
    emptyToUndefined,
    z.string().min(16).optional()
  ),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Variables de entorno inválidas:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
