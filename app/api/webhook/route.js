
/**
 * =============================================================================
 * MedOrbits Global -- Payment Webhook Infrastructure
 * =============================================================================
 *
 * File:        /app/api/webhook/route.js
 * Version:     3.1.0
 * Package:     @medorbits/api
 * Runtime:     Node.js >= 22
 * Framework:   Next.js App Router
 * Database:    PostgreSQL
 *
 * SUPPORTED PAYMENT PROVIDERS
 * -----------------------------------------------------------------------------
 * 1. Razorpay
 * 2. Stripe
 *
 * ENDPOINTS
 * -----------------------------------------------------------------------------
 * POST /api/webhook
 *   Receives and verifies payment-provider events.
 *
 * GET /api/webhook
 *   Returns a safe webhook service health status.
 *
 * SECURITY
 * -----------------------------------------------------------------------------
 * - Verify signatures against the original raw request body.
 * - Never trust client-supplied payment status.
 * - Enforce request body size limits.
 * - Use timing-safe HMAC comparison.
 * - Verify payment reference, amount and currency.
 * - Process events transactionally.
 * - Prevent duplicate webhook processing.
 * - Never expose webhook secrets.
 * - Never log payment credentials or complete payloads.
 *
 * REQUIRED ENVIRONMENT VARIABLES
 * -----------------------------------------------------------------------------
 * RAZORPAY_KEY_SECRET
 * RAZORPAY_WEBHOOK_SECRET
 * STRIPE_SECRET_KEY
 * STRIPE_WEBHOOK_SECRET
 *
 * OPTIONAL ENVIRONMENT VARIABLES
 * -----------------------------------------------------------------------------
 * RAZORPAY_WEBHOOK_ENABLED=true
 * STRIPE_WEBHOOK_ENABLED=true
 * PAYMENT_WEBHOOKS_ENABLED=true
 * PAYMENT_WEBHOOK_MAX_BYTES=1048576
 *
 * DATABASE TABLES
 * -----------------------------------------------------------------------------
 * payments
 * webhook_events
 *
 * IMPORTANT
 * -----------------------------------------------------------------------------
 * Database column names used below must match the MedOrbits
 * PostgreSQL schema.
 *
 * =============================================================================
 */

import {
  createHmac,
  timingSafeEqual,
  createHash,
} from "node:crypto";

import Stripe from "stripe";

import {
  withTransaction,
} from "../__lib/db.js";

import {
  json,
  HttpError,
  withApiHandler,
} from "../__lib/http.js";

import {
  HTTP_STATUS,
  ERROR_CODES,
} from "../../../config/constants.js";

// =============================================================================
// NEXT.JS RUNTIME CONFIGURATION
// =============================================================================

export const runtime = "nodejs";

export const dynamic = "force-dynamic";

export const revalidate = 0;

// =============================================================================
// CONFIGURATION
// =============================================================================

const SERVICE_NAME = "medorbits-payment-webhooks";

const VERSION = "3.1.0";

const DEFAULT_MAX_BYTES = 1_048_576;

const DEFAULT_SIGNATURE_TOLERANCE = 300;

const MAX_BYTES = Number(
  process.env.PAYMENT_WEBHOOK_MAX_BYTES ??
    DEFAULT_MAX_BYTES,
);

const PAYMENT_WEBHOOKS_ENABLED =
  process.env.PAYMENT_WEBHOOKS_ENABLED !== "false";

const RAZORPAY_ENABLED =
  PAYMENT_WEBHOOKS_ENABLED &&
  process.env.RAZORPAY_WEBHOOK_ENABLED !== "false";

const STRIPE_ENABLED =
  PAYMENT_WEBHOOKS_ENABLED &&
  process.env.STRIPE_WEBHOOK_ENABLED !== "false";

const RAZORPAY_WEBHOOK_SECRET =
  process.env.RAZORPAY_WEBHOOK_SECRET;

const RAZORPAY_KEY_SECRET =
  process.env.RAZORPAY_KEY_SECRET;

const STRIPE_SECRET_KEY =
  process.env.STRIPE_SECRET_KEY;

const STRIPE_WEBHOOK_SECRET =
  process.env.STRIPE_WEBHOOK_SECRET;

const stripe = STRIPE_SECRET_KEY
  ? new Stripe(STRIPE_SECRET_KEY)
  : null;

