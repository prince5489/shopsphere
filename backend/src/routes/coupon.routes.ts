import { Router, Request, Response } from 'express';
import { UserRole } from '@shopsphere/shared';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/apiResponse';
import { AppError } from '../utils/AppError';
import { authenticate } from '../middleware/auth';
import { authorize, attachSellerProfile } from '../middleware/rbac';
import { validate } from '../middleware/validate';
import { createCouponSchema } from '../validators/domain.validators';
import { Coupon } from '../models';
import { validateAndCalculateCoupon } from '../services/coupon.service';

export const couponRouter = Router();

couponRouter.get(
  '/active',
  asyncHandler(async (_req: Request, res: Response) => {
    const now = new Date();
    const coupons = await Coupon.find({
      isActive: true,
      isPublic: { $ne: false },
      startsAt: { $lte: now },
      expiresAt: { $gt: now },
      sellerId: null,
    })
      .select('code title description type value minOrderValue maxDiscount expiresAt isFirstOrderOnly')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();
    sendSuccess(res, coupons, 'Active coupons retrieved');
  })
);

couponRouter.get(
  '/',
  authenticate,
  authorize(UserRole.SELLER, UserRole.ADMIN),
  attachSellerProfile,
  asyncHandler(async (req: Request, res: Response) => {
    const filter = req.user!.role === UserRole.ADMIN ? {} : { sellerId: req.user!.sellerId };
    const coupons = await Coupon.find(filter).sort({ createdAt: -1 }).lean();
    sendSuccess(res, coupons, 'Coupons retrieved');
  })
);

couponRouter.post(
  '/',
  authenticate,
  authorize(UserRole.SELLER, UserRole.ADMIN),
  attachSellerProfile,
  validate(createCouponSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const coupon = await Coupon.create({
      ...req.body,
      sellerId: req.user!.role === UserRole.SELLER ? req.user!.sellerId : null,
      createdBy: req.user!.id,
      startsAt: req.body.startsAt ? new Date(req.body.startsAt) : new Date(),
      expiresAt: new Date(req.body.expiresAt),
    });
    sendSuccess(res, coupon, 'Coupon created', 201);
  })
);

couponRouter.post(
  '/validate',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const result = await validateAndCalculateCoupon({
      code: String(req.body.code || ''),
      userId: req.user!.id,
      subtotal: Number(req.body.subtotal || 0),
      shippingCost: Number(req.body.shippingCost || 0),
      items: Array.isArray(req.body.items) ? req.body.items : [],
    });
    sendSuccess(res, {
      code: result.coupon.code,
      title: result.coupon.title,
      type: result.coupon.type,
      discountAmount: result.discountAmount,
      freeShipping: result.freeShipping,
    }, 'Coupon is valid!');
  })
);

couponRouter.delete(
  '/:id',
  authenticate,
  authorize(UserRole.SELLER, UserRole.ADMIN),
  attachSellerProfile,
  asyncHandler(async (req: Request, res: Response) => {
    const filter =
      req.user!.role === UserRole.ADMIN
        ? { _id: req.params.id }
        : { _id: req.params.id, sellerId: req.user!.sellerId };
    const coupon = await Coupon.findOneAndDelete(filter);
    if (!coupon) throw AppError.notFound('Coupon not found.');
    sendSuccess(res, null, 'Coupon deleted');
  })
);
