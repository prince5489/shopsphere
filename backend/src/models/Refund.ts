import mongoose, { Document, Schema, Model } from 'mongoose';
import { RefundStatus } from '@shopsphere/shared';

export interface IRefund extends Document {
  _id: mongoose.Types.ObjectId;
  orderId: mongoose.Types.ObjectId;
  sellerOrderId?: mongoose.Types.ObjectId;
  paymentId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  returnRequestId?: mongoose.Types.ObjectId;
  razorpayRefundId?: string;
  amount: number;
  reason: string;
  type: 'full' | 'partial';
  status: RefundStatus;
  processedBy?: mongoose.Types.ObjectId;
  processedAt?: Date;
  failureReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const refundSchema = new Schema<IRefund>(
  {
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    sellerOrderId: { type: Schema.Types.ObjectId, ref: 'SellerOrder' },
    paymentId: { type: Schema.Types.ObjectId, ref: 'Payment', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    returnRequestId: { type: Schema.Types.ObjectId, ref: 'ReturnRequest' },
    razorpayRefundId: { type: String, sparse: true, unique: true },
    amount: { type: Number, required: true, min: 0.01 },
    reason: { type: String, required: true, maxlength: 500 },
    type: { type: String, enum: ['full', 'partial'], default: 'full' },
    status: {
      type: String,
      enum: Object.values(RefundStatus),
      default: RefundStatus.PENDING,
      index: true,
    },
    processedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    processedAt: { type: Date },
    failureReason: { type: String },
  },
  { timestamps: true }
);

export const Refund: Model<IRefund> =
  mongoose.models.Refund || mongoose.model<IRefund>('Refund', refundSchema);
