import User from '../models/User';
import bcrypt from 'bcryptjs';
import cache from '../config/cache';
import { sendSuccess, sendError, ERROR_CODES } from '../utils/response';

const userListKey = (orgId: string) => `users:${orgId}`;

export const invite_user = async (req: any, res: any) => {
  const { name, email, password, roleId } = req.body;
  if (!name || !email || !password)
    return sendError({ res, req, statusCode: 400, message: 'name, email and password are required', code: ERROR_CODES.VALIDATION_ERROR });
  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email, passwordHash: hashedPassword, organizationId: req.user.organizationId, roleId: roleId || null, createdAt: new Date() });
    await cache.del(userListKey(req.user.organizationId));
    return sendSuccess({ res, req, statusCode: 201, message: 'User invited successfully', data: { id: user._id, name: user.name, email: user.email } });
  } catch (err: any) {
    return sendError({ res, req, statusCode: 500, message: 'Failed to invite user', code: ERROR_CODES.USER_INVITE_FAILED, details: err.message });
  }
};

export const update_user_role = async (req: any, res: any) => {
  const { roleId } = req.body;
  if (!roleId) return sendError({ res, req, statusCode: 400, message: 'roleId is required', code: ERROR_CODES.VALIDATION_ERROR });
  try {
    const user = await User.findOneAndUpdate({ _id: req.params.userId, organizationId: req.user.organizationId }, { roleId }, { new: true });
    if (!user) return sendError({ res, req, statusCode: 404, message: 'User not found', code: ERROR_CODES.USER_NOT_FOUND });
    await cache.del(userListKey(req.user.organizationId));
    return sendSuccess({ res, req, message: 'User role updated', data: { id: user._id, roleId: user.roleId } });
  } catch (err: any) {
    return sendError({ res, req, statusCode: 500, message: 'Failed to update user role', code: ERROR_CODES.USER_UPDATE_FAILED, details: err.message });
  }
};

export const delete_users = async (req: any, res: any) => {
  try {
    const user = await User.findOneAndDelete({ _id: req.params.userId, organizationId: req.user.organizationId });
    if (!user) return sendError({ res, req, statusCode: 404, message: 'User not found', code: ERROR_CODES.USER_NOT_FOUND });
    await cache.del(userListKey(req.user.organizationId));
    return sendSuccess({ res, req, message: 'User removed successfully', data: { id: req.params.userId } });
  } catch (err: any) {
    return sendError({ res, req, statusCode: 500, message: 'Failed to remove user', code: ERROR_CODES.USER_DELETE_FAILED, details: err.message });
  }
};

export const get_users = async (req: any, res: any) => {
  const orgId = req.user.organizationId;
  try {
    const users = await cache.wrap(userListKey(orgId), () => User.find({ organizationId: orgId }).populate('roleId').lean(), 60);
    return sendSuccess({ res, req, data: users, message: 'Users fetched', meta: { total: users.length } });
  } catch (err: any) {
    return sendError({ res, req, statusCode: 500, message: 'Failed to fetch users', code: ERROR_CODES.SERVER_ERROR, details: err.message });
  }
};
