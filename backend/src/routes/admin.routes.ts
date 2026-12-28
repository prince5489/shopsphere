import { Router, Request, Response } from 'express';
import {
  OrderStatus,
  ProductStatus,
  SellerStatus,
  UserRole,
  UserStatus,
} from '@shopsphere/shared';
import { asyncHandler } from '../utils/asyncHandler';
import { buildPagination, parsePaginationQuery, sendSuccess } from '../utils/apiResponse';
import { AppError } from '../utils/AppError';
import { toCsv } from '../utils/csv';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/rbac';
import {
  AuditLog,
  Banner,
  Order,
  Payment,
  PlatformSettings,
  Product,
  Refund,
  Review,
  Seller,
  Session,
  User,
} from '../models';
import { recordAuditLog } from '../services/audit.service';
import { emailTemplates, queueEmail } from '../services/email.service';
import { invalidateCatalogCaches } from '../services/cache.service';

const router = Router();

router.use(authenticate, authorize(UserRole.ADMIN));

router.get(
  '/overview',
  asyncHandler(async (_req: Request, res: Response) => {
    const [
      totalCustomers,
      totalSellers,
      pendingSellers,
      totalProducts,
      pendingProducts,
      revenueAgg,
      refundAgg,
      revenueTrend,
      recentOrders,
      topSellers,
      topProducts,
    ] = await Promise.all([
      User.countDocuments({ role: UserRole.CUSTOMER, deletedAt: { $exists: false } }),
      Seller.countDocuments({}),
      Seller.countDocuments({ status: SellerStatus.PENDING }),
      Product.countDocuments({ deletedAt: { $exists: false } }),
      Product.countDocuments({ status: ProductStatus.PENDING_APPROVAL, deletedAt: { $exists: false } }),
      Order.aggregate([
        { $match: { orderStatus: { $nin: [OrderStatus.CANCELLED, OrderStatus.PENDING_PAYMENT] } } },
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: '$pricing.totalAmount' },
            totalOrders: { $sum: 1 },
          },
        },
      ]),
      Refund.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 }, amount: { $sum: '$amount' } } },
      ]),
      Order.aggregate([
        { $match: { orderStatus: { $nin: [OrderStatus.CANCELLED, OrderStatus.PENDING_PAYMENT] } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            revenue: { $sum: '$pricing.totalAmount' },
            orders: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
        { $limit: 30 },
      ]),
      Order.find().sort({ createdAt: -1 }).limit(8).select('orderNumber customerName pricing orderStatus paymentStatus createdAt').lean(),
      Seller.find({ status: SellerStatus.APPROVED }).sort({ totalRevenue: -1 }).limit(5).select('storeName totalRevenue totalSalesCount ratingAverage').lean(),
      Product.find({ status: ProductStatus.PUBLISHED, deletedAt: { $exists: false } }).sort({ salesCount: -1 }).limit(5).select('name sellingPrice salesCount ratingAverage images').lean(),
    ]);

    const rev = revenueAgg[0] || { totalRevenue: 0, totalOrders: 0 };

    sendSuccess(res, {
      metrics: {
        totalRevenue: Math.round(rev.totalRevenue * 100) / 100,
        totalOrders: rev.totalOrders,
        totalCustomers,
        totalSellers,
        pendingSellers,
        totalProducts,
        pendingProducts,
        refundStats: refundAgg,
      },
      revenueTrend,
      recentOrders,
      topSellers,
      topProducts,
    }, 'Admin overview retrieved');
  })
);

// Users
router.get(
  '/customers',
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit, skip } = parsePaginationQuery(req.query as Record<string, unknown>, 20);
    const filter: Record<string, unknown> = { role: UserRole.CUSTOMER, deletedAt: { $exists: false } };
    if (req.query.status) filter.status = req.query.status;
    const [items, total] = await Promise.all([
      User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      User.countDocuments(filter),
    ]);
    sendSuccess(res, items, 'Customers retrieved', 200, buildPagination(page, limit, total));
  })
);

router.patch(
  '/users/:id/status',
  asyncHandler(async (req: Request, res: Response) => {
    const status = req.body.status as UserStatus;
    if (![UserStatus.ACTIVE, UserStatus.SUSPENDED].includes(status)) {
      throw AppError.badRequest('Invalid user status.');
    }
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { $set: { status, suspensionReason: req.body.reason } },
      { new: true }
    );
    if (!user) throw AppError.notFound('User not found.');
    if (status === UserStatus.SUSPENDED) {
      await Session.updateMany({ userId: user._id }, { $set: { isRevoked: true, revokedReason: 'admin_suspended' } });
    }
    await recordAuditLog({
      req,
      actorId: req.user!.id,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: `USER_${status.toUpperCase()}`,
      targetType: 'User',
      targetId: user._id.toString(),
      metadata: { reason: req.body.reason },
    });
    sendSuccess(res, user.toJSON(), `User marked as ${status}`);
  })
);

