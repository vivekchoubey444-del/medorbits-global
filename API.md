# MedOrbits API Documentation

## Base URL
`https://api.medorbits.com/v1` (Production)
`http://localhost:3000/api` (Development)

## Authentication

All authenticated endpoints require a Bearer token in the Authorization header:
```
Authorization: Bearer {accessToken}
```

## Response Format

### Success Response
```json
{
  "success": true,
  "data": { ... },
  "timestamp": "2024-01-15T10:30:00Z"
}
```

### Error Response
```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Error description",
    "timestamp": "2024-01-15T10:30:00Z",
    "field": "fieldName" (optional)
  }
}
```

## Endpoints

### Authentication

#### Register
```
POST /auth/register
Content-Type: application/json

Request:
{
  "email": "user@example.com",
  "password": "SecurePassword123!",
  "firstName": "John",
  "lastName": "Doe",
  "phone": "9876543210"
}

Response: 201
{
  "success": true,
  "data": {
    "user": { ... },
    "accessToken": "jwt_token",
    "refreshToken": "refresh_token"
  }
}
```

#### Login
```
POST /auth/login
Content-Type: application/json

Request:
{
  "email": "user@example.com",
  "password": "SecurePassword123!"
}

Response: 200
{
  "success": true,
  "data": {
    "user": { ... },
    "accessToken": "jwt_token",
    "refreshToken": "refresh_token"
  }
}
```

#### Logout
```
POST /auth/logout
Authorization: Bearer {accessToken}

Response: 200
{
  "success": true,
  "data": { "message": "Logged out successfully" }
}
```

#### Get Profile
```
GET /auth/me
Authorization: Bearer {accessToken}

Response: 200
{
  "success": true,
  "data": {
    "id": "user_id",
    "email": "user@example.com",
    "firstName": "John",
    "lastName": "Doe",
    "phone": "9876543210",
    "role": "user",
    "status": "active",
    "createdAt": "2024-01-15T10:00:00Z"
  }
}
```

#### Refresh Token
```
POST /auth/refresh
Content-Type: application/json

Request:
{
  "refreshToken": "refresh_token"
}

Response: 200
{
  "success": true,
  "data": {
    "accessToken": "new_jwt_token",
    "refreshToken": "new_refresh_token"
  }
}
```

#### Forgot Password
```
POST /auth/forgot-password
Content-Type: application/json

Request:
{
  "email": "user@example.com"
}

Response: 200
{
  "success": true,
  "data": { "message": "Password reset link sent to email" }
}
```

#### Reset Password
```
POST /auth/reset-password
Content-Type: application/json

Request:
{
  "token": "reset_token",
  "newPassword": "NewSecurePassword123!"
}

Response: 200
{
  "success": true,
  "data": { "message": "Password reset successfully" }
}
```

### Payments

#### Create Order
```
POST /payments/create-order
Authorization: Bearer {accessToken}
Content-Type: application/json

Request:
{
  "amount": 99900,
  "currency": "INR",
  "description": "Premium Subscription",
  "notes": { "orderId": "ORDER-123" }
}

Response: 201
{
  "success": true,
  "data": {
    "id": "order_id",
    "orderId": "razorpay_order_id",
    "amount": 99900,
    "currency": "INR",
    "status": "created",
    "createdAt": "2024-01-15T10:00:00Z"
  }
}
```

#### Verify Payment
```
POST /payments/verify
Authorization: Bearer {accessToken}
Content-Type: application/json

Request:
{
  "paymentId": "razorpay_payment_id",
  "orderId": "razorpay_order_id",
  "signature": "razorpay_signature"
}

Response: 200
{
  "success": true,
  "data": {
    "id": "payment_id",
    "status": "completed",
    "amount": 99900,
    "transactionId": "razorpay_payment_id",
    "verifiedAt": "2024-01-15T10:00:00Z"
  }
}
```

#### Get Payment History
```
GET /payments/history?page=1&limit=10
Authorization: Bearer {accessToken}

Response: 200
{
  "success": true,
  "data": {
    "payments": [ ... ],
    "pagination": {
      "total": 50,
      "page": 1,
      "limit": 10,
      "pages": 5
    }
  }
}
```

### Subscriptions

