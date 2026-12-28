import { Router, Request, Response } from 'express';
import {
  OrderStatus,
  PaymentStatus,
  RefundStatus,
  ReturnStatus,
  UserRole,
} from '@shopsphere/shared';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/apiResponse';
import { AppError } from '../utils/AppError';
import { authenticate } from '../middleware/auth';
import { authorize, attachSellerProfile } from '../middleware/rbac';
import { validate } from '../middleware/validate';
import { returnRequestSchema } from '../validators/domain.validators';
import {
  Notification,
  Order,
  Payment,
  Refund,
  ReturnRequest,
  SellerLedger,
  SellerOrder,
} from '../models';
import { getRazorpayClient } from '../config/razorpay';
import { emailTemplates, queueEmail } from '../services/email.service';
import { recordAuditLog } from '../services/audit.service';

export const returnRouter = Router();
export const refundRouter = Router();

returnRouter.get(
  '/',
  authenticate,
  attachSellerProfile,
  asyncHandler(async (req: Request, res: Response) => {
    const filter =
      req.user!.role === UserRole.ADMIN
        ? {}
        : req.user!.role === UserRole.SELLER
          ? { sellerId: req.user!.sellerId }
          : { userId: req.user!.id };

    const items = await ReturnRequest.find(filter)
      .populate('productId', 'name slug images')
      .populate('orderId', 'orderNumber pricing')
      .populate('userId', 'name email')
      .sort({ createdAt: -1 })
      .lean();
    sendSuccess(res, items, 'Return requests retrieved');
  })
);

returnRouter.post(
  '/',
  authenticate,
  validate(returnRequestSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const sellerOrder = await SellerOrder.findOne({
      _id: req.body.sellerOrderId,
      userId: req.user!.id,
    });
    if (!sellerOrder) throw AppError.notFound('Sub-order not found.');
    if (sellerOrder.status !== OrderStatus.DELIVERED) {
      throw AppError.badRequest('Returns can only be requested for delivered orders.');
    }

    const lineItem = sellerOrder.items.find(
      (i) => i.productId.toString() === req.body.productId
    );
    if (!lineItem) throw AppError.badRequest('Product not found in this order.');
    if (req.body.quantity > lineItem.quantity) {
      throw AppError.badRequest('Requested quantity exceeds purchased quantity.');
    }

    const refundAmount = Math.round(lineItem.unitPrice * req.body.quantity * 100) / 100;

    const rr = await ReturnRequest.create({
      orderId: sellerOrder.parentOrderId,
      sellerOrderId: sellerOrder._id,
      sellerId: sellerOrder.sellerId,
      userId: req.user!.id,
      productId: req.body.productId,
      quantity: req.body.quantity,
      reason: req.body.reason,
      description: req.body.description,
      images: req.body.images,
      refundAmount,
      status: ReturnStatus.REQUESTED,
    });

    sellerOrder.status = OrderStatus.RETURN_REQUESTED;
    await sellerOrder.save();
    await Order.findByIdAndUpdate(sellerOrder.parentOrderId, {
      $set: { orderStatus: OrderStatus.RETURN_REQUESTED },
    });

    sendSuccess(res, rr, 'Return request submitted', 201);
  })
);

returnRouter.patch(
  '/:id/status',
  authenticate,
  authorize(UserRole.SELLER, UserRole.ADMIN),
  attachSellerProfile,
  asyncHandler(async (req: Request, res: Response) => {
    const rr = await ReturnRequest.findById(req.params.id);
    if (!rr) throw AppError.notFound('Return request not found.');
    if (req.user!.role === UserRole.SELLER && rr.sellerId.toString() !== req.user!.sellerId) {
      throw AppError.forbidden('You cannot manage another seller return.');
    }

    const newStatus = req.body.status as ReturnStatus;
    rr.status = newStatus;
    if (req.user!.role === UserRole.ADMIN) rr.adminNote = req.body.note;
    else rr.sellerNote = req.body.note;

    if ([ReturnStatus.REJECTED, ReturnStatus.REFUNDED].includes(newStatus)) {
      rr.resolvedAt = new Date();
    }
    await rr.save();

    if (newStatus === ReturnStatus.RECEIVED || newStatus === ReturnStatus.REFUNDED) {
      await SellerOrder.findByIdAndUpdate(rr.sellerOrderId, {
        $set: { status: newStatus === ReturnStatus.REFUNDED ? OrderStatus.REFUNDED : OrderStatus.RETURNED },
      });
    }

    sendSuccess(res, rr, 'Return status updated');
  })
);

