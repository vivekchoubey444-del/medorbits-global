/**
 * MedOrbits Global -- Payment API
 * File: /apps/api/payment/index.js
 * Version: 3.0.0
 *
 * Route: POST /api/payment
 *
 * Responsibilities:
 * - Validate checkout requests.
 * - Load authoritative product pricing.
 * - Create pending payment records.
 * - Generate provider checkout sessions.
 * - Support idempotency keys.
 *
 * Webhook verification and payment confirmation must be handled
 * separately by provider-specific webhook endpoints.
 */

import { randomUUID } from "node:crypto";
import * as HTTP from "../_lib/http.js";
import { query } from "../_lib/db.js";
import {
  AppError,
  errorHandler,
  sendSuccess,
} from "../_lib/errors.js";

const CONFIG = Object.freeze({
  PROVIDERS: ["stripe", "razorpay"],
  MAX_AMOUNT_MINOR: 100000000,
  MAX_EMAIL_LENGTH: 254,
  MAX_NAME_LENGTH: 100,
  IDEMPOTENCY_PATTERN: /^[a-zA-Z0-9_-]{16,100}$/,
});

function validateInput(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new AppError("Invalid payment request.", 400, "INVALID_BODY");
  }

  const allowed = ["productId", "provider", "customerEmail", "customerName", "leadId"];

  if (Object.keys(body).some((key) => !allowed.includes(key))) {
    throw new AppError("Unsupported payment fields.", 400, "UNKNOWN_FIELDS");
  }

  const productId = String(body.productId || "").trim();
  const provider = String(body.provider || "").toLowerCase();
  const customerEmail = String(body.customerEmail || "").trim().toLowerCase();
  const customerName = String(body.customerName || "").trim();
  const leadId = body.leadId == null ? null : String(body.leadId).trim();

  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(productId)) {
    throw new AppError("A valid product ID is required.", 400, "INVALID_PRODUCT");
  }

  if (!CONFIG.PROVIDERS.includes(provider)) {
    throw new AppError("Unsupported payment provider.", 400, "INVALID_PROVIDER");
  }

  if (
    customerEmail.length > CONFIG.MAX_EMAIL_LENGTH ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)
  ) {
    throw new AppError("A valid customer email is required.", 400, "INVALID_EMAIL");
  }

  if (
    customerName.length < 2 ||
    customerName.length > CONFIG.MAX_NAME_LENGTH
  ) {
    throw new AppError("A valid customer name is required.", 400, "INVALID_NAME");
  }

  if (leadId && !/^[a-zA-Z0-9_-]{1,80}$/.test(leadId)) {
    throw new AppError("Invalid lead reference.", 400, "INVALID_LEAD_ID");
  }

  return {
    productId,
    provider,
    customerEmail,
    customerName,
    leadId,
  };
}

function getIdempotencyKey(req) {
  const value = req.headers?.["idempotency-key"];

  if (
    typeof value !== "string" ||
    !CONFIG.IDEMPOTENCY_PATTERN.test(value)
  ) {
    throw new AppError(
      "A valid Idempotency-Key header is required.",
      400,
      "INVALID_IDEMPOTENCY_KEY"
    );
  }

  return value;
}

function getPaymentAdapter(provider) {
  const adapters = globalThis.__MEDORBITS_PAYMENTS__;
  const adapter = adapters?.[provider];

  if (!adapter || typeof adapter.createCheckout !== "function") {
    throw new AppError(
      "Payment service is temporarily unavailable.",
      503,
      "PAYMENT_PROVIDER_UNAVAILABLE"
    );
  }

  return adapter;
}

function validateCheckoutResult(result) {
  if (
    !result ||
    typeof result.providerPaymentId !== "string" ||
    !result.providerPaymentId ||
    typeof result.checkoutUrl !== "string"
  ) {
    throw new AppError(
      "Payment provider returned an invalid checkout response.",
      502,
      "INVALID_PROVIDER_RESPONSE"
    );
  }

  let url;

  try {
    url = new URL(result.checkoutUrl);
  } catch {
    throw new AppError(
      "Payment provider returned an invalid checkout URL.",
      502,
      "INVALID_CHECKOUT_URL"
    );
  }

  if (url.protocol !== "https:") {
    throw new AppError(
      "Insecure checkout URL rejected.",
      502,
      "INSECURE_CHECKOUT_URL"
    );
  }

  return {
    providerPaymentId: result.providerPaymentId,
    checkoutUrl: url.toString(),
  };
}