#### Get Available Plans
```
GET /subscriptions/plans

Response: 200
{
  "success": true,
  "data": [
    {
      "id": "basic_monthly",
      "name": "Basic",
      "price": 29900,
      "currency": "INR",
      "billingCycle": "monthly",
      "features": [ ... ]
    },
    ...
  ]
}
```

#### Get My Subscription
```
GET /subscriptions/my-subscription
Authorization: Bearer {accessToken}

Response: 200
{
  "success": true,
  "data": {
    "id": "subscription_id",
    "userId": "user_id",
    "planId": "basic_monthly",
    "status": "active",
    "startDate": "2024-01-15T00:00:00Z",
    "endDate": "2024-02-15T00:00:00Z",
    "autoRenew": true
  }
}
```

#### Create Subscription
```
POST /subscriptions/create
Authorization: Bearer {accessToken}
Content-Type: application/json

Request:
{
  "planId": "premium_annual",
  "paymentMethodId": "pm_123"
}

Response: 201
{
  "success": true,
  "data": {
    "id": "subscription_id",
    "status": "active",
    "startDate": "2024-01-15T00:00:00Z",
    "endDate": "2025-01-15T00:00:00Z"
  }
}
```

#### Cancel Subscription
```
PUT /subscriptions/{id}/cancel
Authorization: Bearer {accessToken}

Response: 200
{
  "success": true,
  "data": {
    "id": "subscription_id",
    "status": "cancelled",
    "cancelledAt": "2024-01-15T10:00:00Z"
  }
}
```

### Cart

#### Add to Cart
```
POST /cart/add
Authorization: Bearer {accessToken}
Content-Type: application/json

Request:
{
  "itemId": "course_123",
  "quantity": 1,
  "type": "course"
}

Response: 201
{
  "success": true,
  "data": {
    "cartId": "cart_id",
    "items": [ ... ],
    "total": 29900
  }
}
```

#### Get Cart
```
GET /cart
Authorization: Bearer {accessToken}

Response: 200
{
  "success": true,
  "data": {
    "items": [ ... ],
    "subtotal": 29900,
    "tax": 5382,
    "total": 35282
  }
}
```

#### Remove from Cart
```
DELETE /cart/{itemId}
Authorization: Bearer {accessToken}

Response: 200
{
  "success": true,
  "data": { "message": "Item removed from cart" }
}
```

## Error Codes

| Code | Status | Description |
|------|--------|-------------|
| VALIDATION_ERROR | 400 | Input validation failed |
| UNAUTHORIZED | 401 | Authentication required |
| FORBIDDEN | 403 | Insufficient permissions |
| NOT_FOUND | 404 | Resource not found |
| CONFLICT | 409 | Resource already exists |
| RATE_LIMIT_EXCEEDED | 429 | Too many requests |
| PAYMENT_FAILED | 402 | Payment processing error |
| INTERNAL_ERROR | 500 | Server error |

## Rate Limiting

- Unauthenticated: 100 requests per 15 minutes per IP
- Authenticated: 1000 requests per 15 minutes per user

Headers returned:
```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 95
X-RateLimit-Reset: 1234567890
```

## Pagination

Supported parameters:
- `page` (default: 1) - Page number
- `limit` (default: 10, max: 100) - Items per page

Response includes:
```json
{
  "data": [ ... ],
  "pagination": {
    "total": 250,
    "page": 1,
    "limit": 10,
    "pages": 25
  }
}
```

## Filtering & Sorting

**Filtering:**
```
GET /payments/history?status=completed&month=2024-01
```

**Sorting:**
```
GET /payments/history?sortBy=createdAt&sortOrder=desc
```

## Webhooks

### Payment Webhook
```
POST /webhooks/payment
Content-Type: application/json

{
  "event": "payment.authorized",
  "payload": {
    "id": "payment_id",
    "status": "authorized",
    "amount": 99900
  }
}
```

### Subscription Webhook
```
POST /webhooks/subscription
Content-Type: application/json

{
  "event": "subscription.expired",
  "payload": {
    "id": "subscription_id",
    "userId": "user_id",
    "expiredAt": "2024-01-15T00:00:00Z"
  }
}
```

## Versioning

API version is specified in the URL: `/v1/`

Future versions: `/v2/`, `/v3/`, etc.

## Support

For API support and issues:
- Email: api-support@medorbits.com
- Status Page: https://status.medorbits.com
- Documentation: https://docs.medorbits.com