// Sellers
router.get(
  '/sellers',
  asyncHandler(async (req: Request, res: Response) => {
    const filter: Record<string, unknown> = {};
    if (req.query.status) filter.status = req.query.status;
    const sellers = await Seller.find(filter)
      .populate('userId', 'name email status')
      .sort({ createdAt: -1 })
      .lean();
    sendSuccess(res, sellers, 'Sellers retrieved');
  })
);

router.patch(
  '/sellers/:id/status',
  asyncHandler(async (req: Request, res: Response) => {
    const { status, reason, commissionRate } = req.body;
    if (!Object.values(SellerStatus).includes(status)) {
      throw AppError.badRequest('Invalid seller status.');
    }
    const update: Record<string, unknown> = { status };
    if (status === SellerStatus.APPROVED) {
      update.approvedAt = new Date();
      update.approvedBy = req.user!.id;
    }
    if (status === SellerStatus.REJECTED) update.rejectionReason = reason;
    if (status === SellerStatus.SUSPENDED) update.suspensionReason = reason;
    if (commissionRate !== undefined) update.commissionRate = Number(commissionRate);

    const seller = await Seller.findByIdAndUpdate(req.params.id, { $set: update }, { new: true });
    if (!seller) throw AppError.notFound('Seller not found.');

    const tpl = emailTemplates.sellerStatus(seller.storeName, status, reason);
    await queueEmail({ to: seller.businessEmail, ...tpl });

    await recordAuditLog({
      req,
      actorId: req.user!.id,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: `SELLER_${status.toUpperCase()}`,
      targetType: 'Seller',
      targetId: seller._id.toString(),
      metadata: { reason, commissionRate },
    });
    sendSuccess(res, seller, `Seller status updated to ${status}`);
  })
);

// Products moderation
router.get(
  '/products',
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit, skip } = parsePaginationQuery(req.query as Record<string, unknown>, 25);
    const filter: Record<string, unknown> = { deletedAt: { $exists: false } };
    if (req.query.status) filter.status = req.query.status;
    const [items, total] = await Promise.all([
      Product.find(filter)
        .populate('sellerId', 'storeName')
        .populate('categoryId', 'name')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Product.countDocuments(filter),
    ]);
    sendSuccess(res, items, 'Products retrieved', 200, buildPagination(page, limit, total));
  })
);

router.patch(
  '/products/:id/status',
  asyncHandler(async (req: Request, res: Response) => {
    const { status, rejectionReason, isFeatured } = req.body;
    const update: Record<string, unknown> = {};
    if (status && Object.values(ProductStatus).includes(status)) update.status = status;
    if (rejectionReason !== undefined) update.rejectionReason = rejectionReason;
    if (isFeatured !== undefined) update.isFeatured = Boolean(isFeatured);

    const product = await Product.findByIdAndUpdate(req.params.id, { $set: update }, { new: true });
    if (!product) throw AppError.notFound('Product not found.');
    await invalidateCatalogCaches(product.slug);

    await recordAuditLog({
      req,
      actorId: req.user!.id,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'PRODUCT_MODERATED',
      targetType: 'Product',
      targetId: product._id.toString(),
      metadata: update,
    });
    sendSuccess(res, product, 'Product updated');
  })
);

// Orders & payments
router.get(
  '/orders',
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit, skip } = parsePaginationQuery(req.query as Record<string, unknown>, 20);
    const filter: Record<string, unknown> = {};
    if (req.query.status) filter.orderStatus = req.query.status;
    const [items, total] = await Promise.all([
      Order.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Order.countDocuments(filter),
    ]);
    sendSuccess(res, items, 'Orders retrieved', 200, buildPagination(page, limit, total));
  })
);

router.get(
  '/payments',
  asyncHandler(async (_req: Request, res: Response) => {
    const payments = await Payment.find().populate('userId', 'name email').sort({ createdAt: -1 }).limit(100).lean();
    sendSuccess(res, payments, 'Payments retrieved');
  })
);

// Banners
router.get(
  '/banners',
  asyncHandler(async (_req: Request, res: Response) => {
    const banners = await Banner.find().sort({ placement: 1, displayOrder: 1 }).lean();
    sendSuccess(res, banners, 'Banners retrieved');
  })
);

