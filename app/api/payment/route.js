
/**
 * MedOrbits -- Multi-Gateway Payment Routes
 * File: /app/api/payment/route.js
 * Version: 3.0.1
 *
 * Node.js >= 22
 * Express.js
 * PostgreSQL
 *
 * Supported providers:
 * - Razorpay (INR)
 * - Stripe (account-supported currencies)
 *
 * Routes:
 * POST /api/payment/create/razorpay
 * POST /api/payment/verify/razorpay
 * POST /api/payment/create/stripe
 * POST /api/payment/stripe/webhook
 *
 * Authentication:
 * req.user.id must be populated by the application's
 * authentication middleware on checkout and verification routes.
 *
 * IMPORTANT:
 * Stripe webhook must receive the original raw request body.
 */

import { Router } from "express";
import express from "express";

import crypto from "node:crypto";

import Razorpay from "razorpay";
import Stripe from "stripe";

import { query } from "../__lib/db.js";

const router = Router();

const MAX_PAYMENT_REFERENCE_LENGTH = 120;
const MAX_WEBHOOK_BYTES = 1024 * 1024;

const RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID;
const RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET;

const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY;
const STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET;

let razorpayClient;
let stripeClient;

/**
 * Initialize Razorpay only when its credentials exist.
 */
function getRazorpay() {
  if (!RAZORPAY_KEY_ID || !RAZORPAY_KEY_SECRET) {
    throw new Error("Razorpay is not configured.");
  }

  if (!razorpayClient) {
    razorpayClient = new Razorpay({
      key_id: RAZORPAY_KEY_ID,
      key_secret: RAZORPAY_KEY_SECRET,
    });
  }

  return razorpayClient;
}

/**
 * Initialize Stripe only when its secret key exists.
 */
function getStripe() {
  if (!STRIPE_SECRET_KEY) {
    throw new Error("Stripe is not configured.");
  }

  if (!stripeClient) {
    stripeClient = new Stripe(STRIPE_SECRET_KEY);
  }

  return stripeClient;
}

function sendError(res, status, code, message) {
  return res.status(status).json({
    success: false,
    error: {
      code,
      message,
    },
  });
}

function requireAuthentication(req, res, next) {
  const userId = req.user?.id;

  if (
    userId === undefined ||
    userId === null ||
    !Number.isSafeInteger(Number(userId)) ||
    Number(userId) <= 0
  ) {
    return sendError(
      res,
      401,
      "UNAUTHENTICATED",
      "Authentication is required.",
    );
  }

  req.authenticatedUserId = Number(userId);

  return next();
}

function getPaymentReference(req) {
  const reference = req.body?.payment_reference;

  if (
    typeof reference !== "string" ||
    reference.length === 0 ||
    reference.length > MAX_PAYMENT_REFERENCE_LENGTH ||
    !/^[A-Za-z0-9_-]+$/.test(reference)
  ) {
    const error = new Error("Invalid payment reference.");
    error.statusCode = 400;
    error.code = "INVALID_PAYMENT_REFERENCE";
    throw error;
  }

  return reference;
}

/**
 * Convert a decimal database amount into currency minor units.
 * This avoids floating-point arithmetic.
 */
function toMinorUnits(amount, currency) {
  const normalizedCurrency = String(currency).toUpperCase();

  const zeroDecimalCurrencies = new Set([
    "BIF", "CLP", "DJF", "GNF", "ISK",
    "JPY", "KMF", "KRW", "PYG", "RWF",
    "UGX", "VND", "VUV", "XAF", "XOF",
    "XPF",
  ]);

  const threeDecimalCurrencies = new Set([
    "BHD", "JOD", "KWD", "OMR", "TND",
  ]);

  const exponent = zeroDecimalCurrencies.has(normalizedCurrency)
    ? 0
    : threeDecimalCurrencies.has(normalizedCurrency)
      ? 3
      : 2;

  const value = String(amount);

  if (!/^\d+(?:\.\d+)?$/.test(value)) {
    throw new Error("Invalid payment amount in database.");
  }

  const [whole, fraction = ""] = value.split(".");

  if (fraction.length > exponent) {
    throw new Error(
      "Payment amount has unsupported currency precision.",
    );
  }

  const minorString = whole + fraction.padEnd(exponent, "0");

  const minorAmount = BigInt(minorString);

  if (
    minorAmount <= 0n ||
    minorAmount > BigInt(Number.MAX_SAFE_INTEGER)
  ) {
    throw new Error("Payment amount is outside the supported range.");
  }

  return Number(minorAmount);
}

