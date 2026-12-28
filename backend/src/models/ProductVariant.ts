import mongoose, { Document, Schema, Model } from 'mongoose';

export interface IProductVariant extends Document {
  _id: mongoose.Types.ObjectId;
  productId: mongoose.Types.ObjectId;
  sku: string;
  attributes: {
    color?: string;
    size?: string;
    storage?: string;
    style?: string;
  };
  originalPrice: number;
  sellingPrice: number;
  stock: number;
  reservedStock: number;
  imageUrl?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const productVariantSchema = new Schema<IProductVariant>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    sku: { type: String, required: true, unique: true, uppercase: true, trim: true },
    attributes: {
      color: { type: String, trim: true },
      size: { type: String, trim: true },
      storage: { type: String, trim: true },
      style: { type: String, trim: true },
    },
    originalPrice: { type: Number, required: true, min: 1 },
    sellingPrice: { type: Number, required: true, min: 1 },
    stock: { type: Number, required: true, min: 0, default: 0 },
    reservedStock: { type: Number, default: 0, min: 0 },
    imageUrl: { type: String },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

productVariantSchema.index({ productId: 1, isActive: 1 });

export const ProductVariant: Model<IProductVariant> =
  mongoose.models.ProductVariant ||
  mongoose.model<IProductVariant>('ProductVariant', productVariantSchema);