router.post(
  '/banners',
  asyncHandler(async (req: Request, res: Response) => {
    const banner = await Banner.create(req.body);
    await invalidateCatalogCaches();
    sendSuccess(res, banner, 'Banner created', 201);
  })
);

router.patch(
  '/banners/:id',
  asyncHandler(async (req: Request, res: Response) => {
    const banner = await Banner.findByIdAndUpdate(req.params.id, { $set: req.body }, { new: true });
    if (!banner) throw AppError.notFound('Banner not found.');
    await invalidateCatalogCaches();
    sendSuccess(res, banner, 'Banner updated');
  })
);

router.delete(
  '/banners/:id',
  asyncHandler(async (req: Request, res: Response) => {
    await Banner.findByIdAndDelete(req.params.id);
    await invalidateCatalogCaches();
    sendSuccess(res, null, 'Banner deleted');
  })
);

// Reviews moderation
router.get(
  '/reviews',
  asyncHandler(async (_req: Request, res: Response) => {
    const reviews = await Review.find()
      .populate('productId', 'name slug')
      .populate('userId', 'name email')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    sendSuccess(res, reviews, 'Reviews retrieved');
  })
);

router.patch(
  '/reviews/:id',
  asyncHandler(async (req: Request, res: Response) => {
    const review = await Review.findByIdAndUpdate(
      req.params.id,
      { $set: { status: req.body.status } },
      { new: true }
    );
    if (!review) throw AppError.notFound('Review not found.');
    sendSuccess(res, review, 'Review status updated');
  })
);

// Settings
router.get(
  '/settings',
  asyncHandler(async (_req: Request, res: Response) => {
    let settings: unknown = await PlatformSettings.findOne({ key: 'global' }).lean();
    if (!settings) {
      settings = (await PlatformSettings.create({ key: 'global' })).toObject();
    }
    sendSuccess(res, settings, 'Settings retrieved');
  })
);

router.patch(
  '/settings',
  asyncHandler(async (req: Request, res: Response) => {
    const settings = await PlatformSettings.findOneAndUpdate(
      { key: 'global' },
      { $set: { ...req.body, updatedBy: req.user!.id } },
      { new: true, upsert: true, runValidators: true }
    );
    await invalidateCatalogCaches();
    await recordAuditLog({
      req,
      actorId: req.user!.id,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'SETTINGS_UPDATED',
      targetType: 'PlatformSettings',
      targetId: 'global',
      metadata: req.body,
    });
    sendSuccess(res, settings, 'Platform settings saved');
  })
);

// Audit logs
router.get(
  '/audit-logs',
  asyncHandler(async (_req: Request, res: Response) => {
    const logs = await AuditLog.find().sort({ createdAt: -1 }).limit(150).lean();
    sendSuccess(res, logs, 'Audit logs retrieved');
  })
);

// CSV exports
router.get(
  '/reports/orders.csv',
  asyncHandler(async (_req: Request, res: Response) => {
    const orders = await Order.find().sort({ createdAt: -1 }).limit(500).lean();
    const rows = orders.map((o) => ({
      orderNumber: o.orderNumber,
      customerName: o.customerName,
      customerEmail: o.customerEmail,
      paymentMethod: o.paymentMethod,
      paymentStatus: o.paymentStatus,
      orderStatus: o.orderStatus,
      subtotal: o.pricing.subtotal,
      discount: o.pricing.discount,
      taxAmount: o.pricing.taxAmount,
      shippingCost: o.pricing.shippingCost,
      totalAmount: o.pricing.totalAmount,
      createdAt: new Date(o.createdAt).toISOString(),
    }));
    const csv = toCsv(
      ['orderNumber', 'customerName', 'customerEmail', 'paymentMethod', 'paymentStatus', 'orderStatus', 'subtotal', 'discount', 'taxAmount', 'shippingCost', 'totalAmount', 'createdAt'],
      rows
    );
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="shopsphere-orders.csv"');
    res.send(csv);
  })
);

router.get(
  '/reports/sellers.csv',
  asyncHandler(async (_req: Request, res: Response) => {
    const sellers = await Seller.find().sort({ createdAt: -1 }).lean();
    const rows = sellers.map((s) => ({
      storeName: s.storeName,
      businessEmail: s.businessEmail,
      status: s.status,
      commissionRate: s.commissionRate,
      totalSalesCount: s.totalSalesCount,
      totalRevenue: s.totalRevenue,
      ratingAverage: s.ratingAverage,
    }));
    const csv = toCsv(
      ['storeName', 'businessEmail', 'status', 'commissionRate', 'totalSalesCount', 'totalRevenue', 'ratingAverage'],
      rows
    );
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="shopsphere-sellers.csv"');
    res.send(csv);
  })
);

export default router;
