# MedOrbits — Subscription Management and Billing Policy

**File:** `docs/SUSCRIPTION.md`  
**Project:** MedOrbits Global  
**Category:** Business Operations / SaaS / Billing  
**Document Version:** 1.0.0  
**Status:** Product and Engineering Specification

—

## 1. Purpose

This document defines the subscription management framework for MedOrbits.

The subscription system provides controlled access to premium platform features, educational services, admission assistance, career support and institutional solutions.

It establishes standards for:

- Subscription plans.
- Pricing configuration.
- Billing cycles.
- Subscription activation.
- Renewals and cancellations.
- Payment processing.
- Trial periods.
- Refund handling.
- Feature entitlements.
- Subscription administration.
- Billing security and audit records.

Actual prices, taxes, billing intervals and commercial terms must be approved before publication.

## 2. Subscription Architecture

The subscription system should support multiple customer categories.

| Customer category | Subscription purpose |
|—|—|
| Students | Admission and educational assistance |
| Applicants | Application guidance and support |
| Professionals | Career and recruitment services |
| Institutions | Institutional platform services |
| Recruiters | Recruitment and talent services |
| Organizations | Business and enterprise solutions |

The platform should support both free and paid access.

## 3. Subscription Plan Categories

### 3.1 Free Plan

Designed for users who need basic platform access.

Potential features:

- User registration.
- Basic student profile.
- Public course catalogue.
- Public college and university directory.
- General educational information.
- Limited dashboard access.
- Public admission updates.
- Basic support resources.

### 3.2 Student Plans

Designed for students seeking structured academic and admission assistance.

Potential features:

- Personalized admission guidance.
- Application tracking.
- Counselling assistance.
- Document checklist.
- Admission notifications.
- Dedicated support.
- Educational resource access.

### 3.3 Career Plans

Designed for students and professionals seeking career development.

Potential features:

- Career guidance.
- Resume assistance.
- Job discovery.
- Internship discovery.
- Recruitment support.
- Interview preparation.
- Application tracking.

### 3.4 Institutional Plans

Designed for educational institutions and authorized partners.

Potential features:

- Institutional profile management.
- Course catalogue management.
- Admission enquiry management.
- Lead management.
- Analytics dashboard.
- Authorized staff accounts.
- Institutional reporting.

### 3.5 Enterprise Plans

Designed for organizations requiring advanced platform services.

Potential features:

- Organization-level administration.
- Multiple staff accounts.
- Advanced analytics.
- Custom workflows.
- Integration capabilities.
- Priority support.
- Configurable access permissions.

All listed features are proposed entitlements, not promises of currently available services.

## 4. Plan Configuration

Subscription plans must be configurable rather than hardcoded.

Recommended plan structure:

```json
{
  “plan_id”: “student-premium”,
  “name”: “Student Premium”,
  “category”: “student”,
  “description”: “Enhanced educational and admission support.”,
  “billing”: {
    “interval”: “monthly”,
    “interval_count”: 1,
    “currency”: “INR”,
    “amount”: null
  },
  “trial”: {
    “enabled”: false,
    “duration_days”: 0
  },
  “features”: [
    “application_tracking”,
    “admission_guidance”,
    “document_checklist”,
    “priority_support”
  ],
  “limits”: {
    “applications”: 10,
    “document_storage_mb”: 500
  },
  “is_active”: false
}
```

Pricing and feature limits must be configured through approved business settings.

## 5. Billing Cycles

The platform may support:

| Billing cycle | Description |
|—|—|
| Monthly | Recurring monthly billing |
| Quarterly | Recurring three-month billing |
| Half-yearly | Recurring six-month billing |
| Annually | Recurring annual billing |
| One-time | Single payment without recurring renewal |
| Custom | Contract-defined billing interval |

Requirements:

- Display the billing interval clearly.
- Display the total payable amount before checkout.
- Identify recurring payments explicitly.
- Show applicable taxes and fees.
- Provide renewal information before payment.
- Maintain billing history.
- Prevent duplicate payment processing.

## 6. Subscription Lifecycle

Subscriptions should follow a controlled lifecycle.

```text
PLAN SELECTION
      |
      v
CHECKOUT INITIATED
      |
      v
PAYMENT PROCESSING
      |
      +———————+
      |                    |
      v                    v
PAYMENT SUCCESS        PAYMENT FAILED
      |                    |
      v                    v
SUBSCRIPTION ACTIVE    PAYMENT RETRY
      |
      v
RENEWAL / CANCELLATION
      |
      v
EXPIRATION
```

Recommended subscription statuses:

| Status | Meaning |
|—|—|
| `pending` | Subscription awaiting payment or confirmation |
| `trialing` | Subscription is in an active trial |
| `active` | Subscription is active |
| `past_due` | Payment is overdue |
| `paused` | Subscription is temporarily paused |
| `cancelled` | Subscription has been cancelled |
| `expired` | Subscription period has ended |
| `suspended` | Access has been suspended |
| `incomplete` | Checkout or activation is incomplete |

Status transitions must be validated by backend business logic.

## 7. Payment Processing

All paid subscriptions must use an approved payment gateway.

Requirements:

- Use HTTPS.
- Never store card security codes.
- Do not store raw payment credentials.
- Verify payment gateway signatures.
- Validate payment amount and currency.
- Use idempotency keys for payment operations.
- Handle duplicate webhook deliveries safely.
- Record gateway transaction references.
- Reconcile payment status with the gateway.
- Keep payment and subscription records consistent.

Payment confirmation must be performed server-side.

A frontend success redirect alone must never activate a subscription.

## 8. Renewal Management

For recurring subscriptions:

- Notify users before renewal.
- Display the renewal date.
- Display the renewal amount.
- Respect applicable recurring-payment authorization requirements.
- Handle failed renewal attempts.
- Provide a clear cancellation mechanism.
- Record each renewal transaction.
- Prevent duplicate renewals.

The system must not silently enroll users into recurring billing.

## 9. Cancellation Policy

Users should be able to request cancellation through their account.

Cancellation behavior must be clearly disclosed before confirmation.

Possible cancellation modes:

- Immediate cancellation.
- Cancellation at the end of the current billing period.
- Cancellation of future automatic renewal.

The selected behavior must follow the published plan terms and applicable law.

After cancellation:

- Record the cancellation request.
- Record the effective cancellation date.
- Stop future renewals as applicable.
- Update subscription entitlements.
- Send confirmation to the user.
- Preserve required billing and audit records.

## 10. Refund Policy

Refund eligibility must be governed by published terms, applicable law and the specific service agreement.

The refund workflow should support:

1. Refund request submission.
2. Request validation.
3. Eligibility review.
4. Approval or rejection.
5. Payment gateway refund initiation.
6. Refund status tracking.
7. User notification.
8. Audit logging.

Possible refund statuses:

- `requested`
- `under_review`
- `approved`
- `rejected`
- `processing`
- `completed`
- `failed`

Do not promise automatic refunds unless the actual payment and refund workflow supports them.

## 11. Trial Management

If free trials are introduced:

- Clearly display trial duration.
- Explain which features are included.
- Explain what happens when the trial ends.
- Obtain required consent before recurring charges.
- Notify users before trial expiration.
- Prevent unauthorized repeated trial abuse.
- Provide cancellation before conversion to a paid plan.

Trial availability must be configurable per plan.

## 12. Feature Entitlements

Subscription access must be controlled through backend entitlements.

Example:

```json
{
  “subscription_id”: “SUB-000001”,
  “user_id”: “USER-000001”,
  “plan_id”: “student-premium”,
  “status”: “active”,
  “entitlements”: {
    “application_tracking”: true,
    “admission_guidance”: true,
    “document_checklist”: true,
    “priority_support”: true
  }
}
```

Important rules:

- Frontend visibility is not authorization.
- Every protected feature must be checked server-side.
- Expired subscriptions must not retain paid entitlements.
- Administrative overrides must be audited.
- Entitlements should be centrally managed.

## 13. Subscription API Requirements

Suggested endpoint groups:

| Method | Endpoint | Purpose |
|—|—|—|
| `GET` | `/api/v1/subscription-plans` | List available plans |
| `GET` | `/api/v1/subscriptions/me` | Get current subscription |
| `POST` | `/api/v1/subscriptions` | Create subscription checkout |
| `GET` | `/api/v1/subscriptions/:id` | Retrieve subscription |
| `POST` | `/api/v1/subscriptions/:id/cancel` | Request cancellation |
| `POST` | `/api/v1/subscriptions/:id/pause` | Request pause |
| `GET` | `/api/v1/billing/history` | Retrieve billing history |
| `GET` | `/api/v1/payments/:id` | Retrieve payment status |
| `POST` | `/api/v1/payments/webhook` | Process gateway webhook |
| `POST` | `/api/v1/refunds` | Submit refund request |

These are proposed endpoint contracts. Implement only after the corresponding routes, controllers and services exist.

## 14. Recommended Database Entities

The subscription system may require the following entities:

| Table | Responsibility |
|—|—|
| `subscription_plans` | Available plans and pricing |
| `subscriptions` | User subscription records |
| `subscription_items` | Plan components, where applicable |
| `subscription_entitlements` | Feature access permissions |
| `subscription_history` | Subscription status history |
| `payments` | Payment transactions |
| `payment_webhooks` | Gateway webhook processing records |
| `invoices` | Billing documents |
| `refunds` | Refund requests and processing |
| `billing_customers` | Payment provider customer references |

