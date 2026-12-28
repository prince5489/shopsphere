# ShopSphere — Multi-Vendor E-Commerce Platform

ShopSphere is a full-stack, multi-vendor e-commerce platform built with Next.js, TypeScript, Express.js, MongoDB, and Redis. It features secure authentication, product search and filtering, shopping carts, wishlists, Razorpay payment integration, order tracking, and dedicated customer, seller, and admin dashboards.

---

## Key Features

- **Three Strict Roles (RBAC):** Customer, Seller, and Admin — enforced on the backend. Public registration never permits creating admin accounts.
- **Secure Authentication:** bcrypt password hashing, short-lived JWT access tokens + rotating refresh tokens stored as SHA-256 hashes in MongoDB, refresh token reuse detection, HttpOnly cookies, double-submit CSRF protection, temporary account lockout, email verification OTP/link, forgot/reset password, and active session management.
- **Catalog & Search:** 8 categories, 50 seeded products, server-side pagination, keyword search with live debounced autocomplete, category/brand/price/rating/stock filters, grid & list views, SEO metadata, `sitemap.xml`, and `robots.txt`.
- **Cart, Wishlist & Coupons:** Guest cart seamlessly merged after login, persistent server cart, save for later, move to wishlist, and server-side coupon validation (`WELCOME10`, `SAVE500`, `FREESHIP`).
- **Checkout & Razorpay Payments:** Multi-step checkout with Indian PIN code validation, atomic inventory reservation with 15-minute TTL, multi-seller parent `Order` + `SellerOrder` sub-order split, Razorpay order creation & HMAC-SHA256 verification, idempotent raw-body webhook handler, Cash on Delivery support, and downloadable PDF invoices.
- **Dashboards:**
  - **Customer (`/dashboard`):** Orders, tracking timeline, PDF invoice download, addresses, notifications, password change, active sessions.
  - **Seller (`/seller`):** Recharts revenue & earnings analytics, product creation/archiving, sub-order status transitions with validated state machine, commission & settlement ledger.
  - **Admin (`/admin`):** Platform revenue charts, seller approval/suspension, product moderation, order monitoring, audit logs, platform settings, and CSV exports.
- **Redis Caching & Graceful Degradation:** Cache-aside caching for homepage, categories, brands, product listings, and search suggestions with automatic invalidation — degrades gracefully when Redis is offline.
- **AWS S3 Presigned Uploads & Nodemailer:** Private-bucket presigned upload URLs, HTML email templates, retry queue, and deduplication.

---

## Monorepo Structure

```
shopsphere/
├── packages/shared/       # Shared enums, constants, and API types
├── backend/               # Express + TypeScript REST API (/api/v1) + OpenAPI docs
├── frontend/              # Next.js 15 App Router + Tailwind CSS v4 + Zustand + TanStack Query
├── docs/                  # Mermaid architecture, auth & payment flow diagrams
├── docker-compose.yml     # MongoDB replica set, Redis, API, and Web containers
└── .github/workflows/     # GitHub Actions CI pipeline
```

---

## Quick Start (Local Development)

### 1. Install Dependencies
```bash
npm install
npm run build:shared
```

### 2. Configure Environment Files
```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

### 3. Start MongoDB & Redis (Recommended via Docker)
```bash
docker compose up -d mongodb redis
```

### 4. Seed Demo Data (Development Only)
```bash
npm run seed
```

### 5. Run Backend & Frontend
```bash
npm run dev:backend   # http://localhost:5000 (Swagger docs: /api/v1/docs)
npm run dev:frontend  # http://localhost:3000
```

### Demo Credentials (Dev Only — Disabled in Production)
| Role | Email | Password |
|------|-------|----------|
| Customer | `customer@shopsphere.local` | `ShopSphere@2026` |
| Seller | `seller@shopsphere.local` | `ShopSphere@2026` |
| Admin | `admin@shopsphere.local` | `ChangeMe@Admin2026!` (from `ADMIN_SEED_PASSWORD`) |

---

## Testing & Verification

```bash
npm run typecheck
npm run test --workspace=backend   # Jest + Supertest + mongodb-memory-server
npm run build
```

---

## External Service Setup Notes

- **Razorpay (test mode):** Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` in `backend/.env` and `NEXT_PUBLIC_RAZORPAY_KEY_ID` in `frontend/.env.local`. Configure webhook URL `/api/v1/payments/webhook` for `payment.captured` and `payment.failed`. When unconfigured, orders remain safely in `pending_payment` and are never simulated as paid.
- **AWS S3:** Set `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`, and `AWS_S3_BUCKET`. Keep the bucket private; uploads use presigned PUT URLs.
- **SMTP (Nodemailer):** Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM`. When unconfigured, emails are safely logged and queued without blocking API responses or payments.
- **Seller Payouts:** Seller earnings and platform commissions are tracked in `SellerLedger`. Automated bank transfers are intentionally not claimed as active without Razorpay Route / Payouts credentials.

See [docs/architecture.md](docs/architecture.md) for Database ER, Authentication, and Payment sequence diagrams.
