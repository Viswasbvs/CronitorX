import { Response } from 'express';

// ─── Error code registry ──────────────────────────────────────────────────────
export const ERROR_CODES: Record<string, string> = {
  // auth
  AUTH_INVALID_CREDENTIALS : 'AUTH_001',
  AUTH_USER_EXISTS          : 'AUTH_002',
  AUTH_TOKEN_MISSING        : 'AUTH_003',
  AUTH_TOKEN_INVALID        : 'AUTH_004',
  AUTH_FORBIDDEN            : 'AUTH_005',
  // monitor
  MONITOR_NOT_FOUND         : 'MON_001',
  MONITOR_CREATE_FAILED     : 'MON_002',
  MONITOR_DELETE_FAILED     : 'MON_003',
  MONITOR_PING_FAILED       : 'MON_004',
  // log
  LOG_NOT_FOUND             : 'LOG_001',
  LOG_SAVE_FAILED           : 'LOG_002',
  LOG_FETCH_FAILED          : 'LOG_003',
  // user
  USER_NOT_FOUND            : 'USR_001',
  USER_INVITE_FAILED        : 'USR_002',
  USER_UPDATE_FAILED        : 'USR_003',
  USER_DELETE_FAILED        : 'USR_004',
  // apikey
  APIKEY_NOT_FOUND          : 'KEY_001',
  APIKEY_CREATE_FAILED      : 'KEY_002',
  APIKEY_REVOKE_FAILED      : 'KEY_003',
  APIKEY_ALREADY_EXISTS     : 'KEY_004',
  APIKEY_MISSING            : 'KEY_005',
  APIKEY_INVALID            : 'KEY_006',
  // rerun
  RERUN_ENQUEUE_FAILED      : 'RRN_001',
  RERUN_NOT_FOUND           : 'RRN_002',
  RERUN_SAVE_FAILED         : 'RRN_003',
  // internal
  INTERNAL_FORBIDDEN        : 'INT_001',
  INTERNAL_FETCH_FAILED     : 'INT_002',
  // generic
  VALIDATION_ERROR          : 'VAL_001',
  SERVER_ERROR              : 'SRV_001',
};

interface SuccessOptions {
  res        : Response;
  data?      : any;
  message?   : string;
  statusCode?: number;
  req?       : any;
  meta?      : Record<string, any>;
}

interface ErrorOptions {
  res        : Response;
  message    : string;
  code       : string;
  statusCode?: number;
  req?       : any;
  details?   : any;
}

export const sendSuccess = ({ res, data = null, message = 'Success', statusCode = 200, req, meta }: SuccessOptions) => {
  return res.status(statusCode).json({
    success   : true,
    statusCode,
    message,
    requestId : req?.requestId ?? null,
    timestamp : new Date().toISOString(),
    ...(meta ? { meta } : {}),
    data,
  });
};

export const sendError = ({ res, message, code, statusCode = 500, req, details }: ErrorOptions) => {
  return res.status(statusCode).json({
    success   : false,
    statusCode,
    message,
    errorCode : code,
    requestId : req?.requestId ?? null,
    timestamp : new Date().toISOString(),
    ...(details ? { details } : {}),
  });
};
