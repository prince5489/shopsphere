import { CouponType, OrderStatus } from '@shopsphere/shared';
import { Coupon, CouponRedemption, Order } from '../models';
import { AppError } from '../utils/AppError';

export interface PricedLineItem {
  productId: string;
  sellerId: string;
  categoryId: string;
  lineSubtotal: number;
}

export async function validateAndCalculateCoupon(params: {
  code: string;
  userId: string;
  subtotal: number;
  shippingCost: number;
  items: PricedLineItem[];
}) {
  const normalizedCode = params.code.trim().toUpperCase();
  const coupon = await Coupon.findOne({ code: normalizedCode, isActive: true }).lean();
  if (!coupon) {
    throw AppError.badRequest('Coupon code is invalid or inactive.');
  }

  const now = new Date();
  if (coupon.startsAt && coupon.startsAt > now) {
    throw AppError.badRequest('This coupon is not active yet.');
  }
  if (coupon.expiresAt <= now) {
    throw AppError.badRequest('This coupon has expired.');
  }
  if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
    throw AppError.badRequest('This coupon has reached its maximum usage limit.');
  }

  const userRedemptions = await CouponRedemption.countDocuments({
    couponId: coupon._id,
    userId: params.userId,
  });
  if (userRedemptions >= coupon.perCustomerLimit) {
    throw AppError.badRequest('You have already reached the usage limit for this coupon.');
  }

  if (coupon.isFirstOrderOnly) {
    const priorOrders = await Order.countDocuments({
      userId: params.userId,
      orderStatus: { $nin: [OrderStatus.CANCELLED, OrderStatus.PENDING_PAYMENT] },
    });
    if (priorOrders > 0) {
      throw AppError.badRequest('This coupon is valid only for your first order.');
    }
  }

  // Scope eligible subtotal
  let eligibleSubtotal = params.subtotal;
  const hasSellerScope = Boolean(coupon.sellerId);
  const hasProductScope = coupon.productIds && coupon.productIds.length > 0;
  const hasCategoryScope = coupon.categoryIds && coupon.categoryIds.length > 0;

  if (hasSellerScope || hasProductScope || hasCategoryScope) {
    const productSet = new Set((coupon.productIds || []).map((id) => id.toString()));
    const categorySet = new Set((coupon.categoryIds || []).map((id) => id.toString()));
    eligibleSubtotal = params.items.reduce((sum, item) => {
      const sellerMatch = !hasSellerScope || item.sellerId === coupon.sellerId?.toString();
      const prodMatch = !hasProductScope || productSet.has(item.productId);
      const catMatch = !hasCategoryScope || categorySet.has(item.categoryId);
      return sellerMatch && prodMatch && catMatch ? sum + item.lineSubtotal : sum;
    }, 0);
    if (eligibleSubtotal <= 0) {
      throw AppError.badRequest('This coupon does not apply to the items in your cart.');
    }
  }

  if (eligibleSubtotal < coupon.minOrderValue) {
    throw AppError.badRequest(
      `Minimum order value of ₹${coupon.minOrderValue.toLocaleString('en-IN')} required for coupon ${coupon.code}.`
    );
  }

  let discountAmount = 0;
  let freeShipping = false;

  if (coupon.type === CouponType.PERCENTAGE) {
    discountAmount = Math.round(((eligibleSubtotal * coupon.value) / 100) * 100) / 100;
    if (coupon.maxDiscount && discountAmount > coupon.maxDiscount) {
      discountAmount = coupon.maxDiscount;
    }
  } else if (coupon.type === CouponType.FIXED) {
    discountAmount = Math.min(coupon.value, eligibleSubtotal);
  } else if (coupon.type === CouponType.FREE_SHIPPING) {
    freeShipping = true;
    discountAmount = params.shippingCost;
  }

  discountAmount = Math.max(0, Math.round(discountAmount * 100) / 100);
  return { coupon, discountAmount, freeShipping };
}
