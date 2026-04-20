import ApiKey from '../models/ApiKey';
import bcrypt from 'bcryptjs';
import { sendSuccess, sendError, ERROR_CODES } from '../utils/response';

export const listApiKeys = async (req: any, res: any) => {
  try {
    const keys = await ApiKey.find({ organizationId: req.user.organizationId })
      .populate('userId', 'name email').sort({ createdAt: -1 }).lean();
    const masked = keys.map(k => ({ ...k, key: k.key ? `${k.key.slice(0, 8)}${'*'.repeat(12)}` : null }));
    return sendSuccess({ res, req, data: masked, message: 'API keys fetched', meta: { total: masked.length } });
  } catch (err: any) {
    return sendError({ res, req, statusCode: 500, message: 'Failed to fetch API keys', code: ERROR_CODES.SERVER_ERROR, details: err.message });
  }
};

export const createApiKey = async (req: any, res: any) => {
  const { label, expiresAt } = req.body;
  try {
    const existing = await ApiKey.findOne({ organizationId: req.user.organizationId });
    if (existing)
      return sendError({ res, req, statusCode: 409, message: 'Organisation already has an API key. Revoke or delete it first.', code: ERROR_CODES.APIKEY_ALREADY_EXISTS });

    const plainKey  = `api_${Math.random().toString(36).substring(2, 15)}${Math.random().toString(36).substring(2, 15)}`;
    const hashedKey = await bcrypt.hash(plainKey, 10);
    const apiKey    = await ApiKey.create({ key: plainKey, hashedKey, label: label || 'Default Key', organizationId: req.user.organizationId, userId: req.user.id, createdAt: new Date(), isActive: true, expiresAt: expiresAt ? new Date(expiresAt) : null });

    return sendSuccess({
      res, req, statusCode: 201, message: 'API key created. Copy it now — it will not be shown again.',
      data: { key: plainKey, id: apiKey._id, label: apiKey.label, createdAt: apiKey.createdAt },
    });
  } catch (err: any) {
    return sendError({ res, req, statusCode: 500, message: 'Failed to create API key', code: ERROR_CODES.APIKEY_CREATE_FAILED, details: err.message });
  }
};

export const revokeApiKey = async (req: any, res: any) => {
  try {
    const key = await ApiKey.findOneAndUpdate({ _id: req.params.id, organizationId: req.user.organizationId }, { isActive: false }, { new: true });
    if (!key) return sendError({ res, req, statusCode: 404, message: 'API key not found', code: ERROR_CODES.APIKEY_NOT_FOUND });
    return sendSuccess({ res, req, message: 'API key revoked', data: { id: key._id } });
  } catch (err: any) {
    return sendError({ res, req, statusCode: 500, message: 'Failed to revoke API key', code: ERROR_CODES.APIKEY_REVOKE_FAILED, details: err.message });
  }
};

export const deleteApiKey = async (req: any, res: any) => {
  try {
    const key = await ApiKey.findOneAndDelete({ _id: req.params.id, organizationId: req.user.organizationId });
    if (!key) return sendError({ res, req, statusCode: 404, message: 'API key not found', code: ERROR_CODES.APIKEY_NOT_FOUND });
    return sendSuccess({ res, req, message: 'API key deleted', data: { id: req.params.id } });
  } catch (err: any) {
    return sendError({ res, req, statusCode: 500, message: 'Failed to delete API key', code: ERROR_CODES.SERVER_ERROR, details: err.message });
  }
};
