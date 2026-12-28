import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import {
  ALLOWED_ORDER_TRANSITIONS,
  OrderStatus,
  ProductStatus,
  SellerStatus,
  UserRole,
} from '@shopsphere/shared';
import { asyncHandler } from '../utils/asyncHandler';
import { buildPagination, parsePaginationQuery, sendSuccess } from '../utils/apiResponse';
import { AppError } from '../utils/AppError';
import { authenticate } from '../middleware/auth';
import { authorize, attachSellerProfile } from '../middleware/rbac';
import { validate } from '../middleware/validate';
import { orderStatusUpdateSchema } from '../validators/domain.validators';
import {
  Notification,
  Order,
  Product,
  Review,
  Seller,
  SellerLedger,
  SellerOrder,
} from '../models';
import { emailTemplates, queueEmail } from '../services/email.service';
import { invalidateCatalogCaches } from '../services/cache.service';

const router = Router();

// Public seller store profile
router.get(
  '/store/:slug',
  asyncHandler(async (req: Request, res: Response) => {
    const seller = await Seller.findOne({ storeSlug: req.params.slug, status: SellerStatus.APPROVED })
      .select('storeName storeSlug description logoUrl bannerUrl ratingAverage ratingCount businessAddress createdAt')
      .lean();
    if (!seller) throw AppError.notFound('Store not found.');
    const products = await Product.find({
      sellerId: seller._id,
      status: ProductStatus.PUBLISHED,
      deletedAt: { $exists: false },
    })
      .select('name slug brandName originalPrice sellingPrice discountPercentage stock images ratingAverage ratingCount')
      .limit(24)
      .lean();
    sendSuccess(res, { seller, products }, 'Store retrieved');
  })
);

// Protected seller routes below
router.use(authenticate, authorize(UserRole.SELLER, UserRole.ADMIN), attachSellerProfile);

router.get(
  '/dashboard',
  asyncHandler(async (req: Request, res: Response) => {
    const sellerId = req.user!.sellerId;
    if (!sellerId) throw AppError.notFound('Seller profile not found.');
    const sellerObjId = new mongoose.Types.ObjectId(sellerId);

    const [
      seller,
      totalProducts,
      lowStockCount,
      outOfStockCount,
      ordersAgg,
      ledgerAgg,
      revenueTrend,
      statusBreakdown,
      topProducts,
    ] = await Promise.all([
      Seller.findById(sellerId).lean(),
      Product.countDocuments({ sellerId: sellerObjId, deletedAt: { $exists: false } }),
      Product.countDocuments({
        sellerId: sellerObjId,
        deletedAt: { $exists: false },
        stock: { $gt: 0 },
        $expr: { $lte: ['$stock', '$lowStockThreshold'] },
      }),
      Product.countDocuments({ sellerId: sellerObjId, deletedAt: { $exists: false }, stock: 0 }),
      SellerOrder.aggregate([
        { $match: { sellerId: sellerObjId } },
        {
          $group: {
            _id: null,
            totalOrders: { $sum: 1 },
            pendingOrders: {
              $sum: {
                $cond: [
                  { $in: ['$status', [OrderStatus.CONFIRMED, OrderStatus.PROCESSING, OrderStatus.PACKED]] },
                  1,
                  0,
                ],
              },
            },
            completedOrders: {
              $sum: { $cond: [{ $eq: ['$status', OrderStatus.DELIVERED] }, 1, 0] },
            },
            totalRevenue: {
              $sum: {
                $cond: [
                  { $not: [{ $in: ['$status', [OrderStatus.CANCELLED, OrderStatus.PENDING_PAYMENT]] }] },
                  '$subtotal',
                  0,
                ],
              },
            },
            totalCommission: {
              $sum: {
                $cond: [
                  { $not: [{ $in: ['$status', [OrderStatus.CANCELLED, OrderStatus.PENDING_PAYMENT]] }] },
                  '$commissionAmount',
                  0,
                ],
              },
            },
            netEarnings: {
              $sum: {
                $cond: [
                  { $not: [{ $in: ['$status', [OrderStatus.CANCELLED, OrderStatus.PENDING_PAYMENT]] }] },
                  '$sellerNetAmount',
                  0,
                ],
              },
            },
          },
        },
      ]),
      SellerLedger.aggregate([
        { $match: { sellerId: sellerObjId } },
        { $group: { _id: '$status', amount: { $sum: '$netAmount' } } },
      ]),
      SellerOrder.aggregate([
        {
          $match: {
            sellerId: sellerObjId,
            status: { $nin: [OrderStatus.CANCELLED, OrderStatus.PENDING_PAYMENT] },
          },
        },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            revenue: { $sum: '$subtotal' },
            earnings: { $sum: '$sellerNetAmount' },
            orders: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
        { $limit: 30 },
      ]),
      SellerOrder.aggregate([
        { $match: { sellerId: sellerObjId } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Product.find({ sellerId: sellerObjId, deletedAt: { $exists: false } })
        .select('name slug sellingPrice stock salesCount ratingAverage images')
        .sort({ salesCount: -1 })
        .limit(6)
        .lean(),
    ]);

    const stats = ordersAgg[0] || {
      totalOrders: 0,
      pendingOrders: 0,
      completedOrders: 0,
      totalRevenue: 0,
      totalCommission: 0,
      netEarnings: 0,
    };

    sendSuccess(res, {
      seller,
      metrics: {
        totalProducts,
        lowStockCount,
        outOfStockCount,
        ...stats,
        averageRating: seller?.ratingAverage ?? 0,
      },
      ledgerSummary: ledgerAgg,
      revenueTrend,
      statusBreakdown,
      topProducts,
    }, 'Seller dashboard loaded');
  })
);

router.get(
  '/products',
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit, skip } = parsePaginationQuery(req.query as Record<string, unknown>, 20);
    const filter: Record<string, unknown> = {
      sellerId: req.user!.sellerId,
      deletedAt: { $exists: false },
    };
    if (req.query.status) filter.status = req.query.status;
    if (req.query.lowStock === 'true') {
      filter.$expr = { $lte: ['$stock', '$lowStockThreshold'] };
    }
    const [items, total] = await Promise.all([
      Product.find(filter)
        .populate('categoryId', 'name')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Product.countDocuments(filter),
    ]);
    sendSuccess(res, items, 'Seller products retrieved', 200, buildPagination(page, limit, total));
  })
);

