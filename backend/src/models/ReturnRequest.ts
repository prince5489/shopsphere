import mongoose, { Document, Schema, Model } from 'mongoose';
import { ReturnStatus } from '@shopsphere/shared';

export interface IReturnRequest extends Document {
  _id: mongoose.Types.ObjectId;
  orderId: mongoose.Types.ObjectId;
  sellerOrderId: mongoose.Types.ObjectId;
  sellerId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  productId: mongoose.Types.ObjectId;
  quantity: number;
  reason: string;
  description?: string;
  images: string[];
  refundAmount: number;
  status: ReturnStatus;
  adminNote?: string;
  sellerNote?: string;
  resolvedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const returnRequestSchema = new Schema<IReturnRequest>(
  {
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    sellerOrderId: { type: Schema.Types.ObjectId, ref: 'SellerOrder', required: true, index: true },
    sellerId: { type: Schema.Types.ObjectId, ref: 'Seller', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    quantity: { type: Number, required: true, min: 1 },
    reason: { type: String, required: true, maxlength: 200 },
    description: { type: String, maxlength: 1000 },
    images: [{ type: String }],
    refundAmount: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: Object.values(ReturnStatus),
      default: ReturnStatus.REQUESTED,
      index: true,
    },
    adminNote: { type: String },
    sellerNote: { type: String },
    resolvedAt: { type: Date },
  },
  { timestamps: true }
);

returnRequestSchema.index({ sellerId: 1, status: 1, createdAt: -1 });

export const ReturnRequest: Model<IReturnRequest> =
  mongoose.models.ReturnRequest ||
  mongoose.model<IReturnRequest>('ReturnRequest', returnRequestSchema);
