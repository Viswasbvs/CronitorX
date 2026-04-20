import winston from 'winston';
import path from 'path';
import fs from 'fs';

const logDir = path.join(__dirname, '../../logs');
if (!fs.existsSync(logDir)) fs.mkdirSync(logDir, { recursive: true });

const { combine, timestamp, printf, colorize, errors } = winston.format;

const logFormat = printf(({ level, message, timestamp, requestId, userId, ip, method, url, statusCode, duration, stack, ...meta }) => {
  const rid   = requestId ? `[${requestId}]` : '';
  const uid   = userId    ? `[user:${userId}]` : '';
  const route = method && url ? `${method} ${url}` : '';
  const status = statusCode  ? `→ ${statusCode}` : '';
  const ms    = duration     ? `(${duration}ms)` : '';
  const extra = Object.keys(meta).length ? JSON.stringify(meta) : '';
  const trace = stack        ? `\n${stack}` : '';
  return `${timestamp} ${level} ${rid}${uid} ${route} ${status} ${ms} ${message} ${extra}${trace}`.trim();
});

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  levels: {
    error:   0,
    warn:    1,
    info:    2,
    http:    3,
    verbose: 4,
    debug:   5,
    silly:   6,
  },
  format: combine(
    errors({ stack: true }),
    timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    logFormat
  ),
  transports: [
    // console — coloured in dev
    new winston.transports.Console({
      format: combine(
        colorize({ all: true }),
        errors({ stack: true }),
        timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
        logFormat
      ),
      silent: process.env.NODE_ENV === 'test',
    }),
    // all logs
    new winston.transports.File({ filename: path.join(logDir, 'combined.log'), maxsize: 10_000_000, maxFiles: 5 }),
    // errors only
    new winston.transports.File({ filename: path.join(logDir, 'error.log'), level: 'error', maxsize: 10_000_000, maxFiles: 5 }),
    // http access log
    new winston.transports.File({ filename: path.join(logDir, 'access.log'), level: 'http', maxsize: 10_000_000, maxFiles: 5 }),
  ],
  exceptionHandlers: [
    new winston.transports.File({ filename: path.join(logDir, 'exceptions.log') }),
  ],
  rejectionHandlers: [
    new winston.transports.File({ filename: path.join(logDir, 'rejections.log') }),
  ],
});

winston.addColors({
  error:   'red',
  warn:    'yellow',
  info:    'green',
  http:    'magenta',
  verbose: 'cyan',
  debug:   'blue',
  silly:   'grey',
});

export default logger;
