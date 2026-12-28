import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';
import { generateRandomToken, timingSafeCompare } from '../utils/crypto';
import { AppError } from '../utils/AppError';

export const CSRF_COOKIE_NAME = 'csrfToken';
export const CSRF_HEADER_NAME = 'x-csrf-token';

export function issueCsrfCookie(res: Response): string {
  const token = generateRandomToken(24);
  res.cookie(CSRF_COOKIE_NAME, token, {
    httpOnly: false, // Readable by frontend JS to send back in header (double-submit pattern)
    secure: env.isProd,
    sameSite: env.isProd ? 'none' : 'lax',
    domain: env.COOKIE_DOMAIN || undefined,
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
  return token;
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const CSRF_EXEMPT_PATHS = new Set([
  '/api/v1/payments/webhook',
  '/api/v1/health',
  '/api/v1/auth/login',
  '/api/v1/auth/register',
  '/api/v1/auth/seller/register',
  '/api/v1/auth/forgot-password',
  '/api/v1/auth/reset-password',
  '/api/v1/auth/verify-email',
  '/api/v1/auth/resend-verification',
  '/api/v1/auth/refresh',
  '/api/v1/auth/csrf-token',
]);

export function csrfProtection(req: Request, _res: Response, next: NextFunction) {
  if (SAFE_METHODS.has(req.method)) return next();

  const path = req.originalUrl.split('?')[0];
  if (CSRF_EXEMPT_PATHS.has(path)) return next();

  // Only enforce CSRF when cookie-based auth is present
  const hasAuthCookie = Boolean(req.cookies?.accessToken || req.cookies?.refreshToken);
  if (!hasAuthCookie) return next();

  const cookieToken = req.cookies?.[CSRF_COOKIE_NAME];
  const headerToken = req.headers[CSRF_HEADER_NAME];

  if (
    typeof cookieToken !== 'string' ||
    typeof headerToken !== 'string' ||
    cookieToken.length < 16 ||
    !timingSafeCompare(cookieToken, headerToken)
  ) {
    return next(AppError.forbidden('Invalid or missing CSRF token'));
  }

  next();
}