router.patch(
  '/products/:id/stock',
  asyncHandler(async (req: Request, res: Response) => {
    const stock = Math.max(0, parseInt(String(req.body.stock ?? '0'), 10));
    const sellingPrice = req.body.sellingPrice !== undefined ? Number(req.body.sellingPrice) : undefined;
    const update: Record<string, unknown> = { stock };
    if (sellingPrice && sellingPrice > 0) update.sellingPrice = sellingPrice;

    const product = await Product.findOneAndUpdate(
      { _id: req.params.id, sellerId: req.user!.sellerId, deletedAt: { $exists: false } },
      { $set: update },
      { new: true }
    );
    if (!product) throw AppError.notFound('Product not found.');
    await invalidateCatalogCaches(product.slug);
    sendSuccess(res, product, 'Inventory updated');
  })
);

router.get(
  '/orders',
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit, skip } = parsePaginationQuery(req.query as Record<string, unknown>, 20);
    const filter: Record<string, unknown> = { sellerId: req.user!.sellerId };
    if (req.query.status) filter.status = req.query.status;

    const [orders, total] = await Promise.all([
      SellerOrder.find(filter)
        .populate('userId', 'name email phone')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      SellerOrder.countDocuments(filter),
    ]);
    sendSuccess(res, orders, 'Seller orders retrieved', 200, buildPagination(page, limit, total));
  })
);

