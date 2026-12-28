# ShopSphere Architecture Diagrams

## 1. Core Database Architecture (ER Diagram)

```mermaid
erDiagram
  USER ||--o{ SESSION : has
  USER ||--o| SELLER : owns
  USER ||--o{ ADDRESS : saves
  USER ||--|| CART : owns
  USER ||--|| WISHLIST : owns
  USER ||--o{ ORDER : places
  USER ||--o{ REVIEW : writes
  SELLER ||--o{ PRODUCT : lists
  SELLER ||--o{ SELLER_ORDER : fulfills
  SELLER ||--o{ SELLER_LEDGER : tracks
  CATEGORY ||--o{ PRODUCT : classifies
  BRAND ||--o{ PRODUCT : brands
  PRODUCT ||--o{ PRODUCT_VARIANT : has
  PRODUCT ||--o{ REVIEW : receives
  ORDER ||--o{ SELLER_ORDER : splits_into
  ORDER ||--|| PAYMENT : paid_by
  ORDER ||--o{ REFUND : may_have
  ORDER ||--|| INVENTORY_RESERVATION : locks
  SELLER_ORDER ||--o{ RETURN_REQUEST : may_have
  COUPON ||--o{ COUPON_REDEMPTION : tracks
```

## 2. Authentication & Rotating Refresh Token Flow

```mermaid
sequenceDiagram
  participant C as Client (Next.js)
  participant A as Express API
  participant DB as MongoDB

  C->>A: POST /api/v1/auth/login
  A->>DB: Verify bcrypt hash & lockout state
  A->>DB: Create Session (hashed refresh token + familyId)
  A-->>C: Set HttpOnly Cookies (accessToken, refreshToken) + csrfToken cookie

  C->>A: POST /api/v1/orders (Cookie + x-csrf-token header)
  A->>A: Verify CSRF double-submit + JWT + active Session
  A-->>C: 201 Order Created

  Note over C,A: Access token expires after 15m
  C->>A: POST /api/v1/auth/refresh (refreshToken cookie)
  A->>DB: Match hashed token; detect reuse!
  alt Token matches previousRefreshTokenHash
    A->>DB: Revoke entire tokenFamily
    A-->>C: 401 Security Alert
  else Valid rotation
    A->>DB: Rotate hash & save previous hash
    A-->>C: Issue fresh accessToken + refreshToken cookies
  end
```

## 3. Razorpay Payment, Inventory Reservation & Webhook Flow

```mermaid
sequenceDiagram
  participant C as Customer UI
  participant A as ShopSphere API
  participant DB as MongoDB
  participant R as Razorpay

  C->>A: POST /api/v1/checkout/orders
  A->>DB: Recalculate prices, tax, shipping & coupon server-side
  A->>DB: Atomic stock reservation (TTL 15 min)
  A->>DB: Create pending Order + SellerOrder sub-orders
  A->>R: Create Razorpay Order (paise)
  A-->>C: Return order + razorpayOrderId

  C->>R: Open Razorpay Checkout (UPI / Card / NetBanking)
  R-->>C: payment_id + signature
  C->>A: POST /api/v1/payments/verify
  A->>A: Verify HMAC-SHA256 signature
  A->>DB: Confirm Order, commit inventory, clear cart, write SellerLedger

  R->>A: POST /api/v1/payments/webhook (raw body + x-razorpay-signature)
  A->>A: Verify webhook HMAC + deduplicate WebhookEvent
  A->>DB: Idempotently mark Payment captured & Order confirmed
```