// Refunds
refundRouter.get(
  '/',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const filter = req.user!.role === UserRole.ADMIN ? {} : { userId: req.user!.id };
    const refunds = await Refund.find(filter)
      .populate('orderId', 'orderNumber')
      .sort({ createdAt: -1 })
      .lean();
    sendSuccess(res, refunds, 'Refunds retrieved');
  })
);

refundRouter.post(
  '/',
  authenticate,
  authorize(UserRole.ADMIN),
  asyncHandler(async (req: Request, res: Response) => {
    const { orderId, amount, reason, returnRequestId } = req.body;
    const order = await Order.findById(orderId);
    if (!order) throw AppError.notFound('Order not found.');
    const payment = await Payment.findOne({ orderId: order._id });
    if (!payment) throw AppError.notFound('Payment record not found.');

    const refundAmount = Number(amount || order.pricing.totalAmount);
    const maxRefundable = payment.amount - payment.refundedAmount;
    if (refundAmount <= 0 || refundAmount > maxRefundable) {
      throw AppError.badRequest(`Refund amount must be between ₹0.01 and ₹${maxRefundable.toFixed(2)}.`);
    }

    const type = refundAmount >= payment.amount ? 'full' : 'partial';
    let razorpayRefundId: string | undefined;
    let status = RefundStatus.PENDING;

    const rzp = getRazorpayClient();
    if (rzp && payment.razorpayPaymentId) {
      const rzpRefund = await rzp.payments.refund(payment.razorpayPaymentId, {
        amount: Math.round(refundAmount * 100),
        notes: { orderNumber: order.orderNumber, reason: String(reason || '') },
      });
      razorpayRefundId = rzpRefund.id;
      status = RefundStatus.COMPLETED;
    } else {
      status = RefundStatus.PROCESSING;
    }

    const refund = await Refund.create({
      orderId: order._id,
      paymentId: payment._id,
      userId: order.userId,
      returnRequestId: returnRequestId || undefined,
      razorpayRefundId,
      amount: refundAmount,
      reason: String(reason || 'Admin initiated refund'),
      type,
      status,
      processedBy: req.user!.id,
      processedAt: status === RefundStatus.COMPLETED ? new Date() : undefined,
    });

    payment.refundedAmount += refundAmount;
    payment.status =
      type === 'full' ? PaymentStatus.REFUNDED : PaymentStatus.PARTIALLY_REFUNDED;
    await payment.save();

    order.paymentStatus = payment.status;
    order.orderStatus = status === RefundStatus.COMPLETED ? OrderStatus.REFUNDED : OrderStatus.REFUND_PENDING;
    await order.save();

    if (returnRequestId) {
      await ReturnRequest.findByIdAndUpdate(returnRequestId, {
        $set: { status: ReturnStatus.REFUNDED, resolvedAt: new Date() },
      });
    }

    // Record debit in seller ledger proportionally
    const subOrders = await SellerOrder.find({ parentOrderId: order._id }).lean();
    for (const so of subOrders) {
      const share = order.pricing.totalAmount > 0 ? so.totalAmount / order.pricing.totalAmount : 1;
      await SellerLedger.create({
        sellerId: so.sellerId,
        orderId: order._id,
        sellerOrderId: so._id,
        type: 'refund_debit',
        grossAmount: -Math.round(refundAmount * share * 100) / 100,
        commissionRate: 0,
        commissionAmount: 0,
        netAmount: -Math.round(refundAmount * share * 100) / 100,
        status: 'reversed',
        description: `Refund issued for ${order.orderNumber}: ${refund.reason}`,
        referenceId: refund._id.toString(),
      });
    }

    await Notification.create({
      userId: order.userId,
      type: 'payment',
      title: `Refund Initiated – ${order.orderNumber}`,
      message: `₹${refundAmount.toLocaleString('en-IN')} refund has been initiated.`,
      link: `/dashboard/orders/${order._id}`,
    });

    const tpl = emailTemplates.refundConfirmed(order.customerName, order.orderNumber, refundAmount);
    await queueEmail({ to: order.customerEmail, ...tpl });

    await recordAuditLog({
      req,
      actorId: req.user!.id,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'REFUND_ISSUED',
      targetType: 'Order',
      targetId: order._id.toString(),
      metadata: { refundAmount, type, razorpayRefundId },
    });

    sendSuccess(res, refund, 'Refund processed', 201);
  })
);