// =============================================================================
// CONSTANTS
// =============================================================================

const PROVIDERS = Object.freeze({
  RAZORPAY: "razorpay",
  STRIPE: "stripe",
});

const PAYMENT_STATUSES = Object.freeze({
  PENDING: "pending",
  PROCESSING: "processing",
  AUTHORIZED: "authorized",
  PAID: "paid",
  FAILED: "failed",
  REFUNDED: "refunded",
});

const SUPPORTED_EVENTS = Object.freeze({
  razorpay: new Set([
    "payment.authorized",
    "payment.captured",
    "payment.failed",
    "order.paid",
  ]),

  stripe: new Set([
    "payment_intent.succeeded",
    "payment_intent.payment_failed",
    "checkout.session.completed",
    "checkout.session.async_payment_succeeded",
    "checkout.session.async_payment_failed",
    "charge.refunded",
  ]),
});

// =============================================================================
// INTERNAL UTILITIES
// =============================================================================

/**
 * Create a standardized webhook error.
 *
 * @param {string} message
 * @param {number} status
 * @param {string} code
 */
function webhookError(
  message,
  status = HTTP_STATUS.BAD_REQUEST,
  code = ERROR_CODES.VALIDATION_ERROR,
) {
  return new HttpError(message, status, {
    code,
  });
}

/**
 * Check whether a webhook provider is configured.
 *
 * @param {string} provider
 */
function isProviderConfigured(provider) {
  if (provider === PROVIDERS.RAZORPAY) {
    return Boolean(
      RAZORPAY_ENABLED &&
      RAZORPAY_WEBHOOK_SECRET &&
      RAZORPAY_KEY_SECRET,
    );
  }

  if (provider === PROVIDERS.STRIPE) {
    return Boolean(
      STRIPE_ENABLED &&
      STRIPE_WEBHOOK_SECRET &&
      stripe,
    );
  }

  return false;
}

/**
 * Read raw request body with a strict size limit.
 *
 * Signature verification must use these original bytes.
 *
 * @param {Request} request
 * @returns {Promise<Buffer>}
 */
async function readRawBody(request) {
  if (
    !Number.isSafeInteger(MAX_BYTES) ||
    MAX_BYTES < 1
  ) {
    throw new Error(
      "Invalid payment webhook body-size configuration.",
    );
  }

  const contentLength =
    request.headers.get("content-length");

  if (contentLength !== null) {
    if (!/^\d+$/.test(contentLength.trim())) {
      throw webhookError(
        "Invalid Content-Length header.",
      );
    }

    const declaredLength = Number(contentLength);

    if (
      !Number.isSafeInteger(declaredLength) ||
      declaredLength > MAX_BYTES
    ) {
      throw webhookError(
        "Webhook payload exceeds the permitted size.",
        HTTP_STATUS.PAYLOAD_TOO_LARGE,
      );
    }
  }

  const chunks = [];

  let totalBytes = 0;

  const reader = request.body?.getReader();

  if (!reader) {
    throw webhookError(
      "Webhook request body is required.",
    );
  }

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) {
        break;
      }

      totalBytes += value.byteLength;

      if (totalBytes > MAX_BYTES) {
        await reader.cancel();

        throw webhookError(
          "Webhook payload exceeds the permitted size.",
          HTTP_STATUS.PAYLOAD_TOO_LARGE,
        );
      }

      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }

  if (totalBytes === 0) {
    throw webhookError(
      "Webhook request body is empty.",
    );
  }

  return Buffer.concat(chunks, totalBytes);
}

/**
 * Parse JSON without changing the original signed body.
 *
 * @param {Buffer} rawBody
 */
function parseWebhookJson(rawBody) {
  try {
    return JSON.parse(
      rawBody.toString("utf8"),
    );
  } catch {
    throw webhookError(
      "Invalid webhook JSON payload.",
    );
  }
}

/**
 * Constant-time comparison of hexadecimal HMAC values.
 *
 * @param {string} received
 * @param {string} expected
 */
function safeHexCompare(received, expected) {
  if (
    typeof received !== "string" ||
    !/^[a-f0-9]{64}$/i.test(received) ||
    !/^[a-f0-9]{64}$/i.test(expected)
  ) {
    return false;
  }

  const receivedBuffer = Buffer.from(
    received,
    "hex",
  );

  const expectedBuffer = Buffer.from(
    expected,
    "hex",
  );

  return (
    receivedBuffer.length === expectedBuffer.length &&
    timingSafeEqual(
      receivedBuffer,
      expectedBuffer,
    )
  );
}

