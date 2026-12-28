import bcrypt from 'bcryptjs';
import slugify from 'slugify';
import mongoose from 'mongoose';
import { SellerStatus, UserRole, UserStatus } from '@shopsphere/shared';
import { Seller, Session, User } from '../models';
import { env } from '../config/env';
import { AppError } from '../utils/AppError';
import { generateOtp, generateRandomToken, hashToken } from '../utils/crypto';
import { emailTemplates, queueEmail } from './email.service';
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from './token.service';

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;
const BCRYPT_ROUNDS = env.isTest ? 4 : 12;

export async function createAuthSession(params: {
  userId: string;
  email: string;
  role: UserRole;
  sellerId?: string;
  rememberMe: boolean;
  userAgent?: string;
  ipAddress?: string;
}) {
  const tokenFamily = generateRandomToken(16);
  const expiresAt = new Date(
    Date.now() + (params.rememberMe ? 30 : 7) * 24 * 60 * 60 * 1000
  );

  const session = await Session.create({
    userId: params.userId,
    refreshTokenHash: 'pending',
    tokenFamily,
    userAgent: params.userAgent?.slice(0, 500),
    ipAddress: params.ipAddress,
    rememberMe: params.rememberMe,
    expiresAt,
  });

  const accessToken = signAccessToken({
    sub: params.userId,
    email: params.email,
    role: params.role,
    sid: session._id.toString(),
    sellerId: params.sellerId,
  });

  const refreshToken = signRefreshToken(
    {
      sub: params.userId,
      sid: session._id.toString(),
      fam: tokenFamily,
    },
    params.rememberMe
  );

  session.refreshTokenHash = hashToken(refreshToken);
  await session.save();

  return { accessToken, refreshToken, session };
}

export async function registerCustomer(data: {
  name: string;
  email: string;
  phone?: string;
  password: string;
  userAgent?: string;
  ipAddress?: string;
}) {
  const existing = await User.findOne({ email: data.email }).lean();
  if (existing) {
    throw AppError.conflict('An account with this email already exists.');
  }

  const passwordHash = await bcrypt.hash(data.password, BCRYPT_ROUNDS);
  const otp = generateOtp(6);
  const rawToken = generateRandomToken(32);

  const user = await User.create({
    name: data.name,
    email: data.email,
    phone: data.phone || undefined,
    passwordHash,
    role: UserRole.CUSTOMER, // Never allow public registration as admin
    status: UserStatus.ACTIVE,
    isEmailVerified: false,
    emailVerifyOtpHash: hashToken(otp),
    emailVerifyOtpExpiresAt: new Date(Date.now() + 15 * 60 * 1000),
    emailVerifyTokenHash: hashToken(rawToken),
    emailVerifyTokenExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });

  const verifyUrl = `${env.FRONTEND_URL}/verify-email?token=${rawToken}&email=${encodeURIComponent(user.email)}`;
  const tpl = emailTemplates.verifyEmail(user.name, otp, verifyUrl);
  await queueEmail({ to: user.email, ...tpl, dedupeKey: `verify:${user._id}:${rawToken.slice(0, 12)}` });

  const { accessToken, refreshToken } = await createAuthSession({
    userId: user._id.toString(),
    email: user.email,
    role: user.role,
    rememberMe: false,
    userAgent: data.userAgent,
    ipAddress: data.ipAddress,
  });

  return {
    user: user.toJSON(),
    accessToken,
    refreshToken,
    devOtp: env.isDev || env.isTest ? otp : undefined,
  };
}

