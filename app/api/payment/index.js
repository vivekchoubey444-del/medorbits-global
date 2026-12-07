
/**
 * MedOrbits -- Payment Service
 * File: /app/api/payment/index.js
 * Version: 3.0.1
 *
 * Node.js >= 22
 * ES Modules
 * PostgreSQL
 *
 * Supported providers:
 * - Razorpay
 * - Stripe
 *
 * Responsibilities:
 * - Create pending payment records
 * - Validate payment amounts and currencies
 * - Generate unique payment references
 * - Retrieve payment records securely
 * - Retrieve payment status
 *
 * IMPORTANT:
 * This module does not process card details or independently
 * confirm successful payments. Provider verification belongs
 * to the payment routes and webhook handlers.
 */

import { randomUUID } from "node:crypto";

import { query } from "../__lib/db.js";

const SUPPORTED_PROVIDERS = new Set([
  "razorpay",
  "stripe",
  "manual",
]);

const ZERO_DECIMAL_CURRENCIES = new Set([
  "BIF",
  "CLP",
  "DJF",
  "GNF",
  "ISK",
  "JPY",
  "KMF",
  "KRW",
  "PYG",
  "RWF",
  "UGX",
  "VND",
  "VUV",
  "XAF",
  "XOF",
  "XPF",
]);

const THREE_DECIMAL_CURRENCIES = new Set([
  "BHD",
  "JOD",
  "KWD",
  "OMR",
  "TND",
]);

const PAYMENT_STATUSES = new Set([
  "pending",
  "authorized",
  "captured",
  "failed",
  "cancelled",
  "refunded",
  "partially_refunded",
]);

export class PaymentServiceError extends Error {
  constructor(
    message,
    code = "PAYMENT_SERVICE_ERROR",
    statusCode = 400,
  ) {
    super(message);

    this.name = "PaymentServiceError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

/**
 * Validate a positive integer user ID.
 */
function validateUserId(userId) {
  const id = Number(userId);

  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new PaymentServiceError(
      "A valid user ID is required.",
      "INVALID_USER_ID",
      400,
    );
  }

  return id;
}

/**
 * Validate an optional application ID.
 */
function validateApplicationId(applicationId) {
  if (
    applicationId === undefined ||
    applicationId === null
  ) {
    return null;
  }

  const id = Number(applicationId);

  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new PaymentServiceError(
      "Invalid application ID.",
      "INVALID_APPLICATION_ID",
      400,
    );
  }

  return id;
}

/**
 * Determine the currency precision.
 */
export function getCurrencyExponent(currency) {
  const normalized = String(currency || "").toUpperCase();

  if (!/^[A-Z]{3}$/.test(normalized)) {
    throw new PaymentServiceError(
      "A valid three-letter currency code is required.",
      "INVALID_CURRENCY",
      400,
    );
  }

  if (ZERO_DECIMAL_CURRENCIES.has(normalized)) {
    return 0;
  }

  if (THREE_DECIMAL_CURRENCIES.has(normalized)) {
    return 3;
  }

  return 2;
}

/**
 * Validate a decimal payment amount without floating-point
 * arithmetic.
 *
 * Returns a normalized decimal string suitable for PostgreSQL
 * NUMERIC columns.
 */
export function normalizePaymentAmount(amount, currency) {
  const exponent = getCurrencyExponent(currency);

  if (
    typeof amount !== "string" &&
    typeof amount !== "number"
  ) {
    throw new PaymentServiceError(
      "Payment amount must be a decimal number.",
      "INVALID_PAYMENT_AMOUNT",
      400,
    );
  }

  const value = String(amount).trim();

  if (!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value)) {
    throw new PaymentServiceError(
      "Payment amount has an invalid format.",
      "INVALID_PAYMENT_AMOUNT",
      400,
    );
  }

  const [whole, fraction = ""] = value.split(".");

  if (fraction.length > exponent) {
    throw new PaymentServiceError(
      `Currency supports a maximum of ${exponent} decimal places.`,
      "INVALID_AMOUNT_PRECISION",
      400,
    );
  }

  const minorUnits = BigInt(
    whole + fraction.padEnd(exponent, "0"),
  );

  if (minorUnits <= 0n) {
    throw new PaymentServiceError(
      "Payment amount must be greater than zero.",
      "INVALID_PAYMENT_AMOUNT",
      400,
    );
  }

  if (minorUnits > 999999999999999999n) {
    throw new PaymentServiceError(
      "Payment amount exceeds the supported limit.",
      "PAYMENT_AMOUNT_TOO_LARGE",
      400,
    );
  }

  if (exponent === 0) {
    return whole;
  }

  return `${whole}.${fraction.padEnd(exponent, "0")}`;
}

/**
 * Generate a unique, non-guessable payment reference.
 */
export function generatePaymentReference() {
  return `MO-PAY-${randomUUID()}`;
}

/**
 * Validate provider selection.
 */
function validateProvider(provider) {
  if (
    typeof provider !== "string" ||
    !SUPPORTED_PROVIDERS.has(provider)
  ) {
    throw new PaymentServiceError(
      "Unsupported payment provider.",
      "UNSUPPORTED_PAYMENT_PROVIDER",
      400,
    );
  }

  return provider;
}

/**
 * Validate payment description.
 */
function validateDescription(description) {
  if (description === undefined || description === null) {
    return null;
  }

  if (typeof description !== "string") {
    throw new PaymentServiceError(
      "Payment description must be text.",
      "INVALID_PAYMENT_DESCRIPTION",
      400,
    );
  }

  const normalized = description.trim();

  if (normalized.length > 1000) {
    throw new PaymentServiceError(
      "Payment description is too long.",
      "INVALID_PAYMENT_DESCRIPTION",
      400,
    );
  }

  return normalized || null;
}

