import { Router, Request, Response } from 'express';
import { UserRole } from '@shopsphere/shared';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/apiResponse';
import { AppError } from '../utils/AppError';
import { validate } from '../middleware/validate';
import { authenticate } from '../middleware/auth';
import { authRateLimiter, otpRateLimiter } from '../middleware/rateLimit';
import { issueCsrfCookie } from '../middleware/csrf';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  sellerRegisterSchema,
  verifyEmailSchema,
} from '../validators/auth.validators';
import {
  changeUserPassword,
  loginUser,
  registerCustomer,
  registerSeller,
  requestPasswordReset,
  resetPasswordWithToken,
  rotateRefreshToken,
  verifyEmailAddress,
} from '../services/auth.service';
import {
  clearAuthCookies,
  REFRESH_COOKIE_NAME,
  setAuthCookies,
} from '../services/token.service';
import { Seller, Session, User } from '../models';
import { generateOtp, generateRandomToken, hashToken } from '../utils/crypto';
import { env } from '../config/env';
import { emailTemplates, queueEmail } from '../services/email.service';

const router = Router();

/**
 * @openapi
 * /auth/csrf-token:
 *   get:
 *     tags: [Auth]
 *     summary: Issue a double-submit CSRF cookie and return the token
 */
router.get('/csrf-token', (_req: Request, res: Response) => {
  const token = issueCsrfCookie(res);
  sendSuccess(res, { csrfToken: token }, 'CSRF token issued');
});

/**
 * @openapi
 * /auth/register:
 *   post:
 *     tags: [Auth]
 *     summary: Register a new customer account
 */
router.post(
  '/register',
  authRateLimiter,
  validate(registerSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const result = await registerCustomer({
      ...req.body,
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
    setAuthCookies(res, result.accessToken, result.refreshToken, false);
    const csrfToken = issueCsrfCookie(res);
    sendSuccess(
      res,
      { user: result.user, csrfToken, ...(result.devOtp ? { devOtp: result.devOtp } : {}) },
      'Account created! Please verify your email address.',
      201
    );
  })
);

/**
 * @openapi
 * /auth/seller/register:
 *   post:
 *     tags: [Auth]
 *     summary: Register a new seller account and submit onboarding application
 */
router.post(
  '/seller/register',
  authRateLimiter,
  validate(sellerRegisterSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const result = await registerSeller({
      ...req.body,
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
    setAuthCookies(res, result.accessToken, result.refreshToken, false);
    const csrfToken = issueCsrfCookie(res);
    sendSuccess(
      res,
      { user: result.user, seller: result.seller, csrfToken },
      'Seller application submitted! Pending admin approval.',
      201
    );
  })
);

/**
 * @openapi
 * /auth/login:
 *   post:
 *     tags: [Auth]
 *     summary: Log in as customer, seller, or admin
 */
router.post(
  '/login',
  authRateLimiter,
  validate(loginSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const result = await loginUser({
      ...req.body,
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
    setAuthCookies(res, result.accessToken, result.refreshToken, Boolean(req.body.rememberMe));
    const csrfToken = issueCsrfCookie(res);
    sendSuccess(
      res,
      { user: result.user, seller: result.seller, csrfToken },
      'Logged in successfully'
    );
  })
);

/**
 * @openapi
 * /auth/refresh:
 *   post:
 *     tags: [Auth]
 *     summary: Rotate refresh token and issue a fresh access token
 */
router.post(
  '/refresh',
  asyncHandler(async (req: Request, res: Response) => {
    const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
    if (!rawRefreshToken) {
      throw AppError.unauthorized('No refresh token found.');
    }
    const tokens = await rotateRefreshToken(rawRefreshToken);
    setAuthCookies(res, tokens.accessToken, tokens.refreshToken, tokens.rememberMe);
    const csrfToken = issueCsrfCookie(res);
    sendSuccess(res, { refreshed: true, csrfToken }, 'Session refreshed');
  })
);

router.post(
  '/verify-email',
  otpRateLimiter,
  validate(verifyEmailSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const user = await verifyEmailAddress(req.body);
    sendSuccess(res, { user }, 'Email verified successfully!');
  })
);

router.post(
  '/resend-verification',
  otpRateLimiter,
  validate(resendVerificationSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const user = await User.findOne({ email: req.body.email });
    if (user && !user.isEmailVerified) {
      const otp = generateOtp(6);
      const rawToken = generateRandomToken(32);
      user.emailVerifyOtpHash = hashToken(otp);
      user.emailVerifyOtpExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
      user.emailVerifyTokenHash = hashToken(rawToken);
      user.emailVerifyTokenExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
      await user.save();

      const verifyUrl = `${env.FRONTEND_URL}/verify-email?token=${rawToken}&email=${encodeURIComponent(user.email)}`;
      const tpl = emailTemplates.verifyEmail(user.name, otp, verifyUrl);
      await queueEmail({ to: user.email, ...tpl });
    }
    sendSuccess(res, null, 'If an unverified account exists, a new verification code has been sent.');
  })
);

router.post(
  '/forgot-password',
  otpRateLimiter,
  validate(forgotPasswordSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const result = await requestPasswordReset(req.body.email);
    sendSuccess(
      res,
      result.devToken ? { devToken: result.devToken } : null,
      'If an account exists with this email, password reset instructions have been sent.'
    );
  })
);

