/**
 * ============================================================
 * MEDORBITS -- PAYMENT WEBHOOK ROUTES
 * File: /app/api/webhook/route.js
 * Version: 3.0.0
 *
 * Framework: Next.js App Router
 * Runtime: Node.js
 * Database: PostgreSQL
 *
 * Providers:
 *   - Razorpay
 *   - Stripe
 *
 * Endpoints:
 *   POST /api/webhook/razorpay
 *   POST /api/webhook/stripe
 *   GET  /api/webhook/health
 *
 * Requirements:
 *   npm install pg stripe
 *
 * Database:
 *   - payments
 *   - webhook_events
 *
 * SECURITY:
 *   - Verify signatures against the original raw body.
 *   - Never trust browser-submitted payment status.
 *   - Process events transactionally.
 *   - Prevent duplicate webhook processing.
 *   - Never expose provider secrets.
 *
 * IMPORTANT:
 *   Uses Next.js Request/Response APIs.
 *   Does not use Express Router or express.json().
 * ============================================================
 */

import crypto from "node:crypto";
import Stripe from "stripe";

import { transaction } from "../_lib/db.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_WEBHOOK_BODY_BYTES = 1024 * 1024;
const TIMESTAMP_TOLERANCE_SECONDS = 300;

const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
const stripeWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
const razorpayWebhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

const stripe =
  stripeSecretKey && stripeWebhookSecret
    ? new Stripe(stripeSecretKey)
    : null;

class WebhookError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = "WebhookError";
    this.statusCode = statusCode;
  }
}

function jsonResponse(data, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });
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

