import crypto from 'crypto';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import bcrypt from 'bcryptjs';
import { CouponType, ProductStatus, SellerStatus, UserRole, UserStatus } from '@shopsphere/shared';
import { createApp } from '../src/app';
import { connectDatabase, disconnectDatabase } from '../src/config/database';
import { Category, Coupon, Order, Product, Seller, User } from '../src/models';
import { env } from '../src/config/env';

let mongoServer: MongoMemoryServer;
let app: ReturnType<typeof createApp>;

function getCookie(res: request.Response, name: string): string {
  const raw = res.headers['set-cookie'];
  const cookies = Array.isArray(raw) ? raw : raw ? [raw] : [];
  for (const c of cookies) {
    if (c.startsWith(`${name}=`)) {
      return c.split(';')[0].split('=').slice(1).join('=');
    }
  }
  return '';
}

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await connectDatabase(mongoServer.getUri());
  app = createApp();
});

afterAll(async () => {
  await disconnectDatabase();
  if (mongoServer) await mongoServer.stop();
});

afterEach(async () => {
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
});

describe('ShopSphere Backend API Suite', () => {
  test('GET /api/v1/health reports healthy MongoDB connection', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.dependencies.mongodb).toBe('connected');
  });

  test('Auth flow: register, verify email OTP, login, refresh rotation & reuse detection', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'Test Buyer',
      email: 'buyer@test.com',
      phone: '9876543210',
      password: 'Password123',
    });

    expect(reg.status).toBe(201);
    expect(reg.body.data.user.role).toBe(UserRole.CUSTOMER);
    expect(reg.body.data.user.passwordHash).toBeUndefined();
    const otp = reg.body.data.devOtp;
    expect(otp).toMatch(/^\d{6}$/);

    // Email verification with OTP
    const verify = await request(app).post('/api/v1/auth/verify-email').send({
      email: 'buyer@test.com',
      otp,
    });
    expect(verify.status).toBe(200);
    expect(verify.body.data.user.isEmailVerified).toBe(true);

    // Login
    const login = await request(app).post('/api/v1/auth/login').send({
      email: 'buyer@test.com',
      password: 'Password123',
    });
    expect(login.status).toBe(200);
    const oldRefresh = getCookie(login, 'refreshToken');
    expect(oldRefresh).toBeTruthy();

    // Rotate refresh token
    const refresh1 = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [`refreshToken=${oldRefresh}`]);
    expect(refresh1.status).toBe(200);
    const newRefresh = getCookie(refresh1, 'refreshToken');
    expect(newRefresh).not.toBe(oldRefresh);

    // Reusing old refresh token triggers revocation
    const reuseAttempt = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [`refreshToken=${oldRefresh}`]);
    expect(reuseAttempt.status).toBe(401);
    expect(reuseAttempt.body.message).toMatch(/reuse/i);
  });

  test('Public registration can never create an admin user', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Sneaky User',
      email: 'sneaky@test.com',
      password: 'Password123',
      role: 'admin',
    });
    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe(UserRole.CUSTOMER);
  });

  test('RBAC: customer cannot access admin or seller endpoints', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'Regular Customer',
      email: 'cust@test.com',
      password: 'Password123',
    });
    const access = getCookie(reg, 'accessToken');

    const adminRes = await request(app)
      .get('/api/v1/admin/overview')
      .set('Cookie', [`accessToken=${access}`]);
    expect(adminRes.status).toBe(403);

    const sellerRes = await request(app)
      .get('/api/v1/sellers/dashboard')
      .set('Cookie', [`accessToken=${access}`]);
    expect(sellerRes.status).toBe(403);
  });

  test('CSRF protection rejects state-changing cookie requests without matching token', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'CSRF Tester',
      email: 'csrf@test.com',
      password: 'Password123',
    });
    const access = getCookie(reg, 'accessToken');
    const csrf = getCookie(reg, 'csrfToken');

    const blocked = await request(app)
      .post('/api/v1/addresses')
      .set('Cookie', [`accessToken=${access}`, `csrfToken=${csrf}`])
      .send({
        fullName: 'CSRF Tester',
        phone: '9876543210',
        addressLine1: '123 Main Street',
        city: 'Mumbai',
        state: 'Maharashtra',
        pinCode: '400001',
      });
    expect(blocked.status).toBe(403);

    const allowed = await request(app)
      .post('/api/v1/addresses')
      .set('Cookie', [`accessToken=${access}`, `csrfToken=${csrf}`])
      .set('x-csrf-token', csrf)
      .send({
        fullName: 'CSRF Tester',
        phone: '9876543210',
        addressLine1: '123 Main Street',
        city: 'Mumbai',
        state: 'Maharashtra',
        pinCode: '400001',
      });
    expect(allowed.status).toBe(201);
  });

  test('Seller data isolation: seller cannot modify another seller product', async () => {
    const hash = await bcrypt.hash('Password123', 4);
    const cat = await Category.create({ name: 'Tech', slug: 'tech', isActive: true });

    const s1User = await User.create({ name: 'S1', email: 's1@test.com', passwordHash: hash, role: UserRole.SELLER, status: UserStatus.ACTIVE, isEmailVerified: true });
    const s2User = await User.create({ name: 'S2', email: 's2@test.com', passwordHash: hash, role: UserRole.SELLER, status: UserStatus.ACTIVE, isEmailVerified: true });

    const s1 = await Seller.create({
      userId: s1User._id, storeName: 'Store One', storeSlug: 'store-one', businessEmail: 's1@test.com', businessPhone: '9876543210',
      businessAddress: { line1: 'Line 1', city: 'Pune', state: 'MH', pinCode: '411001', country: 'India' }, status: SellerStatus.APPROVED,
    });
    await Seller.create({
      userId: s2User._id, storeName: 'Store Two', storeSlug: 'store-two', businessEmail: 's2@test.com', businessPhone: '9876543211',
      businessAddress: { line1: 'Line 2', city: 'Pune', state: 'MH', pinCode: '411002', country: 'India' }, status: SellerStatus.APPROVED,
    });

    const prod = await Product.create({
      name: 'Seller One Exclusive Headphones',
      slug: 'seller-one-exclusive-headphones',
      sku: 'S1-001',
      sellerId: s1._id,
      categoryId: cat._id,
      brandName: 'AuraTech',
      shortDescription: 'Premium studio audio headphones',
      description: 'Detailed description for premium studio audio headphones.',
      originalPrice: 5000,
      sellingPrice: 4000,
      stock: 10,
      images: [{ url: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=600' }],
      status: ProductStatus.PUBLISHED,
    });

    const login2 = await request(app).post('/api/v1/auth/login').send({ email: 's2@test.com', password: 'Password123' });
    const a2 = getCookie(login2, 'accessToken');
    const c2 = getCookie(login2, 'csrfToken');

    const patchRes = await request(app)
      .patch(`/api/v1/products/${prod._id}`)
      .set('Cookie', [`accessToken=${a2}`, `csrfToken=${c2}`])
      .set('x-csrf-token', c2)
      .send({ sellingPrice: 1 });
    expect(patchRes.status).toBe(403);
  });

  test('Cart, server-side coupon calculation, COD order split & Razorpay webhook idempotency', async () => {
    const hash = await bcrypt.hash('Password123', 4);
    const admin = await User.create({ name: 'Adm', email: 'adm@test.com', passwordHash: hash, role: UserRole.ADMIN, status: UserStatus.ACTIVE, isEmailVerified: true });
    const sellerUser = await User.create({ name: 'Sel', email: 'sel@test.com', passwordHash: hash, role: UserRole.SELLER, status: UserStatus.ACTIVE, isEmailVerified: true });
    const seller = await Seller.create({
      userId: sellerUser._id, storeName: 'Test Store', storeSlug: 'test-store', businessEmail: 'sel@test.com', businessPhone: '9876543210',
      businessAddress: { line1: 'Line 1', city: 'Bengaluru', state: 'KA', pinCode: '560001', country: 'India' }, status: SellerStatus.APPROVED, commissionRate: 10,
    });
    const cat = await Category.create({ name: 'Gadgets', slug: 'gadgets', isActive: true });
    const prod = await Product.create({
      name: 'Wireless Precision Mouse',
      slug: 'wireless-precision-mouse',
      sku: 'WM-001',
      sellerId: seller._id,
      categoryId: cat._id,
      brandName: 'AuraTech',
      shortDescription: 'Ergonomic wireless mouse for creators',
      description: 'Ergonomic wireless mouse with ultra-low latency sensor.',
      originalPrice: 3000,
      sellingPrice: 2000,
      taxRate: 0.18,
      stock: 5,
      images: [{ url: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=600' }],
      status: ProductStatus.PUBLISHED,
    });

    await Coupon.create({
      code: 'TEST10',
      title: '10% Off Test',
      type: CouponType.PERCENTAGE,
      value: 10,
      minOrderValue: 500,
      expiresAt: new Date(Date.now() + 86400000),
      createdBy: admin._id,
      isActive: true,
    });

    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'Order Buyer',
      email: 'orderbuyer@test.com',
      password: 'Password123',
    });
    const access = getCookie(reg, 'accessToken');
    const csrf = getCookie(reg, 'csrfToken');

    const addr = await request(app)
      .post('/api/v1/addresses')
      .set('Cookie', [`accessToken=${access}`, `csrfToken=${csrf}`])
      .set('x-csrf-token', csrf)
      .send({
        fullName: 'Order Buyer',
        phone: '9876543210',
        addressLine1: '10 MG Road',
        city: 'Bengaluru',
        state: 'Karnataka',
        pinCode: '560001',
      });
    expect(addr.status).toBe(201);

    // Add 2 units to cart (attempting client-side fake price should be ignored by server)
    const addCart = await request(app)
      .post('/api/v1/cart/items')
      .set('Cookie', [`accessToken=${access}`, `csrfToken=${csrf}`])
      .set('x-csrf-token', csrf)
      .send({ productId: prod._id.toString(), quantity: 2, sellingPrice: 1 });
    expect(addCart.status).toBe(200);
    expect(addCart.body.data.pricing.subtotal).toBe(4000);

    // Place COD order with coupon
    const orderRes = await request(app)
      .post('/api/v1/checkout/orders')
      .set('Cookie', [`accessToken=${access}`, `csrfToken=${csrf}`])
      .set('x-csrf-token', csrf)
      .send({
        addressId: addr.body.data._id,
        deliveryOption: 'standard',
        paymentMethod: 'cod',
        couponCode: 'TEST10',
      });
    expect(orderRes.status).toBe(201);
    expect(orderRes.body.data.order.pricing.subtotal).toBe(4000);
    expect(orderRes.body.data.order.pricing.discount).toBe(400);
    expect(orderRes.body.data.order.pricing.taxAmount).toBe(720);
    expect(orderRes.body.data.order.pricing.totalAmount).toBe(4320);

    // Verify stock decremented atomically
    const updatedProd = await Product.findById(prod._id).lean();
    expect(updatedProd?.stock).toBe(3);

    // Verify invalid webhook signature is rejected
    env.RAZORPAY_WEBHOOK_SECRET = 'test_webhook_secret';
    const badWebhook = await request(app)
      .post('/api/v1/payments/webhook')
      .set('x-razorpay-signature', 'invalid_sig')
      .send({ event: 'payment.captured' });
    expect(badWebhook.status).toBe(400);

    // Valid webhook processed idempotently
    const pendingOrder = await Order.create({
      orderNumber: 'SS-WH-1',
      userId: reg.body.data.user._id,
      customerEmail: 'orderbuyer@test.com',
      customerName: 'Order Buyer',
      items: orderRes.body.data.order.items,
      shippingAddress: orderRes.body.data.order.shippingAddress,
      deliveryOption: 'standard',
      estimatedDeliveryDate: new Date(),
      paymentMethod: 'razorpay',
      paymentStatus: 'pending',
      orderStatus: 'pending_payment',
      pricing: orderRes.body.data.order.pricing,
      razorpayOrderId: 'order_rzp_test_1',
    });

    const payload = JSON.stringify({
      event: 'payment.captured',
      payload: { payment: { entity: { id: 'pay_rzp_test_1', order_id: 'order_rzp_test_1' } } },
    });
    const validSig = crypto.createHmac('sha256', 'test_webhook_secret').update(payload).digest('hex');

    const wh1 = await request(app)
      .post('/api/v1/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', validSig)
      .set('x-razorpay-event-id', 'evt_unique_1')
      .send(payload);
    expect(wh1.status).toBe(200);

    const wh2 = await request(app)
      .post('/api/v1/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', validSig)
      .set('x-razorpay-event-id', 'evt_unique_1')
      .send(payload);
    expect(wh2.status).toBe(200);
    expect(wh2.body.message).toMatch(/duplicate/i);

    const confirmedOrder = await Order.findById(pendingOrder._id).lean();
    expect(confirmedOrder?.paymentStatus).toBe('captured');
    expect(confirmedOrder?.orderStatus).toBe('confirmed');
  });
});
