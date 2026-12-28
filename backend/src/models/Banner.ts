import mongoose, { Document, Schema, Model } from 'mongoose';

export interface IBanner extends Document {
  _id: mongoose.Types.ObjectId;
  title: string;
  subtitle?: string;
  ctaLabel?: string;
  ctaLink?: string;
  imageUrl: string;
  mobileImageUrl?: string;
  badgeText?: string;
  placement: 'hero' | 'announcement' | 'promo';
  displayOrder: number;
  isActive: boolean;
  startsAt?: Date;
  endsAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const bannerSchema = new Schema<IBanner>(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    subtitle: { type: String, maxlength: 300 },
    ctaLabel: { type: String, maxlength: 50 },
    ctaLink: { type: String, maxlength: 300 },
    imageUrl: { type: String, required: true },
    mobileImageUrl: { type: String },
    badgeText: { type: String, maxlength: 50 },
    placement: {
      type: String,
      enum: ['hero', 'announcement', 'promo'],
      default: 'hero',
      index: true,
    },
    displayOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true, index: true },
    startsAt: { type: Date },
    endsAt: { type: Date },
  },
  { timestamps: true }
);

bannerSchema.index({ placement: 1, isActive: 1, displayOrder: 1 });

export const Banner: Model<IBanner> =
  mongoose.models.Banner || mongoose.model<IBanner>('Banner', bannerSchema);