/**
 * Retrieve a pending payment using its server-generated reference.
 * The amount and currency always come from PostgreSQL.
 */
async function getPendingPayment(reference, userId, provider) {
  const result = await query(
    `
      SELECT
        id,
        payment_reference,
        user_id,
        application_id,
        provider,
        amount,
        currency,
        payment_status,
        provider_order_id,
        provider_payment_id
      FROM payments
      WHERE payment_reference = $1
        AND user_id = $2
      LIMIT 1
    `,
    [reference, userId],
  );

  const payment = result.rows?.[0];

  if (!payment) {
    const error = new Error("Payment record was not found.");
    error.statusCode = 404;
    error.code = "PAYMENT_NOT_FOUND";
    throw error;
  }

  if (payment.provider !== provider) {
    const error = new Error("Payment provider does not match.");
    error.statusCode = 409;
    error.code = "PAYMENT_PROVIDER_MISMATCH";
    throw error;
  }

  if (payment.payment_status !== "pending") {
    const error = new Error("Payment is not pending.");
    error.statusCode = 409;
    error.code = "PAYMENT_NOT_PENDING";
    throw error;
  }

  return payment;
}

function safeEqualHex(first, second) {
  if (
    typeof first !== "string" ||
    typeof second !== "string" ||
    !/^[a-f0-9]{64}$/i.test(first) ||
    !/^[a-f0-9]{64}$/i.test(second)
  ) {
    return false;
  }

  const firstBuffer = Buffer.from(first, "hex");
  const secondBuffer = Buffer.from(second, "hex");

  return (
    firstBuffer.length === secondBuffer.length &&
    crypto.timingSafeEqual(firstBuffer, secondBuffer)
  );
}

function handleRouteError(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  const status = Number.isInteger(error.statusCode)
    ? error.statusCode
    : 500;

  if (status >= 500) {
    // Do not log credentials, request bodies, payment signatures,
    // card details, or complete provider responses.
    console.error("[MedOrbits Payment API]", {
      route: req.originalUrl,
      error: error.message,
      code: error.code || "PAYMENT_INTERNAL_ERROR",
    });
  }

  return sendError(
    res,
    status,
    error.code || "PAYMENT_ERROR",
    status >= 500
      ? "The payment operation could not be completed."
      : error.message,
  );
}

/**
 * ------------------------------------------------------------
 * 1. Create Razorpay order
 * POST /api/payment/create/razorpay
 * ------------------------------------------------------------
 */
router.post(
  "/create/razorpay",
  requireAuthentication,
  async (req, res, next) => {
    try {
      const reference = getPaymentReference(req);

      const payment = await getPendingPayment(
        reference,
        req.authenticatedUserId,
        "razorpay",
      );

      if (String(payment.currency).toUpperCase() !== "INR") {
        return sendError(
          res,
          400,
          "UNSUPPORTED_CURRENCY",
          "Razorpay checkout is configured for INR payments only.",
        );
      }

      const amount = toMinorUnits(
        payment.amount,
        payment.currency,
      );

      const razorpay = getRazorpay();

      let order;

      if (payment.provider_order_id) {
        order = await razorpay.orders.fetch(
          payment.provider_order_id,
        );

        if (
          order.amount !== amount ||
          order.currency !== "INR"
        ) {
          throw new Error(
            "Existing Razorpay order does not match the payment record.",
          );
        }
      } else {
        order = await razorpay.orders.create({
          amount,
          currency: "INR",
          receipt: String(payment.payment_reference).slice(0, 40),
          notes: {
            payment_reference: payment.payment_reference,
          },
        });

        await query(
          `
            UPDATE payments
            SET provider_order_id = $1,
                updated_at = NOW()
            WHERE id = $2
              AND payment_status = 'pending'
          `,
          [order.id, payment.id],
        );
      }

      return res.status(201).json({
        success: true,
        message: "Razorpay order created.",
        data: {
          provider: "razorpay",
          key_id: RAZORPAY_KEY_ID,
          payment_reference: payment.payment_reference,
          order_id: order.id,
          amount: order.amount,
          currency: order.currency,
        },
      });
    } catch (error) {
      return handleRouteError(error, req, res, next);
    }
  },
);

/**
 * ------------------------------------------------------------
 * 2. Verify Razorpay payment
 * POST /api/payment/verify/razorpay
 *
 * The server retrieves the stored order ID.
 * It does not trust a client-supplied order ID for signature
 * verification.
 * ------------------------------------------------------------
 */
