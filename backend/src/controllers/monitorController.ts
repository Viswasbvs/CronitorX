import Monitor from '../models/Monitor';
import MonitorLog from '../models/monitorlog';
import ApiKey from '../models/ApiKey';
import { v4 as uuidv4 } from 'uuid';
import mongoose from 'mongoose';
import { enforceLogLimit } from '../utils/logRetention';
import getNotificationEmails from '../utils/getNotificationEmails';
import sendEmail, { buildFailureEmail, buildRiskEmail } from '../services/emailService';
import axios from 'axios';

const AI_URL = process.env.AI_MODULE_URL || 'http://localhost:8000';
import cache from '../config/cache';
import { sendSuccess, sendError, ERROR_CODES } from '../utils/response';

const toObjId = (id: string) => new mongoose.Types.ObjectId(id);

const keys = {
  monitors:   (orgId: string)               => `monitors:${orgId}`,
  monitor:    (orgId: string, jobId: string) => `monitor:${orgId}:${jobId}`,
  logInfo:    (jobId: string)               => `loginfo:${jobId}`,
  fullLog:    (runId: string)               => `fulllog:${runId}`,
  monitorLog: (runId: string)               => `monitorlog:${runId}`,
};

export const registerMonitor = async (req: any, res: any) => {
  const { name, jobId, command, schedule, apiKey } = req.body;
  if (!name || !jobId || !command || !schedule || !apiKey)
    return sendError({ res, req, statusCode: 400, message: 'name, jobId, command, schedule and apiKey are required', code: ERROR_CODES.VALIDATION_ERROR });
  try {
    const keyDoc = await ApiKey.findOne({ key: apiKey, isActive: true }).populate('organizationId');
    if (!keyDoc) return sendError({ res, req, statusCode: 401, message: 'Invalid or inactive API key', code: ERROR_CODES.APIKEY_INVALID });
    const monitor = await Monitor.create({ name, jobId, command, schedule, apiKey: keyDoc.key, organizationId: (keyDoc.organizationId as any)._id, createdAt: new Date(), updatedAt: new Date() });
    await cache.del(keys.monitors(String((keyDoc.organizationId as any)._id)));
    return sendSuccess({ res, req, statusCode: 201, message: 'Monitor registered', data: monitor });
  } catch (err: any) {
    return sendError({ res, req, statusCode: 500, message: 'Failed to register monitor', code: ERROR_CODES.MONITOR_CREATE_FAILED, details: err.message });
  }
};

export const listMonitors = async (req: any, res: any) => {
  const orgId = req.user.organizationId as string;
  const orgObjId = toObjId(orgId);
  try {
    const data = await cache.wrap(keys.monitors(orgId), async () => {
      const monitors = await Monitor.find({ organizationId: orgObjId }).sort({ createdAt: -1 });
      return Promise.all(monitors.map(async (m) => {
        const logs = await MonitorLog.find({ jobId: m.jobId }).sort({ createdAt: -1 }).limit(20).lean();
        return { ...m.toObject(), lastStatusLogs: logs.map(l => ({ status: l.status, startedAt: l.startedAt, completedAt: l.completedAt, triggeredBy: l.triggeredBy, createdAt: l.createdAt })) };
      }));
    }, 30);
    return sendSuccess({ res, req, data, message: 'Monitors fetched', meta: { total: data.length } });
  } catch (err: any) {
    return sendError({ res, req, statusCode: 500, message: 'Failed to fetch monitors', code: ERROR_CODES.SERVER_ERROR });
  }
};

export const getMonitorByJobId = async (req: any, res: any) => {
  const { jobId } = req.params;
  const orgId = req.user.organizationId as string;
  const orgObjId = toObjId(orgId);
  try {
    const data = await cache.wrap(keys.monitor(orgId, jobId), async () => {
      const monitor = await Monitor.findOne({ jobId, organizationId: orgObjId });
      if (!monitor) return null;
      const logs = await MonitorLog.find({ jobId }).sort({ createdAt: -1 }).limit(20).lean();
      return { ...monitor.toObject(), lastStatusLogs: logs.map(l => ({ status: l.status, startedAt: l.startedAt, completedAt: l.completedAt, triggeredBy: l.triggeredBy, createdAt: l.createdAt })) };
    }, 30);
    if (!data) return sendError({ res, req, statusCode: 404, message: 'Monitor not found', code: ERROR_CODES.MONITOR_NOT_FOUND });
    return sendSuccess({ res, req, data, message: 'Monitor fetched' });
  } catch (err: any) {
    return sendError({ res, req, statusCode: 500, message: 'Failed to fetch monitor', code: ERROR_CODES.SERVER_ERROR });
  }
};

