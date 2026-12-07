
/**
 * MedOrbits -- Payment Webhook Routes
 * File: /app/api/webhook/route.js
 *
 * Purpose:
 *   Receive and verify payment-provider webhook events.
 *
 * Providers:
 *   - Razorpay
 *   - Stripe
 *
 * Requirements:
 *   npm install express razorpay stripe
 *
 * Environment:
 *   RAZORPAY_KEY_SECRET
 *   RAZORPAY_WEBHOOK_SECRET
 *   STRIPE_SECRET_KEY
 *   STRIPE_WEBHOOK_SECRET
 *
 * IMPORTANT:
 *   Mount this router BEFORE express.json().
 *   Stripe requires the original raw request body for signature
 *   verification. Do not parse or modify it before verification.
 */

import express from "express";
import crypto from "node:crypto";
import Stripe from "stripe";
import { query, transaction } from "../__lib/db.js";

const router = express.Router();

const MAX_WEBHOOK_BODY_BYTES = 1024 * 1024;
const TIMESTAMP_TOLERANCE_SECONDS = 300;

const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
const stripeWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
const razorpayWebhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

const stripe = stripeSecretKey
  ? new Stripe(stripeSecretKey)
  : null;

class WebhookError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = "WebhookError";
    this.statusCode = statusCode;
  }
}

function safeEqualHex(actual, expected) {
  if (
    typeof actual !== "string" ||
    typeof expected !== "string" ||
    !/^[a-f0-9]+$/i.test(actual) ||
    !/^[a-f0-9]+$/i.test(expected) ||
    actual.length !== expected.length ||
    actual.length % 2 !== 0
  ) {
    return false;
  }

  return crypto.timingSafeEqual(
    Buffer.from(actual, "hex"),
    Buffer.from(expected, "hex")
  );
}

function verifyRazorpaySignature(rawBody, signature) {
  if (!razorpayWebhookSecret) {
    throw new WebhookError(
      "Razorpay webhook is not configured",
      503
    );
  }

  if (
    typeof signature !== "string" ||
    !/^[a-f0-9]{64}$/i.test(signature)
  ) {
    throw new WebhookError("Invalid Razorpay signature");
  }

  const expected = crypto
    .createHmac("sha256", razorpayWebhookSecret)
    .update(rawBody)
    .digest("hex");

  if (!safeEqualHex(signature, expected)) {
    throw new WebhookError("Razorpay signature verification failed", 401);
  }
}

function verifyStripeSignature(rawBody, signature) {
  if (!stripe || !stripeWebhookSecret) {
    throw new WebhookError(
      "Stripe webhook is not configured",
      503
    );
  }

  if (!signature) {
    throw new WebhookError("Missing Stripe signature");
  }

  try {
    return stripe.webhooks.constructEvent(
      rawBody,
      signature,
      stripeWebhookSecret,
      TIMESTAMP_TOLERANCE_SECONDS
    );
  } catch {
    throw new WebhookError(
      "Stripe signature verification failed",
      401
    );
  }
}

function parseRazorpayEvent(rawBody) {
  try {
    return JSON.parse(rawBody.toString("utf8"));
  } catch {
    throw new WebhookError("Invalid Razorpay JSON payload");
  }
}

function getRazorpayPayment(payload) {
  return payload?.payload?.payment?.entity ?? null;
}

function getRazorpayOrderId(payload) {
  return (
    payload?.payload?.order?.entity?.id ??
    getRazorpayPayment(payload)?.order_id ??
    null
  );
}

function getStripePaymentIntent(event) {
  const object = event?.data?.object;

  if (!object || typeof object !== "object") {
    throw new WebhookError("Invalid Stripe event payload");
  }

  if (object.object === "payment_intent") {
    return object;
  }

  if (typeof object.payment_intent === "string") {
    return {
      id: object.payment_intent,
      amount: object.amount,
      currency: object.currency,
      status: object.status
    };
  }

  return null;
}

function toMajorUnits(amountMinor, currency) {
  if (
    !Number.isSafeInteger(amountMinor) ||
    amountMinor < 0
  ) {
    throw new WebhookError("Invalid payment amount");
  }

  const zeroDecimalCurrencies = new Set([
    "bif", "clp", "djf", "gnf", "jpy", "kmf",
    "krw", "mga", "pyg", "rwf", "ugx", "vnd",
    "vuv", "xaf", "xof", "xpf"
  ]);

  const threeDecimalCurrencies = new Set([
    "bhd", "jod", "kwd", "omr", "tnd"
  ]);

  const code = String(currency || "").toLowerCase();

  const exponent = zeroDecimalCurrencies.has(code)
    ? 0
    : threeDecimalCurrencies.has(code)
      ? 3
      : 2;

  return amountMinor / (10 ** exponent);
}