router.post(
  "/verify/razorpay",
  requireAuthentication,
  async (req, res, next) => {
    try {
      const reference = getPaymentReference(req);

      const paymentId = req.body?.razorpay_payment_id;
      const suppliedOrderId = req.body?.razorpay_order_id;
      const suppliedSignature = req.body?.razorpay_signature;

      if (
        typeof paymentId !== "string" ||
        typeof suppliedOrderId !== "string" ||
        typeof suppliedSignature !== "string"
      ) {
        return sendError(
          res,
          400,
          "INVALID_PAYMENT_RESPONSE",
          "Required Razorpay verification fields are missing.",
        );
      }

      const payment = await getPendingPayment(
        reference,
        req.authenticatedUserId,
        "razorpay",
      );

      if (
        !payment.provider_order_id ||
        payment.provider_order_id !== suppliedOrderId
      ) {
        return sendError(
          res,
          400,
          "ORDER_MISMATCH",
          "The submitted order does not match the stored order.",
        );
      }

      const expectedSignature = crypto
        .createHmac("sha256", RAZORPAY_KEY_SECRET || "")
        .update(`${payment.provider_order_id}|${paymentId}`)
        .digest("hex");

      if (!safeEqualHex(expectedSignature, suppliedSignature)) {
        return sendError(
          res,
          400,
          "INVALID_PAYMENT_SIGNATURE",
          "Razorpay payment signature verification failed.",
        );
      }

      const razorpay = getRazorpay();

      const providerPayment = await razorpay.payments.fetch(paymentId);

      const expectedAmount = toMinorUnits(
        payment.amount,
        payment.currency,
      );

      if (
        providerPayment.order_id !== payment.provider_order_id ||
        providerPayment.amount !== expectedAmount ||
        providerPayment.currency !== "INR"
      ) {
        return sendError(
          res,
          400,
          "PAYMENT_DETAILS_MISMATCH",
          "Payment details do not match the stored order.",
        );
      }

      if (providerPayment.status !== "captured") {
        return sendError(
          res,
          409,
          "PAYMENT_NOT_CAPTURED",
          "Payment has not been captured. Do not treat it as successful.",
        );
      }

      const updated = await query(
        `
          UPDATE payments
          SET provider_payment_id = $1,
              payment_status = 'captured',
              paid_at = NOW(),
              updated_at = NOW()
          WHERE id = $2
            AND payment_status = 'pending'
            AND provider_order_id = $3
          RETURNING id, payment_reference, payment_status, paid_at
        `,
        [
          paymentId,
          payment.id,
          payment.provider_order_id,
        ],
      );

      if (!updated.rows?.[0]) {
        return sendError(
          res,
          409,
          "PAYMENT_STATE_CHANGED",
          "Payment state changed. Check the current payment status.",
        );
      }

      return res.status(200).json({
        success: true,
        message: "Razorpay payment verified and captured.",
        data: updated.rows[0],
      });
    } catch (error) {
      return handleRouteError(error, req, res, next);
    }
  },
);

/**
 * ------------------------------------------------------------
 * 3. Create Stripe PaymentIntent
 * POST /api/payment/create/stripe
 * ------------------------------------------------------------
 */
router.post(
  "/create/stripe",
  requireAuthentication,
  async (req, res, next) => {
    try {
      const reference = getPaymentReference(req);

      const payment = await getPendingPayment(
        reference,
        req.authenticatedUserId,
        "stripe",
      );

      const currency = String(payment.currency).toLowerCase();

      if (!/^[a-z]{3}$/.test(currency)) {
        return sendError(
          res,
          400,
          "INVALID_CURRENCY",
          "Payment currency is invalid.",
        );
      }

      const amount = toMinorUnits(
        payment.amount,
        currency,
      );

      const stripe = getStripe();

      let intent;

      if (payment.provider_payment_id) {
        intent = await stripe.paymentIntents.retrieve(
          payment.provider_payment_id,
        );

        if (
          intent.amount !== amount ||
          intent.currency !== currency
        ) {
          throw new Error(
            "Existing Stripe PaymentIntent does not match the payment record.",
          );
        }
      } else {
        intent = await stripe.paymentIntents.create(
          {
            amount,
            currency,
            automatic_payment_methods: {
              enabled: true,
            },
            metadata: {
              payment_reference: payment.payment_reference,
              user_id: String(payment.user_id),
              application_id: payment.application_id
                ? String(payment.application_id)
                : "",
            },
          },
          {
            idempotencyKey: `medorbits-${payment.payment_reference}`,
          },
        );

        await query(
          `
            UPDATE payments
            SET provider_payment_id = $1,
                updated_at = NOW()
            WHERE id = $2
              AND payment_status = 'pending'
          `,
          [intent.id, payment.id],
        );
      }

      if (!intent.client_secret) {
        throw new Error(
          "Stripe did not return a PaymentIntent client secret.",
        );
      }

      return res.status(201).json({
        success: true,
        message: "Stripe PaymentIntent created.",
        data: {
          provider: "stripe",
          payment_reference: payment.payment_reference,
          payment_intent_id: intent.id,
          client_secret: intent.client_secret,
          amount: intent.amount,
          currency: intent.currency,
          publishable_key: process.env.STRIPE_PUBLISHABLE_KEY || null,
        },
      });
    } catch (error) {
      return handleRouteError(error, req, res, next);
    }
  },
);