export const pingMonitor = async (req: any, res: any) => {
  const { jobId } = req.params;
  const { status, msg } = req.query;
  try {
    const monitor = await Monitor.findOne({ jobId, organizationId: req.apiKey.organizationId._id });
    if (!monitor) return sendError({ res, req, statusCode: 404, message: 'Monitor not found', code: ERROR_CODES.MONITOR_NOT_FOUND });
    monitor.lastPingStatus = status; monitor.lastPingTime = new Date(); monitor.lastPingMessage = msg; monitor.updatedAt = new Date();
    await monitor.save();
    await cache.del(keys.monitor(String(monitor.organizationId), jobId), keys.monitors(String(monitor.organizationId)));
    (global as any).broadcastStatusUpdate({ jobId, lastPingStatus: status, lastPingTime: monitor.lastPingTime.toISOString() });

    // Proactive risk email — fire-and-forget, never blocks the ping response
    if (status === 'start') {
      (async () => {
        try {
          const logs = await MonitorLog.find({ jobId }).sort({ createdAt: -1 }).limit(20).lean();
          const failures = logs.filter((l: any) => l.status === 'failed').length;
          const completed = logs.filter((l: any) => l.startedAt && l.completedAt);
          const avgExec = completed.length
            ? completed.reduce((s: number, l: any) => s + (new Date(l.completedAt).getTime() - new Date(l.startedAt).getTime()) / 1000, 0) / completed.length
            : 60;
          let consecutive = 0;
          for (const l of logs) { if ((l as any).status === 'failed') consecutive++; else break; }

          const payload = {
            job_id: jobId, org_id: String(monitor.organizationId), job_name: monitor.name,
            execution_time: Math.round(avgExec), cpu_usage: 40, memory_usage: 50,
            retry_count: 0, previous_failures: failures,
            last_run_status: monitor.lastPingStatus === 'failed' ? 1 : 0,
            consecutive_failures: consecutive,
            failure_rate_7d: logs.length ? failures / logs.length : 0,
          };

          const { data: pred } = await axios.post(`${AI_URL}/predict`, payload, { timeout: 5000 });

          if (pred.risk_level === 'HIGH' || pred.risk_level === 'MEDIUM') {
            const recipients = await getNotificationEmails(monitor.organizationId);
            if (recipients.length > 0) {
              sendEmail(
                recipients.join(','),
                `⚠️ ${pred.risk_level} Risk — Job "${monitor.name}" may fail`,
                buildRiskEmail(jobId, monitor.name, pred.risk_level, pred.failure_probability, pred.risk_factors, pred.recommendation),
              ).catch((err: any) => console.error('Risk email error:', err.message));
            }
          }
        } catch {
          // AI module unavailable — skip silently
        }
      })();
    }

    return sendSuccess({ res, req, message: 'Ping recorded', data: { jobId, status } });
  } catch (err: any) {
    return sendError({ res, req, statusCode: 500, message: 'Ping failed', code: ERROR_CODES.MONITOR_PING_FAILED, details: err.message });
  }
};