async function readRawBody(request) {
  const contentLength = Number(
    request.headers.get("content-length") || 0
  );

  if (
    Number.isFinite(contentLength) &&
    contentLength > MAX_WEBHOOK_BODY_BYTES
  ) {
    throw new WebhookError("Webhook payload too large", 413);
  }

  const buffer = Buffer.from(await request.arrayBuffer());

  if (buffer.length > MAX_WEBHOOK_BODY_BYTES) {
    throw new WebhookError("Webhook payload too large", 413);
  }

  if (buffer.length === 0) {
    throw new WebhookError("Empty webhook payload");
  }

  return buffer;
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
    throw new WebhookError("Invalid Razorpay signature", 401);
  }

  const expected = crypto
    .createHmac("sha256", razorpayWebhookSecret)
    .update(rawBody)
    .digest("hex");

  if (!safeEqualHex(signature, expected)) {
    throw new WebhookError(
      "Razorpay signature verification failed",
      401
    );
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
    throw new WebhookError("Missing Stripe signature", 401);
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

function parseJson(rawBody) {
  try {
    return JSON.parse(rawBody.toString("utf8"));
  } catch {
    throw new WebhookError("Invalid JSON webhook payload");
  }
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

function parseRazorpayEvent(rawBody) {
  const payload = parseJson(rawBody);

  if (
    !payload ||
    typeof payload !== "object" ||
    typeof payload.event !== "string"
  ) {
    throw new WebhookError("Invalid Razorpay event structure");
  }

  return payload;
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

function getRazorpayReference(payment) {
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
    "payment.authorized": "authorized"
  };

  return mapping[eventType] ?? null;
}

function getStripePaymentObject(event) {
  const object = event?.data?.object;

  if (!object || typeof object !== "object") {
    throw new WebhookError("Invalid Stripe event structure");
  }

  return object;
}

function mapStripeEvent(event) {
  const object = getStripePaymentObject(event);

  switch (event.type) {
    case "payment_intent.succeeded":
      return {
        status: "captured",
        paymentId: object.id,
        paymentReference:
          object.metadata?.payment_reference ??
          object.metadata?.reference ??
          null,
        amount: object.amount,
        currency: object.currency
      };

    case "payment_intent.payment_failed":
      return {
        status: "failed",
        paymentId: object.id,
        paymentReference:
          object.metadata?.payment_reference ??
          object.metadata?.reference ??
          null,
        amount: object.amount,
        currency: object.currency
      };

    case "payment_intent.canceled":
      return {
        status: "cancelled",
        paymentId: object.id,
        paymentReference:
          object.metadata?.payment_reference ??
          object.metadata?.reference ??
          null,
        amount: object.amount,
        currency: object.currency
      };

    case "charge.refunded": {
      const paymentIntentId =
        typeof object.payment_intent === "string"
          ? object.payment_intent
          : object.payment_intent?.id;

      if (!paymentIntentId) {
        throw new WebhookError(
          "Stripe payment intent reference is missing"
        );
      }

      const fullyRefunded =
        Number(object.amount_refunded) >= Number(object.amount);

      return {
        status: fullyRefunded
          ? "refunded"
          : "partially_refunded",
        paymentId: paymentIntentId,
        paymentReference:
          object.metadata?.payment_reference ??
          object.metadata?.reference ??
          null,
        amount: object.amount,
        currency: object.currency
      };
    }

    default:
      return null;
  }
}

function isValidEventId(eventId) {
  return (
    typeof eventId === "string" &&
    eventId.length > 0 &&
    eventId.length <= 255
  );
}

/**
 * Process a verified provider event.
 *
 * The webhook_events table must have a unique constraint
 * on (provider, event_id).
 *
 * Event insertion and payment update are atomic.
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
    !["razorpay", "stripe"].includes(provider) ||
    !isValidEventId(eventId) ||
    !providerPaymentId ||
    !status
  ) {
    throw new WebhookError("Incomplete payment event");
  }

  const allowedStatuses = new Set([
    "authorized",
    "captured",
    "failed",
    "cancelled",
    "refunded",
    "partially_refunded"
  ]);

  if (!allowedStatuses.has(status)) {
    return { ignored: true };
  }

  const normalizedCurrency = currency
    ? normalizeCurrency(currency)
    : null;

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
       WHERE provider = $1
         AND (
           ($2::varchar IS NOT NULL AND payment_reference = $2)
           OR provider_payment_id = $3
         )
       FOR UPDATE`,
      [
        provider,
        paymentReference ?? null,
        providerPaymentId
      ]
    );

    if (paymentResult.rowCount !== 1) {
      throw new WebhookError(
        "Payment record not found or ambiguous",
        404
      );
    }

    const payment = paymentResult.rows[0];

    if (
      payment.provider_payment_id &&
      payment.provider_payment_id !== providerPaymentId
    ) {
      throw new WebhookError(
        "Provider payment ID mismatch",
        409
      );
    }

    if (
      providerOrderId &&
      payment.provider_order_id &&
      payment.provider_order_id !== providerOrderId
    ) {
      throw new WebhookError(
        "Provider order ID mismatch",
        409
      );
    }

    if (
      amount !== undefined &&
      amount !== null &&
      status !== "refunded" &&
      status !== "partially_refunded" &&
      Math.abs(Number(payment.amount) - Number(amount)) > 0.001
    ) {
      throw new WebhookError("Payment amount mismatch", 409);
    }

    if (
      normalizedCurrency &&
      normalizeCurrency(payment.currency) !== normalizedCurrency
    ) {
      throw new WebhookError("Payment currency mismatch", 409);
    }

    const currentStatus = payment.payment_status;

    const allowedTransitions = {
      pending: [
        "authorized",
        "captured",
        "failed",
        "cancelled"
      ],
      authorized: [
        "captured",
        "failed",
        "cancelled"
      ],
      failed: [
        "captured"
      ],
      captured: [
        "partially_refunded",
        "refunded"
      ],
      partially_refunded: [
        "partially_refunded",
        "refunded"
      ],
      refunded: [],
      cancelled: []
    };

    const permitted =
      currentStatus === status ||
      (allowedTransitions[currentStatus] ?? []).includes(status);

    if (!permitted) {
      throw new WebhookError(
        "Invalid payment status transition",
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
           WHEN $1 = 'captured'
             THEN COALESCE(paid_at, NOW())
           ELSE paid_at
         END,
         refunded_at = CASE
           WHEN $1 IN ('refunded', 'partially_refunded')
             THEN COALESCE(refunded_at, NOW())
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
       SET
         processing_status = 'processed',
         processed_at = NOW()
       WHERE provider = $1
         AND event_id = $2`,
      [provider, eventId]
    );

    return {
      processed: true,
      payment: updateResult.rows[0]
    };
  });
}

/**
 * Razorpay webhook handler.
 */
export async function POST(request) {
  const url = new URL(request.url);
  const provider = url.pathname.split("/").filter(Boolean).pop();

  try {
    if (!["razorpay", "stripe"].includes(provider)) {
      return jsonResponse(
        { success: false, error: "Webhook endpoint not found" },
        404
      );
    }

    const rawBody = await readRawBody(request);

    if (provider === "razorpay") {
      verifyRazorpaySignature(
        rawBody,
        request.headers.get("x-razorpay-signature")
      );

      const payload = parseRazorpayEvent(rawBody);
      const eventType = payload.event;
      const status = mapRazorpayStatus(eventType);

      if (!status) {
        return jsonResponse({
          success: true,
          received: true,
          ignored: true
        });
      }

      const payment = getRazorpayPayment(payload);

      if (!payment?.id) {
        throw new WebhookError(
          "Razorpay payment ID is missing"
        );
      }

      const eventId = request.headers.get(
        "x-razorpay-event-id"
      );

      if (!isValidEventId(eventId)) {
        throw new WebhookError(
          "Razorpay event ID is missing or invalid"
        );
      }

      const result = await processProviderEvent({
        provider: "razorpay",
        eventId,
        eventType,
        paymentReference: getRazorpayReference(payment),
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

      return jsonResponse({
        success: true,
        received: true,
        ...result
      });
    }

    // Stripe webhook processing.
    const event = verifyStripeSignature(
      rawBody,
      request.headers.get("stripe-signature")
    );

    const mapped = mapStripeEvent(event);

    if (!mapped) {
      return jsonResponse({
        success: true,
        received: true,
        ignored: true
      });
    }

    if (!mapped.paymentId) {
      throw new WebhookError(
        "Stripe payment ID is missing"
      );
    }

    const result = await processProviderEvent({
      provider: "stripe",
      eventId: event.id,
      eventType: event.type,
      paymentReference: mapped.paymentReference,
      providerPaymentId: mapped.paymentId,
      amount:
        mapped.amount !== undefined
          ? toMajorUnits(mapped.amount, mapped.currency)
          : undefined,
      currency: mapped.currency,
      status: mapped.status,
      providerPayload: event
    });

    return jsonResponse({
      success: true,
      received: true,
      ...result
    });
  } catch (error) {
    const statusCode =
      Number.isInteger(error?.statusCode) &&
      error.statusCode >= 400 &&
      error.statusCode <= 599
        ? error.statusCode
        : 500;

    if (statusCode >= 500) {
      console.error("[MedOrbits Webhook]", {
        provider,
        message: error?.message ?? "Unknown webhook error"
      });
    }

    return jsonResponse(
      {
        success: false,
        error:
          statusCode >= 500
            ? "Webhook processing failed"
            : error.message
      },
      statusCode
    );
  }
}

/**
 * Webhook service health endpoint.
 *
 * Does not expose secrets or payment information.
 */
export async function GET() {
  return jsonResponse({
    success: true,
    service: "medorbits-payment-webhooks",
    providers: {
      razorpay: Boolean(razorpayWebhookSecret),
      stripe: Boolean(stripe && stripeWebhookSecret)
    }
  });
}
