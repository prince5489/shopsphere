import { env } from '../config/env';
import { getMailTransporter } from '../config/mailer';
import { logger } from '../config/logger';
import { EmailJob } from '../models';

function wrapEmailLayout(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
</head>
<body style="margin:0;padding:0;background:#f4f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111827;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f5f7;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb;">
          <tr>
            <td style="background:#3730a3;padding:24px 32px;color:#ffffff;">
              <h1 style="margin:0;font-size:22px;font-weight:700;letter-spacing:-0.02em;">ShopSphere</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <h2 style="margin:0 0 16px;font-size:20px;color:#111827;">${title}</h2>
              ${bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="background:#f9fafb;padding:20px 32px;border-top:1px solid #e5e7eb;font-size:12px;color:#6b7280;">
              <p style="margin:0;">© ${new Date().getFullYear()} ShopSphere Marketplace. All rights reserved.</p>
              <p style="margin:4px 0 0;">If you did not request this email, please ignore it or contact support.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function queueEmail(params: {
  to: string;
  subject: string;
  template: string;
  bodyHtml: string;
  text?: string;
  dedupeKey?: string;
}): Promise<void> {
  try {
    const html = wrapEmailLayout(params.subject, params.bodyHtml);
    if (params.dedupeKey) {
      const existing = await EmailJob.findOne({ dedupeKey: params.dedupeKey }).lean();
      if (existing) return; // Prevent duplicate transactional emails
    }

    const job = await EmailJob.create({
      to: params.to,
      subject: params.subject,
      template: params.template,
      html,
      text: params.text,
      dedupeKey: params.dedupeKey,
      status: 'pending',
      nextRetryAt: new Date(),
    });

    // Attempt immediate delivery asynchronously; failures remain queued for retry
    void deliverEmailJob(job._id.toString());
  } catch (err) {
    logger.warn({ err, to: params.to, template: params.template }, 'Failed to queue email');
  }
}

export async function deliverEmailJob(jobId: string): Promise<boolean> {
  const job = await EmailJob.findById(jobId);
  if (!job || job.status === 'sent') return true;

  const transporter = getMailTransporter();
  if (!transporter) {
    if (!env.isTest) {
      logger.info(
        { to: job.to, subject: job.subject, template: job.template },
        'SMTP not configured — email logged and kept queued'
      );
    }
    job.attempts += 1;
    job.lastError = 'SMTP credentials not configured';
    job.status = 'failed';
    await job.save();
    return false;
  }

  try {
    job.attempts += 1;
    await transporter.sendMail({
      from: env.SMTP_FROM,
      to: job.to,
      subject: job.subject,
      html: job.html,
      text: job.text,
    });
    job.status = 'sent';
    job.sentAt = new Date();
    job.lastError = undefined;
    await job.save();
    return true;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown SMTP error';
    job.lastError = message;
    if (job.attempts >= job.maxAttempts) {
      job.status = 'failed';
    } else {
      job.nextRetryAt = new Date(Date.now() + job.attempts * 5 * 60 * 1000);
    }
    await job.save();
    logger.warn({ err: message, jobId }, 'Email delivery failed');
    return false;
  }
}

export async function processPendingEmails(limit = 20): Promise<number> {
  const jobs = await EmailJob.find({
    status: 'pending',
    attempts: { $lt: 3 },
    nextRetryAt: { $lte: new Date() },
  })
    .sort({ nextRetryAt: 1 })
    .limit(limit)
    .select('_id')
    .lean();

  let sentCount = 0;
  for (const job of jobs) {
    const ok = await deliverEmailJob(job._id.toString());
    if (ok) sentCount += 1;
  }
  return sentCount;
}

export const emailTemplates = {
  verifyEmail: (name: string, otp: string, verifyUrl: string) => ({
    subject: 'Verify your ShopSphere email address',
    template: 'verify-email',
    bodyHtml: `
      <p style="font-size:15px;line-height:1.6;">Hi ${name},</p>
      <p style="font-size:15px;line-height:1.6;">Welcome to ShopSphere! Use the verification code below to confirm your email address (valid for 15 minutes):</p>
      <div style="margin:24px 0;padding:16px;background:#eef2ff;border-radius:8px;text-align:center;font-size:28px;font-weight:700;letter-spacing:8px;color:#3730a3;">${otp}</div>
      <p style="font-size:14px;color:#4b5563;">Or click the button below:</p>
      <p style="margin:20px 0;"><a href="${verifyUrl}" style="display:inline-block;padding:12px 24px;background:#4338ca;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;">Verify Email</a></p>
    `,
    text: `Hi ${name}, your ShopSphere verification code is ${otp}. Or visit: ${verifyUrl}`,
  }),

  resetPassword: (name: string, resetUrl: string) => ({
    subject: 'Reset your ShopSphere password',
    template: 'reset-password',
    bodyHtml: `
      <p style="font-size:15px;line-height:1.6;">Hi ${name},</p>
      <p style="font-size:15px;line-height:1.6;">We received a request to reset your password. Click below within 30 minutes to choose a new password:</p>
      <p style="margin:24px 0;"><a href="${resetUrl}" style="display:inline-block;padding:12px 24px;background:#4338ca;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;">Reset Password</a></p>
      <p style="font-size:13px;color:#6b7280;">If you didn't request this, you can safely ignore this email.</p>
    `,
    text: `Hi ${name}, reset your password here: ${resetUrl}`,
  }),

  orderConfirmed: (name: string, orderNumber: string, totalAmount: number) => ({
    subject: `Order Confirmed – ${orderNumber}`,
    template: 'order-confirmed',
    bodyHtml: `
      <p style="font-size:15px;line-height:1.6;">Hi ${name},</p>
      <p style="font-size:15px;line-height:1.6;">Thank you for shopping with ShopSphere! Your order <strong>${orderNumber}</strong> totaling <strong>₹${totalAmount.toLocaleString('en-IN')}</strong> has been confirmed.</p>
      <p style="margin:24px 0;"><a href="${env.FRONTEND_URL}/dashboard/orders" style="display:inline-block;padding:12px 24px;background:#4338ca;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;">Track Order</a></p>
    `,
    text: `Hi ${name}, your order ${orderNumber} for Rs.${totalAmount} is confirmed.`,
  }),

  sellerStatus: (storeName: string, status: string, reason?: string) => ({
    subject: `Seller Application ${status.charAt(0).toUpperCase() + status.slice(1)} – ${storeName}`,
    template: 'seller-status',
    bodyHtml: `
      <p style="font-size:15px;line-height:1.6;">Hello,</p>
      <p style="font-size:15px;line-height:1.6;">Your seller store <strong>${storeName}</strong> status has been updated to <strong>${status.toUpperCase()}</strong>.</p>
      ${reason ? `<p style="font-size:14px;color:#4b5563;">Note: ${reason}</p>` : ''}
      <p style="margin:24px 0;"><a href="${env.FRONTEND_URL}/seller" style="display:inline-block;padding:12px 24px;background:#4338ca;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;">Go to Seller Dashboard</a></p>
    `,
    text: `Your seller store ${storeName} status is now ${status}. ${reason ?? ''}`,
  }),

  orderShipped: (name: string, orderNumber: string, trackingNumber?: string, courier?: string) => ({
    subject: `Your Order ${orderNumber} Has Shipped!`,
    template: 'order-shipped',
    bodyHtml: `
      <p style="font-size:15px;line-height:1.6;">Hi ${name},</p>
      <p style="font-size:15px;line-height:1.6;">Great news! Your order <strong>${orderNumber}</strong> is on its way.</p>
      ${courier ? `<p style="font-size:14px;">Courier: <strong>${courier}</strong></p>` : ''}
      ${trackingNumber ? `<p style="font-size:14px;">Tracking #: <strong>${trackingNumber}</strong></p>` : ''}
    `,
    text: `Your order ${orderNumber} has shipped. Courier: ${courier ?? 'N/A'}, Tracking: ${trackingNumber ?? 'N/A'}`,
  }),

  refundConfirmed: (name: string, orderNumber: string, amount: number) => ({
    subject: `Refund Processed – ${orderNumber}`,
    template: 'refund-confirmed',
    bodyHtml: `
      <p style="font-size:15px;line-height:1.6;">Hi ${name},</p>
      <p style="font-size:15px;line-height:1.6;">A refund of <strong>₹${amount.toLocaleString('en-IN')}</strong> for order <strong>${orderNumber}</strong> has been initiated to your original payment method.</p>
    `,
    text: `Refund of Rs.${amount} for order ${orderNumber} has been initiated.`,
  }),
};
