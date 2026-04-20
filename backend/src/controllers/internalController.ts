import { Response } from 'express';
import Organization from '../models/Organization';
import User from '../models/User';
import Monitor from '../models/Monitor';
import MonitorLog from '../models/monitorlog';
import ApiKey from '../models/ApiKey';
import cache from '../config/cache';
  import { sendSuccess, sendError, ERROR_CODES } from '../utils/response';

const KEYS = {
  auditLogs:     (p: number, l: number) => `internal:auditlogs:p${p}:l${l}`,
  organizations: () => `internal:organizations`,
  usagePlans:    () => `internal:usageplans`,
  revenue:       () => `internal:revenue`,
};

export const getAuditLogs = async (req: any, res: Response) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 50;
  try {
    const result = await cache.wrap(KEYS.auditLogs(page, limit), async () => {
      const logs  = await MonitorLog.find().sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean();
      const total = await MonitorLog.countDocuments();
      return { logs, total, page, totalPages: Math.ceil(total / limit) };
    }, 30);
    return sendSuccess({ res, req, data: result.logs, message: 'Audit logs fetched', meta: { total: result.total, page: result.page, totalPages: result.totalPages } });
  } catch (err: any) {
    return sendError({ res, req, statusCode: 500, message: 'Failed to fetch audit logs', code: ERROR_CODES.INTERNAL_FETCH_FAILED, details: err.message });
  }
};

export const getOrganizations = async (req: any, res: Response) => {
  try {
    const result = await cache.wrap(KEYS.organizations(), async () => {
      const orgs = await Organization.find({ orgType: 'client' }).lean();
      return Promise.all(orgs.map(async (org) => {
        const [userCount, monitorCount, apiKeyCount] = await Promise.all([
          User.countDocuments({ organizationId: org._id }),
          Monitor.countDocuments({ organizationId: org._id }),
          ApiKey.countDocuments({ organizationId: org._id, isActive: true }),
        ]);
        return { ...org, userCount, monitorCount, apiKeyCount };
      }));
    }, 60);
    return sendSuccess({ res, req, data: result, message: 'Organisations fetched', meta: { total: result.length } });
  } catch (err: any) {
    return sendError({ res, req, statusCode: 500, message: 'Failed to fetch organisations', code: ERROR_CODES.INTERNAL_FETCH_FAILED, details: err.message });
  }
};

export const getUsagePlans = async (req: any, res: Response) => {
  try {
    const result = await cache.wrap(KEYS.usagePlans(), async () => {
      const orgs = await Organization.find({ orgType: 'client' }).lean();
      return Promise.all(orgs.map(async (org) => {
        const [monitorCount, logCount, userCount] = await Promise.all([
          Monitor.countDocuments({ organizationId: org._id }),
          MonitorLog.countDocuments({ organizationId: org._id }),
          User.countDocuments({ organizationId: org._id }),
        ]);
        const tier = monitorCount >= 50 ? 'Enterprise' : monitorCount >= 10 ? 'Pro' : 'Free';
        return { orgId: org._id, orgName: org.name, slug: org.slug, tier, monitorCount, logCount, userCount, limits: { Free: { monitors: 5, logs: 1000, users: 3 }, Pro: { monitors: 50, logs: 50000, users: 20 }, Enterprise: { monitors: 999, logs: -1, users: -1 } }[tier] };
      }));
    }, 60);
    return sendSuccess({ res, req, data: result, message: 'Usage plans fetched', meta: { total: result.length } });
  } catch (err: any) {
    return sendError({ res, req, statusCode: 500, message: 'Failed to fetch usage plans', code: ERROR_CODES.INTERNAL_FETCH_FAILED, details: err.message });
  }
};

export const getRevenue = async (req: any, res: Response) => {
  try {
    const result = await cache.wrap(KEYS.revenue(), async () => {
      const PLAN_PRICE: Record<string, number> = { Free: 0, Pro: 29, Enterprise: 199 };
      const orgs = await Organization.find({ orgType: 'client' }).lean();
      let totalMRR = 0;
      const breakdown = await Promise.all(orgs.map(async (org) => {
        const monitorCount = await Monitor.countDocuments({ organizationId: org._id });
        const tier = monitorCount >= 50 ? 'Enterprise' : monitorCount >= 10 ? 'Pro' : 'Free';
        const mrr  = PLAN_PRICE[tier];
        totalMRR  += mrr;
        return { orgId: org._id, orgName: org.name, tier, mrr };
      }));
      return { totalMRR, totalARR: totalMRR * 12, totalOrgs: orgs.length, paidOrgs: breakdown.filter(o => o.mrr > 0).length, freeOrgs: breakdown.filter(o => o.mrr === 0).length, breakdown };
    }, 120);
    return sendSuccess({ res, req, data: result, message: 'Revenue fetched', meta: { totalMRR: result.totalMRR, totalARR: result.totalARR } });
  } catch (err: any) {
    return sendError({ res, req, statusCode: 500, message: 'Failed to fetch revenue', code: ERROR_CODES.INTERNAL_FETCH_FAILED, details: err.message });
  }
};
