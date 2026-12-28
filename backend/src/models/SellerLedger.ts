import mongoose, { Document, Schema, Model } from 'mongoose';

export interface ISellerLedger extends Document {
  _id: mongoose.Types.ObjectId;
  sellerId: mongoose.Types.ObjectId;
  orderId?: mongoose.Types.ObjectId;
  sellerOrderId?: mongoose.Types.ObjectId;
  type: 'sale_credit' | 'commission_debit' | 'refund_debit' | 'adjustment' | 'settlement_note';
  grossAmount: number;
  commissionRate: number;
  commissionAmount: number;
  netAmount: number;
  status: 'pending' | 'available' | 'settled' | 'reversed';
  description: string;
  referenceId?: string;
  createdAt: Date;
}

const sellerLedgerSchema = new Schema<ISellerLedger>(
  {
    sellerId: { type: Schema.Types.ObjectId, ref: 'Seller', required: true, index: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order' },
    sellerOrderId: { type: Schema.Types.ObjectId, ref: 'SellerOrder' },
    type: {
      type: String,
      enum: ['sale_credit', 'commission_debit', 'refund_debit', 'adjustment', 'settlement_note'],
      required: true,
    },
    grossAmount: { type: Number, required: true },
    commissionRate: { type: Number, default: 0 },
    commissionAmount: { type: Number, default: 0 },
    netAmount: { type: Number, required: true },
    status: {
      type: String,
      enum: ['pending', 'available', 'settled', 'reversed'],
      default: 'pending',
      index: true,
    },
    description: { type: String, required: true, maxlength: 400 },
    referenceId: { type: String },
  },
  { timestamps: true }
);

sellerLedgerSchema.index({ sellerId: 1, createdAt: -1 });

export const SellerLedger: Model<ISellerLedger> =
  mongoose.models.SellerLedger || mongoose.model<ISellerLedger>('SellerLedger', sellerLedgerSchema);
