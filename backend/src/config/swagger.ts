import swaggerJsdoc from 'swagger-jsdoc';
import { env } from './env';

const options: swaggerJsdoc.Options = {
  definition: {
    openapi: '3.0.3',
    info: {
      title: 'ShopSphere Multi-Vendor E-Commerce API',
      version: '1.0.0',
      description:
        'Production-oriented RESTful API for ShopSphere supporting Customers, Sellers, and Admins with JWT HttpOnly cookie auth, rotating refresh tokens, CSRF protection, Razorpay payments, AWS S3 presigned uploads, and Redis caching.',
      contact: { name: 'ShopSphere Engineering', email: 'engineering@shopsphere.example' },
    },
    servers: [
      {
        url: `${env.BACKEND_URL}/api/v1`,
        description: `${env.NODE_ENV} API Server`,
      },
    ],
    components: {
      securitySchemes: {
        cookieAuth: {
          type: 'apiKey',
          in: 'cookie',
          name: 'accessToken',
          description: 'HttpOnly JWT access token cookie',
        },
        csrfToken: {
          type: 'apiKey',
          in: 'header',
          name: 'x-csrf-token',
          description: 'Double-submit CSRF token matching the csrfToken cookie',
        },
      },
    },
    tags: [
      { name: 'Health', description: 'Health and readiness checks' },
      { name: 'Auth', description: 'Authentication, OTP verification, password reset & sessions' },
      { name: 'Users', description: 'Customer profile and notifications' },
      { name: 'Sellers', description: 'Seller onboarding, dashboard, earnings & orders' },
      { name: 'Products', description: 'Product catalog, search, autocomplete & CRUD' },
      { name: 'Categories', description: 'Category management' },
      { name: 'Brands', description: 'Brand management' },
      { name: 'Cart', description: 'Persistent cart and guest merge' },
      { name: 'Wishlist', description: 'Customer wishlist' },
      { name: 'Addresses', description: 'Saved Indian delivery addresses' },
      { name: 'Checkout', description: 'Order calculation & inventory reservation' },
      { name: 'Orders', description: 'Multi-seller parent orders & sub-orders' },
      { name: 'Payments', description: 'Razorpay order creation, verification & webhooks' },
      { name: 'Reviews', description: 'Verified purchase reviews & seller responses' },
      { name: 'Coupons', description: 'Coupon management and validation' },
      { name: 'Returns', description: 'Return and refund workflows' },
      { name: 'Uploads', description: 'AWS S3 presigned upload URLs' },
      { name: 'Admin', description: 'Admin governance, commissions, banners, audit logs & reports' },
      { name: 'Analytics', description: 'Platform and seller analytics' },
    ],
  },
  apis: ['./src/routes/*.ts', './src/routes/docs.ts'],
};

export const swaggerSpec = swaggerJsdoc(options);
