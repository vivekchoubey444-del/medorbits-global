Payment API

The MedOrbits Payment API manages online payment processing, provider verification, and payment status updates through Razorpay and Stripe.

Features

* Razorpay and Stripe integration.
* Payment order and intent creation.
* Provider signature verification.
* Payment status tracking.
* Webhook event handling.
* Duplicate event protection.
* PostgreSQL payment record management.

Components

File	Purpose
route.js	Payment endpoints and provider integration
index.js	Payment service and database operations
route.test.js	Payment route tests

Configuration

Required environment variables:

RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=
STRIPE_SECRET_KEY=
STRIPE_PUBLISHABLE_KEY=
STRIPE_WEBHOOK_SECRET=

Never commit payment credentials or webhook secrets to version control.

Database

Uses the PostgreSQL payments table for transaction records. Webhook event deduplication requires the webhook_events table described in the webhook implementation.

Testing

Run:

node —test app/api/payment/route.test.js

Security

* Verify provider signatures before processing webhooks.
* Calculate payment amounts on the server.
* Validate payment references, amounts, and currencies.
* Use HTTPS for production payment endpoints.
* Restrict payment statistics and administrative operations to authorized users.
* Never store card numbers, CVV, or sensitive payment credentials.

Note: Configure provider webhook URLs and verify endpoint paths against the deployed router before enabling live payments.