export const uploadLog = async (req: any, res: any) => {
  const { jobId } = req.params;
  const { log, status, startedAt, completedAt, triggeredBy } = req.body;
  try {
    const monitor = await Monitor.findOne({ jobId, organizationId: req.apiKey.organizationId._id });
    if (!monitor) return sendError({ res, req, statusCode: 404, message: 'Monitor not found', code: ERROR_CODES.MONITOR_NOT_FOUND });
    const runId = uuidv4().slice(0, 8);
    const entry = new MonitorLog({ runId, jobId, apiKey: req.apiKey.key, organizationId: req.apiKey.organizationId._id, status, shortMessage: log?.slice(0, 120), fullLog: log, startedAt: startedAt ? new Date(startedAt) : undefined, completedAt: completedAt ? new Date(completedAt) : undefined, triggeredBy: triggeredBy || 'system', createdAt: new Date() });
    if (status === 'failed') {
      getNotificationEmails(monitor.organizationId).then(recipients => {
        if (recipients.length > 0)
          sendEmail(
            recipients.join(','),
            `❌ Job "${monitor.name}" (${jobId}) Failed`,
            buildFailureEmail(jobId, entry.shortMessage || ''),
          ).catch((err: any) => console.error('Failure email error:', err.message));
      });
    }
    await entry.save();
    await enforceLogLimit(jobId);
    monitor.lastPingStatus = status; monitor.lastPingMessage = entry.shortMessage; monitor.lastPingTime = new Date(); monitor.updatedAt = new Date();
    await monitor.save();
    await cache.del(keys.logInfo(jobId), keys.monitor(String(monitor.organizationId), jobId), keys.monitors(String(monitor.organizationId)));
    return sendSuccess({ res, req, statusCode: 201, message: 'Log saved', data: { jobId } });
  } catch (err: any) {
    return sendError({ res, req, statusCode: 500, message: 'Log upload failed', code: ERROR_CODES.LOG_SAVE_FAILED, details: err.message });
  }
};

export const getMonitorLogs = async (req: any, res: any) => {
  const { runId } = req.params;
  try {
    const data = await cache.wrap(keys.monitorLog(runId), async () => {
      const log = await MonitorLog.findOne({ runId }).select('fullLog');
      return log?.fullLog ?? null;
    }, 120);
    if (!data) return sendError({ res, req, statusCode: 404, message: 'Log not found', code: ERROR_CODES.LOG_NOT_FOUND });
    return sendSuccess({ res, req, data, message: 'Log fetched' });
  } catch (err: any) {
    return sendError({ res, req, statusCode: 500, message: 'Failed to fetch log', code: ERROR_CODES.LOG_FETCH_FAILED });
  }
};

export const saveRunLog = async (req: any, res: any) => {
  const { jobId, apiKey, status: rawStatus, outputLog, startedAt, completedAt, triggeredBy } = req.body;
  const status = rawStatus === 'success' ? 'complete' : rawStatus === 'failure' ? 'failed' : rawStatus;
  if (!jobId || !status || !outputLog || !startedAt || !completedAt || !apiKey)
    return sendError({ res, req, statusCode: 400, message: 'Missing required fields', code: ERROR_CODES.VALIDATION_ERROR });
  try {
    const apiKeyDoc = await ApiKey.findOne({ key: apiKey, isActive: true });
    if (!apiKeyDoc) return sendError({ res, req, statusCode: 401, message: 'Invalid or inactive API key', code: ERROR_CODES.APIKEY_INVALID });
    const runId = uuidv4().slice(0, 8);
    const shortMessage = outputLog.slice(0, 120);
    const runLog = await MonitorLog.create({ runId, jobId, apiKey, organizationId: apiKeyDoc.organizationId, status, shortMessage, fullLog: outputLog, startedAt: new Date(startedAt), completedAt: new Date(completedAt), triggeredBy: triggeredBy || 'cron', createdAt: new Date() });

    // Update monitor's lastPingStatus so dashboard reflects the final state
    const monitor = await Monitor.findOne({ jobId });
    if (monitor) {
      monitor.lastPingStatus = status;
      monitor.lastPingMessage = shortMessage;
      monitor.lastPingTime = new Date();
      monitor.updatedAt = new Date();
      await monitor.save();

      if (status === 'failed') {
        getNotificationEmails(apiKeyDoc.organizationId).then(recipients => {
          if (recipients.length > 0)
            sendEmail(
              recipients.join(','),
              `❌ Job "${monitor.name}" (${jobId}) Failed`,
              buildFailureEmail(jobId, shortMessage),
            ).catch((err: any) => console.error('Failure email error:', err.message));
        });
      }
    }

    await enforceLogLimit(jobId);
    await cache.del(keys.logInfo(jobId), keys.monitor(String(apiKeyDoc.organizationId), jobId), keys.monitors(String(apiKeyDoc.organizationId)));
    return sendSuccess({ res, req, statusCode: 201, message: 'Run log saved', data: { logId: runLog._id, runId } });
  } catch (err: any) {
    return sendError({ res, req, statusCode: 500, message: 'Failed to save run log', code: ERROR_CODES.LOG_SAVE_FAILED, details: err.message });
  }
};

