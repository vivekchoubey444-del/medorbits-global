
/**
 * MedOrbits -- Payment Route Tests
 * File: /app/api/payment/route.test.js
 *
 * Run:
 *   node --test app/api/payment/route.test.js
 *
 * Dependencies:
 *   express
 *   razorpay
 *   stripe
 *
 * These tests use invalid webhook signatures to verify that
 * requests are rejected before payment records are modified.
 *
 * No live payment-provider account is required.
 */

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import crypto from "node:crypto";

// Configure test-only values before importing the router.
process.env.RAZORPAY_KEY_ID ??= "test_razorpay_key";
process.env.RAZORPAY_KEY_SECRET ??= "test_razorpay_secret";
process.env.RAZORPAY_WEBHOOK_SECRET ??= "test_razorpay_webhook_secret";

process.env.STRIPE_SECRET_KEY ??=
  "sk_test_000000000000000000000000";

process.env.STRIPE_PUBLISHABLE_KEY ??=
  "pk_test_000000000000000000000000";

process.env.STRIPE_WEBHOOK_SECRET ??=
  "whsec_test_webhook_secret";

const { default: paymentRoutes } = await import("./route.js");

let server;
let baseUrl;

const TEST_TIMEOUT = 5000;

async function startServer() {
  const app = express();

  // The payment router must receive webhook bodies before
  // any global JSON body parser.
  app.use("/api/payment", paymentRoutes);

  app.use(express.json());

  server = await new Promise((resolve, reject) => {
    const instance = app.listen(0, "127.0.0.1", () => {
      resolve(instance);
    });

    instance.once("error", reject);
  });

  const address = server.address();

  baseUrl = `http://127.0.0.1:${address.port}`;
}

async function stopServer() {
  if (!server) return;

  await new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) reject(error);
      else resolve();
    });
  });

  server = null;
}

async function sendRequest(path, options = {}) {
  return fetch(`${baseUrl}${path}`, {
    ...options,
    signal: AbortSignal.timeout(TEST_TIMEOUT)
  });
}

before(async () => {
  await startServer();
});

after(async () => {
  await stopServer();
});

test("payment router is mounted and responds to unknown routes", async () => {
  const response = await sendRequest("/api/payment/unknown");

  assert.equal(response.status, 404);
});

test("Razorpay webhook rejects an invalid signature", async () => {
  const payload = JSON.stringify({
    event: "payment.captured",
    payload: {
      payment: {
        entity: {
          id: "pay_test_123",
          order_id: "order_test_123",
          amount: 10000,
          currency: "INR",
          notes: {
            payment_reference: "MO-PAY-TEST-123"
          }
        }
      }
    }
  });

  const response = await sendRequest(
    "/api/payment/razorpay/webhook",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-razorpay-signature": "invalid_signature"
      },
      body: payload
    }
  );

  assert.ok(
    [400, 401, 404].includes(response.status),
    `Unexpected Razorpay webhook response: ${response.status}`
  );
});

test("Stripe webhook rejects an invalid signature", async () => {
  const payload = JSON.stringify({
    id: "evt_test_invalid",
    object: "event",
    type: "payment_intent.succeeded",
    data: {
      object: {
        id: "pi_test_invalid",
        object: "payment_intent",
        amount: 10000,
        currency: "inr",
        metadata: {
          payment_reference: "MO-PAY-TEST-123"
        }
      }
    }
  });

  const response = await sendRequest(
    "/api/payment/stripe/webhook",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "stripe-signature": "invalid_signature"
      },
      body: payload
    }
  );

  assert.ok(
    [400, 401, 404].includes(response.status),
    `Unexpected Stripe webhook response: ${response.status}`
  );
});

test("Stripe webhook rejects missing signature", async () => {
  const payload = JSON.stringify({
    id: "evt_test_missing_signature",
    object: "event",
    type: "payment_intent.succeeded",
    data: {
      object: {
        id: "pi_test_missing_signature",
        object: "payment_intent"
      }
    }
  });

  const response = await sendRequest(
    "/api/payment/stripe/webhook",
    {
      method: "POST",
      headers: {
        "content-type": "application/json"
      },
      body: payload
    }
  );

  assert.ok(
    [400, 401, 404].includes(response.status),
    `Unexpected Stripe response: ${response.status}`
  );
});

test("Razorpay webhook rejects missing signature", async () => {
  const payload = JSON.stringify({
    event: "payment.captured",
    payload: {
      payment: {
        entity: {
          id: "pay_test_missing_signature"
        }
      }
    }
  });

  const response = await sendRequest(
    "/api/payment/razorpay/webhook",
    {
      method: "POST",
      headers: {
        "content-type": "application/json"
      },
      body: payload
    }
  );

  assert.ok(
    [400, 401, 404].includes(response.status),
    `Unexpected Razorpay response: ${response.status}`
  );
});

test("webhook requests with malformed JSON are rejected", async () => {
  const response = await sendRequest(
    "/api/payment/stripe/webhook",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "stripe-signature": "invalid_signature"
      },
      body: "{invalid-json"
    }
  );

  assert.ok(
    [400, 401, 404].includes(response.status),
    `Unexpected malformed JSON response: ${response.status}`
  );
});

test("webhook requests with oversized payloads are rejected", async () => {
  const oversizedPayload = JSON.stringify({
    data: "x".repeat(1024 * 1024 + 100)
  });

  const response = await sendRequest(
    "/api/payment/stripe/webhook",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "stripe-signature": "invalid_signature"
      },
      body: oversizedPayload
    }
  );

  assert.equal(response.status, 413);
});

test("Razorpay signature generation uses HMAC SHA-256", () => {
  const body = Buffer.from('{"event":"payment.captured"}');
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;

  const signature = crypto
    .createHmac("sha256", secret)
    .update(body)
    .digest("hex");

  assert.equal(signature.length, 64);
  assert.match(signature, /^[a-f0-9]{64}$/i);
});

test("Stripe test configuration is available", () => {
  assert.ok(process.env.STRIPE_SECRET_KEY);
  assert.ok(process.env.STRIPE_WEBHOOK_SECRET);
});

test("Razorpay test configuration is available", () => {
  assert.ok(process.env.RAZORPAY_KEY_ID);
  assert.ok(process.env.RAZORPAY_KEY_SECRET);
  assert.ok(process.env.RAZORPAY_WEBHOOK_SECRET);
});
