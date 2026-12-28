import { getRedisClient, isRedisAvailable } from '../config/redis';
import { logger } from '../config/logger';

export const CACHE_KEYS = {
  HOMEPAGE: 'ss:v1:homepage',
  CATEGORIES: 'ss:v1:categories:all',
  BRANDS: 'ss:v1:brands:all',
  PRODUCT_LIST_PREFIX: 'ss:v1:products:list:',
  PRODUCT_DETAIL_PREFIX: 'ss:v1:products:detail:',
  SUGGEST_PREFIX: 'ss:v1:products:suggest:',
  SETTINGS: 'ss:v1:settings:global',
};

export async function cacheGet<T>(key: string): Promise<T | null> {
  if (!isRedisAvailable()) return null;
  const client = getRedisClient();
  if (!client) return null;
  try {
    const raw = await client.get(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch (err) {
    logger.warn({ err, key }, 'Redis GET failed');
    return null;
  }
}

export async function cacheSet(key: string, value: unknown, ttlSeconds = 120): Promise<void> {
  if (!isRedisAvailable()) return;
  const client = getRedisClient();
  if (!client) return;
  try {
    await client.set(key, JSON.stringify(value), 'EX', ttlSeconds);
  } catch (err) {
    logger.warn({ err, key }, 'Redis SET failed');
  }
}

export async function cacheDel(key: string): Promise<void> {
  if (!isRedisAvailable()) return;
  const client = getRedisClient();
  if (!client) return;
  try {
    await client.del(key);
  } catch (err) {
    logger.warn({ err, key }, 'Redis DEL failed');
  }
}

export async function cacheInvalidatePrefix(prefix: string): Promise<void> {
  if (!isRedisAvailable()) return;
  const client = getRedisClient();
  if (!client) return;
  try {
    let cursor = '0';
    do {
      const [nextCursor, keys] = await client.scan(cursor, 'MATCH', `${prefix}*`, 'COUNT', 100);
      cursor = nextCursor;
      if (keys.length > 0) {
        await client.del(...keys);
      }
    } while (cursor !== '0');
  } catch (err) {
    logger.warn({ err, prefix }, 'Redis prefix invalidation failed');
  }
}

export async function invalidateCatalogCaches(productSlug?: string): Promise<void> {
  await Promise.all([
    cacheDel(CACHE_KEYS.HOMEPAGE),
    cacheDel(CACHE_KEYS.CATEGORIES),
    cacheDel(CACHE_KEYS.BRANDS),
    cacheInvalidatePrefix(CACHE_KEYS.PRODUCT_LIST_PREFIX),
    cacheInvalidatePrefix(CACHE_KEYS.SUGGEST_PREFIX),
    productSlug ? cacheDel(`${CACHE_KEYS.PRODUCT_DETAIL_PREFIX}${productSlug}`) : Promise.resolve(),
  ]);
}
