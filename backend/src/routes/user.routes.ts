import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/apiResponse';
import { AppError } from '../utils/AppError';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { Address, Notification, Product, User } from '../models';
import { addressSchema } from '../validators/domain.validators';

export const userRouter = Router();
export const addressRouter = Router();
export const notificationRouter = Router();

const updateProfileSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(100).optional(),
    phone: z.string().trim().optional(),
    avatarUrl: z.string().url().optional().or(z.literal('')),
  }),
});

userRouter.get(
  '/profile',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const user = await User.findById(req.user!.id)
      .populate({
        path: 'recentlyViewedProductIds',
        select: 'name slug brandName originalPrice sellingPrice discountPercentage images ratingAverage ratingCount stock',
      })
      .lean();
    if (!user) throw AppError.notFound('User not found.');
    sendSuccess(res, user, 'Profile retrieved');
  })
);

userRouter.patch(
  '/profile',
  authenticate,
  validate(updateProfileSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const user = await User.findByIdAndUpdate(
      req.user!.id,
      { $set: req.body },
      { new: true, runValidators: true }
    );
    if (!user) throw AppError.notFound('User not found.');
    sendSuccess(res, user.toJSON(), 'Profile updated');
  })
);

// Addresses
addressRouter.get(
  '/',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const addresses = await Address.find({ userId: req.user!.id })
      .sort({ isDefault: -1, createdAt: -1 })
      .lean();
    sendSuccess(res, addresses, 'Addresses retrieved');
  })
);

addressRouter.post(
  '/',
  authenticate,
  validate(addressSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const count = await Address.countDocuments({ userId: req.user!.id });
    const isDefault = count === 0 ? true : Boolean(req.body.isDefault);
    if (isDefault) {
      await Address.updateMany({ userId: req.user!.id }, { $set: { isDefault: false } });
    }
    const address = await Address.create({ ...req.body, userId: req.user!.id, isDefault });
    sendSuccess(res, address, 'Address saved', 201);
  })
);

addressRouter.patch(
  '/:id',
  authenticate,
  validate(addressSchema),
  asyncHandler(async (req: Request, res: Response) => {
    if (req.body.isDefault) {
      await Address.updateMany({ userId: req.user!.id }, { $set: { isDefault: false } });
    }
    const address = await Address.findOneAndUpdate(
      { _id: req.params.id, userId: req.user!.id },
      { $set: req.body },
      { new: true, runValidators: true }
    );
    if (!address) throw AppError.notFound('Address not found.');
    sendSuccess(res, address, 'Address updated');
  })
);

addressRouter.delete(
  '/:id',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const address = await Address.findOneAndDelete({ _id: req.params.id, userId: req.user!.id });
    if (!address) throw AppError.notFound('Address not found.');
    if (address.isDefault) {
      const next = await Address.findOne({ userId: req.user!.id }).sort({ createdAt: -1 });
      if (next) {
        next.isDefault = true;
        await next.save();
      }
    }
    sendSuccess(res, null, 'Address deleted');
  })
);

// Notifications
notificationRouter.get(
  '/',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const [items, unreadCount] = await Promise.all([
      Notification.find({ userId: req.user!.id }).sort({ createdAt: -1 }).limit(50).lean(),
      Notification.countDocuments({ userId: req.user!.id, isRead: false }),
    ]);
    sendSuccess(res, { items, unreadCount }, 'Notifications retrieved');
  })
);

notificationRouter.patch(
  '/read-all',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    await Notification.updateMany(
      { userId: req.user!.id, isRead: false },
      { $set: { isRead: true, readAt: new Date() } }
    );
    sendSuccess(res, null, 'All notifications marked as read');
  })
);

notificationRouter.patch(
  '/:id/read',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const notif = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.user!.id },
      { $set: { isRead: true, readAt: new Date() } },
      { new: true }
    );
    if (!notif) throw AppError.notFound('Notification not found.');
    sendSuccess(res, notif, 'Marked as read');
  })
);

// Recently viewed helper endpoint
userRouter.get(
  '/recently-viewed',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const user = await User.findById(req.user!.id).select('recentlyViewedProductIds').lean();
    const ids = user?.recentlyViewedProductIds ?? [];
    const products = ids.length
      ? await Product.find({ _id: { $in: ids } })
          .select('name slug brandName sellingPrice originalPrice discountPercentage images ratingAverage ratingCount stock')
          .lean()
      : [];
    sendSuccess(res, products, 'Recently viewed products');
  })
);