export async function registerSeller(data: {
  name: string;
  email: string;
  phone: string;
  password: string;
  storeName: string;
  description?: string;
  businessEmail: string;
  businessPhone: string;
  gstNumber?: string;
  panNumber?: string;
  businessAddress: {
    line1: string;
    line2?: string;
    city: string;
    state: string;
    pinCode: string;
    country: string;
  };
  userAgent?: string;
  ipAddress?: string;
}) {
  const existingUser = await User.findOne({ email: data.email }).lean();
  if (existingUser) {
    throw AppError.conflict('An account with this email already exists.');
  }

  let baseSlug = slugify(data.storeName, { lower: true, strict: true }) || 'store';
  const existingStore = await Seller.findOne({ storeSlug: baseSlug }).lean();
  if (existingStore) {
    baseSlug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;
  }

  const passwordHash = await bcrypt.hash(data.password, BCRYPT_ROUNDS);
  const otp = generateOtp(6);
  const rawToken = generateRandomToken(32);

  const user = await User.create({
    name: data.name,
    email: data.email,
    phone: data.phone,
    passwordHash,
    role: UserRole.SELLER,
    status: UserStatus.ACTIVE,
    isEmailVerified: false,
    emailVerifyOtpHash: hashToken(otp),
    emailVerifyOtpExpiresAt: new Date(Date.now() + 15 * 60 * 1000),
    emailVerifyTokenHash: hashToken(rawToken),
    emailVerifyTokenExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });

  const seller = await Seller.create({
    userId: user._id,
    storeName: data.storeName,
    storeSlug: baseSlug,
    description: data.description || '',
    businessEmail: data.businessEmail,
    businessPhone: data.businessPhone,
    gstNumber: data.gstNumber || undefined,
    panNumber: data.panNumber || undefined,
    businessAddress: data.businessAddress,
    status: SellerStatus.PENDING,
  });

  const verifyUrl = `${env.FRONTEND_URL}/verify-email?token=${rawToken}&email=${encodeURIComponent(user.email)}`;
  const tpl = emailTemplates.verifyEmail(user.name, otp, verifyUrl);
  await queueEmail({ to: user.email, ...tpl });

  const { accessToken, refreshToken } = await createAuthSession({
    userId: user._id.toString(),
    email: user.email,
    role: user.role,
    sellerId: seller._id.toString(),
    rememberMe: false,
    userAgent: data.userAgent,
    ipAddress: data.ipAddress,
  });

  return {
    user: user.toJSON(),
    seller,
    accessToken,
    refreshToken,
  };
}

export async function loginUser(data: {
  email: string;
  password: string;
  rememberMe?: boolean;
  portal?: 'customer' | 'seller' | 'admin';
  userAgent?: string;
  ipAddress?: string;
}) {
  const user = await User.findOne({ email: data.email, deletedAt: { $exists: false } }).select(
    '+passwordHash +failedLoginAttempts +lockUntil'
  );

  if (!user) {
    throw AppError.unauthorized('Invalid email or password.');
  }

  if (user.lockUntil && user.lockUntil.getTime() > Date.now()) {
    const minsLeft = Math.ceil((user.lockUntil.getTime() - Date.now()) / 60000);
    throw AppError.tooManyRequests(
      `Account temporarily locked due to repeated failed attempts. Try again in ${minsLeft} minute(s).`
    );
  }

  const isPasswordValid = await bcrypt.compare(data.password, user.passwordHash);
  if (!isPasswordValid) {
    user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
    if (user.failedLoginAttempts >= MAX_FAILED_ATTEMPTS) {
      user.lockUntil = new Date(Date.now() + LOCK_DURATION_MS);
    }
    await user.save();
    throw AppError.unauthorized('Invalid email or password.');
  }

  if (user.status === UserStatus.SUSPENDED) {
    throw AppError.forbidden('Your account has been suspended. Contact support for assistance.');
  }

  if (data.portal === 'admin' && user.role !== UserRole.ADMIN) {
    throw AppError.forbidden('Access denied. Admin credentials required.');
  }
  if (data.portal === 'seller' && user.role !== UserRole.SELLER && user.role !== UserRole.ADMIN) {
    throw AppError.forbidden('Access denied. Please use a seller account.');
  }

  user.failedLoginAttempts = 0;
  user.lockUntil = undefined;
  user.lastLoginAt = new Date();
  await user.save();

  let seller = null;
  if (user.role === UserRole.SELLER) {
    seller = await Seller.findOne({ userId: user._id }).lean();
  }

  const { accessToken, refreshToken } = await createAuthSession({
    userId: user._id.toString(),
    email: user.email,
    role: user.role,
    sellerId: seller?._id.toString(),
    rememberMe: Boolean(data.rememberMe),
    userAgent: data.userAgent,
    ipAddress: data.ipAddress,
  });

  return {
    user: user.toJSON(),
    seller,
    accessToken,
    refreshToken,
  };
}

