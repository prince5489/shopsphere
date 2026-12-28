import { Router, Request, Response } from 'express';
import { DeliveryOption, ProductStatus } from '@shopsphere/shared';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/apiResponse';
import { AppError } from '../utils/AppError';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { cartItemSchema, cartMergeSchema } from '../validators/domain.validators';
import { Cart, Product, ProductVariant, Wishlist } from '../models';
import { calculateCartTotals } from '../services/order.service';

export const cartRouter = Router();
export const wishlistRouter = Router();

async function getHydratedCart(userId: string) {
  const cart = await Cart.findOne({ userId })
    .populate({
      path: 'items.productId',
      select: 'name slug brandName originalPrice sellingPrice discountPercentage stock reservedStock images status sellerId taxRate',
      populate: { path: 'sellerId', select: 'storeName' },
    })
    .populate('items.variantId')
    .lean();

  const summary = await calculateCartTotals({
    userId,
    deliveryOption: DeliveryOption.STANDARD,
    couponCode: cart?.appliedCouponCode,
  }).catch(() => ({
    pricing: { subtotal: 0, discount: 0, shippingCost: 0, taxAmount: 0, totalAmount: 0 },
    couponApplied: null,
    stockIssues: [],
  }));

  const items = cart?.items || [];
  const activeItems = items.filter((i) => !i.savedForLater);
  const savedForLater = items.filter((i) => i.savedForLater);
  const itemCount = activeItems.reduce((sum, i) => sum + i.quantity, 0);

  return {
    items: activeItems,
    savedForLater,
    itemCount,
    appliedCouponCode: cart?.appliedCouponCode || null,
    pricing: summary.pricing,
    couponApplied: summary.couponApplied,
    stockIssues: summary.stockIssues,
  };
}

cartRouter.get(
  '/',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const data = await getHydratedCart(req.user!.id);
    sendSuccess(res, data, 'Cart retrieved');
  })
);

cartRouter.post(
  '/items',
  authenticate,
  validate(cartItemSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const { productId, variantId, quantity, selectedAttributes } = req.body;
    const product = await Product.findOne({
      _id: productId,
      status: ProductStatus.PUBLISHED,
      deletedAt: { $exists: false },
    }).lean();
    if (!product) throw AppError.notFound('Product not found or unavailable.');

    let available = product.stock - product.reservedStock;
    if (variantId) {
      const variant = await ProductVariant.findOne({ _id: variantId, productId, isActive: true }).lean();
      if (!variant) throw AppError.notFound('Product variant not found.');
      available = variant.stock - variant.reservedStock;
    }

    let cart = await Cart.findOne({ userId: req.user!.id });
    if (!cart) {
      cart = await Cart.create({ userId: req.user!.id, items: [] });
    }

    const existing = cart.items.find(
      (i) =>
        i.productId.toString() === productId &&
        (i.variantId?.toString() || null) === (variantId || null) &&
        !i.savedForLater
    );

    const newQty = (existing?.quantity || 0) + quantity;
    if (newQty > available) {
      throw AppError.conflict(`Only ${Math.max(0, available)} unit(s) available in stock.`);
    }

    if (existing) {
      existing.quantity = Math.min(20, newQty);
    } else {
      cart.items.push({
        productId,
        variantId: variantId || null,
        quantity,
        selectedAttributes: selectedAttributes || {},
        savedForLater: false,
        addedAt: new Date(),
      });
    }

    await cart.save();
    sendSuccess(res, await getHydratedCart(req.user!.id), 'Added to cart');
  })
);

cartRouter.patch(
  '/items/:itemId',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const cart = await Cart.findOne({ userId: req.user!.id });
    if (!cart) throw AppError.notFound('Cart not found.');

    const item = cart.items.find((i) => i._id?.toString() === req.params.itemId);
    if (!item) throw AppError.notFound('Cart item not found.');

    if (typeof req.body.savedForLater === 'boolean') {
      item.savedForLater = req.body.savedForLater;
    }

    if (req.body.quantity !== undefined) {
      const qty = Math.max(1, Math.min(20, Number(req.body.quantity) || 1));
      const product = await Product.findById(item.productId).select('stock reservedStock').lean();
      if (!product) throw AppError.notFound('Product unavailable.');
      const available = product.stock - product.reservedStock;
      if (qty > available) {
        throw AppError.conflict(`Only ${Math.max(0, available)} unit(s) currently available.`);
      }
      item.quantity = qty;
    }

    await cart.save();
    sendSuccess(res, await getHydratedCart(req.user!.id), 'Cart updated');
  })
);