Use the existing database conventions and migration system before adding these tables. Do not assume these tables already exist.

## 15. Security and Compliance

- Enforce authenticated access to subscription records.
- Verify subscription ownership.
- Restrict administrative billing operations.
- Validate gateway webhook signatures.
- Protect payment references and personal information.
- Apply idempotency to payment and renewal operations.
- Maintain immutable financial audit events.
- Avoid storing prohibited payment-card data.
- Encrypt sensitive information where appropriate.
- Restrict access to invoices and billing records.
- Follow applicable Indian payment, consumer-protection, privacy and tax requirements.

Payment gateway integration and recurring mandates must comply with applicable RBI requirements and provider rules.

## 16. Notifications

Send appropriate notifications for:

- Subscription activation.
- Payment success.
- Payment failure.
- Upcoming renewal.
- Renewal completion.
- Trial expiration.
- Cancellation confirmation.
- Subscription expiration.
- Refund status changes.
- Billing-related account restrictions.

Notifications should avoid exposing sensitive payment information.

## 17. Administrative Controls

Authorized administrators may need to:

- Create and update subscription plans.
- Enable or disable plans.
- Review subscription records.
- Review payment transactions.
- Process eligible refund requests.
- Manage promotional access.
- Review failed renewals.
- Audit subscription changes.
- Generate billing reports.

Administrative actions must enforce role permissions and generate audit records.

## 18. Analytics and Reporting

Recommended metrics:

- Total active subscriptions.
- New subscriptions.
- Cancelled subscriptions.
- Renewal success rate.
- Payment failure rate.
- Monthly recurring revenue (MRR).
- Annual recurring revenue (ARR).
- Average revenue per subscriber.
- Trial-to-paid conversion rate.
- Refund rate.
- Subscription churn rate.

Financial reporting must use reconciled payment data and clearly defined accounting periods.

## 19. Error Handling

Subscription operations should use centralized API error codes.

Suggested codes:

| Error code | HTTP |
|—|—:|
| `SUBSCRIPTION_NOT_FOUND` | 404 |
| `SUBSCRIPTION_ALREADY_ACTIVE` | 409 |
| `SUBSCRIPTION_EXPIRED` | 409 |
| `SUBSCRIPTION_CANCELLED` | 409 |
| `SUBSCRIPTION_PLAN_UNAVAILABLE` | 409 |
| `SUBSCRIPTION_PAYMENT_REQUIRED` | 402 |
| `SUBSCRIPTION_ACCESS_DENIED` | 403 |
| `SUBSCRIPTION_RENEWAL_FAILED` | 500 |
| `SUBSCRIPTION_CANCELLATION_FAILED` | 500 |
| `BILLING_CUSTOMER_NOT_FOUND` | 404 |
| `PAYMENT_VERIFICATION_FAILED` | 422 |
| `PAYMENT_GATEWAY_UNAVAILABLE` | 503 |
| `REFUND_NOT_ELIGIBLE` | 409 |

Register these codes in the centralized error registry before using them in production.

## 20. Testing Requirements

- [ ] Plan creation and configuration.
- [ ] Plan activation and deactivation.
- [ ] Checkout initialization.
- [ ] Successful payment verification.
- [ ] Failed payment handling.
- [ ] Duplicate webhook handling.
- [ ] Subscription activation.
- [ ] Renewal processing.
- [ ] Cancellation processing.
- [ ] Refund workflows.
- [ ] Trial expiration.
- [ ] Entitlement enforcement.
- [ ] Unauthorized access prevention.
- [ ] Billing history accuracy.
- [ ] Payment reconciliation.
- [ ] Audit log integrity.

## 21. Deployment Requirements

Before production release:

- Configure payment gateway credentials through secure environment variables.
- Configure webhook endpoints.
- Verify HTTPS.
- Apply database migrations.
- Configure billing notifications.
- Verify payment reconciliation.
- Test cancellation and refund workflows.
- Enable billing audit logs.
- Configure monitoring and alerts.
- Review legal terms and pricing disclosures.

Never commit gateway credentials or production payment secrets to source control.

—

## 22. Governance

| Responsibility | Owner |
|—|—|
| Subscription architecture | Backend Engineering |
| Pricing and commercial terms | Business Operations |
| Payment integration | Backend Engineering |
| Billing security | Security Engineering |
| Refund approval | Authorized Operations |
| Subscription UI | Frontend Engineering |
| Financial reconciliation | Finance |
| Compliance review | Legal and Compliance |
| Monitoring | DevOps |

**Project:** MedOrbits Global  
**Document:** Subscription Management and Billing Policy  
**File:** `docs/SUSCRIPTION.md`  
**Version:** 1.0.0  
**Review:** Before launch and whenever subscription, payment or billing policies change.