export const deleteMonitor = async (req: any, res: any) => {
  const { jobId } = req.params;
  try {
    const deleted = await Monitor.findOneAndDelete({ jobId });
    if (!deleted) return sendError({ res, req, statusCode: 404, message: 'Monitor not found', code: ERROR_CODES.MONITOR_NOT_FOUND });
    await MonitorLog.deleteMany({ jobId });
    await cache.del(keys.monitor(String(deleted.organizationId), jobId), keys.monitors(String(deleted.organizationId)), keys.logInfo(jobId));
    return sendSuccess({ res, req, message: 'Monitor deleted', data: { jobId } });
  } catch (err: any) {
    return sendError({ res, req, statusCode: 500, message: 'Failed to delete monitor', code: ERROR_CODES.MONITOR_DELETE_FAILED, details: err.message });
  }
};

export const getMonitorLogInfo = async (req: any, res: any) => {
  const { jobId } = req.params;
  const orgId = req.user.organizationId as string;
  const orgObjId = toObjId(orgId);
  const page  = parseInt(req.query.page)  || 1;
  const limit = parseInt(req.query.limit) || 5;
  try {
    const data = await cache.wrap(`${keys.logInfo(jobId)}:p${page}:l${limit}`, async () => {
      const monitor = await Monitor.findOne({ jobId, organizationId: orgObjId });
      if (!monitor) return null;
      const allLogs = await MonitorLog.find({ jobId }).sort({ createdAt: -1 }).lean();
      if (!allLogs.length) return { monitor: { name: monitor.name, jobId: monitor.jobId, command: monitor.command, schedule: monitor.schedule, lastPingTime: monitor.lastPingTime, lastPingStatus: monitor.lastPingStatus }, latestLog: null, paginatedLogs: [], total: 0, totalPages: 0, page: 1 };
      const latestLog = allLogs[0];
      const rest = allLogs.slice(1);
      return { monitor: { name: monitor.name, jobId: monitor.jobId, command: monitor.command, schedule: monitor.schedule, lastPingTime: monitor.lastPingTime, lastPingStatus: monitor.lastPingStatus }, latestLog: { runId: latestLog.runId, status: latestLog.status, shortMessage: latestLog.shortMessage, fullLog: latestLog.fullLog, createdAt: latestLog.createdAt, triggeredBy: latestLog.triggeredBy }, paginatedLogs: rest.slice((page - 1) * limit, page * limit).map(l => ({ runId: l.runId, status: l.status, shortMessage: l.shortMessage, createdAt: l.createdAt, triggeredBy: l.triggeredBy })), total: rest.length, totalPages: Math.ceil(rest.length / limit), page };
    }, 30);
    if (!data) return sendError({ res, req, statusCode: 404, message: 'Monitor not found', code: ERROR_CODES.MONITOR_NOT_FOUND });
    return sendSuccess({ res, req, data, message: 'Monitor log info fetched', meta: { page: data.page, totalPages: data.totalPages, total: data.total } });
  } catch (err: any) {
    return sendError({ res, req, statusCode: 500, message: 'Failed to fetch monitor log info', code: ERROR_CODES.LOG_FETCH_FAILED });
  }
};

export const getFullLogByRunId = async (req: any, res: any) => {
  const { runId } = req.params;
  const orgId = req.user.organizationId as string;
  const orgObjId = toObjId(orgId);
  try {
    const data = await cache.wrap(keys.fullLog(runId), async () => {
      const log = await MonitorLog.findOne({ runId, organizationId: orgObjId });
      if (!log) return null;
      return { runId: log.runId, jobId: log.jobId, status: log.status, shortMessage: log.shortMessage, fullLog: log.fullLog, triggeredBy: log.triggeredBy, startedAt: log.startedAt, completedAt: log.completedAt, createdAt: log.createdAt };
    }, 120);
    if (!data) return sendError({ res, req, statusCode: 404, message: 'Log not found', code: ERROR_CODES.LOG_NOT_FOUND });
    return sendSuccess({ res, req, data, message: 'Full log fetched' });
  } catch (err: any) {
    return sendError({ res, req, statusCode: 500, message: 'Failed to retrieve full log', code: ERROR_CODES.LOG_FETCH_FAILED });
  }
};
