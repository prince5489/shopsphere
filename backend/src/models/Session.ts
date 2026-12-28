import mongoose, { Document, Schema, Model } from 'mongoose';

export interface ISession extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  refreshTokenHash: string;
  previousRefreshTokenHash?: string;
  tokenFamily: string;
  userAgent?: string;
  ipAddress?: string;
  rememberMe: boolean;
  isRevoked: boolean;
  revokedReason?: string;
  expiresAt: Date;
  lastUsedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const sessionSchema = new Schema<ISession>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    refreshTokenHash: { type: String, required: true, index: true },
    previousRefreshTokenHash: { type: String, index: true },
    tokenFamily: { type: String, required: true, index: true },
    userAgent: { type: String, maxlength: 500 },
    ipAddress: { type: String, maxlength: 64 },
    rememberMe: { type: Boolean, default: false },
    isRevoked: { type: Boolean, default: false, index: true },
    revokedReason: { type: String },
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
    lastUsedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

sessionSchema.index({ userId: 1, isRevoked: 1, expiresAt: 1 });

export const Session: Model<ISession> =
  mongoose.models.Session || mongoose.model<ISession>('Session', sessionSchema);
