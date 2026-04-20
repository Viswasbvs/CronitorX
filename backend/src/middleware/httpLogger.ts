import { Request, Response, NextFunction } from 'express';
import logger from '../config/logger';

export const httpLogger = (req: any, res: Response, next: NextFunction) => {
  const start = Date.now();

  res.on('finish', () => {
    const duration = Date.now() - start;
    const level = res.statusCode >= 500 ? 'error'
                : res.statusCode >= 400 ? 'warn'
                : 'http';

    logger.log(level, 'request', {
      requestId: req.requestId,
      userId:    req.user?.id,
      ip:        req.ip,
      method:    req.method,
      url:       req.originalUrl,
      statusCode: res.statusCode,
      duration,
    });
  });

  next();
};
