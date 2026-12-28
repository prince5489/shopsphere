import mongoose, { Document, Schema, Model } from 'mongoose';
import { UserRole, UserStatus } from '@shopsphere/shared';

export interface IUser extends Document {
  _id: mongoose.Types.ObjectId;
  name: string;
  email: string;
  phone?: string;
  passwordHash: string;
  role: UserRole;
  status: UserStatus;
  avatarUrl?: string;
  isEmailVerified: boolean;
  emailVerifyOtpHash?: string;
  emailVerifyOtpExpiresAt?: Date;
  emailVerifyTokenHash?: string;
  emailVerifyTokenExpiresAt?: Date;
  passwordResetTokenHash?: string;
  passwordResetExpiresAt?: Date;
  failedLoginAttempts: number;
  lockUntil?: Date;
  lastLoginAt?: Date;
  recentlyViewedProductIds: mongoose.Types.ObjectId[];
  recentSearches: string[];
  googleId?: string;
  suspensionReason?: string;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    phone: { type: String, trim: true, sparse: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: Object.values(UserRole), default: UserRole.CUSTOMER, index: true },
    status: {
      type: String,
      enum: Object.values(UserStatus),
      default: UserStatus.PENDING_VERIFICATION,
      index: true,
    },
    avatarUrl: { type: String, default: '' },
    isEmailVerified: { type: Boolean, default: false },
    emailVerifyOtpHash: { type: String, select: false },
    emailVerifyOtpExpiresAt: { type: Date, select: false },
    emailVerifyTokenHash: { type: String, select: false },
    emailVerifyTokenExpiresAt: { type: Date, select: false },
    passwordResetTokenHash: { type: String, select: false },
    passwordResetExpiresAt: { type: Date, select: false },
    failedLoginAttempts: { type: Number, default: 0, select: false },
    lockUntil: { type: Date, select: false },
    lastLoginAt: { type: Date },
    recentlyViewedProductIds: [{ type: Schema.Types.ObjectId, ref: 'Product' }],
    recentSearches: [{ type: String, trim: true, maxlength: 80 }],
    googleId: { type: String, sparse: true, unique: true },
    suspensionReason: { type: String },
    deletedAt: { type: Date, index: true },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.passwordHash;
        delete ret.emailVerifyOtpHash;
        delete ret.emailVerifyOtpExpiresAt;
        delete ret.emailVerifyTokenHash;
        delete ret.emailVerifyTokenExpiresAt;
        delete ret.passwordResetTokenHash;
        delete ret.passwordResetExpiresAt;
        delete ret.failedLoginAttempts;
        delete ret.lockUntil;
        delete ret.__v;
        return ret;
      },
    },
  }
);

userSchema.index({ role: 1, status: 1, createdAt: -1 });

export const User: Model<IUser> = mongoose.models.User || mongoose.model<IUser>('User', userSchema);
