import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import { OrderStatus, UserRole } from '@shopsphere/shared';
import { asyncHandler } from '../utils/asyncHandler';
import { buildPagination, parsePaginationQuery, sendSuccess } from '../utils/apiResponse';
import { AppError } from '../utils/AppError';
import { authenticate } from '../middleware/auth';
import { authorize, attachSellerProfile } from '../middleware/rbac';
import { validate } from '../middleware/validate';
import { reviewSchema } from '../validators/domain.validators';
import { Order, Product, Review } from '../models';
import { invalidateCatalogCaches } from '../services/cache.service';

const router = Router();

async function recomputeProductRating(productId: string | mongoose.Types.ObjectId) {
  const agg = await Review.aggregate([
    { $match: { productId: new mongoose.Types.ObjectId(productId.toString()), status: 'approved' } },
    {
      $group: {
        _id: '$rating',
        count: { $sum: 1 },
      },
    },
  ]);

  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let totalCount = 0;
  let totalScore = 0;
  for (const row of agg) {
    const rating = row._id as 1 | 2 | 3 | 4 | 5;
    if (rating >= 1 && rating <= 5) {
      distribution[rating] = row.count;
      totalCount += row.count;
      totalScore += rating * row.count;
    }
  }
  const avg = totalCount > 0 ? Math.round((totalScore / totalCount) * 10) / 10 : 0;
  await Product.findByIdAndUpdate(productId, {
    $set: {
      ratingAverage: avg,
      ratingCount: totalCount,
      ratingDistribution: distribution,
    },
  });
  await invalidateCatalogCaches();
}

router.get(
  '/product/:productId',
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit, skip } = parsePaginationQuery(req.query as Record<string, unknown>, 10);
    const filter = { productId: req.params.productId, status: 'approved' };
    const [reviews, total] = await Promise.all([
      Review.find(filter)
        .populate('userId', 'name avatarUrl')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Review.countDocuments(filter),
    ]);
    sendSuccess(res, reviews, 'Reviews retrieved', 200, buildPagination(page, limit, total));
  })
);

router.get(
  '/mine',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const reviews = await Review.find({ userId: req.user!.id })
      .populate('productId', 'name slug images')
      .sort({ createdAt: -1 })
      .lean();
    sendSuccess(res, reviews, 'Your reviews retrieved');
  })
);

router.post(
  '/',
  authenticate,
  validate(reviewSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const { productId, rating, title, comment, images } = req.body;

    // Enforce verified purchase requirement: only delivered orders qualify
    const deliveredOrder = await Order.findOne({
      userId: req.user!.id,
      orderStatus: OrderStatus.DELIVERED,
      'items.productId': new mongoose.Types.ObjectId(productId),
    })
      .select('_id')
      .lean();

    if (!deliveredOrder) {
      throw AppError.forbidden(
        'Only customers who have purchased and received this product can submit a verified review.'
      );
    }

    const existing = await Review.findOne({ productId, userId: req.user!.id }).lean();
    if (existing) {
      throw AppError.conflict('You have already submitted a review for this product.');
    }

    const review = await Review.create({
      productId,
      userId: req.user!.id,
      orderId: deliveredOrder._id,
      rating,
      title,
      comment,
      images,
      isVerifiedPurchase: true,
      status: 'approved',
    });

    await recomputeProductRating(productId);
    sendSuccess(res, review, 'Review submitted! Thank you for your feedback.', 201);
  })
);

router.patch(
  '/:id',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const review = await Review.findOne({ _id: req.params.id, userId: req.user!.id });
    if (!review) throw AppError.notFound('Review not found.');
    if (req.body.rating) review.rating = Number(req.body.rating);
    if (req.body.title) review.title = String(req.body.title).slice(0, 140);
    if (req.body.comment) review.comment = String(req.body.comment).slice(0, 2000);
    await review.save();
    await recomputeProductRating(review.productId);
    sendSuccess(res, review, 'Review updated');
  })
);

router.delete(
  '/:id',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const review = await Review.findById(req.params.id);
    if (!review) throw AppError.notFound('Review not found.');
    if (review.userId.toString() !== req.user!.id && req.user!.role !== UserRole.ADMIN) {
      throw AppError.forbidden('You cannot delete this review.');
    }
    const productId = review.productId;
    await review.deleteOne();
    await recomputeProductRating(productId);
    sendSuccess(res, null, 'Review deleted');
  })
);

router.post(
  '/:id/helpful',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const review = await Review.findById(req.params.id);
    if (!review) throw AppError.notFound('Review not found.');
    const uid = new mongoose.Types.ObjectId(req.user!.id);
    const hasVoted = review.helpfulVoters.some((id) => id.toString() === req.user!.id);
    if (hasVoted) {
      review.helpfulVoters = review.helpfulVoters.filter((id) => id.toString() !== req.user!.id);
    } else {
      review.helpfulVoters.push(uid);
    }
    review.helpfulCount = review.helpfulVoters.length;
    await review.save();
    sendSuccess(res, { helpfulCount: review.helpfulCount, voted: !hasVoted }, 'Vote updated');
  })
);

router.post(
  '/:id/response',
  authenticate,
  authorize(UserRole.SELLER, UserRole.ADMIN),
  attachSellerProfile,
  asyncHandler(async (req: Request, res: Response) => {
    const text = String(req.body.text ?? '').trim();
    if (!text) throw AppError.badRequest('Response text is required.');
    const review = await Review.findById(req.params.id).populate('productId', 'sellerId');
    if (!review) throw AppError.notFound('Review not found.');
    const product = review.productId as unknown as { sellerId: mongoose.Types.ObjectId };
    if (req.user!.role === UserRole.SELLER && product.sellerId.toString() !== req.user!.sellerId) {
      throw AppError.forbidden('You can only respond to reviews on your own products.');
    }
    review.sellerResponse = {
      text: text.slice(0, 1000),
      respondedAt: new Date(),
      sellerId: new mongoose.Types.ObjectId(req.user!.sellerId || req.user!.id),
    };
    await review.save();
    sendSuccess(res, review, 'Seller response posted');
  })
);

export default router;
