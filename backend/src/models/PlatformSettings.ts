import mongoose, { Document, Schema, Model } from 'mongoose';

export interface IPlatformSettings extends Document {
  _id: mongoose.Types.ObjectId;
  key: string;
  platformName: string;
  defaultCommissionRate: number;
  standardShippingCost: number;
  expressShippingCost: number;
  freeShippingThreshold: number;
  defaultTaxRate: number;
  codEnabled: boolean;
  codMaxOrderAmount: number;
  requireProductApproval: boolean;
  announcementText: string;
  announcementActive: boolean;
  supportEmail: string;
  supportPhone: string;
  updatedBy?: mongoose.Types.ObjectId;
  updatedAt: Date;
}

const platformSettingsSchema = new Schema<IPlatformSettings>(
  {
    key: { type: String, default: 'global', unique: true },
    platformName: { type: String, default: 'ShopSphere' },
    defaultCommissionRate: { type: Number, default: 10, min: 0, max: 50 },
    standardShippingCost: { type: Number, default: 49, min: 0 },
    expressShippingCost: { type: Number, default: 129, min: 0 },
    freeShippingThreshold: { type: Number, default: 999, min: 0 },
    defaultTaxRate: { type: Number, default: 0.18, min: 0, max: 0.5 },
    codEnabled: { type: Boolean, default: true },
    codMaxOrderAmount: { type: Number, default: 25000, min: 0 },
    requireProductApproval: { type: Boolean, default: true },
    announcementText: {
      type: String,
      default: 'Free shipping on orders over ₹999 • Use code WELCOME10 for 10% off your first order!',
    },
    announcementActive: { type: Boolean, default: true },
    supportEmail: { type: String, default: 'support@shopsphere.example' },
    supportPhone: { type: String, default: '+91 1800-123-4567' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export const PlatformSettings: Model<IPlatformSettings> =
  mongoose.models.PlatformSettings ||
  mongoose.model<IPlatformSettings>('PlatformSettings', platformSettingsSchema);
