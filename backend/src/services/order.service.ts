import mongoose from 'mongoose';
import PDFDocument from 'pdfkit';
import {
  DeliveryOption,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ProductStatus,
  SHIPPING_RATES,
} from '@shopsphere/shared';
import {
  Address,
  Cart,
  Coupon,
  CouponRedemption,
  InventoryReservation,
  Notification,
  Order,
  Payment,
  PlatformSettings,
  Product,
  ProductVariant,
  Seller,
  SellerLedger,
  SellerOrder,
  User,
} from '../models';
import { AppError } from '../utils/AppError';
import { generateOrderNumber, verifyHmacSha256 } from '../utils/crypto';
import { validateAndCalculateCoupon } from './coupon.service';
import { getRazorpayClient } from '../config/razorpay';
import { env } from '../config/env';
import { emailTemplates, queueEmail } from './email.service';
import { logger } from '../config/logger';
import { invalidateCatalogCaches } from './cache.service';

export async function calculateCartTotals(params: {
  userId: string;
  deliveryOption: DeliveryOption;
  couponCode?: string;
}) {
  const [cart, settings] = await Promise.all([
    Cart.findOne({ userId: params.userId }).lean(),
    PlatformSettings.findOne({ key: 'global' }).lean(),
  ]);

  const activeItems = (cart?.items || []).filter((i) => !i.savedForLater);
  if (activeItems.length === 0) {
    return {
      items: [],
      pricing: { subtotal: 0, discount: 0, shippingCost: 0, taxAmount: 0, totalAmount: 0 },
      couponApplied: null,
      stockIssues: [] as string[],
      estimatedDeliveryDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
    };
  }

  const productIds = activeItems.map((i) => i.productId);
  const products = await Product.find({
    _id: { $in: productIds },
    status: ProductStatus.PUBLISHED,
    deletedAt: { $exists: false },
  })
    .populate('sellerId', 'storeName commissionRate')
    .lean();

  const productMap = new Map(products.map((p) => [p._id.toString(), p]));
  const variantIds = activeItems.map((i) => i.variantId).filter(Boolean) as mongoose.Types.ObjectId[];
  const variants = variantIds.length
    ? await ProductVariant.find({ _id: { $in: variantIds }, isActive: true }).lean()
    : [];
  const variantMap = new Map(variants.map((v) => [v._id.toString(), v]));

  const defaultCommission = settings?.defaultCommissionRate ?? SHIPPING_RATES.DEFAULT_COMMISSION_RATE;
  const stdShip = settings?.standardShippingCost ?? SHIPPING_RATES.STANDARD_COST;
  const expShip = settings?.expressShippingCost ?? SHIPPING_RATES.EXPRESS_COST;
  const freeThreshold = settings?.freeShippingThreshold ?? SHIPPING_RATES.FREE_SHIPPING_THRESHOLD;

  let subtotal = 0;
  let taxAmount = 0;
  const stockIssues: string[] = [];

  const detailedItems = activeItems
    .map((item) => {
      const product = productMap.get(item.productId.toString());
      if (!product) {
        stockIssues.push('One or more products in your cart are no longer available.');
        return null;
      }
      const variant = item.variantId ? variantMap.get(item.variantId.toString()) : null;
      const availableStock = (variant ? variant.stock : product.stock) - (variant ? variant.reservedStock : product.reservedStock);
      if (availableStock < item.quantity) {
        stockIssues.push(
          `Only ${Math.max(0, availableStock)} unit(s) of "${product.name}" available right now.`
        );
      }

      const unitPrice = variant ? variant.sellingPrice : product.sellingPrice;
      const unitOriginalPrice = variant ? variant.originalPrice : product.originalPrice;
      const lineSubtotal = Math.round(unitPrice * item.quantity * 100) / 100;
      const taxRate = product.taxRate ?? SHIPPING_RATES.DEFAULT_TAX_RATE;
      const lineTax = Math.round(lineSubtotal * taxRate * 100) / 100;
      const seller = product.sellerId as unknown as { _id: mongoose.Types.ObjectId; storeName: string; commissionRate?: number };
      const commissionRate = seller?.commissionRate ?? defaultCommission;
      const commissionAmount = Math.round(((lineSubtotal * commissionRate) / 100) * 100) / 100;

      subtotal += lineSubtotal;
      taxAmount += lineTax;

      return {
        productId: product._id.toString(),
        variantId: variant?._id?.toString() || null,
        sellerId: seller._id.toString(),
        sellerStoreName: seller.storeName || 'ShopSphere Seller',
        categoryId: product.categoryId.toString(),
        name: product.name,
        slug: product.slug,
        sku: variant?.sku || product.sku,
        imageUrl: variant?.imageUrl || product.images?.[0]?.url || '',
        selectedAttributes: item.selectedAttributes || {},
        unitOriginalPrice,
        unitPrice,
        quantity: item.quantity,
        availableStock: Math.max(0, availableStock),
        lineSubtotal,
        taxRate,
        taxAmount: lineTax,
        commissionRate,
        commissionAmount,
        sellerNetAmount: Math.round((lineSubtotal - commissionAmount) * 100) / 100,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  subtotal = Math.round(subtotal * 100) / 100;
  taxAmount = Math.round(taxAmount * 100) / 100;

  let shippingCost =
    params.deliveryOption === DeliveryOption.EXPRESS
      ? expShip
      : subtotal >= freeThreshold
        ? 0
        : stdShip;

  let discount = 0;
  let couponApplied: { code: string; title: string; discountAmount: number; type: string } | null = null;
  let couponDoc = null;

  if (params.couponCode && params.couponCode.trim().length > 0 && detailedItems.length > 0) {
    const res = await validateAndCalculateCoupon({
      code: params.couponCode,
      userId: params.userId,
      subtotal,
      shippingCost,
      items: detailedItems.map((i) => ({
        productId: i.productId,
        sellerId: i.sellerId,
        categoryId: i.categoryId,
        lineSubtotal: i.lineSubtotal,
      })),
    });
    discount = res.discountAmount;
    couponDoc = res.coupon;
    couponApplied = {
      code: res.coupon.code,
      title: res.coupon.title,
      discountAmount: res.discountAmount,
      type: res.coupon.type,
    };
    if (res.freeShipping) {
      shippingCost = 0;
      discount = 0; // Already zeroed shippingCost
    }
  }

  // Note: Prices on Indian marketplaces are typically shown inclusive of GST or tax added transparently.
  // Here we display tax clearly and compute total = subtotal - discount + shippingCost + taxAmount (rounded).
  const totalAmount = Math.max(0, Math.round((subtotal - discount + shippingCost + taxAmount) * 100) / 100);
  const daysToAdd = params.deliveryOption === DeliveryOption.EXPRESS ? 2 : 5;
  const estimatedDeliveryDate = new Date(Date.now() + daysToAdd * 24 * 60 * 60 * 1000);

  return {
    items: detailedItems,
    pricing: {
      subtotal,
      discount,
      shippingCost,
      taxAmount,
      totalAmount,
    },
    couponApplied,
    couponDoc,
    stockIssues,
    estimatedDeliveryDate,
  };
}

export async function reserveInventoryForOrder(
  items: Array<{ productId: string; variantId?: string | null; quantity: number }>,
  orderId: mongoose.Types.ObjectId,
  userId: string
) {
  const reserved: Array<{ productId: string; variantId?: string | null; quantity: number }> = [];
  try {
    for (const item of items) {
      if (item.variantId) {
        const updated = await ProductVariant.findOneAndUpdate(
          {
            _id: item.variantId,
            isActive: true,
            $expr: { $gte: [{ $subtract: ['$stock', '$reservedStock'] }, item.quantity] },
          },
          { $inc: { reservedStock: item.quantity } },
          { new: true }
        );
        if (!updated) {
          throw AppError.conflict('Insufficient variant stock for one of your items.');
        }
      } else {
        const updated = await Product.findOneAndUpdate(
          {
            _id: item.productId,
            status: ProductStatus.PUBLISHED,
            $expr: { $gte: [{ $subtract: ['$stock', '$reservedStock'] }, item.quantity] },
          },
          { $inc: { reservedStock: item.quantity } },
          { new: true }
        );
        if (!updated) {
          throw AppError.conflict('Insufficient stock for one of your items. Please update your cart.');
        }
      }
      reserved.push(item);
    }

    const expiresAt = new Date(Date.now() + SHIPPING_RATES.RESERVATION_TTL_MINUTES * 60 * 1000);
    await InventoryReservation.create({
      orderId,
      userId,
      items: items.map((i) => ({
        productId: i.productId,
        variantId: i.variantId || null,
        quantity: i.quantity,
      })),
      status: 'active',
      expiresAt,
    });
  } catch (err) {
    // Compensating rollback for atomicity even without replica set transactions
    await releaseReservedItems(reserved);
    throw err;
  }
}

export async function releaseReservedItems(
  items: Array<{ productId: string | mongoose.Types.ObjectId; variantId?: string | mongoose.Types.ObjectId | null; quantity: number }>
) {
  for (const item of items) {
    if (item.variantId) {
      await ProductVariant.findByIdAndUpdate(item.variantId, {
        $inc: { reservedStock: -item.quantity },
      }).catch(() => {});
    } else {
      await Product.findByIdAndUpdate(item.productId, {
        $inc: { reservedStock: -item.quantity },
      }).catch(() => {});
    }
  }
}

export async function commitInventoryReservation(orderId: mongoose.Types.ObjectId) {
  const reservation = await InventoryReservation.findOneAndUpdate(
    { orderId, status: 'active' },
    { $set: { status: 'committed' } },
    { new: true }
  );
  if (!reservation) return;

  for (const item of reservation.items) {
    if (item.variantId) {
      await ProductVariant.findByIdAndUpdate(item.variantId, {
        $inc: { stock: -item.quantity, reservedStock: -item.quantity },
      });
    }
    await Product.findByIdAndUpdate(item.productId, {
      $inc: {
        stock: item.variantId ? 0 : -item.quantity,
        reservedStock: item.variantId ? 0 : -item.quantity,
        salesCount: item.quantity,
      },
    });
  }
  await invalidateCatalogCaches();
}

export async function createCheckoutOrder(params: {
  userId: string;
  addressId: string;
  deliveryOption: DeliveryOption;
  paymentMethod: PaymentMethod;
  couponCode?: string;
  idempotencyKey?: string;
}) {
  if (params.idempotencyKey) {
    const existing = await Order.findOne({
      idempotencyKey: params.idempotencyKey,
      userId: params.userId,
    }).lean();
    if (existing) {
      return { order: existing, razorpay: null, alreadyExists: true };
    }
  }

  const [user, address, settings] = await Promise.all([
    User.findById(params.userId).lean(),
    Address.findOne({ _id: params.addressId, userId: params.userId }).lean(),
    PlatformSettings.findOne({ key: 'global' }).lean(),
  ]);

  if (!user) throw AppError.notFound('User not found.');
  if (!address) throw AppError.notFound('Selected delivery address not found.');

  const calc = await calculateCartTotals({
    userId: params.userId,
    deliveryOption: params.deliveryOption,
    couponCode: params.couponCode,
  });

  if (calc.items.length === 0) {
    throw AppError.badRequest('Your cart is empty.');
  }
  if (calc.stockIssues.length > 0) {
    throw AppError.conflict(calc.stockIssues[0]);
  }

  if (params.paymentMethod === PaymentMethod.COD) {
    if (settings && !settings.codEnabled) {
      throw AppError.badRequest('Cash on Delivery is currently disabled.');
    }
    if (settings && calc.pricing.totalAmount > settings.codMaxOrderAmount) {
      throw AppError.badRequest(
        `Cash on Delivery is not available for orders above ₹${settings.codMaxOrderAmount.toLocaleString('en-IN')}.`
      );
    }
  }

  const orderId = new mongoose.Types.ObjectId();
  const orderNumber = generateOrderNumber('SS');

  // Atomic stock reservation BEFORE creating pending order
  await reserveInventoryForOrder(calc.items, orderId, params.userId);

  const subtotalSum = calc.pricing.subtotal || 1;
  const orderItems = calc.items.map((item) => {
    const discountShare =
      Math.round(((item.lineSubtotal / subtotalSum) * calc.pricing.discount) * 100) / 100;
    return {
      productId: new mongoose.Types.ObjectId(item.productId),
      variantId: item.variantId ? new mongoose.Types.ObjectId(item.variantId) : null,
      sellerId: new mongoose.Types.ObjectId(item.sellerId),
      sellerStoreName: item.sellerStoreName,
      name: item.name,
      slug: item.slug,
      sku: item.sku,
      imageUrl: item.imageUrl,
      selectedAttributes: item.selectedAttributes,
      unitOriginalPrice: item.unitOriginalPrice,
      unitPrice: item.unitPrice,
      quantity: item.quantity,
      lineSubtotal: item.lineSubtotal,
      taxRate: item.taxRate,
      taxAmount: item.taxAmount,
      discountShare,
      commissionRate: item.commissionRate,
      commissionAmount: item.commissionAmount,
      sellerNetAmount: item.sellerNetAmount,
    };
  });

  const isCOD = params.paymentMethod === PaymentMethod.COD;

  const order = await Order.create({
    _id: orderId,
    orderNumber,
    userId: user._id,
    customerEmail: user.email,
    customerName: user.name,
    items: orderItems,
    shippingAddress: {
      fullName: address.fullName,
      phone: address.phone,
      addressLine1: address.addressLine1,
      addressLine2: address.addressLine2,
      landmark: address.landmark,
      city: address.city,
      state: address.state,
      pinCode: address.pinCode,
      country: address.country,
    },
    deliveryOption: params.deliveryOption,
    estimatedDeliveryDate: calc.estimatedDeliveryDate,
    paymentMethod: params.paymentMethod,
    paymentStatus: isCOD ? PaymentStatus.PENDING : PaymentStatus.PENDING,
    orderStatus: isCOD ? OrderStatus.CONFIRMED : OrderStatus.PENDING_PAYMENT,
    couponCode: calc.couponApplied?.code,
    pricing: calc.pricing,
    statusHistory: [
      {
        status: isCOD ? OrderStatus.CONFIRMED : OrderStatus.PENDING_PAYMENT,
        note: isCOD ? 'Order confirmed with Cash on Delivery' : 'Awaiting online payment confirmation',
        changedBy: user._id,
        timestamp: new Date(),
      },
    ],
    confirmedAt: isCOD ? new Date() : undefined,
    idempotencyKey: params.idempotencyKey,
  });

  // Split into SellerOrder sub-orders
  const sellerGroups = new Map<string, typeof orderItems>();
  for (const item of orderItems) {
    const key = item.sellerId.toString();
    const list = sellerGroups.get(key) || [];
    list.push(item);
    sellerGroups.set(key, list);
  }

  let idx = 1;
  for (const [sellerId, groupItems] of sellerGroups.entries()) {
    const subSubtotal = groupItems.reduce((s, i) => s + i.lineSubtotal, 0);
    const subDiscount = groupItems.reduce((s, i) => s + i.discountShare, 0);
    const subTax = groupItems.reduce((s, i) => s + i.taxAmount, 0);
    const subCommission = groupItems.reduce((s, i) => s + i.commissionAmount, 0);
    const subNet = groupItems.reduce((s, i) => s + i.sellerNetAmount, 0);
    const shippingShare =
      Math.round(((subSubtotal / subtotalSum) * calc.pricing.shippingCost) * 100) / 100;

    await SellerOrder.create({
      subOrderNumber: `${orderNumber}-S${idx++}`,
      parentOrderId: order._id,
      orderNumber,
      sellerId,
      userId: user._id,
      items: groupItems,
      shippingAddress: order.shippingAddress,
      subtotal: Math.round(subSubtotal * 100) / 100,
      discountShare: Math.round(subDiscount * 100) / 100,
      taxAmount: Math.round(subTax * 100) / 100,
      shippingShare,
      commissionAmount: Math.round(subCommission * 100) / 100,
      sellerNetAmount: Math.round(subNet * 100) / 100,
      totalAmount: Math.round((subSubtotal - subDiscount + subTax + shippingShare) * 100) / 100,
      status: isCOD ? OrderStatus.CONFIRMED : OrderStatus.PENDING_PAYMENT,
      statusHistory: [
        {
          status: isCOD ? OrderStatus.CONFIRMED : OrderStatus.PENDING_PAYMENT,
          note: isCOD ? 'Confirmed (COD)' : 'Awaiting payment',
          timestamp: new Date(),
        },
      ],
    });
  }

  // Record coupon redemption if used
  if (calc.couponDoc && calc.couponApplied) {
    await Promise.all([
      CouponRedemption.create({
        couponId: calc.couponDoc._id,
        couponCode: calc.couponDoc.code,
        userId: user._id,
        orderId: order._id,
        discountAmount: calc.pricing.discount,
      }),
      Coupon.findByIdAndUpdate(calc.couponDoc._id, { $inc: { usedCount: 1 } }),
    ]);
  }

  // COD flow finalizes inventory immediately; Razorpay waits for verified payment
  let razorpayData: {
    orderId: string;
    amount: number;
    currency: string;
    keyId: string;
    configured: boolean;
  } | null = null;

  if (isCOD) {
    await Payment.create({
      orderId: order._id,
      orderNumber,
      userId: user._id,
      method: PaymentMethod.COD,
      amount: calc.pricing.totalAmount,
      currency: 'INR',
      status: PaymentStatus.PENDING,
    });
    await commitInventoryReservation(order._id);
    await Cart.findOneAndUpdate(
      { userId: user._id },
      { $pull: { items: { savedForLater: false } }, $unset: { appliedCouponCode: 1 } }
    );
    await postOrderConfirmedSideEffects(order);
  } else {
    const rzp = getRazorpayClient();
    const amountPaise = Math.round(calc.pricing.totalAmount * 100);
    if (!rzp) {
      // Keep order safely pending with reservation — NEVER simulate payment success!
      await Payment.create({
        orderId: order._id,
        orderNumber,
        userId: user._id,
        method: PaymentMethod.RAZORPAY,
        amount: calc.pricing.totalAmount,
        currency: 'INR',
        status: PaymentStatus.PENDING,
        metadata: { note: 'Razorpay credentials not configured on server' },
      });
      razorpayData = {
        orderId: '',
        amount: amountPaise,
        currency: 'INR',
        keyId: '',
        configured: false,
      };
    } else {
      const rzpOrder = await rzp.orders.create({
        amount: amountPaise,
        currency: 'INR',
        receipt: orderNumber,
        notes: { orderId: order._id.toString(), userId: user._id.toString() },
      });
      order.razorpayOrderId = rzpOrder.id;
      await order.save();
      await Payment.create({
        orderId: order._id,
        orderNumber,
        userId: user._id,
        method: PaymentMethod.RAZORPAY,
        razorpayOrderId: rzpOrder.id,
        amount: calc.pricing.totalAmount,
        currency: 'INR',
        status: PaymentStatus.PENDING,
      });
      razorpayData = {
        orderId: rzpOrder.id,
        amount: amountPaise,
        currency: 'INR',
        keyId: env.RAZORPAY_KEY_ID,
        configured: true,
      };
    }
  }

  return { order, razorpay: razorpayData, alreadyExists: false };
}

export async function confirmVerifiedRazorpayPayment(params: {
  orderId?: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature?: string;
  viaWebhook: boolean;
}) {
  if (!params.viaWebhook) {
    if (!env.RAZORPAY_KEY_SECRET) {
      throw AppError.serviceUnavailable('Razorpay secret key is not configured on the server.');
    }
    const body = `${params.razorpayOrderId}|${params.razorpayPaymentId}`;
    const valid = verifyHmacSha256(body, env.RAZORPAY_KEY_SECRET, params.razorpaySignature || '');
    if (!valid) {
      throw AppError.badRequest('Invalid payment signature verification failed.');
    }
  }

  const order = params.orderId
    ? await Order.findById(params.orderId)
    : await Order.findOne({ razorpayOrderId: params.razorpayOrderId });

  if (!order) throw AppError.notFound('Order not found for this payment.');

  // Idempotent: already confirmed/captured
  if (order.paymentStatus === PaymentStatus.CAPTURED) {
    return order;
  }

  order.paymentStatus = PaymentStatus.CAPTURED;
  order.orderStatus = OrderStatus.CONFIRMED;
  order.razorpayPaymentId = params.razorpayPaymentId;
  order.confirmedAt = new Date();
  order.statusHistory.push({
    status: OrderStatus.CONFIRMED,
    note: params.viaWebhook
      ? 'Payment captured and verified via Razorpay webhook'
      : 'Payment signature verified by server',
    timestamp: new Date(),
  });
  await order.save();

  await Promise.all([
    Payment.findOneAndUpdate(
      { orderId: order._id },
      {
        $set: {
          razorpayOrderId: params.razorpayOrderId,
          razorpayPaymentId: params.razorpayPaymentId,
          razorpaySignatureVerified: true,
          status: PaymentStatus.CAPTURED,
        },
      }
    ),
    SellerOrder.updateMany(
      { parentOrderId: order._id },
      {
        $set: { status: OrderStatus.CONFIRMED },
        $push: {
          statusHistory: {
            status: OrderStatus.CONFIRMED,
            note: 'Payment verified',
            timestamp: new Date(),
          },
        },
      }
    ),
    commitInventoryReservation(order._id),
    Cart.findOneAndUpdate(
      { userId: order.userId },
      { $pull: { items: { savedForLater: false } }, $unset: { appliedCouponCode: 1 } }
    ),
  ]);

  await postOrderConfirmedSideEffects(order);
  return order;
}

async function postOrderConfirmedSideEffects(order: InstanceType<typeof Order>) {
  // Record seller ledger entries (commission & net earnings)
  const sellerOrders = await SellerOrder.find({ parentOrderId: order._id }).lean();
  for (const so of sellerOrders) {
    await SellerLedger.create({
      sellerId: so.sellerId,
      orderId: order._id,
      sellerOrderId: so._id,
      type: 'sale_credit',
      grossAmount: so.subtotal,
      commissionRate:
        so.subtotal > 0 ? Math.round((so.commissionAmount / so.subtotal) * 10000) / 100 : 10,
      commissionAmount: so.commissionAmount,
      netAmount: so.sellerNetAmount,
      status: 'pending',
      description: `Order ${so.subOrderNumber} confirmed`,
      referenceId: so.subOrderNumber,
    }).catch((err) => logger.warn({ err }, 'Seller ledger write error'));

    await Seller.findByIdAndUpdate(so.sellerId, {
      $inc: { totalSalesCount: 1, totalRevenue: so.subtotal },
    }).catch(() => {});
  }

  await Notification.create({
    userId: order.userId,
    type: 'order',
    title: `Order ${order.orderNumber} Confirmed`,
    message: `Your order totaling ₹${order.pricing.totalAmount.toLocaleString('en-IN')} has been confirmed.`,
    link: `/dashboard/orders/${order._id}`,
  }).catch(() => {});

  const tpl = emailTemplates.orderConfirmed(
    order.customerName,
    order.orderNumber,
    order.pricing.totalAmount
  );
  await queueEmail({
    to: order.customerEmail,
    ...tpl,
    dedupeKey: `order-confirm:${order._id}`,
  });
}

export async function expireStaleReservations(): Promise<number> {
  const expired = await InventoryReservation.find({
    status: 'active',
    expiresAt: { $lte: new Date() },
  }).limit(50);

  let count = 0;
  for (const res of expired) {
    res.status = 'expired';
    await res.save();
    await releaseReservedItems(res.items);
    await Order.findOneAndUpdate(
      { _id: res.orderId, orderStatus: OrderStatus.PENDING_PAYMENT },
      {
        $set: {
          orderStatus: OrderStatus.CANCELLED,
          cancellationReason: 'Payment window expired',
          cancelledAt: new Date(),
        },
        $push: {
          statusHistory: {
            status: OrderStatus.CANCELLED,
            note: 'Auto-cancelled after reservation expired',
            timestamp: new Date(),
          },
        },
      }
    );
    await SellerOrder.updateMany(
      { parentOrderId: res.orderId, status: OrderStatus.PENDING_PAYMENT },
      { $set: { status: OrderStatus.CANCELLED } }
    );
    count += 1;
  }
  return count;
}

export function generateInvoicePdf(order: InstanceType<typeof Order>): PDFKit.PDFDocument {
  const doc = new PDFDocument({ margin: 50, size: 'A4' });

  doc.fillColor('#3730a3').fontSize(22).text('ShopSphere', { continued: true });
  doc.fillColor('#6b7280').fontSize(10).text('  Tax Invoice', { align: 'right' });
  doc.moveDown(0.5);
  doc.strokeColor('#e5e7eb').moveTo(50, doc.y).lineTo(545, doc.y).stroke();
  doc.moveDown();

  doc.fillColor('#111827').fontSize(11).text(`Order Number: ${order.orderNumber}`);
  doc.fontSize(10).fillColor('#4b5563').text(`Date: ${new Date(order.createdAt).toLocaleDateString('en-IN')}`);
  doc.text(`Payment Method: ${order.paymentMethod.toUpperCase()} (${order.paymentStatus.toUpperCase()})`);
  doc.text(`Order Status: ${order.orderStatus.replace(/_/g, ' ').toUpperCase()}`);
  doc.moveDown();

  doc.fillColor('#111827').fontSize(11).text('Shipping Address:');
  doc.fontSize(10).fillColor('#4b5563');
  doc.text(order.shippingAddress.fullName);
  doc.text(order.shippingAddress.addressLine1);
  if (order.shippingAddress.addressLine2) doc.text(order.shippingAddress.addressLine2);
  doc.text(
    `${order.shippingAddress.city}, ${order.shippingAddress.state} - ${order.shippingAddress.pinCode}`
  );
  doc.text(`Phone: ${order.shippingAddress.phone}`);
  doc.moveDown();

  // Table header
  const topY = doc.y;
  doc.fillColor('#111827').fontSize(10);
  doc.text('Item', 50, topY, { width: 250 });
  doc.text('Qty', 310, topY, { width: 40, align: 'right' });
  doc.text('Unit Price', 360, topY, { width: 80, align: 'right' });
  doc.text('Total', 450, topY, { width: 95, align: 'right' });
  doc.moveDown(0.4);
  doc.strokeColor('#d1d5db').moveTo(50, doc.y).lineTo(545, doc.y).stroke();
  doc.moveDown(0.4);

  for (const item of order.items) {
    const y = doc.y;
    doc.fillColor('#111827').fontSize(9.5).text(item.name, 50, y, { width: 250 });
    doc.text(String(item.quantity), 310, y, { width: 40, align: 'right' });
    doc.text(`INR ${item.unitPrice.toFixed(2)}`, 360, y, { width: 80, align: 'right' });
    doc.text(`INR ${item.lineSubtotal.toFixed(2)}`, 450, y, { width: 95, align: 'right' });
    doc.moveDown(0.6);
  }

  doc.strokeColor('#d1d5db').moveTo(50, doc.y).lineTo(545, doc.y).stroke();
  doc.moveDown();

  const printRow = (label: string, val: string, bold = false) => {
    const y = doc.y;
    doc.fillColor(bold ? '#111827' : '#4b5563').fontSize(bold ? 12 : 10);
    doc.text(label, 330, y, { width: 110, align: 'right' });
    doc.text(val, 450, y, { width: 95, align: 'right' });
    doc.moveDown(0.4);
  };

  printRow('Subtotal:', `INR ${order.pricing.subtotal.toFixed(2)}`);
  if (order.pricing.discount > 0) {
    printRow('Discount:', `-INR ${order.pricing.discount.toFixed(2)}`);
  }
  printRow('Shipping:', `INR ${order.pricing.shippingCost.toFixed(2)}`);
  printRow('Tax (GST):', `INR ${order.pricing.taxAmount.toFixed(2)}`);
  printRow('Grand Total:', `INR ${order.pricing.totalAmount.toFixed(2)}`, true);

  doc.moveDown(2);
  doc.fontSize(8.5).fillColor('#6b7280').text('This is a computer-generated invoice issued by ShopSphere.', { align: 'center' });
  return doc;
}