router.patch(
  '/orders/:id/status',
  validate(orderStatusUpdateSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const sellerOrder = await SellerOrder.findOne({
      _id: req.params.id,
      sellerId: req.user!.sellerId,
    });
    if (!sellerOrder) throw AppError.notFound('Order not found.');

    const nextStatus = req.body.status as OrderStatus;
    const allowed = ALLOWED_ORDER_TRANSITIONS[sellerOrder.status] || [];
    if (!allowed.includes(nextStatus) && sellerOrder.status !== nextStatus) {
      throw AppError.badRequest(
        `Cannot transition order from "${sellerOrder.status}" to "${nextStatus}".`
      );
    }

    sellerOrder.status = nextStatus;
    if (req.body.trackingNumber) sellerOrder.trackingNumber = req.body.trackingNumber;
    if (req.body.courierName) sellerOrder.courierName = req.body.courierName;
    if (nextStatus === OrderStatus.SHIPPED) sellerOrder.shippedAt = new Date();
    if (nextStatus === OrderStatus.DELIVERED) sellerOrder.deliveredAt = new Date();
    sellerOrder.statusHistory.push({
      status: nextStatus,
      note: req.body.note,
      changedBy: new mongoose.Types.ObjectId(req.user!.id),
      timestamp: new Date(),
    });
    await sellerOrder.save();

    // Sync parent order status based on all sibling sub-orders
    const parent = await Order.findById(sellerOrder.parentOrderId);
    if (parent) {
      parent.orderStatus = nextStatus;
      if (nextStatus === OrderStatus.DELIVERED) parent.deliveredAt = new Date();
      parent.statusHistory.push({
        status: nextStatus,
        note: req.body.note || `Updated by seller (${sellerOrder.subOrderNumber})`,
        changedBy: new mongoose.Types.ObjectId(req.user!.id),
        timestamp: new Date(),
      });
      await parent.save();

      if (nextStatus === OrderStatus.SHIPPED) {
        const tpl = emailTemplates.orderShipped(
          parent.customerName,
          parent.orderNumber,
          req.body.trackingNumber,
          req.body.courierName
        );
        await queueEmail({ to: parent.customerEmail, ...tpl });
      }
      await Notification.create({
        userId: parent.userId,
        type: 'order',
        title: `Order ${parent.orderNumber} ${nextStatus.replace(/_/g, ' ')}`,
        message: req.body.trackingNumber
          ? `Tracking #: ${req.body.trackingNumber} (${req.body.courierName || 'Courier'})`
          : `Your order status is now ${nextStatus.replace(/_/g, ' ')}.`,
        link: `/dashboard/orders/${parent._id}`,
      });
    }

    // Mark ledger entry available upon delivery
    if (nextStatus === OrderStatus.DELIVERED) {
      await SellerLedger.updateMany(
        { sellerOrderId: sellerOrder._id, status: 'pending' },
        { $set: { status: 'available' } }
      );
    }

    sendSuccess(res, sellerOrder, 'Order status updated');
  })
);

router.get(
  '/earnings',
  asyncHandler(async (req: Request, res: Response) => {
    const entries = await SellerLedger.find({ sellerId: req.user!.sellerId })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    const totals = entries.reduce(
      (acc, e) => {
        acc.gross += e.grossAmount;
        acc.commission += e.commissionAmount;
        acc.net += e.netAmount;
        if (e.status === 'available') acc.available += e.netAmount;
        if (e.status === 'pending') acc.pending += e.netAmount;
        return acc;
      },
      { gross: 0, commission: 0, net: 0, available: 0, pending: 0 }
    );
    sendSuccess(res, { entries, totals }, 'Seller ledger retrieved');
  })
);

router.get(
  '/reviews',
  asyncHandler(async (req: Request, res: Response) => {
    const productIds = await Product.find({ sellerId: req.user!.sellerId }).distinct('_id');
    const reviews = await Review.find({ productId: { $in: productIds } })
      .populate('productId', 'name slug images')
      .populate('userId', 'name')
      .sort({ createdAt: -1 })
      .lean();
    sendSuccess(res, reviews, 'Seller product reviews retrieved');
  })
);

router.get(
  '/profile',
  asyncHandler(async (req: Request, res: Response) => {
    const seller = await Seller.findById(req.user!.sellerId).lean();
    if (!seller) throw AppError.notFound('Seller profile not found.');
    sendSuccess(res, seller, 'Seller profile retrieved');
  })
);

router.patch(
  '/profile',
  asyncHandler(async (req: Request, res: Response) => {
    const allowed = ['storeName', 'description', 'logoUrl', 'bannerUrl', 'businessEmail', 'businessPhone', 'businessAddress', 'bankDetails'];
    const update: Record<string, unknown> = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) update[key] = req.body[key];
    }
    const seller = await Seller.findByIdAndUpdate(
      req.user!.sellerId,
      { $set: update },
      { new: true, runValidators: true }
    );
    sendSuccess(res, seller, 'Store profile updated');
  })
);

export default router;
