import { Router } from 'express';
import apiKeyAuth from '../middleware/apiKeyAuth';
import auth from '../middleware/authMiddleware';
import { cacheMiddleware, invalidateCache } from '../middleware/cacheMiddleware';
import {
  listMonitors, registerMonitor, pingMonitor, uploadLog,
  getMonitorLogs, saveRunLog, deleteMonitor,
  getMonitorByJobId, getMonitorLogInfo, getFullLogByRunId
} from '../controllers/monitorController';

const router = Router();

// GETs — cached
router.get('/',                auth, cacheMiddleware(30),  listMonitors);
router.get('/logs/:runId',     auth, cacheMiddleware(120), getMonitorLogs);
router.get('/info/logs/:jobId',auth, cacheMiddleware(30),  getMonitorLogInfo);
router.get('/:jobId',          auth, cacheMiddleware(30),  getMonitorByJobId);

// WRITEs — invalidate monitors + loginfo cache for this org
router.post('/register', apiKeyAuth, invalidateCache('monitors'), registerMonitor);
router.post('/runs',     apiKeyAuth, invalidateCache('monitors', 'loginfo'), saveRunLog);
router.post('/log/:jobId', apiKeyAuth, invalidateCache('monitors', 'loginfo'), uploadLog);
router.delete('/:jobId', auth, invalidateCache('monitors', 'loginfo'), deleteMonitor);

// ping — write + invalidate
router.get('/ping/:jobId', apiKeyAuth, invalidateCache('monitors'), pingMonitor);

export default router;
