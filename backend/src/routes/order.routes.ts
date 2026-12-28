import { Router, Request, Response } from 'express';
import {
  DeliveryOption,
  OrderStatus,
  PaymentStatus,
  UserRole,
} from '@shopsphere/shared';
import { asyncHandler } from '../utils/asyncHandler';
import { buildPagination, parsePaginationQuery, sendSuccess } from '../utils/apiResponse';
import { AppError } from '../utils/AppError';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { paymentRateLimiter } from '../middleware/rateLimit';
import {
  checkoutPreviewSchema,
  createOrderSchema,
  verifyPaymentSchema,
} from '../validators/domain.validators';
import {
  calculateCartTotals,
  confirmVerifiedRazorpayPayment,
  createCheckoutOrder,
  generateInvoicePdf,
  releaseReservedItems,
} from '../services/order.service';
import {
  InventoryReservation,
  Order,
  Payment,
  SellerOrder,
  WebhookEvent,
} from '../models';
import { env } from '../config/env';
import { verifyHmacSha256 } from '../utils/crypto';
import { logger } from '../config/logger';

export const checkoutRouter = Router();
export const orderRouter = Router();
export const paymentRouter = Router();

checkoutRouter.post(
  '/preview',
  authenticate,
  validate(checkoutPreviewSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const calc = await calculateCartTotals({
      userId: req.user!.id,
      deliveryOption: req.body.deliveryOption as DeliveryOption,
      couponCode: req.body.couponCode,
    });
    sendSuccess(res, calc, 'Checkout summary calculated');
  })
);

checkoutRouter.post(
  '/orders',
  authenticate,
  paymentRateLimiter,
  validate(createOrderSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const result = await createCheckoutOrder({
      userId: req.user!.id,
      addressId: req.body.addressId,
      deliveryOption: req.body.deliveryOption,
      paymentMethod: req.body.paymentMethod,
      couponCode: req.body.couponCode,
      idempotencyKey: req.body.idempotencyKey,
    });
    sendSuccess(res, result, result.alreadyExists ? 'Existing order retrieved' : 'Order created', 201);
  })
);

// Orders
orderRouter.get(
  '/',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const { page, limit, skip } = parsePaginationQuery(req.query as Record<string, unknown>, 10);
    const filter: Record<string, unknown> = { userId: req.user!.id };
    if (req.query.status) filter.orderStatus = req.query.status;

    const [orders, total] = await Promise.all([
      Order.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Order.countDocuments(filter),
    ]);
    sendSuccess(res, orders, 'Orders retrieved', 200, buildPagination(page, limit, total));
  })
);

orderRouter.get(
  '/:id',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const order = await Order.findById(req.params.id).lean();
    if (!order) throw AppError.notFound('Order not found.');
    if (order.userId.toString() !== req.user!.id && req.user!.role !== UserRole.ADMIN) {
      throw AppError.forbidden('You do not have permission to view this order.');
    }
    const subOrders = await SellerOrder.find({ parentOrderId: order._id }).lean();
    sendSuccess(res, { order, subOrders }, 'Order details retrieved');
  })
);

