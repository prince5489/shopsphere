import mongoose, { Document, Schema, Model } from 'mongoose';

export interface IEmailJob extends Document {
  _id: mongoose.Types.ObjectId;
  dedupeKey?: string;
  to: string;
  subject: string;
  template: string;
  html: string;
  text?: string;
  status: 'pending' | 'sent' | 'failed';
  attempts: number;
  maxAttempts: number;
  lastError?: string;
  nextRetryAt?: Date;
  sentAt?: Date;
  createdAt: Date;
}

const emailJobSchema = new Schema<IEmailJob>(
  {
    dedupeKey: { type: String, sparse: true, unique: true },
    to: { type: String, required: true, lowercase: true },
    subject: { type: String, required: true },
    template: { type: String, required: true },
    html: { type: String, required: true },
    text: { type: String },
    status: {
      type: String,
      enum: ['pending', 'sent', 'failed'],
      default: 'pending',
      index: true,
    },
    attempts: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 3 },
    lastError: { type: String },
    nextRetryAt: { type: Date, index: true },
    sentAt: { type: Date },
  },
  { timestamps: true }
);

export const EmailJob: Model<IEmailJob> =
  mongoose.models.EmailJob || mongoose.model<IEmailJob>('EmailJob', emailJobSchema);
