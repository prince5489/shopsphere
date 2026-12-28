import { NextFunction, Request, Response } from 'express';
import { UserStatus } from '@shopsphere/shared';
import { ACCESS_COOKIE_NAME, verifyAccessToken } from '../services/token.service';
import { User, Session } from '../models';
import { AppError } from '../utils/AppError';

function extractAccessToken(req: Request): string | null {
  const cookieToken = req.cookies?.[ACCESS_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    return cookieToken;
  }
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = extractAccessToken(req);
    if (!token) {
      return next(AppError.unauthorized('Authentication required. Please log in.'));
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      return next(AppError.unauthorized('Access token invalid or expired.'));
    }

    const [user, session] = await Promise.all([
      User.findOne({ _id: payload.sub, deletedAt: { $exists: false } })
        .select('_id email role status')
        .lean(),
      Session.findOne({
        _id: payload.sid,
        userId: payload.sub,
        isRevoked: false,
        expiresAt: { $gt: new Date() },
      })
        .select('_id')
        .lean(),
    ]);

    if (!user) {
      return next(AppError.unauthorized('Account not found.'));
    }
    if (user.status === UserStatus.SUSPENDED) {
      return next(AppError.forbidden('Your account has been suspended. Please contact support.'));
    }
    if (!session) {
      return next(AppError.unauthorized('Session has expired or been revoked. Please log in again.'));
    }

    req.user = {
      id: user._id.toString(),
      email: user.email,
      role: user.role,
      sessionId: session._id.toString(),
      sellerId: payload.sellerId,
    };

    next();
  } catch (err) {
    next(err);
  }
}

export async function optionalAuthenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = extractAccessToken(req);
    if (!token) return next();

    const payload = verifyAccessToken(token);
    const session = await Session.findOne({
      _id: payload.sid,
      userId: payload.sub,
      isRevoked: false,
      expiresAt: { $gt: new Date() },
    })
      .select('_id')
      .lean();

    if (session) {
      req.user = {
        id: payload.sub,
        email: payload.email,
        role: payload.role,
        sessionId: session._id.toString(),
        sellerId: payload.sellerId,
      };
    }
  } catch {
    // Ignore invalid tokens for optional auth
  }
  next();
}
