import mongoose, { Document, Schema, Model } from 'mongoose';
import {
  DeliveryOption,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
} from '@shopsphere/shared';

export interface IOrderItemSnapshot {
  productId: mongoose.Types.ObjectId;
  variantId?: mongoose.Types.ObjectId | null;
  sellerId: mongoose.Types.ObjectId;
  sellerStoreName: string;
  name: string;
  slug: string;
  sku: string;
  imageUrl: string;
  selectedAttributes?: Record<string, string>;
  unitOriginalPrice: number;
  unitPrice: number;
  quantity: number;
  lineSubtotal: number;
  taxRate: number;
  taxAmount: number;
  discountShare: number;
  commissionRate: number;
  commissionAmount: number;
  sellerNetAmount: number;
}

export interface IOrderAddressSnapshot {
  fullName: string;
  phone: string;
  addressLine1: string;
  addressLine2?: string;
  landmark?: string;
  city: string;
  state: string;
  pinCode: string;
  country: string;
}

export interface IOrder extends Document {
  _id: mongoose.Types.ObjectId;
  orderNumber: string;
  userId: mongoose.Types.ObjectId;
  customerEmail: string;
  customerName: string;
  items: IOrderItemSnapshot[];
  shippingAddress: IOrderAddressSnapshot;
  deliveryOption: DeliveryOption;
  estimatedDeliveryDate: Date;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  couponCode?: string;
  pricing: {
    subtotal: number;
    discount: number;
    shippingCost: number;
    taxAmount: number;
    totalAmount: number;
  };
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  statusHistory: Array<{
    status: OrderStatus;
    note?: string;
    changedBy?: mongoose.Types.ObjectId;
    timestamp: Date;
  }>;
  cancellationReason?: string;
  cancelledAt?: Date;
  confirmedAt?: Date;
  deliveredAt?: Date;
  idempotencyKey?: string;
  createdAt: Date;
  updatedAt: Date;
}

const orderItemSchema = new Schema<IOrderItemSnapshot>(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    variantId: { type: Schema.Types.ObjectId, ref: 'ProductVariant', default: null },
    sellerId: { type: Schema.Types.ObjectId, ref: 'Seller', required: true },
    sellerStoreName: { type: String, required: true },
    name: { type: String, required: true },
    slug: { type: String, required: true },
    sku: { type: String, required: true },
    imageUrl: { type: String, default: '' },
    selectedAttributes: { type: Map, of: String, default: {} },
    unitOriginalPrice: { type: Number, required: true },
    unitPrice: { type: Number, required: true },
    quantity: { type: Number, required: true, min: 1 },
    lineSubtotal: { type: Number, required: true },
    taxRate: { type: Number, required: true },
    taxAmount: { type: Number, required: true },
    discountShare: { type: Number, default: 0 },
    commissionRate: { type: Number, required: true },
    commissionAmount: { type: Number, required: true },
    sellerNetAmount: { type: Number, required: true },
  },
  { _id: false }
);

const orderSchema = new Schema<IOrder>(
  {
    orderNumber: { type: String, required: true, unique: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    customerEmail: { type: String, required: true },
    customerName: { type: String, required: true },
    items: [orderItemSchema],
    shippingAddress: {
      fullName: { type: String, required: true },
      phone: { type: String, required: true },
      addressLine1: { type: String, required: true },
      addressLine2: { type: String },
      landmark: { type: String },
      city: { type: String, required: true },
      state: { type: String, required: true },
      pinCode: { type: String, required: true },
      country: { type: String, default: 'India' },
    },
    deliveryOption: {
      type: String,
      enum: Object.values(DeliveryOption),
      default: DeliveryOption.STANDARD,
    },
    estimatedDeliveryDate: { type: Date, required: true },
    paymentMethod: {
      type: String,
      enum: Object.values(PaymentMethod),
      required: true,
    },
    paymentStatus: {
      type: String,
      enum: Object.values(PaymentStatus),
      default: PaymentStatus.PENDING,
      index: true,
    },
    orderStatus: {
      type: String,
      enum: Object.values(OrderStatus),
      default: OrderStatus.PENDING_PAYMENT,
      index: true,
    },
    couponCode: { type: String, uppercase: true },
    pricing: {
      subtotal: { type: Number, required: true },
      discount: { type: Number, default: 0 },
      shippingCost: { type: Number, default: 0 },
      taxAmount: { type: Number, default: 0 },
      totalAmount: { type: Number, required: true },
    },
    razorpayOrderId: { type: String, index: true },
    razorpayPaymentId: { type: String, index: true },
    statusHistory: [
      {
        status: { type: String, enum: Object.values(OrderStatus), required: true },
        note: { type: String },
        changedBy: { type: Schema.Types.ObjectId, ref: 'User' },
        timestamp: { type: Date, default: Date.now },
      },
    ],
    cancellationReason: { type: String },
    cancelledAt: { type: Date },
    confirmedAt: { type: Date },
    deliveredAt: { type: Date },
    idempotencyKey: { type: String, sparse: true, unique: true },
  },
  { timestamps: true }
);

orderSchema.index({ userId: 1, createdAt: -1 });
orderSchema.index({ orderStatus: 1, createdAt: -1 });

export const Order: Model<IOrder> =
  mongoose.models.Order || mongoose.model<IOrder>('Order', orderSchema);