export default async function paymentHandler(req, res) {
  let paymentId = null;

  try {
    HTTP.prepareRequest(req, res);

    if (!HTTP.requireMethod(req, res, ["POST"])) return;

    const body = await HTTP.readJson(req);
    const input = validateInput(body);
    const idempotencyKey = getIdempotencyKey(req);

    // Return an existing checkout for a previously processed key.
    const existing = await query(
      `SELECT id, status, checkout_url, provider_payment_id, expires_at
       FROM payment_orders
       WHERE idempotency_key = $1
       LIMIT 1`,
      [idempotencyKey]
    );

    if (existing.rows?.length) {
      const previous = existing.rows[0];

      if (
        previous.checkout_url &&
        previous.status === "pending" &&
        previous.expires_at &&
        new Date(previous.expires_at).getTime() > Date.now()
      ) {
        return sendSuccess(
          res,
          {
            paymentId: String(previous.id),
            status: previous.status,
            checkoutUrl: previous.checkout_url,
            expiresAt: previous.expires_at,
          },
          "Existing checkout session retrieved.",
          200
        );
      }

      throw new AppError(
        "This idempotency key has already been used.",
        409,
        "IDEMPOTENCY_CONFLICT"
      );
    }

    // Product price and currency must come from the trusted database.
    const productResult = await query(
      `SELECT id, name, amount_minor, currency
       FROM payment_products
       WHERE id = $1
         AND is_active = TRUE
       LIMIT 1`,
      [input.productId]
    );

    const product = productResult.rows?.[0];

    if (!product) {
      throw new AppError("Payment product not found.", 404, "PRODUCT_NOT_FOUND");
    }

    const amountMinor = Number(product.amount_minor);
    const currency = String(product.currency || "").toUpperCase();

    if (
      !Number.isSafeInteger(amountMinor) ||
      amountMinor <= 0 ||
      amountMinor > CONFIG.MAX_AMOUNT_MINOR ||
      !/^[A-Z]{3}$/.test(currency)
    ) {
      throw new AppError(
        "Product payment configuration is invalid.",
        500,
        "INVALID_PRODUCT_PRICING"
      );
    }

    const paymentIdCandidate = randomUUID();

    const inserted = await query(
      `INSERT INTO payment_orders (
         id,
         product_id,
         customer_name,
         customer_email,
         lead_id,
         provider,
         amount_minor,
         currency,
         status,
         idempotency_key,
         created_at,
         updated_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'creating', $9, NOW(), NOW())
       ON CONFLICT (idempotency_key) DO NOTHING
       RETURNING id`,
      [
        paymentIdCandidate,
        product.id,
        input.customerName,
        input.customerEmail,
        input.leadId,
        input.provider,
        amountMinor,
        currency,
        idempotencyKey,
      ]
    );

    if (!inserted.rows?.length) {
      throw new AppError(
        "A checkout request with this key is already being processed.",
        409,
        "IDEMPOTENCY_CONFLICT"
      );
    }

    paymentId = String(inserted.rows[0].id);

    const adapter = getPaymentAdapter(input.provider);

    const providerResult = await adapter.createCheckout({
      paymentId,
      idempotencyKey,
      amountMinor,
      currency,
      customer: {
        name: input.customerName,
        email: input.customerEmail,
      },
      product: {
        id: String(product.id),
        name: String(product.name),
      },
    });

    const checkout = validateCheckoutResult(providerResult);

    const expiresAt = providerResult.expiresAt
      ? new Date(providerResult.expiresAt)
      : new Date(Date.now() + 15 * 60 * 1000);

    if (Number.isNaN(expiresAt.getTime()) || expiresAt <= new Date()) {
      throw new AppError(
        "Payment provider returned an invalid expiry time.",
        502,
        "INVALID_CHECKOUT_EXPIRY"
      );
    }

    await query(
      `UPDATE payment_orders
       SET provider_payment_id = $1,
           checkout_url = $2,
           status = 'pending',
           expires_at = $3,
           updated_at = NOW()
       WHERE id = $4
         AND status = 'creating'`,
      [
        checkout.providerPaymentId,
        checkout.checkoutUrl,
        expiresAt,
        paymentId,
      ]
    );

    return sendSuccess(
      res,
      {
        paymentId,
        provider: input.provider,
        amountMinor,
        currency,
        status: "pending",
        checkoutUrl: checkout.checkoutUrl,
        expiresAt: expiresAt.toISOString(),
      },
      "Payment checkout created successfully.",
      201
    );
  } catch (error) {
    if (paymentId) {
      try {
        await query(
          `UPDATE payment_orders
           SET status = 'failed',
               updated_at = NOW()
           WHERE id = $1
             AND status = 'creating'`,
          [paymentId]
        );
      } catch {
        // Preserve the original error; reconcile incomplete orders separately.
      }
    }

    return errorHandler(error, req, res);
  }
}
