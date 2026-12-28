import Redis from 'ioredis';
import { env } from './env';
import { logger } from './logger';

let redisClient: Redis | null = null;
let redisReady = false;

export function getRedisClient(): Redis | null {
  if (!env.hasRedis || env.isTest) {
    return null;
  }
  if (!redisClient) {
    redisClient = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: 2,
      enableReadyCheck: true,
      lazyConnect: true,
      retryStrategy(times) {
        if (times > 5) return null; // Stop retrying after 5 attempts; degrade gracefully
        return Math.min(times * 300, 2000);
      },
    });

    redisClient.on('ready', () => {
      redisReady = true;
      logger.info('Redis connected and ready');
    });

    redisClient.on('error', (err) => {
      redisReady = false;
      logger.warn({ err: err.message }, 'Redis error — falling back gracefully');
    });

    redisClient.on('close', () => {
      redisReady = false;
    });

    redisClient.connect().catch((err) => {
      redisReady = false;
      logger.warn({ err: err.message }, 'Redis initial connection unavailable — continuing without cache');
    });
  }
  return redisClient;
}

export function isRedisAvailable(): boolean {
  return Boolean(redisClient && redisReady && redisClient.status === 'ready');
}

export async function disconnectRedis(): Promise<void> {
  if (redisClient) {
    try {
      await redisClient.quit();
    } catch {
      redisClient.disconnect();
    } finally {
      redisClient = null;
      redisReady = false;
    }
  }
}