// =============================================================================
// PROVIDER DETECTION
// =============================================================================

/**
 * Detect provider using its signature header.
 *
 * @param {Request} request
 * @returns {string}
 */
function detectProvider(request) {
  const stripeSignature =
    request.headers.get("stripe-signature");

  const razorpaySignature =
    request.headers.get("x-razorpay-signature");

  if (stripeSignature && razorpaySignature) {
    throw webhookError(
      "Ambiguous payment provider signature.",
    );
  }

  if (stripeSignature) {
    return PROVIDERS.STRIPE;
  }

  if (razorpaySignature) {
    return PROVIDERS.RAZORPAY;
  }

  throw webhookError(
    "Payment provider signature is missing.",
    HTTP_STATUS.UNAUTHORIZED,
    ERROR_CODES.AUTHORIZATION_ERROR,
  );
}

// =============================================================================
// RAZORPAY SIGNATURE VERIFICATION
// =============================================================================

/**
 * Verify Razorpay webhook signature.
 *
 * Algorithm:
 * HMAC-SHA256(rawBody, RAZORPAY_WEBHOOK_SECRET)
 *
 * @param {Buffer} rawBody
 * @param {string} signature
 */
function verifyRazorpaySignature(
  rawBody,
  signature,
) {
  if (
    !RAZORPAY_WEBHOOK_SECRET ||
    !signature
  ) {
    throw webhookError(
      "Razorpay webhook verification failed.",
      HTTP_STATUS.UNAUTHORIZED,
      ERROR_CODES.AUTHORIZATION_ERROR,
    );
  }

  const expected = createHmac(
    "sha256",
    RAZORPAY_WEBHOOK_SECRET,
  )
    .update(rawBody)
    .digest("hex");

  if (!safeHexCompare(signature, expected)) {
    throw webhookError(
      "Invalid Razorpay webhook signature.",
      HTTP_STATUS.UNAUTHORIZED,
      ERROR_CODES.AUTHORIZATION_ERROR,
    );
  }

  return true;
}

// =============================================================================
// STRIPE SIGNATURE VERIFICATION
// =============================================================================

/**
 * Verify Stripe webhook signature.
 *
 * Stripe SDK validates:
 * - Signature authenticity.
 * - Timestamp.
 * - Signature tolerance.
 * - Raw request body.
 *
 * @param {Buffer} rawBody
 * @param {string} signature
 */
function verifyStripeSignature(
  rawBody,
  signature,
) {
  if (
    !stripe ||
    !STRIPE_WEBHOOK_SECRET ||
    !signature
  ) {
    throw webhookError(
      "Stripe webhook verification is unavailable.",
      HTTP_STATUS.UNAUTHORIZED,
      ERROR_CODES.AUTHORIZATION_ERROR,
    );
  }

  try {
    return stripe.webhooks.constructEvent(
      rawBody,
      signature,
      STRIPE_WEBHOOK_SECRET,
      DEFAULT_SIGNATURE_TOLERANCE,
    );
  } catch {
    throw webhookError(
      "Stripe webhook signature verification failed.",
      HTTP_STATUS.UNAUTHORIZED,
      ERROR_CODES.AUTHORIZATION_ERROR,
    );
  }
}

// =============================================================================
// EVENT NORMALIZATION
// =============================================================================

/**
 * Resolve Razorpay payment information.
 *
 * @param {object} event
 */
function normalizeRazorpayEvent(event) {
  const payload = event.payload ?? {};

  const payment =
    payload.payment?.entity ?? {};

  const order =
    payload.order?.entity ?? {};

  const reference =
    payment.notes?.payment_reference ??
    order.notes?.payment_reference ??
    null;

  const paymentId = payment.id ?? null;

  const orderId =
    payment.order_id ??
    order.id ??
    null;

  const amount = Number(
    payment.amount ?? order.amount_paid ?? NaN,
  );

  const currency =
    payment.currency ??
    order.currency ??
    null;

  const eventType = event.event;

  let status = null;

  switch (eventType) {
    case "payment.authorized":
      status = PAYMENT_STATUSES.AUTHORIZED;
      break;

    case "payment.captured":
    case "order.paid":
      status = PAYMENT_STATUSES.PAID;
      break;

    case "payment.failed":
      status = PAYMENT_STATUSES.FAILED;
      break;

    default:
      break;
  }

  return {
    provider: PROVIDERS.RAZORPAY,
    eventId:
      event.id ??
      null,
    eventType,
    paymentReference: reference,
    providerPaymentId: paymentId,
    providerOrderId: orderId,
    amount,
    currency,
    status,
    payload: event,
  };
}

