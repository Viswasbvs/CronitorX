import { Router } from 'express';
import auth from '../middleware/authMiddleware';
import { cacheMiddleware, invalidateCache } from '../middleware/cacheMiddleware';
import { listApiKeys, createApiKey, revokeApiKey, deleteApiKey } from '../controllers/apiKeyController';

const router = Router();

router.get('/',           auth, cacheMiddleware(60),       listApiKeys);
router.post('/',          auth, invalidateCache('apikeys'), createApiKey);
router.patch('/:id/revoke', auth, invalidateCache('apikeys'), revokeApiKey);
router.delete('/:id',     auth, invalidateCache('apikeys'), deleteApiKey);

export default router;
