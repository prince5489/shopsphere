import mongoose, { Document, Schema, Model } from 'mongoose';
import { CouponType } from '@shopsphere/shared';

export interface ICoupon extends Document {
  _id: mongoose.Types.ObjectId;
  code: string;
  title: string;
  description?: string;
  type: CouponType;
  value: number;
  minOrderValue: number;
  maxDiscount?: number;
  startsAt: Date;
  expiresAt: Date;
  usageLimit?: number;
  usedCount: number;
  perCustomerLimit: number;
  sellerId?: mongoose.Types.ObjectId | null;
  productIds: mongoose.Types.ObjectId[];
  categoryIds: mongoose.Types.ObjectId[];
  isFirstOrderOnly: boolean;
  isPublic: boolean;
  isActive: boolean;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const couponSchema = new Schema<ICoupon>(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, maxlength: 400 },
    type: { type: String, enum: Object.values(CouponType), required: true },
    value: { type: Number, required: true, min: 0 },
    minOrderValue: { type: Number, default: 0, min: 0 },
    maxDiscount: { type: Number, min: 0 },
    startsAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true, index: true },
    usageLimit: { type: Number, min: 1 },
    usedCount: { type: Number, default: 0, min: 0 },
    perCustomerLimit: { type: Number, default: 1, min: 1 },
    sellerId: { type: Schema.Types.ObjectId, ref: 'Seller', default: null, index: true },
    productIds: [{ type: Schema.Types.ObjectId, ref: 'Product' }],
    categoryIds: [{ type: Schema.Types.ObjectId, ref: 'Category' }],
    isFirstOrderOnly: { type: Boolean, default: false },
    isPublic: { type: Boolean, default: true, index: true },
    isActive: { type: Boolean, default: true, index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

export const Coupon: Model<ICoupon> =
  mongoose.models.Coupon || mongoose.model<ICoupon>('Coupon', couponSchema);