/**
 * Resolve Stripe payment information.
 *
 * @param {object} event
 */
function normalizeStripeEvent(event) {
  const object =
    event.data?.object ?? {};

  let paymentIntentId = null;

  if (typeof object.payment_intent === "string") {
    paymentIntentId = object.payment_intent;
  } else if (object.payment_intent?.id) {
    paymentIntentId = object.payment_intent.id;
  } else if (object.object === "payment_intent") {
    paymentIntentId = object.id;
  } else if (object.object === "charge") {
    paymentIntentId =
      typeof object.payment_intent === "string"
        ? object.payment_intent
        : object.payment_intent?.id ?? null;
  }

  const reference =
    object.metadata?.payment_reference ??
    object.client_reference_id ??
    null;

  const amount = Number(
    object.amount_received ??
    object.amount_total ??
    object.amount ??
    NaN,
  );

  const currency =
    object.currency ?? null;

  let status = null;

  switch (event.type) {
    case "payment_intent.succeeded":
    case "checkout.session.async_payment_succeeded":
      status = PAYMENT_STATUSES.PAID;
      break;

    case "checkout.session.completed":
      status =
        object.payment_status === "paid"
          ? PAYMENT_STATUSES.PAID
          : PAYMENT_STATUSES.PROCESSING;
      break;

    case "payment_intent.payment_failed":
    case "checkout.session.async_payment_failed":
      status = PAYMENT_STATUSES.FAILED;
      break;

    case "charge.refunded":
      status = PAYMENT_STATUSES.REFUNDED;
      break;

    default:
      break;
  }

  return {
    provider: PROVIDERS.STRIPE,
    eventId: event.id,
    eventType: event.type,
    paymentReference: reference,
    providerPaymentId:
      paymentIntentId ??
      object.id ??
      null,
    providerOrderId:
      object.id ?? null,
    amount,
    currency,
    status,
    payload: event,
  };
}

// =============================================================================
// PAYMENT VALIDATION
// =============================================================================

/**
 * Validate normalized payment event.
 *
 * @param {object} event
 */
function validatePaymentEvent(event) {
  if (
    !event.eventType ||
    typeof event.eventType !== "string"
  ) {
    throw webhookError(
      "Invalid payment event type.",
    );
  }

  if (
    !event.paymentReference ||
    typeof event.paymentReference !== "string"
  ) {
    throw webhookError(
      "Payment reference is missing.",
    );
  }

  if (
    !event.eventId ||
    typeof event.eventId !== "string"
  ) {
    throw webhookError(
      "Payment event identifier is missing.",
    );
  }

  if (
    event.status &&
    !Object.values(PAYMENT_STATUSES).includes(
      event.status,
    )
  ) {
    throw webhookError(
      "Unsupported payment status.",
    );
  }

  if (
    event.status &&
    (
      !Number.isSafeInteger(event.amount) ||
      event.amount <= 0 ||
      !/^[a-z]{3}$/i.test(event.currency ?? "")
    )
  ) {
    throw webhookError(
      "Invalid payment amount or currency.",
    );
  }

  if (
    event.status &&
    !event.providerPaymentId
  ) {
    throw webhookError(
      "Provider payment identifier is missing.",
    );
  }
}

/**
 * Convert provider minor currency units to a decimal amount.
 *
 * Currency-specific decimal handling is necessary because
 * not all currencies use two decimal places.
 *
 * @param {number} minorAmount
 * @param {string} currency
 */
function toMajorAmount(minorAmount, currency) {
  const zeroDecimalCurrencies = new Set([
    "bif", "clp", "djf", "gnf", "jpy",
    "kmf", "krw", "mga", "pyg", "rwf",
    "ugx", "vnd", "vuv", "xaf", "xof",
    "xpf",
  ]);

  const threeDecimalCurrencies = new Set([
    "bhd", "iqd", "jod", "kwd",
    "lyd", "omr", "tnd",
  ]);

  const code = currency.toLowerCase();

  const decimals =
    zeroDecimalCurrencies.has(code)
      ? 0
      : threeDecimalCurrencies.has(code)
        ? 3
        : 2;

  return minorAmount / (10 ** decimals);
}

