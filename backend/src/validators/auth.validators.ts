import { z } from 'zod';
import { GST_REGEX, INDIAN_PIN_REGEX, PHONE_REGEX } from '@shopsphere/shared';

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128)
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number');

export const registerSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().email().toLowerCase(),
    phone: z.string().trim().regex(PHONE_REGEX, 'Enter a valid 10-digit Indian mobile number').optional().or(z.literal('')),
    password: passwordSchema,
  }),
});

export const sellerRegisterSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().email().toLowerCase(),
    phone: z.string().trim().regex(PHONE_REGEX, 'Enter a valid 10-digit Indian mobile number'),
    password: passwordSchema,
    storeName: z.string().trim().min(3).max(120),
    description: z.string().trim().max(2000).optional().default(''),
    businessEmail: z.string().trim().email().toLowerCase(),
    businessPhone: z.string().trim().regex(PHONE_REGEX, 'Enter a valid 10-digit phone number'),
    gstNumber: z.string().trim().toUpperCase().regex(GST_REGEX, 'Invalid GST number format').optional().or(z.literal('')),
    panNumber: z.string().trim().toUpperCase().min(10).max(10).optional().or(z.literal('')),
    businessAddress: z.object({
      line1: z.string().trim().min(5).max(200),
      line2: z.string().trim().max(200).optional().default(''),
      city: z.string().trim().min(2).max(80),
      state: z.string().trim().min(2).max(80),
      pinCode: z.string().trim().regex(INDIAN_PIN_REGEX, 'Enter a valid 6-digit Indian PIN code'),
      country: z.string().optional().default('India'),
    }),
  }),
});

export const loginSchema = z.object({
  body: z.object({
    email: z.string().trim().email().toLowerCase(),
    password: z.string().min(1, 'Password is required'),
    rememberMe: z.boolean().optional().default(false),
    portal: z.enum(['customer', 'seller', 'admin']).optional(),
  }),
});

export const verifyEmailSchema = z.object({
  body: z.object({
    email: z.string().trim().email().toLowerCase().optional(),
    otp: z.string().trim().length(6).optional(),
    token: z.string().trim().min(20).optional(),
  }).refine((d) => Boolean((d.email && d.otp) || d.token), {
    message: 'Provide either email + 6-digit OTP or verification token',
  }),
});

export const resendVerificationSchema = z.object({
  body: z.object({
    email: z.string().trim().email().toLowerCase(),
  }),
});

export const forgotPasswordSchema = z.object({
  body: z.object({
    email: z.string().trim().email().toLowerCase(),
  }),
});

export const resetPasswordSchema = z.object({
  body: z.object({
    token: z.string().trim().min(20),
    password: passwordSchema,
  }),
});

export const changePasswordSchema = z.object({
  body: z.object({
    currentPassword: z.string().min(1),
    newPassword: passwordSchema,
  }),
});
