import { Router } from 'express';
import { invalidateCache } from '../middleware/cacheMiddleware';
import * as rerunController from '../controllers/rerunController';
import authenticate from '../middleware/authMiddleware';

const router = Router();

// poll is a destructive findOneAndUpdate — never cache it
router.get('/rerun-trigger', rerunController.poll_rerun_trigger);

// GET reruns for a job (authenticated dashboard)
router.get('/reruns/:jobId', authenticate, rerunController.getRerunsForJob);

// WRITEs — invalidate rerun queue cache
router.post('/rerun-queue',   invalidateCache('rerunqueue'), rerunController.enqueue_rerun);
router.post('/reruns',        invalidateCache('reruns'),     rerunController.saveRerunResult);
router.post('/update-status', invalidateCache('rerunqueue'), rerunController.update_rerun_status);

export default router;