// =============================================================================
// TRANSACTIONAL EVENT PROCESSING
// =============================================================================

/**
 * Process a verified event transactionally.
 *
 * Requires:
 *
 * webhook_events:
 *   provider
 *   event_id
 *   event_type
 *   payload
 *   processed_at
 *
 * Unique constraint:
 *   UNIQUE(provider, event_id)
 *
 * payments:
 *   payment_reference
 *   provider
 *   provider_order_id
 *   provider_payment_id
 *   amount
 *   currency
 *   status
 *   provider_payload
 *   updated_at
 *
 * @param {object} event
 */
async function processPaymentEvent(event) {
  validatePaymentEvent(event);

  const supported =
    SUPPORTED_EVENTS[event.provider]?.has(
      event.eventType,
    );

  return withTransaction(async (client) => {
    // -------------------------------------------------------------------------
    // STEP 1: Deduplicate event.
    // -------------------------------------------------------------------------

    const inserted = await client.query(
      `
        INSERT INTO webhook_events (
          provider,
          event_id,
          event_type,
          payload,
          processed_at
        )
        VALUES ($1, $2, $3, $4::jsonb, NOW())
        ON CONFLICT (provider, event_id)
        DO NOTHING
        RETURNING event_id
      `,
      [
        event.provider,
        event.eventId,
        event.eventType,
        JSON.stringify(event.payload),
      ],
    );

    if (inserted.rowCount === 0) {
      return {
        processed: false,
        duplicate: true,
      };
    }

    // -------------------------------------------------------------------------
    // STEP 2: Record valid but unsupported event types.
    // -------------------------------------------------------------------------

    if (!supported || !event.status) {
      return {
        processed: true,
        ignored: true,
      };
    }

    // -------------------------------------------------------------------------
    // STEP 3: Lock payment record.
    // -------------------------------------------------------------------------

    const result = await client.query(
      `
        SELECT
          payment_reference,
          provider,
          provider_order_id,
          provider_payment_id,
          amount,
          currency,
          status
        FROM payments
        WHERE payment_reference = $1
        FOR UPDATE
      `,
      [event.paymentReference],
    );

    if (result.rowCount !== 1) {
      throw new Error(
        "Webhook payment reference does not match a payment record.",
      );
    }

    const payment = result.rows[0];

    // -------------------------------------------------------------------------
    // STEP 4: Verify provider association.
    // -------------------------------------------------------------------------

    if (payment.provider !== event.provider) {
      throw new Error(
        "Payment provider does not match the payment record.",
      );
    }

    // -------------------------------------------------------------------------
    // STEP 5: Verify payment amount and currency.
    // -------------------------------------------------------------------------

    const expectedAmount = Number(payment.amount);

    const actualAmount = toMajorAmount(
      event.amount,
      event.currency,
    );

    if (
      !Number.isFinite(expectedAmount) ||
      Math.abs(expectedAmount - actualAmount) > 0.000001
    ) {
      throw new Error(
        "Webhook payment amount does not match the payment record.",
      );
    }

    if (
      payment.currency?.toLowerCase() !==
      event.currency.toLowerCase()
    ) {
      throw new Error(
        "Webhook currency does not match the payment record.",
      );
    }

    // -------------------------------------------------------------------------
    // STEP 6: Verify provider order association.
    // -------------------------------------------------------------------------

    if (
      payment.provider_order_id &&
      event.provider === PROVIDERS.RAZORPAY &&
      payment.provider_order_id !== event.providerOrderId
    ) {
      throw new Error(
        "Razorpay order identifier mismatch.",
      );
    }

    // -------------------------------------------------------------------------
    // STEP 7: Prevent payment state regression.
    // -------------------------------------------------------------------------

    const currentStatus = payment.status;

    if (
      currentStatus === PAYMENT_STATUSES.REFUNDED &&
      event.status !== PAYMENT_STATUSES.REFUNDED
    ) {
      return {
        processed: true,
        ignored: true,
        reason: "Payment already refunded.",
      };
    }

    if (
      currentStatus === PAYMENT_STATUSES.PAID &&
      event.status !== PAYMENT_STATUSES.REFUNDED
    ) {
      return {
        processed: true,
        ignored: true,
        reason: "Payment already completed.",
      };
    }

    if (
      currentStatus === PAYMENT_STATUSES.FAILED &&
      event.status === PAYMENT_STATUSES.AUTHORIZED
    ) {
      return {
        processed: true,
        ignored: true,
        reason: "Invalid payment state transition.",
      };
    }

    // -------------------------------------------------------------------------
    // STEP 8: Update payment record.
    // -------------------------------------------------------------------------

    await client.query(
      `
        UPDATE payments
        SET
          status = $1,
          provider_payment_id = COALESCE(
            provider_payment_id,
            $2
          ),
          provider_order_id = COALESCE(
            provider_order_id,
            $3
          ),
          provider_payload = $4::jsonb,
          updated_at = NOW()
        WHERE payment_reference = $5
      `,
      [
        event.status,
        event.providerPaymentId,
        event.providerOrderId,
        JSON.stringify(event.payload),
        event.paymentReference,
      ],
    );

    return {
      processed: true,
      duplicate: false,
      status: event.status,
    };
  });
}

