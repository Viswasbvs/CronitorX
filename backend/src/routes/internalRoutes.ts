import { Router, Response, NextFunction } from 'express';
import auth from '../middleware/authMiddleware';
import { cacheMiddleware } from '../middleware/cacheMiddleware';
import { getAuditLogs, getOrganizations, getUsagePlans, getRevenue } from '../controllers/internalController';
import { sendError, ERROR_CODES } from '../utils/response';

const router = Router();

const internalOnly = (req: any, res: Response, next: NextFunction) => {
  if (req.user?.orgType !== 'internal')
    return sendError({ res, req, statusCode: 403, message: 'Internal access only', code: ERROR_CODES.INTERNAL_FORBIDDEN });
  next();
};

router.use(auth, internalOnly);

router.get('/audit-logs',    cacheMiddleware(30),  getAuditLogs);
router.get('/organizations', cacheMiddleware(60),  getOrganizations);
router.get('/usage-plans',   cacheMiddleware(60),  getUsagePlans);
router.get('/revenue',       cacheMiddleware(120), getRevenue);

export default router;