orderRouter.get(
  '/:id/invoice',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const order = await Order.findById(req.params.id);
    if (!order) throw AppError.notFound('Order not found.');
    if (order.userId.toString() !== req.user!.id && req.user!.role !== UserRole.ADMIN) {
      throw AppError.forbidden('You cannot download this invoice.');
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="ShopSphere-${order.orderNumber}.pdf"`);
    const doc = generateInvoicePdf(order);
    doc.pipe(res);
    doc.end();
  })
);

orderRouter.post(
  '/:id/cancel',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const order = await Order.findById(req.params.id);
    if (!order) throw AppError.notFound('Order not found.');
    if (order.userId.toString() !== req.user!.id && req.user!.role !== UserRole.ADMIN) {
      throw AppError.forbidden('You cannot cancel this order.');
    }
    const cancellable = [
      OrderStatus.PENDING_PAYMENT,
      OrderStatus.CONFIRMED,
      OrderStatus.PROCESSING,
      OrderStatus.PACKED,
    ];
    if (!cancellable.includes(order.orderStatus)) {
      throw AppError.badRequest(`Orders in "${order.orderStatus}" status cannot be cancelled.`);
    }

    order.orderStatus = OrderStatus.CANCELLED;
    order.cancellationReason = String(req.body.reason || 'Cancelled by customer').slice(0, 300);
    order.cancelledAt = new Date();
    order.statusHistory.push({
      status: OrderStatus.CANCELLED,
      note: order.cancellationReason,
      changedBy: order.userId,
      timestamp: new Date(),
    });
    await order.save();

    await SellerOrder.updateMany(
      { parentOrderId: order._id },
      { $set: { status: OrderStatus.CANCELLED } }
    );

    const reservation = await InventoryReservation.findOneAndUpdate(
      { orderId: order._id, status: 'active' },
      { $set: { status: 'released' } }
    );
    if (reservation) {
      await releaseReservedItems(reservation.items);
    }

    sendSuccess(res, order, 'Order cancelled successfully');
  })
);

// Payments
paymentRouter.get(
  '/history',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const payments = await Payment.find({ userId: req.user!.id })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    sendSuccess(res, payments, 'Payment history retrieved');
  })
);

paymentRouter.post(
  '/verify',
  authenticate,
  paymentRateLimiter,
  validate(verifyPaymentSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const order = await Order.findById(req.body.orderId).lean();
    if (!order) throw AppError.notFound('Order not found.');
    if (order.userId.toString() !== req.user!.id) {
      throw AppError.forbidden('You do not own this order.');
    }

    const updated = await confirmVerifiedRazorpayPayment({
      orderId: req.body.orderId,
      razorpayOrderId: req.body.razorpay_order_id,
      razorpayPaymentId: req.body.razorpay_payment_id,
      razorpaySignature: req.body.razorpay_signature,
      viaWebhook: false,
    });
    sendSuccess(res, { order: updated }, 'Payment verified and order confirmed!');
  })
);

paymentRouter.post(
  '/failure',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const order = await Order.findOne({ _id: req.body.orderId, userId: req.user!.id });
    if (!order) throw AppError.notFound('Order not found.');
    await Payment.findOneAndUpdate(
      { orderId: order._id },
      { $set: { status: PaymentStatus.FAILED, failureReason: String(req.body.reason || 'Payment failed') } }
    );
    sendSuccess(res, null, 'Payment failure recorded');
  })
);

/**
 * Razorpay Webhook endpoint — uses raw request body for HMAC signature verification & idempotency.
 */
paymentRouter.post(
  '/webhook',
  asyncHandler(async (req: Request, res: Response) => {
    const signature = String(req.headers['x-razorpay-signature'] ?? '');
    if (!env.RAZORPAY_WEBHOOK_SECRET) {
      logger.warn('Razorpay webhook called without RAZORPAY_WEBHOOK_SECRET configured');
      return res.status(503).json({ success: false, message: 'Webhook secret not configured' });
    }

    const rawBody = req.rawBody || Buffer.from(JSON.stringify(req.body));
    const isValid = verifyHmacSha256(rawBody, env.RAZORPAY_WEBHOOK_SECRET, signature);
    if (!isValid) {
      logger.warn('Rejected Razorpay webhook with invalid signature');
      return res.status(400).json({ success: false, message: 'Invalid webhook signature' });
    }

    const event = req.body as {
      event?: string;
      payload?: {
        payment?: {
          entity?: { id?: string; order_id?: string; error_description?: string };
        };
      };
    };
    const eventId = String(req.headers['x-razorpay-event-id'] || `${event.event}:${event.payload?.payment?.entity?.id || Date.now()}`);

    // Idempotent deduplication
    const existing = await WebhookEvent.findOne({ eventId }).lean();
    if (existing) {
      return res.status(200).json({ success: true, message: 'Duplicate event ignored' });
    }

    const webhookLog = await WebhookEvent.create({
      provider: 'razorpay',
      eventId,
      eventType: event.event || 'unknown',
      payload: req.body,
      status: 'processing',
    });

    try {
      const entity = event.payload?.payment?.entity;
      if (event.event === 'payment.captured' && entity?.order_id && entity?.id) {
        await confirmVerifiedRazorpayPayment({
          razorpayOrderId: entity.order_id,
          razorpayPaymentId: entity.id,
          viaWebhook: true,
        });
      } else if (event.event === 'payment.failed' && entity?.order_id) {
        await Payment.findOneAndUpdate(
          { razorpayOrderId: entity.order_id },
          {
            $set: {
              status: PaymentStatus.FAILED,
              failureReason: entity.error_description || 'Payment failed',
            },
          }
        );
      }

      webhookLog.status = 'processed';
      webhookLog.processedAt = new Date();
      await webhookLog.save();
    } catch (err) {
      webhookLog.status = 'failed';
      webhookLog.errorMessage = err instanceof Error ? err.message : 'Processing error';
      await webhookLog.save();
      throw err;
    }

    return res.status(200).json({ success: true, message: 'Webhook processed' });
  })
);
