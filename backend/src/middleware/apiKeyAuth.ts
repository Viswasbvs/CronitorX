import ApiKey from '../models/ApiKey';
import { Response, NextFunction } from 'express';
import { sendError, ERROR_CODES } from '../utils/response';

export default async (req: any, res: Response, next: NextFunction) => {
  const apiKey = req.headers['x-api-key'];
  if (!apiKey)
    return sendError({ res, req, statusCode: 401, message: 'API key is missing', code: ERROR_CODES.APIKEY_MISSING });

  const apiKeyDoc = await ApiKey.findOne({ key: apiKey, isActive: true }).populate('userId organizationId');
  if (!apiKeyDoc)
    return sendError({ res, req, statusCode: 401, message: 'Invalid or inactive API key', code: ERROR_CODES.APIKEY_INVALID });

  req.apiKey = apiKeyDoc;
  next();
};
