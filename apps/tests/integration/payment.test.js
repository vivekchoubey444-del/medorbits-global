/**
 * MedOrbits Global -- Payment API Integration Tests
 * File: /apps/tests/integration/payment.test.js
 * Version: 3.0.0
 *
 * Endpoint:
 *   POST /api/payment
 *
 * Run:
 *   node --test apps/tests/integration/payment.test.js
 *
 * Environment:
 *   TEST_API_BASE_URL
 *   TEST_DATABASE_URL
 *   TEST_PAYMENT_AUTH_TOKEN
 *
 * Requirements:
 *   - Dedicated PostgreSQL test database.
 *   - Running MedOrbits API server.
 *   - Test-only Stripe/Razorpay adapters.
 *   - Payment database migrations applied.
 *
 * Never use production payment credentials.
 */

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";

const { Pool } = pg;

const BASE_URL = (
  process.env.TEST_API_BASE_URL || "http://localhost:3000"
).replace(/\/+$/, "");

const DATABASE_URL = process.env.TEST_DATABASE_URL;
const AUTH_TOKEN = process.env.TEST_PAYMENT_AUTH_TOKEN;
const TIMEOUT_MS = 20000;

let pool;
let productId;
let createdPaymentIds = [];

const TEST_PRODUCT_PRICE = 150000; // ₹1,500.00 in paise
const TEST_CURRENCY = "INR";

function createIdempotencyKey() {
  return `test-${randomUUID()}`;
}

function createPayment(overrides = {}) {
  return {
    productId,
    provider: "razorpay",
    customerEmail: `payment-${randomUUID()}@example.com`,
    customerName: "Payment Integration User",
    ...overrides,
  };
}

async function submitPayment(body, idempotencyKey = createIdempotencyKey()) {
  return fetch(`${BASE_URL}/api/payment`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
      ...(AUTH_TOKEN
        ? { Authorization: `Bearer ${AUTH_TOKEN}` }
        : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    redirect: "manual",
  });
}

async function readJson(response) {
  assert.match(
    response.headers.get("content-type") || "",
    /application\/json/i
  );

  return response.json();
}

async function getPayment(id) {
  const result = await pool.query(
    "SELECT * FROM payment_orders WHERE id = $1",
    [id]
  );

  return result.rows[0] || null;
}

async function createProduct(overrides = {}) {
  const id = `test-product-${randomUUID()}`;

  await pool.query(
    `INSERT INTO payment_products (
       id, name, amount_minor, currency, is_active
     )
     VALUES ($1, $2, $3, $4, $5)`,
    [
      id,
      "MedOrbits Test Admission Guidance",
      TEST_PRODUCT_PRICE,
      TEST_CURRENCY,
      true,
    ]
  );

  return id;
}

before(async () => {
  if (!DATABASE_URL) {
    throw new Error("TEST_DATABASE_URL is required.");
  }

  if (!AUTH_TOKEN) {
    throw new Error("TEST_PAYMENT_AUTH_TOKEN is required.");
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("Payment integration tests are disabled in production.");
  }

  pool = new Pool({
    connectionString: DATABASE_URL,
    max: 3,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 5000,
  });

  await pool.query("SELECT 1");

  await pool.query(
    `SELECT id, product_id, amount_minor, status, idempotency_key
     FROM payment_orders
     LIMIT 0`
  );

  await pool.query(
    `SELECT id, amount_minor, currency, is_active
     FROM payment_products
     LIMIT 0`
  );

  productId = await createProduct();
});

after(async () => {
  if (!pool) return;

  if (createdPaymentIds.length) {
    await pool.query(
      "DELETE FROM payment_orders WHERE id = ANY($1::uuid[])",
      [createdPaymentIds]
    );
  }

  if (productId) {
    await pool.query(
      "DELETE FROM payment_products WHERE id = $1",
      [productId]
    );
  }

  await pool.end();
});

