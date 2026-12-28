import mongoose, { Document, Schema, Model } from 'mongoose';

export interface ICartItem {
  _id?: mongoose.Types.ObjectId;
  productId: mongoose.Types.ObjectId;
  variantId?: mongoose.Types.ObjectId | null;
  quantity: number;
  selectedAttributes?: Record<string, string>;
  savedForLater: boolean;
  addedAt: Date;
}

export interface ICart extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  items: ICartItem[];
  appliedCouponCode?: string;
  createdAt: Date;
  updatedAt: Date;
}

const cartSchema = new Schema<ICart>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    items: [
      {
        productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
        variantId: { type: Schema.Types.ObjectId, ref: 'ProductVariant', default: null },
        quantity: { type: Number, required: true, min: 1, max: 50 },
        selectedAttributes: { type: Map, of: String, default: {} },
        savedForLater: { type: Boolean, default: false },
        addedAt: { type: Date, default: Date.now },
      },
    ],
    appliedCouponCode: { type: String, uppercase: true, trim: true },
  },
  { timestamps: true }
);

export const Cart: Model<ICart> =
  mongoose.models.Cart || mongoose.model<ICart>('Cart', cartSchema);