/**
 * Verify that an application belongs to the requesting user.
 */
async function verifyApplicationOwnership(
  applicationId,
  userId,
) {
  if (applicationId === null) {
    return;
  }

  const result = await query(
    `
      SELECT id
      FROM applications
      WHERE id = $1
        AND user_id = $2
      LIMIT 1
    `,
    [applicationId, userId],
  );

  if (!result.rows?.[0]) {
    throw new PaymentServiceError(
      "Application was not found for this user.",
      "APPLICATION_NOT_FOUND",
      404,
    );
  }
}

/**
 * Create a pending payment record.
 *
 * SECURITY:
 * Call this function only from trusted server-side business
 * logic. Never pass a client-supplied amount directly into it.
 *
 * The caller must calculate the amount from an authorized
 * application fee, invoice, subscription, or approved quote.
 *
 * @param {Object} options
 * @param {number|string} options.userId
 * @param {number|string|null} [options.applicationId]
 * @param {string} options.provider
 * @param {string|number} options.amount
 * @param {string} options.currency
 * @param {string} [options.description]
 */
export async function createPendingPayment({
  userId,
  applicationId = null,
  provider,
  amount,
  currency,
  description = null,
} = {}) {
  const normalizedUserId = validateUserId(userId);

  const normalizedApplicationId =
    validateApplicationId(applicationId);

  const normalizedProvider = validateProvider(provider);

  const normalizedCurrency = String(currency || "")
    .toUpperCase();

  const normalizedAmount = normalizePaymentAmount(
    amount,
    normalizedCurrency,
  );

  if (
    normalizedProvider === "razorpay" &&
    normalizedCurrency !== "INR"
  ) {
    throw new PaymentServiceError(
      "Razorpay payments must use INR.",
      "RAZORPAY_CURRENCY_NOT_SUPPORTED",
      400,
    );
  }

  const normalizedDescription =
    validateDescription(description);

  await verifyApplicationOwnership(
    normalizedApplicationId,
    normalizedUserId,
  );

  const paymentReference = generatePaymentReference();

  const result = await query(
    `
      INSERT INTO payments (
        payment_reference,
        user_id,
        application_id,
        provider,
        amount,
        currency,
        payment_status,
        description,
        created_at,
        updated_at
      )
      VALUES (
        $1, $2, $3, $4, $5, $6,
        'pending', $7, NOW(), NOW()
      )
      RETURNING
        id,
        payment_reference,
        user_id,
        application_id,
        provider,
        amount,
        currency,
        payment_status,
        description,
        created_at
    `,
    [
      paymentReference,
      normalizedUserId,
      normalizedApplicationId,
      normalizedProvider,
      normalizedAmount,
      normalizedCurrency,
      normalizedDescription,
    ],
  );

  const payment = result.rows?.[0];

  if (!payment) {
    throw new PaymentServiceError(
      "Payment record could not be created.",
      "PAYMENT_CREATION_FAILED",
      500,
    );
  }

  return payment;
}

/**
 * Retrieve a payment belonging to a specific user.
 */
export async function getPaymentByReference(
  paymentReference,
  userId,
) {
  const normalizedUserId = validateUserId(userId);

  if (
    typeof paymentReference !== "string" ||
    paymentReference.length > 120 ||
    !/^MO-PAY-[a-f0-9-]{36}$/i.test(paymentReference)
  ) {
    throw new PaymentServiceError(
      "Invalid payment reference.",
      "INVALID_PAYMENT_REFERENCE",
      400,
    );
  }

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
        provider_payment_id,
        description,
        paid_at,
        created_at,
        updated_at
      FROM payments
      WHERE payment_reference = $1
        AND user_id = $2
      LIMIT 1
    `,
    [paymentReference, normalizedUserId],
  );

  const payment = result.rows?.[0];

  if (!payment) {
    throw new PaymentServiceError(
      "Payment was not found.",
      "PAYMENT_NOT_FOUND",
      404,
    );
  }

  return payment;
}

/**
 * Retrieve payment status without exposing provider secrets.
 */
export async function getPaymentStatus(
  paymentReference,
  userId,
) {
  const payment = await getPaymentByReference(
    paymentReference,
    userId,
  );

  return {
    payment_reference: payment.payment_reference,
    provider: payment.provider,
    amount: payment.amount,
    currency: payment.currency,
    status: payment.payment_status,
    paid_at: payment.paid_at,
    created_at: payment.created_at,
  };
}

/**
 * Return payment statistics for an authorized administrator.
 *
 * The calling route must enforce administrator authorization.
 */
export async function getPaymentStatistics() {
  const result = await query(
    `
      SELECT
        provider,
        payment_status,
        currency,
        COUNT(*)::BIGINT AS transaction_count,
        COALESCE(SUM(amount), 0) AS total_amount
      FROM payments
      GROUP BY
        provider,
        payment_status,
        currency
      ORDER BY
        provider,
        payment_status,
        currency
    `,
  );

  return result.rows || [];
}

/**
 * Validate a payment status value.
 */
export function isValidPaymentStatus(status) {
  return PAYMENT_STATUSES.has(status);
}

const paymentService = Object.freeze({
  createPendingPayment,
  getPaymentByReference,
  getPaymentStatus,
  getPaymentStatistics,
  generatePaymentReference,
  normalizePaymentAmount,
  getCurrencyExponent,
  isValidPaymentStatus,
  PaymentServiceError,
});

export default paymentService;
