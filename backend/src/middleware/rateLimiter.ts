import rateLimit from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import redis from '../config/redis';

const makeStore = (prefix: string) =>
  new RedisStore({
    prefix: `rl:${prefix}:`,
    sendCommand: (...args: string[]) => (redis as any).call(...args),
  });

// auth routes — strict (login/signup brute-force protection)
export const authLimiter = () =>
  rateLimit({
    windowMs: 15 * 60 * 1000, // 15 min
    max: 20,
    store: makeStore('auth'),
    keyGenerator: (req) => req.ip as string,
    message: { error: 'Too many auth attempts. Try again in 15 minutes.' },
    standardHeaders: true,
    legacyHeaders: false,
  });

// api-key routes — per api key
export const apiKeyLimiter = () =>
  rateLimit({
    windowMs: 60 * 1000, // 1 min
    max: 120,
    store: makeStore('apikey'),
    keyGenerator: (req) => (req.headers['x-api-key'] as string) || (req.ip as string),
    message: { error: 'API rate limit exceeded. Max 120 req/min.' },
    standardHeaders: true,
    legacyHeaders: false,
  });

// jwt-protected routes — per user id
export const jwtLimiter = () =>
  rateLimit({
    windowMs: 60 * 1000, // 1 min
    max: 200,
    store: makeStore('jwt'),
    keyGenerator: (req: any) => req.user?.id || (req.ip as string),
    message: { error: 'Rate limit exceeded. Max 200 req/min.' },
    standardHeaders: true,
    legacyHeaders: false,
  });

// global fallback
export const globalLimiter = () =>
  rateLimit({
    windowMs: 60 * 1000,
    max: 500,
    store: makeStore('global'),
    keyGenerator: (req) => req.ip as string,
    message: { error: 'Too many requests.' },
    standardHeaders: true,
    legacyHeaders: false,
  });
