import pino from 'pino';
import { env } from './env';

export const logger = pino({
  level: env.isTest ? 'silent' : env.isProd ? 'info' : 'debug',
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'req.headers["x-csrf-token"]',
      'res.headers["set-cookie"]',
      'password',
      '*.password',
      'passwordHash',
      '*.passwordHash',
      'refreshToken',
      '*.refreshToken',
      'accessToken',
      '*.accessToken',
      'token',
      '*.token',
      'otp',
      '*.otp',
      'secret',
      '*.secret',
    ],
    censor: '[REDACTED]',
  },
  base: { service: 'shopsphere-api', env: env.NODE_ENV },
  timestamp: pino.stdTimeFunctions.isoTime,
});
