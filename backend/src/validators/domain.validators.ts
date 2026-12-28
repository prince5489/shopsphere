import { z } from 'zod';
import {
  CouponType,
  DeliveryOption,
  INDIAN_PIN_REGEX,
  OrderStatus,
  PaymentMethod,
  PHONE_REGEX,
  ProductStatus,
} from '@shopsphere/shared';

export const createProductSchema = z.object({
  body: z.object({
    name: z.string().trim().min(3).max(200),
    sku: z.string().trim().min(3).max(60).toUpperCase(),
    categoryId: z.string().min(12),
    subcategoryId: z.string().optional().nullable(),
    brandId: z.string().optional().nullable(),
    brandName: z.string().trim().min(1).max(80),
    shortDescription: z.string().trim().min(10).max(400),
    description: z.string().trim().min(20).max(8000),
    originalPrice: z.coerce.number().positive(),
    sellingPrice: z.coerce.number().positive(),
    taxRate: z.coerce.number().min(0).max(0.5).optional().default(0.18),
    stock: z.coerce.number().int().min(0),
    lowStockThreshold: z.coerce.number().int().min(0).optional().default(5),
    images: z
      .array(
        z.object({
          url: z.string().url(),
          key: z.string().optional(),
          alt: z.string().optional(),
          isPrimary: z.boolean().optional(),
        })
      )
      .min(1, 'At least one product image is required'),
    specifications: z
      .array(z.object({ label: z.string().trim().min(1), value: z.string().trim().min(1) }))
      .optional()
      .default([]),
    tags: z.array(z.string().trim()).optional().default([]),
    shippingInfo: z
      .object({
        weightGrams: z.coerce.number().positive().optional(),
        estimatedDaysMin: z.coerce.number().int().positive().optional(),
        estimatedDaysMax: z.coerce.number().int().positive().optional(),
        isExpressAvailable: z.boolean().optional(),
        freeShipping: z.boolean().optional(),
      })
      .optional(),
    returnPolicy: z
      .object({
        isReturnable: z.boolean().optional(),
        returnWindowDays: z.coerce.number().int().min(0).max(30).optional(),
        description: z.string().optional(),
      })
      .optional(),
    isFeatured: z.boolean().optional(),
    isFlashSale: z.boolean().optional(),
    flashSaleEndsAt: z.string().datetime().optional().nullable(),
    isNewArrival: z.boolean().optional(),
    isTrending: z.boolean().optional(),
    status: z.enum([ProductStatus.DRAFT, ProductStatus.PENDING_APPROVAL, ProductStatus.PUBLISHED]).optional(),
    seo: z
      .object({
        metaTitle: z.string().max(160).optional(),
        metaDescription: z.string().max(320).optional(),
        keywords: z.array(z.string()).optional(),
      })
      .optional(),
    variants: z
      .array(
        z.object({
          sku: z.string().trim().min(2),
          attributes: z.object({
            color: z.string().optional(),
            size: z.string().optional(),
            storage: z.string().optional(),
            style: z.string().optional(),
          }),
          originalPrice: z.coerce.number().positive(),
          sellingPrice: z.coerce.number().positive(),
          stock: z.coerce.number().int().min(0),
          imageUrl: z.string().url().optional(),
        })
      )
      .optional(),
  }),
});

export const updateProductSchema = z.object({
  body: createProductSchema.shape.body.partial(),
});

export const addressSchema = z.object({
  body: z.object({
    fullName: z.string().trim().min(2).max(100),
    phone: z.string().trim().regex(PHONE_REGEX, 'Enter a valid 10-digit Indian mobile number'),
    addressLine1: z.string().trim().min(5).max(200),
    addressLine2: z.string().trim().max(200).optional().default(''),
    landmark: z.string().trim().max(120).optional().default(''),
    city: z.string().trim().min(2).max(80),
    state: z.string().trim().min(2).max(80),
    pinCode: z.string().trim().regex(INDIAN_PIN_REGEX, 'Enter a valid 6-digit Indian PIN code'),
    country: z.string().optional().default('India'),
    addressType: z.enum(['home', 'work', 'other']).optional().default('home'),
    isDefault: z.boolean().optional().default(false),
  }),
});