router.post(
  '/reset-password',
  authRateLimiter,
  validate(resetPasswordSchema),
  asyncHandler(async (req: Request, res: Response) => {
    await resetPasswordWithToken(req.body.token, req.body.password);
    clearAuthCookies(res);
    sendSuccess(res, null, 'Password has been reset successfully. Please log in.');
  })
);

router.post(
  '/change-password',
  authenticate,
  validate(changePasswordSchema),
  asyncHandler(async (req: Request, res: Response) => {
    await changeUserPassword(
      req.user!.id,
      req.user!.sessionId,
      req.body.currentPassword,
      req.body.newPassword
    );
    sendSuccess(res, null, 'Password updated successfully.');
  })
);

router.post(
  '/logout',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    await Session.findByIdAndUpdate(req.user!.sessionId, {
      $set: { isRevoked: true, revokedReason: 'user_logout' },
    });
    clearAuthCookies(res);
    sendSuccess(res, null, 'Logged out successfully.');
  })
);

router.post(
  '/logout-all',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    await Session.updateMany(
      { userId: req.user!.id },
      { $set: { isRevoked: true, revokedReason: 'user_logout_all' } }
    );
    clearAuthCookies(res);
    sendSuccess(res, null, 'Logged out from all devices.');
  })
);

router.get(
  '/me',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const user = await User.findById(req.user!.id).lean();
    if (!user) throw AppError.notFound('User not found.');
    const seller =
      user.role === UserRole.SELLER
        ? await Seller.findOne({ userId: user._id }).lean()
        : null;
    sendSuccess(res, { user, seller }, 'Current user retrieved');
  })
);

router.get(
  '/sessions',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const sessions = await Session.find({
      userId: req.user!.id,
      isRevoked: false,
      expiresAt: { $gt: new Date() },
    })
      .select('userAgent ipAddress rememberMe lastUsedAt createdAt expiresAt')
      .sort({ lastUsedAt: -1 })
      .lean();

    const formatted = sessions.map((s) => ({
      ...s,
      isCurrent: s._id.toString() === req.user!.sessionId,
    }));
    sendSuccess(res, formatted, 'Active sessions retrieved');
  })
);

router.delete(
  '/sessions/:sessionId',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const session = await Session.findOneAndUpdate(
      { _id: req.params.sessionId, userId: req.user!.id },
      { $set: { isRevoked: true, revokedReason: 'manual_revoke' } },
      { new: true }
    );
    if (!session) throw AppError.notFound('Session not found.');
    sendSuccess(res, null, 'Session revoked.');
  })
);

export default router;
