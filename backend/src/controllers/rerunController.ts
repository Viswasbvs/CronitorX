import RerunQueue from '../models/RerunQueue';
import Rerun from '../models/Rerun';
import mongoose from 'mongoose';
import cache from '../config/cache';
import { sendSuccess, sendError, ERROR_CODES } from '../utils/response';

const { ObjectId } = mongoose.Types;

const KEYS = {
  queue:  (apiKey: string) => `rerunqueue:${apiKey}`,
  reruns: (jobId: string)  => `reruns:${jobId}`,
};

export const enqueue_rerun = async (req: any, res: any) => {
  const { jobId, command, apiKey, triggeredBy } = req.body;
  if (!jobId || !command || !apiKey)
    return sendError({ res, req, statusCode: 400, message: 'jobId, command and apiKey are required', code: ERROR_CODES.VALIDATION_ERROR });
  try {
    await RerunQueue.create({ jobId, command, apiKey, triggeredBy });
    await cache.del(KEYS.queue(apiKey));
    return sendSuccess({ res, req, statusCode: 201, message: 'Rerun request enqueued', data: { jobId } });
  } catch (err: any) {
    return sendError({ res, req, statusCode: 500, message: 'Failed to enqueue rerun', code: ERROR_CODES.RERUN_ENQUEUE_FAILED, details: err.message });
  }
};

export const poll_rerun_trigger = async (req: any, res: any) => {
  const apiKey = req.header('x-api-key');
  if (!apiKey)
    return sendError({ res, req, statusCode: 401, message: 'API key is missing', code: ERROR_CODES.APIKEY_MISSING });
  try {
    const rerun = await RerunQueue.findOneAndUpdate(
      { status: 'queued', apiKey },
      { status: 'processing' },
      { sort: { createdAt: 1 }, new: true }
    );
    if (!rerun) return res.sendStatus(204);
    await cache.set(KEYS.queue(`processing:${rerun._id}`), rerun.toObject(), 300);
    return sendSuccess({ res, req, data: { id: rerun._id, jobId: rerun.jobId, command: rerun.command, triggeredBy: rerun.triggeredBy, apiKey: rerun.apiKey }, message: 'Rerun job fetched' });
  } catch (err: any) {
    return sendError({ res, req, statusCode: 500, message: 'Failed to get rerun', code: ERROR_CODES.SERVER_ERROR, details: err.message });
  }
};

export const update_rerun_status = async (req: any, res: any) => {
  const apiKey = req.header('x-api-key');
  const { id, jobId, status } = req.body;
  if (!apiKey) return sendError({ res, req, statusCode: 401, message: 'API key is missing', code: ERROR_CODES.APIKEY_MISSING });
  if (!jobId || !status) return sendError({ res, req, statusCode: 400, message: 'jobId and status are required', code: ERROR_CODES.VALIDATION_ERROR });
  try {
    const rerun = await RerunQueue.findOneAndUpdate({ _id: new ObjectId(id), apiKey, jobId }, { $set: { status } }, { new: true });
    if (!rerun) return sendError({ res, req, statusCode: 404, message: 'Job not found or unauthorized', code: ERROR_CODES.RERUN_NOT_FOUND });
    await cache.del(KEYS.queue(apiKey), KEYS.queue(`processing:${id}`));
    return sendSuccess({ res, req, message: `Job ${jobId} updated to '${status}'`, data: { jobId, status } });
  } catch (err: any) {
    return sendError({ res, req, statusCode: 500, message: 'Failed to update rerun status', code: ERROR_CODES.SERVER_ERROR, details: err.message });
  }
};

export const getRerunsForJob = async (req: any, res: any) => {
  const { jobId } = req.params;
  if (!jobId) return sendError({ res, req, statusCode: 400, message: 'jobId is required', code: ERROR_CODES.VALIDATION_ERROR });
  try {
    const cached = await cache.get(KEYS.reruns(jobId));
    if (cached) return sendSuccess({ res, req, data: cached, message: 'Reruns fetched' });
    const reruns = await Rerun.find({ jobId }).sort({ createdAt: -1 }).limit(20);
    await cache.set(KEYS.reruns(jobId), reruns, 60);
    return sendSuccess({ res, req, data: reruns, message: 'Reruns fetched' });
  } catch (err: any) {
    return sendError({ res, req, statusCode: 500, message: 'Failed to fetch reruns', code: ERROR_CODES.SERVER_ERROR, details: err.message });
  }
};

export const saveRerunResult = async (req: any, res: any) => {
  const { jobId, status, outputLog, triggeredBy, startedAt, completedAt, apiKey } = req.body;
  if (!jobId || !status || !outputLog || !startedAt || !completedAt || !apiKey)
    return sendError({ res, req, statusCode: 400, message: 'Missing required fields', code: ERROR_CODES.VALIDATION_ERROR });
  try {
    const rerun = await Rerun.create({ jobId, apiKey, triggeredBy, triggerSource: triggeredBy || 'manual', status, outputLog, startedAt: new Date(startedAt), completedAt: new Date(completedAt), createdAt: new Date() });
    await cache.del(KEYS.reruns(jobId));
    return sendSuccess({ res, req, statusCode: 201, message: 'Rerun result saved', data: { rerunId: rerun._id } });
  } catch (err: any) {
    return sendError({ res, req, statusCode: 500, message: 'Failed to save rerun result', code: ERROR_CODES.RERUN_SAVE_FAILED, details: err.message });
  }
};