test("creates a valid Razorpay checkout", async () => {
  const response = await submitPayment(createPayment());

  assert.equal(response.status, 201);

  const payload = await readJson(response);

  assert.equal(payload.success, true);
  assert.ok(payload.data.paymentId);
  assert.equal(payload.data.provider, "razorpay");
  assert.equal(payload.data.status, "pending");
  assert.match(payload.data.checkoutUrl, /^https:\/\//);
  assert.equal(payload.data.amountMinor, TEST_PRODUCT_PRICE);
  assert.equal(payload.data.currency, TEST_CURRENCY);
  assert.ok(payload.data.expiresAt);

  createdPaymentIds.push(payload.data.paymentId);
});

test("creates a valid Stripe checkout", async () => {
  const response = await submitPayment(
    createPayment({ provider: "stripe" })
  );

  assert.equal(response.status, 201);

  const payload = await readJson(response);

  assert.equal(payload.success, true);
  assert.equal(payload.data.provider, "stripe");
  assert.match(payload.data.checkoutUrl, /^https:\/\//);

  createdPaymentIds.push(payload.data.paymentId);
});

test("persists pending payment orders", async () => {
  const response = await submitPayment(createPayment());
  const payload = await readJson(response);

  assert.equal(response.status, 201);

  const saved = await getPayment(payload.data.paymentId);

  assert.ok(saved);
  assert.equal(saved.status, "pending");
  assert.equal(saved.amount_minor, String(TEST_PRODUCT_PRICE));
  assert.equal(saved.currency, TEST_CURRENCY);
  assert.equal(saved.provider, "razorpay");

  createdPaymentIds.push(payload.data.paymentId);
});

test("does not accept client-supplied payment amounts", async () => {
  const response = await submitPayment(
    createPayment({
      amount: 1,
      amountMinor: 1,
      currency: "USD",
    })
  );

  assert.equal(response.status, 400);
});

test("uses database pricing instead of client input", async () => {
  const response = await submitPayment(
    createPayment({
      amount: 1,
      price: 1,
    })
  );

  assert.equal(response.status, 400);
});

test("rejects missing product IDs", async () => {
  const payment = createPayment();
  delete payment.productId;

  const response = await submitPayment(payment);

  assert.equal(response.status, 400);
});

test("rejects invalid product IDs", async () => {
  const response = await submitPayment(
    createPayment({ productId: "../private" })
  );

  assert.equal(response.status, 400);
});

test("rejects nonexistent products", async () => {
  const response = await submitPayment(
    createPayment({ productId: `missing-${randomUUID()}` })
  );

  assert.equal(response.status, 404);
});

test("rejects unsupported payment providers", async () => {
  const response = await submitPayment(
    createPayment({ provider: "unsupported" })
  );

  assert.equal(response.status, 400);
});

test("rejects invalid email addresses", async () => {
  const response = await submitPayment(
    createPayment({ customerEmail: "invalid-email" })
  );

  assert.equal(response.status, 400);
});

test("rejects missing customer names", async () => {
  const payment = createPayment();
  delete payment.customerName;

  const response = await submitPayment(payment);

  assert.equal(response.status, 400);
});

test("rejects unknown request properties", async () => {
  const response = await submitPayment(
    createPayment({ isAdmin: true })
  );

  assert.equal(response.status, 400);
});

test("requires an idempotency key", async () => {
  const response = await fetch(`${BASE_URL}/api/payment`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(AUTH_TOKEN
        ? { Authorization: `Bearer ${AUTH_TOKEN}` }
        : {}),
    },
    body: JSON.stringify(createPayment()),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  assert.equal(response.status, 400);
});

test("rejects malformed idempotency keys", async () => {
  const response = await submitPayment(
    createPayment(),
    "invalid"
  );

  assert.equal(response.status, 400);
});

test("returns the existing checkout for a repeated idempotency key", async () => {
  const key = createIdempotencyKey();
  const payment = createPayment();

  const first = await submitPayment(payment, key);
  const firstPayload = await readJson(first);

  assert.equal(first.status, 201);

  const second = await submitPayment(payment, key);
  const secondPayload = await readJson(second);

  assert.equal(second.status, 200);
  assert.equal(
    secondPayload.data.paymentId,
    firstPayload.data.paymentId
  );

  assert.equal(
    secondPayload.data.checkoutUrl,
    firstPayload.data.checkoutUrl
  );

  createdPaymentIds.push(firstPayload.data.paymentId);
});

test("rejects reuse of an idempotency key for a different checkout", async () => {
  const key = createIdempotencyKey();

  const first = await submitPayment(
    createPayment(),
    key
  );

  const firstPayload = await readJson(first);

  assert.equal(first.status, 201);

  const second = await submitPayment(
    createPayment({ provider: "stripe" }),
    key
  );

  assert.equal(second.status, 409);

  createdPaymentIds.push(firstPayload.data.paymentId);
});

test("rejects inactive payment products", async () => {
  const inactiveId = await createProduct();

  await pool.query(
    "UPDATE payment_products SET is_active = FALSE WHERE id = $1",
    [inactiveId]
  );

  try {
    const response = await submitPayment(
      createPayment({ productId: inactiveId })
    );

    assert.equal(response.status, 404);
  } finally {
    await pool.query(
      "DELETE FROM payment_products WHERE id = $1",
      [inactiveId]
    );
  }
});

test("rejects unsupported HTTP methods", async () => {
  const response = await fetch(`${BASE_URL}/api/payment`, {
    method: "GET",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  assert.equal(response.status, 405);
});

test("rejects malformed JSON", async () => {
  const response = await fetch(`${BASE_URL}/api/payment`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": createIdempotencyKey(),
      Authorization: `Bearer ${AUTH_TOKEN}`,
    },
    body: '{"productId":',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  assert.equal(response.status, 400);
});

test("does not expose payment provider secrets", async () => {
  const response = await submitPayment(createPayment());
  const payload = await readJson(response);

  const serialized = JSON.stringify(payload);

  assert.equal(serialized.includes("RAZORPAY_KEY_SECRET"), false);
  assert.equal(serialized.includes("STRIPE_SECRET_KEY"), false);
  assert.equal(serialized.includes("sk_live_"), false);

  if (response.status === 201) {
    createdPaymentIds.push(payload.data.paymentId);
  }
});

test("does not expose database connection details", async () => {
  const response = await submitPayment(createPayment());
  const payload = await readJson(response);

  assert.equal(
    JSON.stringify(payload).includes(DATABASE_URL),
    false
  );

  if (response.status === 201) {
    createdPaymentIds.push(payload.data.paymentId);
  }
});

test("checkout responses use no-store cache policy", async () => {
  const response = await submitPayment(createPayment());

  assert.match(
    response.headers.get("cache-control") || "",
    /no-store/i
  );

  if (response.status === 201) {
    const payload = await readJson(response);
    createdPaymentIds.push(payload.data.paymentId);
  }
});