function normalizeCurrency(currency) {
  if (
    typeof currency !== "string" ||
    !/^[A-Za-z]{3}$/.test(currency)
  ) {
    throw new WebhookError("Invalid payment currency");
  }

  return currency.toUpperCase();
}

/**
 * Records a provider event once.
 *
 * This function requires a webhook_events table with a unique
 * constraint on (provider, event_id).
 *
 * The event insertion and payment update are performed in one
 * database transaction.
 */
async function processProviderEvent({
  provider,
  eventId,
  eventType,
  paymentReference,
  providerPaymentId,
  providerOrderId,
  amount,
  currency,
  status,
  providerPayload
}) {
  if (
    !provider ||
    !eventId ||
    !paymentReference ||
    !providerPaymentId
  ) {
    throw new WebhookError("Incomplete payment event");
  }

  const allowedStatuses = new Set([
    "captured",
    "failed",
    "authorized",
    "refunded",
    "cancelled"
  ]);

  if (!allowedStatuses.has(status)) {
    return { ignored: true };
  }

  return transaction(async (client) => {
    const eventResult = await client.query(
      `INSERT INTO webhook_events (
         provider,
         event_id,
         event_type,
         processing_status,
         received_at
       )
       VALUES ($1, $2, $3, 'processing', NOW())
       ON CONFLICT (provider, event_id) DO NOTHING
       RETURNING id`,
      [provider, eventId, eventType]
    );

    if (eventResult.rowCount === 0) {
      return { duplicate: true };
    }

    const paymentResult = await client.query(
      `SELECT
         id,
         payment_reference,
         provider,
         provider_order_id,
         provider_payment_id,
         amount,
         currency,
         payment_status
       FROM payments
       WHERE payment_reference = $1
       FOR UPDATE`,
      [paymentReference]
    );

    if (paymentResult.rowCount === 0) {
      throw new WebhookError("Payment record not found", 404);
    }

    const payment = paymentResult.rows[0];

    if (payment.provider !== provider) {
      throw new WebhookError("Payment provider mismatch", 409);
    }

    if (
      payment.provider_payment_id &&
      payment.provider_payment_id !== providerPaymentId
    ) {
      throw new WebhookError("Provider payment ID mismatch", 409);
    }

    if (
      providerOrderId &&
      payment.provider_order_id &&
      payment.provider_order_id !== providerOrderId
    ) {
      throw new WebhookError("Provider order ID mismatch", 409);
    }

    if (
      amount !== undefined &&
      Number(payment.amount) !== Number(amount)
    ) {
      throw new WebhookError("Payment amount mismatch", 409);
    }

    if (
      currency &&
      normalizeCurrency(payment.currency) !== normalizeCurrency(currency)
    ) {
      throw new WebhookError("Payment currency mismatch", 409);
    }

    const currentStatus = payment.payment_status;

    const terminalStatuses = new Set([
      "captured",
      "refunded",
      "partially_refunded",
      "cancelled"
    ]);

    if (
      terminalStatuses.has(currentStatus) &&
      currentStatus !== status
    ) {
      throw new WebhookError(
        "Payment is already in a terminal state",
        409
      );
    }

    const updateResult = await client.query(
      `UPDATE payments
       SET
         payment_status = $1,
         provider_payment_id = COALESCE(provider_payment_id, $2),
         provider_response = $3::jsonb,
         paid_at = CASE
           WHEN $1 = 'captured' THEN COALESCE(paid_at, NOW())
           ELSE paid_at
         END,
         refunded_at = CASE
           WHEN $1 = 'refunded' THEN COALESCE(refunded_at, NOW())
           ELSE refunded_at
         END,
         updated_at = NOW()
       WHERE id = $4
       RETURNING id, payment_reference, payment_status`,
      [
        status,
        providerPaymentId,
        JSON.stringify(providerPayload ?? {}),
        payment.id
      ]
    );

    await client.query(
      `UPDATE webhook_events
       SET processing_status = 'processed',
           processed_at = NOW()
       WHERE provider = $1 AND event_id = $2`,
      [provider, eventId]
    );

    return {
      processed: true,
      payment: updateResult.rows[0]
    };
  });
}

function getReferenceFromRazorpay(payment) {
  return (
    payment?.notes?.payment_reference ??
    payment?.notes?.reference ??
    null
  );
}

function mapRazorpayStatus(eventType) {
  const mapping = {
    "payment.captured": "captured",
    "order.paid": "captured",
    "payment.failed": "failed",
    "payment.authorized": "authorized",
    "refund.created": "refunded"
  };

  return mapping[eventType] ?? null;
}

