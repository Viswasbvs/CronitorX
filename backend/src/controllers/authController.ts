import User from '../models/User';
import Organization from '../models/Organization';
import Role from '../models/Role';
import Permission from '../models/Permission';
import RolePermission from '../models/RolePermission';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Request, Response } from 'express';
import ApiKey from '../models/ApiKey';
import { sendSuccess, sendError, ERROR_CODES } from '../utils/response';

const bootstrapOwnerRole = async (orgId: any) => {
  const allPermissions = await Permission.find().lean();
  const role = await Role.create({ name: 'Organization Owner', orgType: 'client', organizationId: orgId, createdAt: new Date() });
  await RolePermission.insertMany(allPermissions.map(p => ({ roleId: role._id, permissionId: p._id })));
  return role;
};

export const signup = async (req: Request, res: Response) => {
  try {
    const { name, email, password, organizationName, organizationSlug, emailDomain } = req.body;
    if (!name || !email || !password || !organizationName || !organizationSlug || !emailDomain)
      return sendError({ res, req, statusCode: 400, message: 'All fields are required', code: ERROR_CODES.VALIDATION_ERROR });

    let org = await Organization.findOne({ slug: organizationSlug });
    if (!org) {
      org = await Organization.create({ name: organizationName, slug: organizationSlug, emailDomain, orgType: 'client', createdAt: new Date() });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser)
      return sendError({ res, req, statusCode: 409, message: 'User already exists', code: ERROR_CODES.AUTH_USER_EXISTS });

    const foundRole = await Role.findOne({ name: 'Organization Owner', organizationId: org._id });
    const ownerRole = foundRole ?? await bootstrapOwnerRole(org._id);

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email, passwordHash: hashedPassword, organizationId: org._id, roleId: ownerRole._id, createdAt: new Date() });

    const plainKey  = `api_${Math.random().toString(36).substring(2, 15)}`;
    const hashedKey = await bcrypt.hash(plainKey, 10);
    await ApiKey.create({ key: plainKey, hashedKey, label: 'Default Key', organizationId: org._id, userId: user._id, createdAt: new Date(), isActive: true });

    const token = jwt.sign(
      { id: user._id, roleId: user.roleId, organizationId: org._id, orgType: 'client' },
      process.env.JWT_SECRET as string,
      { expiresIn: '1d' }
    );

    return sendSuccess({
      res, req, statusCode: 201, message: 'Account created successfully',
      data: {
        token, apiKey: plainKey,
        user: { id: user._id, name: user.name, email: user.email, role: ownerRole.name, roleId: user.roleId },
        organization: { id: org._id, name: org.name, slug: org.slug, orgType: 'client' },
      },
    });
  } catch (err: any) {
    return sendError({ res, req, statusCode: 500, message: 'Signup failed', code: ERROR_CODES.SERVER_ERROR, details: err.message });
  }
};

export const login = async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;
    if (!email || !password)
      return sendError({ res, req, statusCode: 400, message: 'Email and password are required', code: ERROR_CODES.VALIDATION_ERROR });

    const user = await User.findOne({ email }).populate('organizationId').populate('roleId');
    if (!user)
      return sendError({ res, req, statusCode: 401, message: 'Invalid credentials', code: ERROR_CODES.AUTH_INVALID_CREDENTIALS });

    const isMatch = await bcrypt.compare(password, user.passwordHash || '');
    if (!isMatch)
      return sendError({ res, req, statusCode: 401, message: 'Invalid credentials', code: ERROR_CODES.AUTH_INVALID_CREDENTIALS });

    const apiKeys  = await ApiKey.find({ organizationId: (user.organizationId as any)._id });
    const keyValues = apiKeys.map(k => k.key);

    user.lastLoginAt = new Date();
    await user.save();

    const token = jwt.sign(
      { id: user._id, roleId: user.roleId, organizationId: (user.organizationId as any)._id, orgType: (user.organizationId as any).orgType },
      process.env.JWT_SECRET as string,
      { expiresIn: '1d' }
    );

    return sendSuccess({
      res, req, message: 'Login successful',
      data: {
        token,
        user: { id: user._id, name: user.name, email: user.email, role: (user.roleId as any)?.name ?? null, roleId: user.roleId, apiKey: keyValues },
        organization: { id: (user.organizationId as any)._id, name: (user.organizationId as any).name, slug: (user.organizationId as any).slug, orgType: (user.organizationId as any).orgType },
      },
    });
  } catch (err: any) {
    return sendError({ res, req, statusCode: 500, message: 'Login failed', code: ERROR_CODES.SERVER_ERROR, details: err.message });
  }
};
