import { NextFunction, Request, Response } from 'express';
import { SellerStatus, UserRole } from '@shopsphere/shared';
import { Seller } from '../models';
import { AppError } from '../utils/AppError';

export function authorize(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(AppError.unauthorized('Authentication required.'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(AppError.forbidden('You do not have permission to access this resource.'));
    }
    next();
  };
}

export async function requireApprovedSeller(req: Request, _res: Response, next: NextFunction) {
  try {
    if (!req.user) {
      return next(AppError.unauthorized('Authentication required.'));
    }
    if (req.user.role !== UserRole.SELLER && req.user.role !== UserRole.ADMIN) {
      return next(AppError.forbidden('Seller account required.'));
    }
    const seller = await Seller.findOne({ userId: req.user.id }).lean();
    if (!seller) {
      return next(AppError.forbidden('Seller profile not found. Please complete seller onboarding.'));
    }
    if (seller.status !== SellerStatus.APPROVED) {
      return next(
        AppError.forbidden(
          `Your seller account is currently ${seller.status}. Admin approval is required to perform this action.`
        )
      );
    }
    req.user.sellerId = seller._id.toString();
    next();
  } catch (err) {
    next(err);
  }
}

export async function attachSellerProfile(req: Request, _res: Response, next: NextFunction) {
  try {
    if (req.user?.role === UserRole.SELLER) {
      const seller = await Seller.findOne({ userId: req.user.id }).select('_id').lean();
      if (seller) {
        req.user.sellerId = seller._id.toString();
      }
    }
    next();
  } catch (err) {
    next(err);
  }
}
