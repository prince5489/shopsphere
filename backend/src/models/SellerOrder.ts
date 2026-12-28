import mongoose, { Document, Schema, Model } from 'mongoose';
import { OrderStatus } from '@shopsphere/shared';
import { IOrderAddressSnapshot, IOrderItemSnapshot } from './Order';

export interface ISellerOrder extends Document {
  _id: mongoose.Types.ObjectId;
  subOrderNumber: string;
  parentOrderId: mongoose.Types.ObjectId;
  orderNumber: string;
  sellerId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  items: IOrderItemSnapshot[];
  shippingAddress: IOrderAddressSnapshot;
  subtotal: number;
  discountShare: number;
  taxAmount: number;
  shippingShare: number;
  commissionAmount: number;
  sellerNetAmount: number;
  totalAmount: number;
  status: OrderStatus;
  trackingNumber?: string;
  courierName?: string;
  statusHistory: Array<{
    status: OrderStatus;
    note?: string;
    changedBy?: mongoose.Types.ObjectId;
    timestamp: Date;
  }>;
  shippedAt?: Date;
  deliveredAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const sellerOrderSchema = new Schema<ISellerOrder>(
  {
    subOrderNumber: { type: String, required: true, unique: true, index: true },
    parentOrderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    orderNumber: { type: String, required: true, index: true },
    sellerId: { type: Schema.Types.ObjectId, ref: 'Seller', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    items: [{ type: Schema.Types.Mixed, required: true }],
    shippingAddress: { type: Schema.Types.Mixed, required: true },
    subtotal: { type: Number, required: true },
    discountShare: { type: Number, default: 0 },
    taxAmount: { type: Number, default: 0 },
    shippingShare: { type: Number, default: 0 },
    commissionAmount: { type: Number, required: true },
    sellerNetAmount: { type: Number, required: true },
    totalAmount: { type: Number, required: true },
    status: {
      type: String,
      enum: Object.values(OrderStatus),
      default: OrderStatus.PENDING_PAYMENT,
      index: true,
    },
    trackingNumber: { type: String, trim: true },
    courierName: { type: String, trim: true },
    statusHistory: [
      {
        status: { type: String, enum: Object.values(OrderStatus), required: true },
        note: { type: String },
        changedBy: { type: Schema.Types.ObjectId, ref: 'User' },
        timestamp: { type: Date, default: Date.now },
      },
    ],
    shippedAt: { type: Date },
    deliveredAt: { type: Date },
  },
  { timestamps: true }
);

sellerOrderSchema.index({ sellerId: 1, status: 1, createdAt: -1 });

export const SellerOrder: Model<ISellerOrder> =
  mongoose.models.SellerOrder || mongoose.model<ISellerOrder>('SellerOrder', sellerOrderSchema);
