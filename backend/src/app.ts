import express, { Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import mongoSanitize from 'express-mongo-sanitize';
import pinoHttp from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import mongoose from 'mongoose';
import { env } from './config/env';
import { logger } from './config/logger';
import { isRedisAvailable } from './config/redis';
import { swaggerSpec } from './config/swagger';
import { requestIdMiddleware } from './middleware/requestId';
import { globalRateLimiter } from './middleware/rateLimit';
import { csrfProtection } from './middleware/csrf';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';

import authRoutes from './routes/auth.routes';
import productRoutes from './routes/product.routes';
import { brandRouter, categoryRouter } from './routes/catalog.routes';
import uploadRoutes from './routes/upload.routes';
import { addressRouter, notificationRouter, userRouter } from './routes/user.routes';
import { cartRouter, wishlistRouter } from './routes/cart.routes';
import { checkoutRouter, orderRouter, paymentRouter } from './routes/order.routes';
import reviewRoutes from './routes/review.routes';
import { couponRouter } from './routes/coupon.routes';
import { refundRouter, returnRouter } from './routes/return.routes';
import sellerRoutes from './routes/seller.routes';
import adminRoutes from './routes/admin.routes';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(requestIdMiddleware);

  // Security headers
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: env.isProd ? undefined : false,
    })
  );

  // Strict CORS
  const allowedOrigins = new Set([
    env.FRONTEND_URL,
    'http://localhost:3000',
    'http://127.0.0.1:3000',
  ]);
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.has(origin)) {
          return callback(null, true);
        }
        return callback(new Error(`Origin ${origin} not allowed by CORS policy`));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'x-csrf-token', 'x-request-id'],
    })
  );

  app.use(compression());
  app.use(cookieParser());

  // Preserve raw request body for Razorpay webhook HMAC verification
  app.use(
    express.json({
      limit: '2mb',
      verify: (req: Request, _res: Response, buf: Buffer) => {
        if (req.originalUrl.startsWith('/api/v1/payments/webhook')) {
          req.rawBody = Buffer.from(buf);
        }
      },
    })
  );
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));
  app.use(mongoSanitize());

  if (!env.isTest) {
    app.use(
      pinoHttp({
        logger,
        genReqId: (_req, res) => String(res.locals.requestId || ''),
        autoLogging: {
          ignore: (req) => req.url === '/api/v1/health',
        },
      })
    );
  }

  app.use('/api/v1', globalRateLimiter);
  app.use('/api/v1', csrfProtection);

  // Health & readiness endpoint
  app.get('/api/v1/health', (_req: Request, res: Response) => {
    const dbReady = mongoose.connection.readyState === 1;
    res.status(dbReady ? 200 : 503).json({
      success: dbReady,
      service: 'shopsphere-api',
      status: dbReady ? 'healthy' : 'degraded',
      timestamp: new Date().toISOString(),
      dependencies: {
        mongodb: dbReady ? 'connected' : 'disconnected',
        redis: isRedisAvailable() ? 'connected' : 'unavailable (graceful fallback)',
        razorpay: env.hasRazorpay ? 'configured' : 'not_configured',
        awsS3: env.hasS3 ? 'configured' : 'not_configured',
        smtp: env.hasSmtp ? 'configured' : 'not_configured',
      },
    });
  });

  // Swagger / OpenAPI docs
  app.get('/api/v1/docs.json', (_req: Request, res: Response) => res.json(swaggerSpec));
  app.use('/api/v1/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, { customSiteTitle: 'ShopSphere API Docs' }));

  // Versioned API routes
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/users', userRouter);
  app.use('/api/v1/addresses', addressRouter);
  app.use('/api/v1/notifications', notificationRouter);
  app.use('/api/v1/products', productRoutes);
  app.use('/api/v1/categories', categoryRouter);
  app.use('/api/v1/brands', brandRouter);
  app.use('/api/v1/cart', cartRouter);
  app.use('/api/v1/wishlist', wishlistRouter);
  app.use('/api/v1/checkout', checkoutRouter);
  app.use('/api/v1/orders', orderRouter);
  app.use('/api/v1/payments', paymentRouter);
  app.use('/api/v1/reviews', reviewRoutes);
  app.use('/api/v1/coupons', couponRouter);
  app.use('/api/v1/returns', returnRouter);
  app.use('/api/v1/refunds', refundRouter);
  app.use('/api/v1/uploads', uploadRoutes);
  app.use('/api/v1/sellers', sellerRoutes);
  app.use('/api/v1/admin', adminRoutes);
  app.use('/api/v1/analytics', adminRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
