import rateLimit from 'express-rate-limit';
import RedisStore from 'rate-limit-redis';
import { getRedisClient, isRedisAvailable } from '../config/redis';
import { env } from '../config/env';

function buildLimiter(options: {
  windowMs: number;
  max: number;
  message: string;
  prefix: string;
}) {
  return rateLimit({
    windowMs: options.windowMs,
    max: env.isTest ? 10000 : options.max,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message: options.message,
    },
    passOnStoreError: true,
    store: (() => {
      if (env.isTest) return undefined;
      const client = getRedisClient();
      if (!client) return undefined;
      return new RedisStore({
        prefix: `rl:${options.prefix}:`,
        sendCommand: async (...args: string[]) => {
          if (!isRedisAvailable()) {
            throw new Error('Redis unavailable');
          }
          return client.call(args[0], ...args.slice(1)) as Promise<never>;
        },
      });
    })(),
  });
}

export const globalRateLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  max: 400,
  message: 'Too many requests from this IP. Please try again later.',
  prefix: 'global',
});

export const authRateLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: 'Too many authentication attempts. Please try again in 15 minutes.',
  prefix: 'auth',
});

export const otpRateLimiter = buildLimiter({
  windowMs: 10 * 60 * 1000,
  max: 5,
  message: 'Too many verification code requests. Please wait before trying again.',
  prefix: 'otp',
});

export const paymentRateLimiter = buildLimiter({
  windowMs: 10 * 60 * 1000,
  max: 30,
  message: 'Too many payment requests. Please slow down.',
  prefix: 'payment',
});