export async function rotateRefreshToken(rawToken: string) {
  let payload;
  try {
    payload = verifyRefreshToken(rawToken);
  } catch {
    throw AppError.unauthorized('Invalid or expired refresh token.');
  }

  const tokenHash = hashToken(rawToken);
  const session = await Session.findOne({ _id: payload.sid, userId: payload.sub });

  if (!session || session.expiresAt.getTime() <= Date.now()) {
    throw AppError.unauthorized('Session expired. Please log in again.');
  }

  // Reuse detection: if token matches previous hash or session is already revoked, revoke entire family
  if (session.isRevoked || session.previousRefreshTokenHash === tokenHash) {
    await Session.updateMany(
      { userId: payload.sub, tokenFamily: payload.fam },
      { $set: { isRevoked: true, revokedReason: 'refresh_token_reuse_detected' } }
    );
    throw AppError.unauthorized(
      'Security alert: session invalidated due to suspicious token reuse. Please log in again.'
    );
  }

  if (session.refreshTokenHash !== tokenHash) {
    await Session.updateMany(
      { userId: payload.sub, tokenFamily: payload.fam },
      { $set: { isRevoked: true, revokedReason: 'refresh_token_mismatch' } }
    );
    throw AppError.unauthorized('Session invalidated. Please log in again.');
  }

  const user = await User.findOne({ _id: payload.sub, deletedAt: { $exists: false } }).lean();
  if (!user || user.status === UserStatus.SUSPENDED) {
    session.isRevoked = true;
    session.revokedReason = 'account_unavailable';
    await session.save();
    throw AppError.unauthorized('Account is unavailable.');
  }

  const seller =
    user.role === UserRole.SELLER
      ? await Seller.findOne({ userId: user._id }).select('_id').lean()
      : null;

  const newAccessToken = signAccessToken({
    sub: user._id.toString(),
    email: user.email,
    role: user.role,
    sid: session._id.toString(),
    sellerId: seller?._id.toString(),
  });

  const newRefreshToken = signRefreshToken(
    {
      sub: user._id.toString(),
      sid: session._id.toString(),
      fam: session.tokenFamily,
    },
    session.rememberMe
  );

  session.previousRefreshTokenHash = session.refreshTokenHash;
  session.refreshTokenHash = hashToken(newRefreshToken);
  session.lastUsedAt = new Date();
  await session.save();

  return { accessToken: newAccessToken, refreshToken: newRefreshToken, rememberMe: session.rememberMe };
}

export async function verifyEmailAddress(params: { email?: string; otp?: string; token?: string }) {
  let user = null;
  if (params.token) {
    user = await User.findOne({
      emailVerifyTokenHash: hashToken(params.token),
      emailVerifyTokenExpiresAt: { $gt: new Date() },
    }).select('+emailVerifyOtpHash +emailVerifyTokenHash');
  } else if (params.email && params.otp) {
    user = await User.findOne({
      email: params.email,
      emailVerifyOtpHash: hashToken(params.otp),
      emailVerifyOtpExpiresAt: { $gt: new Date() },
    }).select('+emailVerifyOtpHash +emailVerifyTokenHash');
  }

  if (!user) {
    throw AppError.badRequest('Invalid or expired verification code or link.');
  }

  user.isEmailVerified = true;
  user.status = UserStatus.ACTIVE;
  user.emailVerifyOtpHash = undefined;
  user.emailVerifyOtpExpiresAt = undefined;
  user.emailVerifyTokenHash = undefined;
  user.emailVerifyTokenExpiresAt = undefined;
  await user.save();

  return user.toJSON();
}

export async function requestPasswordReset(email: string) {
  const user = await User.findOne({ email, deletedAt: { $exists: false } });
  // Always succeed silently to prevent email enumeration
  if (!user) return { sent: true };

  const rawToken = generateRandomToken(32);
  user.passwordResetTokenHash = hashToken(rawToken);
  user.passwordResetExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
  await user.save();

  const resetUrl = `${env.FRONTEND_URL}/reset-password?token=${rawToken}`;
  const tpl = emailTemplates.resetPassword(user.name, resetUrl);
  await queueEmail({ to: user.email, ...tpl });

  return { sent: true, devToken: env.isDev || env.isTest ? rawToken : undefined };
}

export async function resetPasswordWithToken(token: string, newPassword: string) {
  const user = await User.findOne({
    passwordResetTokenHash: hashToken(token),
    passwordResetExpiresAt: { $gt: new Date() },
  }).select('+passwordHash +passwordResetTokenHash');

  if (!user) {
    throw AppError.badRequest('Password reset link is invalid or has expired.');
  }

  user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  user.passwordResetTokenHash = undefined;
  user.passwordResetExpiresAt = undefined;
  user.failedLoginAttempts = 0;
  user.lockUntil = undefined;
  await user.save();

  // Revoke all active sessions after password reset
  await Session.updateMany(
    { userId: user._id },
    { $set: { isRevoked: true, revokedReason: 'password_reset' } }
  );

  return true;
}

export async function changeUserPassword(
  userId: string,
  currentSessionId: string,
  currentPassword: string,
  newPassword: string
) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) throw AppError.notFound('User not found.');

  const isValid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!isValid) throw AppError.badRequest('Current password is incorrect.');

  user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  await user.save();

  await Session.updateMany(
    { userId: new mongoose.Types.ObjectId(userId), _id: { $ne: currentSessionId } },
    { $set: { isRevoked: true, revokedReason: 'password_changed' } }
  );
  return true;
}
