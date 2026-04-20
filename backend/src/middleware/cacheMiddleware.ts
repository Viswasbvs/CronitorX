import { Request, Response, NextFunction } from 'express';
import cache from '../config/cache';

// builds a deterministic cache key from method + url + user/org context
const buildKey = (req: any): string => {
  const org  = req.user?.organizationId || req.apiKey?.organizationId || 'public';
  const base = `${req.method}:${req.originalUrl}`;
  return `cache:${org}:${base}`;
};

// ── GET caching ───────────────────────────────────────────────────────────────
// Usage: router.get('/list', auth, cacheMiddleware(60), handler)
export const cacheMiddleware = (ttl: number) =>
  async (req: any, res: Response, next: NextFunction) => {
    const key = buildKey(req);
    try {
      const hit = await cache.get(key);
      if (hit !== null) {
        res.setHeader('X-Cache', 'HIT');
        return res.json(hit);
      }
      res.setHeader('X-Cache', 'MISS');

      // patch res.json so we intercept the response and store it
      const originalJson = res.json.bind(res);
      res.json = (body: any) => {
        if (res.statusCode < 400) {
          cache.set(key, body, ttl).catch(() => {});
        }
        return originalJson(body);
      };
      next();
    } catch {
      next(); // redis down → fall through to DB
    }
  };

// ── Mutation invalidation ─────────────────────────────────────────────────────
// Usage: router.post('/invite-user', auth, invalidateCache('users'), handler)
// Supports exact keys or pattern wildcards e.g. 'monitors:*'
export const invalidateCache = (...patterns: string[]) =>
  async (req: any, _res: Response, next: NextFunction) => {
    const org = req.user?.organizationId || req.apiKey?.organizationId || '';
    try {
      for (const pattern of patterns) {
        const resolved = pattern.replace(':org', org);
        if (resolved.includes('*')) {
          await cache.delPattern(`cache:${org}:*${resolved.replace('*', '')}*`);
        } else {
          // wipe all GET cache keys that contain this pattern for this org
          await cache.delPattern(`cache:${org}:*${resolved}*`);
        }
      }
    } catch {
      // redis down → continue
    }
    next();
  };
