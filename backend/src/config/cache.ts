import redis from './redis';

const DEFAULT_TTL = 60; // seconds

const cache = {
  async get<T>(key: string): Promise<T | null> {
    const data = await redis.get(key);
    return data ? (JSON.parse(data) as T) : null;
  },

  async set(key: string, value: any, ttl = DEFAULT_TTL): Promise<void> {
    await redis.set(key, JSON.stringify(value), 'EX', ttl);
  },

  async del(...keys: string[]): Promise<void> {
    if (keys.length) await redis.del(...keys);
  },

  // delete all keys matching a pattern e.g. "monitors:org123:*"
  async delPattern(pattern: string): Promise<void> {
    const keys = await redis.keys(pattern);
    if (keys.length) await redis.del(...keys);
  },

  // wrap a DB call: return cache hit or fetch + store
  async wrap<T>(key: string, fn: () => Promise<T>, ttl = DEFAULT_TTL): Promise<T> {
    const cached = await cache.get<T>(key);
    if (cached !== null) return cached;
    const result = await fn();
    await cache.set(key, result, ttl);
    return result;
  },
};

export default cache;
