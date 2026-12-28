import dotenv from 'dotenv';
import path from 'path';
import { z } from 'zod';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  FRONTEND_URL: z.string().url().default('http://localhost:3000'),
  BACKEND_URL: z.string().url().default('http://localhost:5000'),

  MONGODB_URI: z.string().min(1).default('mongodb://localhost:27017/shopsphere'),
  REDIS_URL: z.string().optional().default(''),

  JWT_ACCESS_SECRET: z
    .string()
    .min(32)
    .default('dev_only_jwt_access_secret_replace_in_production_1234567890'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(32)
    .default('dev_only_jwt_refresh_secret_replace_in_production_0987654321'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),

  RAZORPAY_KEY_ID: z.string().optional().default(''),
  RAZORPAY_KEY_SECRET: z.string().optional().default(''),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional().default(''),

  AWS_ACCESS_KEY_ID: z.string().optional().default(''),
  AWS_SECRET_ACCESS_KEY: z.string().optional().default(''),
  AWS_REGION: z.string().optional().default('ap-south-1'),
  AWS_S3_BUCKET: z.string().optional().default(''),
  AWS_CDN_URL: z.string().optional().default(''),

  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  SMTP_FROM: z.string().default('ShopSphere <no-reply@shopsphere.example>'),

  COOKIE_DOMAIN: z.string().optional().default(''),
  ENABLE_DEMO_SEED: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  ADMIN_SEED_EMAIL: z.string().email().optional().default('admin@shopsphere.local'),
  ADMIN_SEED_PASSWORD: z.string().optional().default(''),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const config = parsed.data;

// Enforce strict secrets in production
if (config.NODE_ENV === 'production') {
  const requiredProdVars: Array<[string, string | undefined]> = [
    ['MONGODB_URI', process.env.MONGODB_URI],
    ['JWT_ACCESS_SECRET', process.env.JWT_ACCESS_SECRET],
    ['JWT_REFRESH_SECRET', process.env.JWT_REFRESH_SECRET],
    ['FRONTEND_URL', process.env.FRONTEND_URL],
    ['BACKEND_URL', process.env.BACKEND_URL],
  ];
  const missing = requiredProdVars.filter(([, val]) => !val || val.includes('replace_'));
  if (missing.length > 0) {
    console.error(
      '❌ Missing or placeholder required production environment variables:',
      missing.map(([k]) => k).join(', ')
    );
    process.exit(1);
  }
  if (config.ENABLE_DEMO_SEED) {
    console.error('❌ ENABLE_DEMO_SEED must not be true in production.');
    process.exit(1);
  }
}

export const env = {
  ...config,
  isProd: config.NODE_ENV === 'production',
  isTest: config.NODE_ENV === 'test',
  isDev: config.NODE_ENV === 'development',
  hasRazorpay: Boolean(
    config.RAZORPAY_KEY_ID &&
      config.RAZORPAY_KEY_SECRET &&
      !config.RAZORPAY_KEY_ID.includes('replace_')
  ),
  hasS3: Boolean(
    config.AWS_ACCESS_KEY_ID &&
      config.AWS_SECRET_ACCESS_KEY &&
      config.AWS_S3_BUCKET &&
      !config.AWS_ACCESS_KEY_ID.includes('replace_')
  ),
  hasSmtp: Boolean(
    config.SMTP_HOST &&
      config.SMTP_USER &&
      config.SMTP_PASS &&
      !config.SMTP_USER.includes('replace_') &&
      !config.SMTP_USER.includes('your-email@') &&
      !config.SMTP_PASS.includes('your-16-character')
  ),
  hasRedis: Boolean(config.REDIS_URL && config.REDIS_URL.trim().length > 0),
};
