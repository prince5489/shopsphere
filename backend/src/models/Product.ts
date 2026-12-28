import mongoose, { Document, Schema, Model } from 'mongoose';
import { ProductStatus } from '@shopsphere/shared';

export interface IProductImage {
  url: string;
  key?: string;
  alt?: string;
  isPrimary?: boolean;
}

export interface IProductSpec {
  label: string;
  value: string;
}

export interface IProduct extends Document {
  _id: mongoose.Types.ObjectId;
  name: string;
  slug: string;
  sku: string;
  sellerId: mongoose.Types.ObjectId;
  categoryId: mongoose.Types.ObjectId;
  subcategoryId?: mongoose.Types.ObjectId;
  brandId?: mongoose.Types.ObjectId;
  brandName: string;
  shortDescription: string;
  description: string;
  originalPrice: number;
  sellingPrice: number;
  discountPercentage: number;
  taxRate: number;
  stock: number;
  reservedStock: number;
  lowStockThreshold: number;
  images: IProductImage[];
  specifications: IProductSpec[];
  tags: string[];
  hasVariants: boolean;
  shippingInfo: {
    weightGrams?: number;
    dimensionsCm?: string;
    estimatedDaysMin: number;
    estimatedDaysMax: number;
    isExpressAvailable: boolean;
    freeShipping: boolean;
  };
  returnPolicy: {
    isReturnable: boolean;
    returnWindowDays: number;
    description: string;
  };
  status: ProductStatus;
  rejectionReason?: string;
  isFeatured: boolean;
  isFlashSale: boolean;
  flashSaleEndsAt?: Date;
  isNewArrival: boolean;
  isTrending: boolean;
  ratingAverage: number;
  ratingCount: number;
  ratingDistribution: {
    1: number;
    2: number;
    3: number;
    4: number;
    5: number;
  };
  salesCount: number;
  viewCount: number;
  seo: {
    metaTitle?: string;
    metaDescription?: string;
    keywords?: string[];
  };
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const productSchema = new Schema<IProduct>(
  {
    name: { type: String, required: true, trim: true, maxlength: 200 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    sku: { type: String, required: true, unique: true, uppercase: true, trim: true },
    sellerId: { type: Schema.Types.ObjectId, ref: 'Seller', required: true, index: true },
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
    subcategoryId: { type: Schema.Types.ObjectId, ref: 'Category', index: true },
    brandId: { type: Schema.Types.ObjectId, ref: 'Brand', index: true },
    brandName: { type: String, required: true, trim: true, index: true },
    shortDescription: { type: String, required: true, trim: true, maxlength: 400 },
    description: { type: String, required: true, trim: true, maxlength: 8000 },
    originalPrice: { type: Number, required: true, min: 1 },
    sellingPrice: { type: Number, required: true, min: 1 },
    discountPercentage: { type: Number, default: 0, min: 0, max: 95 },
    taxRate: { type: Number, default: 0.18, min: 0, max: 0.5 },
    stock: { type: Number, required: true, min: 0, default: 0 },
    reservedStock: { type: Number, default: 0, min: 0 },
    lowStockThreshold: { type: Number, default: 5, min: 0 },
    images: [
      {
        url: { type: String, required: true },
        key: { type: String },
        alt: { type: String },
        isPrimary: { type: Boolean, default: false },
      },
    ],
    specifications: [
      {
        label: { type: String, required: true, trim: true },
        value: { type: String, required: true, trim: true },
      },
    ],
    tags: [{ type: String, lowercase: true, trim: true }],
    hasVariants: { type: Boolean, default: false },
    shippingInfo: {
      weightGrams: { type: Number, default: 500 },
      dimensionsCm: { type: String },
      estimatedDaysMin: { type: Number, default: 3 },
      estimatedDaysMax: { type: Number, default: 6 },
      isExpressAvailable: { type: Boolean, default: true },
      freeShipping: { type: Boolean, default: false },
    },
    returnPolicy: {
      isReturnable: { type: Boolean, default: true },
      returnWindowDays: { type: Number, default: 7 },
      description: { type: String, default: '7-day easy return & replacement policy.' },
    },
    status: {
      type: String,
      enum: Object.values(ProductStatus),
      default: ProductStatus.PENDING_APPROVAL,
      index: true,
    },
    rejectionReason: { type: String },
    isFeatured: { type: Boolean, default: false, index: true },
    isFlashSale: { type: Boolean, default: false, index: true },
    flashSaleEndsAt: { type: Date },
    isNewArrival: { type: Boolean, default: false, index: true },
    isTrending: { type: Boolean, default: false, index: true },
    ratingAverage: { type: Number, default: 0, min: 0, max: 5, index: true },
    ratingCount: { type: Number, default: 0, min: 0 },
    ratingDistribution: {
      1: { type: Number, default: 0 },
      2: { type: Number, default: 0 },
      3: { type: Number, default: 0 },
      4: { type: Number, default: 0 },
      5: { type: Number, default: 0 },
    },
    salesCount: { type: Number, default: 0, min: 0, index: true },
    viewCount: { type: Number, default: 0, min: 0 },
    seo: {
      metaTitle: { type: String, maxlength: 160 },
      metaDescription: { type: String, maxlength: 320 },
      keywords: [{ type: String }],
    },
    deletedAt: { type: Date, index: true },
  },
  { timestamps: true }
);

productSchema.pre('validate', function (next) {
  if (this.sellingPrice > this.originalPrice) {
    this.originalPrice = this.sellingPrice;
  }
  this.discountPercentage =
    this.originalPrice > 0
      ? Math.round(((this.originalPrice - this.sellingPrice) / this.originalPrice) * 100)
      : 0;
  next();
});

productSchema.index({ name: 'text', shortDescription: 'text', brandName: 'text', tags: 'text' });
productSchema.index({ status: 1, categoryId: 1, sellingPrice: 1 });
productSchema.index({ status: 1, brandId: 1, sellingPrice: 1 });
productSchema.index({ status: 1, isFeatured: 1, salesCount: -1 });
productSchema.index({ status: 1, isTrending: 1, viewCount: -1 });
productSchema.index({ status: 1, createdAt: -1 });
productSchema.index({ sellerId: 1, status: 1, deletedAt: 1 });

export const Product: Model<IProduct> =
  mongoose.models.Product || mongoose.model<IProduct>('Product', productSchema);