cartRouter.delete(
  '/items/:itemId',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    await Cart.findOneAndUpdate(
      { userId: req.user!.id },
      { $pull: { items: { _id: req.params.itemId } } }
    );
    sendSuccess(res, await getHydratedCart(req.user!.id), 'Item removed from cart');
  })
);

cartRouter.post(
  '/merge',
  authenticate,
  validate(cartMergeSchema),
  asyncHandler(async (req: Request, res: Response) => {
    let cart = await Cart.findOne({ userId: req.user!.id });
    if (!cart) cart = await Cart.create({ userId: req.user!.id, items: [] });

    for (const incoming of req.body.items) {
      const product = await Product.findOne({
        _id: incoming.productId,
        status: ProductStatus.PUBLISHED,
        deletedAt: { $exists: false },
      })
        .select('stock reservedStock')
        .lean();
      if (!product) continue;

      const available = Math.max(0, product.stock - product.reservedStock);
      if (available <= 0) continue;

      const existing = cart.items.find(
        (i) =>
          i.productId.toString() === incoming.productId &&
          (i.variantId?.toString() || null) === (incoming.variantId || null) &&
          !i.savedForLater
      );
      if (existing) {
        existing.quantity = Math.min(available, 20, existing.quantity + incoming.quantity);
      } else {
        cart.items.push({
          productId: incoming.productId,
          variantId: incoming.variantId || null,
          quantity: Math.min(available, incoming.quantity),
          selectedAttributes: incoming.selectedAttributes || {},
          savedForLater: false,
          addedAt: new Date(),
        });
      }
    }
    await cart.save();
    sendSuccess(res, await getHydratedCart(req.user!.id), 'Guest cart merged');
  })
);

cartRouter.post(
  '/coupon',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const code = String(req.body.code ?? '').trim().toUpperCase();
    if (!code) {
      await Cart.findOneAndUpdate({ userId: req.user!.id }, { $unset: { appliedCouponCode: 1 } });
      return sendSuccess(res, await getHydratedCart(req.user!.id), 'Coupon removed');
    }
    // Validate against live cart before saving
    await calculateCartTotals({
      userId: req.user!.id,
      deliveryOption: DeliveryOption.STANDARD,
      couponCode: code,
    });
    await Cart.findOneAndUpdate(
      { userId: req.user!.id },
      { $set: { appliedCouponCode: code } },
      { upsert: true }
    );
    sendSuccess(res, await getHydratedCart(req.user!.id), `Coupon ${code} applied!`);
  })
);

cartRouter.delete(
  '/',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    await Cart.findOneAndUpdate(
      { userId: req.user!.id },
      { $set: { items: [] }, $unset: { appliedCouponCode: 1 } }
    );
    sendSuccess(res, await getHydratedCart(req.user!.id), 'Cart cleared');
  })
);

// Wishlist routes
wishlistRouter.get(
  '/',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const wishlist = await Wishlist.findOne({ userId: req.user!.id })
      .populate({
        path: 'items.productId',
        select: 'name slug brandName originalPrice sellingPrice discountPercentage stock images ratingAverage ratingCount status',
      })
      .lean();
    const items = (wishlist?.items || []).filter((i) => i.productId);
    sendSuccess(res, { items, count: items.length }, 'Wishlist retrieved');
  })
);

wishlistRouter.post(
  '/toggle',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const productId = String(req.body.productId ?? '');
    const product = await Product.findById(productId).select('sellingPrice').lean();
    if (!product) throw AppError.notFound('Product not found.');

    let wishlist = await Wishlist.findOne({ userId: req.user!.id });
    if (!wishlist) {
      wishlist = await Wishlist.create({ userId: req.user!.id, items: [] });
    }

    const idx = wishlist.items.findIndex((i) => i.productId.toString() === productId);
    let added = false;
    if (idx >= 0) {
      wishlist.items.splice(idx, 1);
    } else {
      wishlist.items.push({
        productId: product._id,
        priceWhenAdded: product.sellingPrice,
        notifyOnPriceDrop: true,
        addedAt: new Date(),
      });
      added = true;
    }
    await wishlist.save();
    sendSuccess(res, { added, count: wishlist.items.length }, added ? 'Added to wishlist' : 'Removed from wishlist');
  })
);

wishlistRouter.delete(
  '/:productId',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    await Wishlist.findOneAndUpdate(
      { userId: req.user!.id },
      { $pull: { items: { productId: req.params.productId } } }
    );
    sendSuccess(res, null, 'Removed from wishlist');
  })
);
