import jwt from 'jsonwebtoken';
import { Response, NextFunction } from 'express';
import { sendError, ERROR_CODES } from '../utils/response';

export default (req: any, res: Response, next: NextFunction) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token)
    return sendError({ res, req, statusCode: 401, message: 'Access token not provided', code: ERROR_CODES.AUTH_TOKEN_MISSING });

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET as string);
    next();
  } catch (err: any) {
    return sendError({ res, req, statusCode: 401, message: 'Token is expired or invalid', code: ERROR_CODES.AUTH_TOKEN_INVALID, details: err.message });
  }
};