// =============================================================================
// RAZORPAY EVENT IDENTIFICATION
// =============================================================================

/**
 * Generate a stable fallback identifier for Razorpay events
 * when the provider does not supply an event ID.
 *
 * Identical raw payloads produce the same fallback ID.
 *
 * @param {Buffer} rawBody
 */
function getRazorpayEventId(rawBody) {
  return createHash("sha256")
    .update(rawBody)
    .digest("hex");
}

// =============================================================================
// WEBHOOK PROCESSOR
// =============================================================================

/**
 * Process incoming webhook request.
 *
 * @param {Request} request
 * @param {{requestId: string}} context
 */
async function handleWebhook(request, context) {
  const provider = detectProvider(request);

  if (!isProviderConfigured(provider)) {
    throw new HttpError(
      "Payment provider webhook is not configured.",
      HTTP_STATUS.SERVICE_UNAVAILABLE,
      {
        code: ERROR_CODES.INTERNAL_ERROR,
      },
    );
  }

  const rawBody = await readRawBody(request);

  let event;

  if (provider === PROVIDERS.RAZORPAY) {
    verifyRazorpaySignature(
      rawBody,
      request.headers.get("x-razorpay-signature"),
    );

    const parsed = parseWebhookJson(rawBody);

    event = normalizeRazorpayEvent(parsed);

    event.eventId =
      event.eventId ??
      request.headers.get("x-razorpay-event-id") ??
      getRazorpayEventId(rawBody);
  }

  if (provider === PROVIDERS.STRIPE) {
    const stripeEvent = verifyStripeSignature(
      rawBody,
      request.headers.get("stripe-signature"),
    );

    event = normalizeStripeEvent(stripeEvent);
  }

  const result = await processPaymentEvent(event);

  return json({
    success: true,
    service: SERVICE_NAME,
    requestId: context.requestId,
    provider,
    received: true,
    ...result,
  });
}

// =============================================================================
// POST: PAYMENT WEBHOOK
// =============================================================================

/**
 * Receive payment-provider webhook events.
 *
 * POST /api/webhook
 */
export async function POST(request) {
  return withApiHandler(
    request,
    handleWebhook,
  );
}

// =============================================================================
// GET: WEBHOOK HEALTH
// =============================================================================

/**
 * Return safe webhook service health information.
 *
 * Does not expose secrets, keys or database credentials.
 *
 * GET /api/webhook
 */
export async function GET(request) {
  return withApiHandler(
    request,
    async (_request, context) => {
      const providers = {
        razorpay: {
          enabled: RAZORPAY_ENABLED,
          configured: isProviderConfigured(
            PROVIDERS.RAZORPAY,
          ),
        },

        stripe: {
          enabled: STRIPE_ENABLED,
          configured: isProviderConfigured(
            PROVIDERS.STRIPE,
          ),
        },
      };

      const configured =
        Object.values(providers).some(
          (provider) => provider.configured,
        );

      return json({
        success: true,

        service: SERVICE_NAME,

        version: VERSION,

        status: configured
          ? "operational"
          : "configuration_required",

        requestId: context.requestId,

        providers,
      });
    },
  );
}

// =============================================================================
// END OF FILE
// =============================================================================