export const cartItemSchema = z.object({
  body: z.object({
    productId: z.string().min(12),
    variantId: z.string().optional().nullable(),
    quantity: z.coerce.number().int().min(1).max(20),
    selectedAttributes: z.record(z.string()).optional(),
  }),
});

export const cartMergeSchema = z.object({
  body: z.object({
    items: z
      .array(
        z.object({
          productId: z.string().min(12),
          variantId: z.string().optional().nullable(),
          quantity: z.coerce.number().int().min(1).max(20),
          selectedAttributes: z.record(z.string()).optional(),
        })
      )
      .max(50),
  }),
});

export const checkoutPreviewSchema = z.object({
  body: z.object({
    addressId: z.string().optional(),
    deliveryOption: z.enum([DeliveryOption.STANDARD, DeliveryOption.EXPRESS]).default(DeliveryOption.STANDARD),
    couponCode: z.string().trim().toUpperCase().optional().or(z.literal('')),
  }),
});

export const createOrderSchema = z.object({
  body: z.object({
    addressId: z.string().min(12),
    deliveryOption: z.enum([DeliveryOption.STANDARD, DeliveryOption.EXPRESS]).default(DeliveryOption.STANDARD),
    paymentMethod: z.enum([PaymentMethod.RAZORPAY, PaymentMethod.COD]),
    couponCode: z.string().trim().toUpperCase().optional().or(z.literal('')),
    idempotencyKey: z.string().min(8).max(100).optional(),
  }),
});

export const verifyPaymentSchema = z.object({
  body: z.object({
    orderId: z.string().min(12),
    razorpay_order_id: z.string().min(5),
    razorpay_payment_id: z.string().min(5),
    razorpay_signature: z.string().min(10),
  }),
});

export const createCouponSchema = z.object({
  body: z.object({
    code: z.string().trim().min(3).max(30).toUpperCase(),
    title: z.string().trim().min(3).max(120),
    description: z.string().trim().max(400).optional(),
    type: z.enum([CouponType.PERCENTAGE, CouponType.FIXED, CouponType.FREE_SHIPPING]),
    value: z.coerce.number().min(0),
    minOrderValue: z.coerce.number().min(0).optional().default(0),
    maxDiscount: z.coerce.number().min(0).optional(),
    startsAt: z.string().optional(),
    expiresAt: z.string(),
    usageLimit: z.coerce.number().int().positive().optional(),
    perCustomerLimit: z.coerce.number().int().positive().optional().default(1),
    isFirstOrderOnly: z.boolean().optional().default(false),
    isActive: z.boolean().optional().default(true),
  }),
});

export const reviewSchema = z.object({
  body: z.object({
    productId: z.string().min(12),
    rating: z.coerce.number().int().min(1).max(5),
    title: z.string().trim().min(3).max(140),
    comment: z.string().trim().min(10).max(2000),
    images: z.array(z.string().url()).max(5).optional().default([]),
  }),
});

export const orderStatusUpdateSchema = z.object({
  body: z.object({
    status: z.nativeEnum(OrderStatus),
    note: z.string().trim().max(300).optional(),
    trackingNumber: z.string().trim().max(100).optional(),
    courierName: z.string().trim().max(100).optional(),
  }),
});

export const returnRequestSchema = z.object({
  body: z.object({
    sellerOrderId: z.string().min(12),
    productId: z.string().min(12),
    quantity: z.coerce.number().int().min(1),
    reason: z.string().trim().min(4).max(200),
    description: z.string().trim().max(1000).optional(),
    images: z.array(z.string().url()).max(5).optional().default([]),
  }),
});