function mapStripeStatus(eventType) {
  const mapping = {
    "payment_intent.succeeded": "captured",
    "payment_intent.payment_failed": "failed",
    "payment_intent.canceled": "cancelled",
    "charge.refunded": "refunded"
  };

  return mapping[eventType] ?? null;
}

async function handleRazorpayWebhook(req, res) {
  const rawBody = req.body;

  if (!Buffer.isBuffer(rawBody)) {
    throw new WebhookError(
      "Raw request body is required. Check webhook middleware order.",
      400
    );
  }

  verifyRazorpaySignature(
    rawBody,
    req.headers["x-razorpay-signature"]
  );

  const payload = parseRazorpayEvent(rawBody);
  const eventType = payload.event;
  const payment = getRazorpayPayment(payload);
  const status = mapRazorpayStatus(eventType);

  if (!status) {
    return res.status(200).json({
      success: true,
      received: true,
      ignored: true
    });
  }

  const paymentReference = getReferenceFromRazorpay(payment);

  if (!paymentReference || !payment?.id) {
    throw new WebhookError(
      "Razorpay payment reference or payment ID is missing"
    );
  }

  const result = await processProviderEvent({
    provider: "razorpay",
    eventId:
      req.headers["x-razorpay-event-id"] ??
      crypto.createHash("sha256").update(rawBody).digest("hex"),
    eventType,
    paymentReference,
    providerPaymentId: payment.id,
    providerOrderId: getRazorpayOrderId(payload),
    amount:
      payment.amount !== undefined
        ? toMajorUnits(payment.amount, payment.currency)
        : undefined,
    currency: payment.currency,
    status,
    providerPayload: payload
  });

  return res.status(200).json({
    success: true,
    received: true,
    ...result
  });
}

async function handleStripeWebhook(req, res) {
  const rawBody = req.body;

  if (!Buffer.isBuffer(rawBody)) {
    throw new WebhookError(
      "Raw request body is required. Check webhook middleware order.",
      400
    );
  }

  const event = verifyStripeSignature(
    rawBody,
    req.headers["stripe-signature"]
  );

  const status = mapStripeStatus(event.type);

  if (!status) {
    return res.status(200).json({
      success: true,
      received: true,
      ignored: true
    });
  }

  const intent = getStripePaymentIntent(event);

  if (!intent?.id) {
    throw new WebhookError("Stripe payment intent is missing");
  }

  const paymentReference =
    intent.metadata?.payment_reference ??
    intent.metadata?.reference ??
    event.data?.object?.metadata?.payment_reference ??
    event.data?.object?.metadata?.reference;

  if (!paymentReference) {
    throw new WebhookError(
      "Stripe payment reference is missing"
    );
  }

  const result = await processProviderEvent({
    provider: "stripe",
    eventId: event.id,
    eventType: event.type,
    paymentReference,
    providerPaymentId: intent.id,
    amount:
      intent.amount !== undefined
        ? toMajorUnits(intent.amount, intent.currency)
        : undefined,
    currency: intent.currency,
    status,
    providerPayload: event
  });

  return res.status(200).json({
    success: true,
    received: true,
    ...result
  });
}

function asyncRoute(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res)).catch(next);
  };
}

/**
 * Raw body middleware is deliberately route-specific.
 * Keep this router before express.json().
 */
router.post(
  "/razorpay",
  express.raw({
    type: "application/json",
    limit: MAX_WEBHOOK_BODY_BYTES
  }),
  asyncRoute(handleRazorpayWebhook)
);

router.post(
  "/stripe",
  express.raw({
    type: "application/json",
    limit: MAX_WEBHOOK_BODY_BYTES
  }),
  asyncRoute(handleStripeWebhook)
);

/**
 * Health endpoint does not expose secrets or payment information.
 */
router.get("/health", (_req, res) => {
  res.status(200).json({
    success: true,
    service: "medorbits-payment-webhooks",
    providers: {
      razorpay: Boolean(razorpayWebhookSecret),
      stripe: Boolean(stripe && stripeWebhookSecret)
    }
  });
});

/**
 * Central error handler for this router.
 */
router.use((error, _req, res, _next) => {
  const statusCode =
    Number.isInteger(error?.statusCode) &&
    error.statusCode >= 400 &&
    error.statusCode <= 599
      ? error.statusCode
      : 500;

  if (statusCode >= 500) {
    console.error("[MedOrbits Webhook]", {
      message: error?.message ?? "Unknown webhook error"
    });
  }

  return res.status(statusCode).json({
    success: false,
    error:
      statusCode >= 500
        ? "Webhook processing failed"
        : error.message
  });
});

export default router;
