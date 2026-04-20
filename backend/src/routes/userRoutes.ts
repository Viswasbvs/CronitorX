import { Router } from 'express';
import auth from '../middleware/authMiddleware';
import { cacheMiddleware, invalidateCache } from '../middleware/cacheMiddleware';
import { invite_user, delete_users, update_user_role, get_users } from '../controllers/userController';

const router = Router();

// GET — cached 60s
router.get('/list', auth, cacheMiddleware(60), get_users);

// WRITEs — invalidate user list cache
router.post('/invite-user',              auth, invalidateCache('users'), invite_user);
router.put('/update-user-role/:userId',  auth, invalidateCache('users'), update_user_role);
router.delete('/remove-user/:userId',    auth, invalidateCache('users'), delete_users);

export default router;