/**
 * ------------------------------------------------------------
 * 4. Stripe webhook
 * POST /api/payment/stripe/webhook
 *
 * This route intentionally does not require user authentication.
 * Stripe authenticates the request using its webhook signature.
 *
 * The original raw body is required.
 * ------------------------------------------------------------
 */
router.post(
  "/stripe/webhook",
  express.raw({
    type: "application/json",
    limit: MAX_WEBHOOK_BYTES,
  }),
  async (req, res) => {
    let event;

    try {
      if (!STRIPE_WEBHOOK_SECRET) {
        throw new Error("Stripe webhook is not configured.");
      }

      const signature = req.headers["stripe-signature"];

      if (
        typeof signature !== "string" ||
        !Buffer.isBuffer(req.body)
      ) {
        return sendError(
          res,
          400,
          "INVALID_WEBHOOK_REQUEST",
          "A valid raw Stripe webhook request is required.",
        );
      }

      const stripe = getStripe();

      event = stripe.webhooks.constructEvent(
        req.body,
        signature,
        STRIPE_WEBHOOK_SECRET,
      );
    } catch (error) {
      console.error("[MedOrbits Stripe Webhook] Signature verification failed.");

      return sendError(
        res,
        400,
        "INVALID_STRIPE_SIGNATURE",
        "Stripe webhook signature verification failed.",
      );
    }

    try {
      const supportedEvents = new Set([
        "payment_intent.succeeded",
        "payment_intent.payment_failed",
        "payment_intent.canceled",
      ]);

      if (!supportedEvents.has(event.type)) {
        return res.status(200).json({
          success: true,
          received: true,
          ignored: true,
        });
      }

      const intent = event.data.object;
      const reference = intent.metadata?.payment_reference;

      if (
        typeof reference !== "string" ||
        reference.length === 0
      ) {
        return sendError(
          res,
          400,
          "MISSING_PAYMENT_REFERENCE",
          "Payment reference is missing from the Stripe event.",
        );
      }

      const statusByEvent = {
        "payment_intent.succeeded": "captured",
        "payment_intent.payment_failed": "failed",
        "payment_intent.canceled": "cancelled",
      };

      const newStatus = statusByEvent[event.type];

      const updated = await query(
        `
          UPDATE payments
          SET payment_status = $1,
              paid_at = CASE
                WHEN $1 = 'captured' THEN NOW()
                ELSE paid_at
              END,
              updated_at = NOW()
          WHERE payment_reference = $2
            AND provider = 'stripe'
            AND provider_payment_id = $3
            AND payment_status = 'pending'
          RETURNING id, payment_reference, payment_status
        `,
        [
          newStatus,
          reference,
          intent.id,
        ],
      );

      /*
       * A repeated webhook is safe: Stripe can retry events.
       * A zero-row update can mean that the event was already
       * processed or that the payment is no longer pending.
       */
      return res.status(200).json({
        success: true,
        received: true,
        updated: Boolean(updated.rows?.[0]),
      });
    } catch (error) {
      console.error("[MedOrbits Stripe Webhook] Processing failed:", {
        eventId: event.id,
        eventType: event.type,
        message: error.message,
      });

      /*
       * Return a failure status so Stripe can retry transient
       * processing failures.
       */
      return res.status(500).json({
        success: false,
        error: {
          code: "WEBHOOK_PROCESSING_FAILED",
          message: "Webhook processing failed.",
        },
      });
    }
  },
);

export default router;
