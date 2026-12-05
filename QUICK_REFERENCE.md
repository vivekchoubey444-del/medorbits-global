# MedOrbits Quick Reference Guide

## 🎯 Project Overview
MedOrbits is a comprehensive medical education platform connecting students with colleges, managing applications, and providing career guidance with integrated payment and subscription systems.

## 📂 KEY DIRECTORIES

### `/assets` - Frontend Resources
- **css/** - Styling framework (main.css + page-specific styles)
- **js/** - JavaScript modules (app logic, page handlers)
- **images/** - Images and media (placeholder available)

### `/modules` - Backend Features
- **payment/** - Razorpay payment integration
- **subscription/** - Subscription plan management
- **cart/** - Shopping cart functionality
- **wishlist/** - Saved colleges
- **referral/** - Referral program
- **notifications/** - Notification system

### `/pages` - User Interface Pages
- Authentication: login.html, register.html, forgot-password.html, reset-password.html
- Core: dashboard.html, colleges.html, applications.html
- Features: payment.html, career.html, profile.html, settings.html
- Supporting: admission-guide.html, documents.html, notifications.html

### `/api` - API Backend
- Express.js server
- Middleware and utilities
- Error handling

## 🔐 AUTHENTICATION FLOW

```
1. User visits /pages/login.html
2. Submits credentials via loginForm
3. POST /api/auth/login
4. Server validates and returns JWT token
5. Token stored in localStorage
6. Redirect to dashboard.html
```

## 💳 PAYMENT FLOW

```
1. User selects subscription plan on payment.html
2. Click "Subscribe" button
3. Frontend initiates payment.js:initiatePayment()
4. POST /api/payments/initiate
5. Backend returns Razorpay order details
6. Razorpay checkout modal opens
7. User completes payment
8. POST /api/payments/verify with signature
9. Backend verifies and updates payment status
10. User subscription activated
```

## 🛒 CART OPERATIONS

```
API Endpoints:
GET  /api/cart              - Get cart contents
POST /api/cart/add          - Add item to cart
POST /api/cart/remove/:id   - Remove item
POST /api/cart/checkout     - Create order
```

## 📋 COLLEGES MANAGEMENT

```
Filtering Available:
- Search by name: document.getElementById('searchInput')
- Filter by state: document.getElementById('stateFilter')
- Filter by type: document.getElementById('typeFilter')

Data Loaded From:
GET /api/colleges - Returns array of college objects
```

## 🔔 NOTIFICATIONS SYSTEM

```
Show Notification:
showNotification(title, message, type)
// Types: 'info', 'success', 'warning', 'error'

Send Notification:
POST /api/notifications
// Parameters: title, message, type, userId
```

## 💾 LOCAL STORAGE

```javascript
// Storage helper functions in main.js
storage.set(key, value)      // Save data
storage.get(key)             // Retrieve data
storage.remove(key)          // Delete data
storage.clear()              // Clear all data

// Examples
storage.set('user_id', '123')
storage.set('preferences', {theme: 'dark'})
```

## 🎨 CSS CLASS NAMING

```
Grid Systems:
- .grid-2  : 2-column responsive grid
- .grid-3  : 3-column responsive grid
- .grid-4  : 4-column responsive grid

Cards:
- .card    : White card with shadow
- .btn     : Primary button
- .btn-secondary : Secondary button
- .btn-danger    : Danger button

Status Badges:
- .app-status.draft     : Draft application
- .app-status.submitted : Submitted application
- .app-status.accepted  : Accepted
- .app-status.rejected  : Rejected

Transactions:
- .transaction.pending  : Pending payment
- .transaction.failed   : Failed payment
```

## 🔗 API STRUCTURE

### Authentication
```
POST   /api/auth/login          - Login user
POST   /api/auth/register       - Register user
POST   /api/auth/logout         - Logout
POST   /api/auth/refresh        - Refresh token
POST   /api/auth/forgot-password - Request password reset
```

### Payments
```
GET    /api/payments/history    - Transaction history
POST   /api/payments/initiate   - Start payment
POST   /api/payments/verify     - Verify payment signature
GET    /api/payments/invoice/:id - Get invoice
POST   /api/payments/refund     - Request refund
```

### Subscriptions
```
GET    /api/subscriptions/plans    - Available plans
GET    /api/subscriptions          - User subscription
POST   /api/subscriptions/subscribe - Subscribe to plan
POST   /api/subscriptions/cancel    - Cancel subscription
POST   /api/subscriptions/upgrade   - Upgrade plan
GET    /api/subscriptions/history   - Subscription history
```

### Features
```
GET    /api/wishlist            - User wishlist
POST   /api/wishlist/add        - Add to wishlist
POST   /api/wishlist/remove/:id - Remove from wishlist

GET    /api/cart                - Shopping cart
POST   /api/cart/add            - Add to cart
POST   /api/cart/remove/:id     - Remove from cart
POST   /api/cart/checkout       - Checkout

GET    /api/referral/info       - Referral information
POST   /api/referral/generate   - Generate code
POST   /api/referral/apply      - Apply referral

GET    /api/notifications       - User notifications
POST   /api/notifications/mark-read/:id - Mark as read
```

## 🛠️ UTILITY FUNCTIONS

```javascript
// API calls
await apiCall('/endpoint', 'GET')
await apiCall('/endpoint', 'POST', {data})

// Formatting
formatCurrency(amount)   // Returns ₹1,000.00
formatDate(date)         // Returns DD/MM/YYYY

// Notifications
showNotification(title, msg, type)
```

## 🗄️ DATABASE SCHEMAS

### Payment
- userId, orderId, paymentId
- amount, currency, description
- status (pending/completed/failed/refunded)
- Razorpay signature and metadata

### Subscription
- userId, planId
- status (active/cancelled/expired)
- startDate, renewalDate, cancelledAt

### Cart
- userId, items array
- Each item: collegeId, quantity

### Wishlist
- userId, colleges array

### Referral
- userId, code (unique)
- referrals array with timestamps

### Notification
- userId, title, message
- type (info/success/warning/error)
- read status

## 📱 RESPONSIVE BREAKPOINTS

```css
Mobile: < 768px
Tablet: 768px - 1024px
Desktop: > 1024px

The grid system automatically adjusts:
.grid-2 → 1 column on mobile, 2 on desktop
.grid-3 → 1 column on mobile, 3 on desktop
.grid-4 → 1 column on mobile, 4 on desktop
```

## 🚀 QUICK START

1. Install dependencies:
   ```bash
   npm install
   ```

2. Set environment variables:
   ```bash
   RAZORPAY_KEY_ID=your_key
   RAZORPAY_KEY_SECRET=your_secret
   MONGODB_URI=your_db_uri
   JWT_SECRET=your_secret
   ```

3. Start server:
   ```bash
   npm start
   ```

4. Access at:
   - Frontend: http://localhost:3000
   - API: http://localhost:3000/api

## 🐛 DEBUGGING TIPS

1. Check browser console for API errors
2. Use `console.log()` in main.js for debugging
3. Network tab shows all API calls
4. Local storage can be inspected in DevTools
5. Backend errors logged in server console

## 📚 FILE ORGANIZATION BEST PRACTICES

- Keep CSS modular (page-specific files)
- Use service layer for business logic
- Middleware for cross-cutting concerns
- Models for database schemas
- Routes for API endpoints

---
**Version**: 3.0.1
**Last Updated**: 2026-12-05
**Repository**: vivekchoubey444-del/medorbits-global
