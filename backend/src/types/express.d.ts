import { UserRole } from '@shopsphere/shared';
import mongoose from 'mongoose';

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        role: UserRole;
        sessionId: string;
        sellerId?: string;
      };
      rawBody?: Buffer;
    }
  }
}

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  sessionId: string;
  sellerId?: string;
  objectId: mongoose.Types.ObjectId;
}
