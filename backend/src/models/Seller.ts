import mongoose, { Document, Schema, Model } from 'mongoose';
import { SellerStatus } from '@shopsphere/shared';

export interface ISeller extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  storeName: string;
  storeSlug: string;
  description: string;
  logoUrl?: string;
  bannerUrl?: string;
  businessEmail: string;
  businessPhone: string;
  gstNumber?: string;
  panNumber?: string;
  businessAddress: {
    line1: string;
    line2?: string;
    city: string;
    state: string;
    pinCode: string;
    country: string;
  };
  bankDetails?: {
    accountHolderName: string;
    accountNumberLast4: string;
    ifscCode: string;
    bankName: string;
  };
  status: SellerStatus;
  commissionRate: number;
  rejectionReason?: string;
  suspensionReason?: string;
  approvedAt?: Date;
  approvedBy?: mongoose.Types.ObjectId;
  ratingAverage: number;
  ratingCount: number;
  totalSalesCount: number;
  totalRevenue: number;
  createdAt: Date;
  updatedAt: Date;
}

const sellerSchema = new Schema<ISeller>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    storeName: { type: String, required: true, trim: true, maxlength: 120 },
    storeSlug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    description: { type: String, default: '', maxlength: 2000 },
    logoUrl: { type: String, default: '' },
    bannerUrl: { type: String, default: '' },
    businessEmail: { type: String, required: true, lowercase: true, trim: true },
    businessPhone: { type: String, required: true, trim: true },
    gstNumber: { type: String, trim: true, uppercase: true },
    panNumber: { type: String, trim: true, uppercase: true },
    businessAddress: {
      line1: { type: String, required: true, trim: true },
      line2: { type: String, trim: true },
      city: { type: String, required: true, trim: true },
      state: { type: String, required: true, trim: true },
      pinCode: { type: String, required: true, trim: true },
      country: { type: String, default: 'India' },
    },
    bankDetails: {
      accountHolderName: { type: String, trim: true },
      accountNumberLast4: { type: String, trim: true, maxlength: 4 },
      ifscCode: { type: String, trim: true, uppercase: true },
      bankName: { type: String, trim: true },
    },
    status: { type: String, enum: Object.values(SellerStatus), default: SellerStatus.PENDING, index: true },
    commissionRate: { type: Number, default: 10, min: 0, max: 50 },
    rejectionReason: { type: String },
    suspensionReason: { type: String },
    approvedAt: { type: Date },
    approvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    ratingAverage: { type: Number, default: 0, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0, min: 0 },
    totalSalesCount: { type: Number, default: 0, min: 0 },
    totalRevenue: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

sellerSchema.index({ status: 1, createdAt: -1 });

export const Seller: Model<ISeller> =
  mongoose.models.Seller || mongoose.model<ISeller>('Seller', sellerSchema);
