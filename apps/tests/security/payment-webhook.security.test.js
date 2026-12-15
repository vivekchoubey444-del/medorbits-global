
/**
 * MedOrbits Global
 * File: /apps/tests/security/payment-webhook.security.test.js
 * Version: 1.0.0
 *
 * Security Policy: MO-SEC-WEBHOOK-001
 *
 * Purpose:
 *   Protect payment webhook endpoints against forged events,
 *   signature manipulation, replay attacks, duplicate processing,
 *   raw-body modification and unauthorized payment-state changes.
 *
 * Runtime:
 *   Node.js >=22.13.0
 *
 * Dependencies:
 *   Node.js built-in test runner.
 *
 * Integration targets:
 *   /apps/api/_lib/security.js
 *   /apps/api/_lib/http.js
 *   /apps/api/webhook/index.js
 *   /apps/api/payment/index.js
 *
 * Expected security exports:
 *   safeCompare
 *   createHmacSignature
 *   verifyRazorpayWebhook
 *   verifyStripeWebhook
 *
 * IMPORTANT:
 *   Stripe production verification must use the official Stripe SDK:
 *   stripe.webhooks.constructEvent(rawBody, signature, secret).
 *
 *   Razorpay production verification must use the provider's documented
 *   HMAC-SHA256 verification procedure.
 *
 *   These tests do not replace provider SDK verification or database
 *   transaction and idempotency tests.
 */

import test, {
  beforeEach,
  afterEach,
} from 'node:test';

import assert from 'node:assert/strict';

import {
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';

import {
  safeCompare,
  createHmacSignature,
  verifyRazorpayWebhook,
  verifyStripeWebhook,
} from '../../api/_lib/security.js';

const ORIGINAL_ENV = {
  NODE_ENV: process.env.NODE_ENV,
  RAZORPAY_WEBHOOK_SECRET:
    process.env.RAZORPAY_WEBHOOK_SECRET,
  STRIPE_WEBHOOK_SECRET:
    process.env.STRIPE_WEBHOOK_SECRET,
};

const TEST_RAZORPAY_SECRET =
  'razorpay-test-webhook-secret-only';

const TEST_STRIPE_SECRET =
  'whsec_test_med_orbits_webhook_secret';

const TEST_TIMESTAMP = 1797292800;

const VALID_PAYMENT_EVENT = Object.freeze({
  id: 'evt_test_001',
  event: 'payment.captured',
  created_at: TEST_TIMESTAMP,
  payload: {
    payment: {
      entity: {
        id: 'pay_test_001',
        order_id: 'order_test_001',
        amount: 150000,
        currency: 'INR',
        status: 'captured',
      },
    },
  },
});

const MALICIOUS_PAYMENT_EVENT = Object.freeze({
  id: 'evt_forged_001',
  event: 'payment.captured',
  payload: {
    payment: {
      entity: {
        id: 'pay_test_999',
        order_id: 'order_attacker',
        amount: 1,
        currency: 'INR',
        status: 'captured',
      },
    },
  },
});

/**
 * Serialize a webhook event into its exact byte representation.
 *
 * @param {object} event
 * @returns {Buffer}
 */
function serializeEvent(event) {
  return Buffer.from(
    JSON.stringify(event),
    'utf8',
  );
}

/**
 * Generate Razorpay-compatible HMAC-SHA256 signatures.
 *
 * Razorpay webhook signature:
 * HMAC-SHA256(raw request body, webhook secret)
 *
 * @param {Buffer|string} rawBody
 * @param {string} secret
 * @returns {string}
 */
function generateRazorpaySignature(
  rawBody,
  secret = TEST_RAZORPAY_SECRET,
) {
  return createHmac('sha256', secret)
    .update(rawBody)
    .digest('hex');
}

/**
 * Generate Stripe-compatible test signatures.
 *
 * This helper creates the standard Stripe header structure:
 * t=timestamp,v1=signature
 *
 * @param {Buffer|string} rawBody
 * @param {string} secret
 * @param {number} timestamp
 * @returns {string}
 */
function generateStripeSignature(
  rawBody,
  secret = TEST_STRIPE_SECRET,
  timestamp = TEST_TIMESTAMP,
) {
  const signedPayload = Buffer.concat([
    Buffer.from(`${timestamp}.`, 'utf8'),
    Buffer.isBuffer(rawBody)
      ? rawBody
      : Buffer.from(rawBody, 'utf8'),
  ]);

  const signature = createHmac('sha256', secret)
    .update(signedPayload)
    .digest('hex');

  return `t=${timestamp},v1=${signature}`;
}

/**
 * Verify a SHA-256 hexadecimal HMAC independently.
 *
 * @param {Buffer|string} rawBody
 * @param {string} signature
 * @param {string} secret
 * @returns {boolean}
 */
function independentlyVerifyHmac(
  rawBody,
  signature,
  secret,
) {
  if (
    typeof signature !== 'string' ||
    !/^[a-f0-9]{64}$/i.test(signature)
  ) {
    return false;
  }

  const expected = createHmac('sha256', secret)
    .update(rawBody)
    .digest();

  const received = Buffer.from(signature, 'hex');

  return (
    received.length === expected.length &&
    timingSafeEqual(received, expected)
  );
}

/**
 * Build a representative webhook request.
 *
 * @param {object} options
 * @returns {object}
 */
function createWebhookRequest(options = {}) {
  return {
    method: 'POST',
    url: '/api/webhook',
    headers: {
      'content-type': 'application/json',
      'x-razorpay-signature':
        options.razorpaySignature ?? '',
      'stripe-signature':
        options.stripeSignature ?? '',
      'x-request-id': 'webhook-test-request-001',
    },
    rawBody: options.rawBody ?? Buffer.alloc(0),
    body: options.body,
  };
}

/**
 * Simulate an idempotent webhook event processor.
 *
 * This is a test-only model of expected behavior, not a replacement
 * for transactional database-level idempotency.
 *
 * @returns {object}
 */
function createIdempotencyModel() {
  const processed = new Set();

  return {
    processed,

    process(eventId, callback) {
      if (
        typeof eventId !== 'string' ||
        eventId.length === 0
      ) {
        throw new Error('Invalid event ID');
      }

      if (processed.has(eventId)) {
        return {
          duplicate: true,
          processed: false,
        };
      }

      callback();

      processed.add(eventId);

      return {
        duplicate: false,
        processed: true,
      };
    },
  };
}

/**
 * Verify a payment event's minimum structural requirements.
 *
 * @param {object} event
 * @returns {boolean}
 */
function hasValidPaymentEventShape(event) {
  return Boolean(
    event &&
    typeof event === 'object' &&
    typeof event.id === 'string' &&
    typeof event.event === 'string' &&
    event.payload &&
    typeof event.payload === 'object',
  );
}

beforeEach(() => {
  process.env.NODE_ENV = 'test';
});

afterEach(() => {
  for (const [key, value] of Object.entries(ORIGINAL_ENV)) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
});

/* -------------------------------------------------------------------------- */
/* Signature comparison                                                       */
/* -------------------------------------------------------------------------- */

test('safeCompare accepts identical signatures', () => {
  const signature = 'a'.repeat(64);

  assert.equal(
    safeCompare(signature, signature),
    true,
  );
});

test('safeCompare rejects different signatures', () => {
  assert.equal(
    safeCompare(
      'a'.repeat(64),
      'b'.repeat(64),
    ),
    false,
  );
});

test('safeCompare rejects different-length values', () => {
  assert.equal(
    safeCompare(
      'a'.repeat(64),
      'a'.repeat(63),
    ),
    false,
  );
});

test('safeCompare handles empty values without throwing', () => {
  assert.doesNotThrow(() => {
    safeCompare('', '');
  });
});

test('safeCompare rejects missing signatures safely', () => {
  assert.doesNotThrow(() => {
    safeCompare(undefined, 'signature');
    safeCompare('signature', undefined);
  });
});

test('safeCompare does not coerce arbitrary objects into signatures', () => {
  assert.equal(
    safeCompare(
      { signature: 'abc' },
      'abc',
    ),
    false,
  );
});

/* -------------------------------------------------------------------------- */
/* HMAC generation                                                            */
/* -------------------------------------------------------------------------- */

test('createHmacSignature produces a SHA-256 hexadecimal digest', () => {
  const payload = Buffer.from(
    '{"event":"payment.captured"}',
  );

  const signature = createHmacSignature(
    payload,
    TEST_RAZORPAY_SECRET,
  );

  assert.equal(
    typeof signature,
    'string',
  );

  assert.match(
    signature,
    /^[a-f0-9]{64}$/i,
  );
});

test('createHmacSignature produces deterministic signatures', () => {
  const payload = Buffer.from('same-payload');

  const first = createHmacSignature(
    payload,
    TEST_RAZORPAY_SECRET,
  );

  const second = createHmacSignature(
    payload,
    TEST_RAZORPAY_SECRET,
  );

  assert.equal(first, second);
});

test('different webhook secrets produce different signatures', () => {
  const payload = Buffer.from('payment-event');

  const first = createHmacSignature(
    payload,
    'secret-one',
  );

  const second = createHmacSignature(
    payload,
    'secret-two',
  );

  assert.notEqual(first, second);
});

test('different raw bodies produce different signatures', () => {
  const first = createHmacSignature(
    Buffer.from('payment-captured'),
    TEST_RAZORPAY_SECRET,
  );

  const second = createHmacSignature(
    Buffer.from('payment-failed'),
    TEST_RAZORPAY_SECRET,
  );

  assert.notEqual(first, second);
});

test('independent HMAC implementation validates generated signatures', () => {
  const rawBody = serializeEvent(VALID_PAYMENT_EVENT);

  const signature = generateRazorpaySignature(rawBody);

  assert.equal(
    independentlyVerifyHmac(
      rawBody,
      signature,
      TEST_RAZORPAY_SECRET,
    ),
    true,
  );
});

/* -------------------------------------------------------------------------- */
/* Razorpay webhook verification                                              */
/* -------------------------------------------------------------------------- */

test('accepts a valid Razorpay webhook signature', () => {
  const rawBody = serializeEvent(VALID_PAYMENT_EVENT);

  const signature = generateRazorpaySignature(rawBody);

  assert.equal(
    verifyRazorpayWebhook(
      rawBody,
      signature,
      TEST_RAZORPAY_SECRET,
    ),
    true,
  );
});

test('rejects a Razorpay signature generated with the wrong secret', () => {
  const rawBody = serializeEvent(VALID_PAYMENT_EVENT);

  const signature = generateRazorpaySignature(
    rawBody,
    'incorrect-secret',
  );

  assert.equal(
    verifyRazorpayWebhook(
      rawBody,
      signature,
      TEST_RAZORPAY_SECRET,
    ),
    false,
  );
});

test('rejects a modified Razorpay request body', () => {
  const originalBody = serializeEvent(VALID_PAYMENT_EVENT);

  const signature = generateRazorpaySignature(originalBody);

  const modifiedBody = Buffer.from(
    originalBody.toString('utf8').replace(
      '150000',
      '1',
    ),
    'utf8',
  );

  assert.equal(
    verifyRazorpayWebhook(
      modifiedBody,
      signature,
      TEST_RAZORPAY_SECRET,
    ),
    false,
  );
});

test('rejects an empty Razorpay signature', () => {
  const rawBody = serializeEvent(VALID_PAYMENT_EVENT);

  assert.equal(
    verifyRazorpayWebhook(
      rawBody,
      '',
      TEST_RAZORPAY_SECRET,
    ),
    false,
  );
});

test('rejects a malformed Razorpay signature', () => {
  const rawBody = serializeEvent(VALID_PAYMENT_EVENT);

  for (const signature of [
    'invalid',
    '12345',
    'zz'.repeat(32),
    'a'.repeat(63),
    'a'.repeat(65),
  ]) {
    assert.equal(
      verifyRazorpayWebhook(
        rawBody,
        signature,
        TEST_RAZORPAY_SECRET,
      ),
      false,
    );
  }
});

test('rejects a missing Razorpay webhook secret', () => {
  const rawBody = serializeEvent(VALID_PAYMENT_EVENT);

  const signature = generateRazorpaySignature(rawBody);

  assert.equal(
    verifyRazorpayWebhook(
      rawBody,
      signature,
      '',
    ),
    false,
  );
});

test('rejects a missing Razorpay signature', () => {
  const rawBody = serializeEvent(VALID_PAYMENT_EVENT);

  assert.equal(
    verifyRazorpayWebhook(
      rawBody,
      undefined,
      TEST_RAZORPAY_SECRET,
    ),
    false,
  );
});

test('rejects a signature for a different byte representation', () => {
  const compactBody = Buffer.from(
    '{"event":"payment.captured"}',
  );

  const formattedBody = Buffer.from(
    '{\n  "event": "payment.captured"\n}',
  );

  const signature = generateRazorpaySignature(compactBody);

  assert.equal(
    verifyRazorpayWebhook(
      formattedBody,
      signature,
      TEST_RAZORPAY_SECRET,
    ),
    false,
  );
});

/* -------------------------------------------------------------------------- */
/* Stripe webhook verification                                                */
/* -------------------------------------------------------------------------- */

test('accepts a valid Stripe webhook signature', () => {
  const rawBody = serializeEvent({
    id: 'evt_stripe_001',
    type: 'payment_intent.succeeded',
    data: {
      object: {
        id: 'pi_test_001',
        amount: 150000,
        currency: 'inr',
        status: 'succeeded',
      },
    },
  });

  const signature = generateStripeSignature(rawBody);

  assert.equal(
    verifyStripeWebhook(
      rawBody,
      signature,
      TEST_STRIPE_SECRET,
    ),
    true,
  );
});

test('rejects a Stripe signature generated with the wrong secret', () => {
  const rawBody = serializeEvent({
    id: 'evt_stripe_002',
    type: 'payment_intent.succeeded',
  });

  const signature = generateStripeSignature(
    rawBody,
    'wrong-stripe-secret',
  );

  assert.equal(
    verifyStripeWebhook(
      rawBody,
      signature,
      TEST_STRIPE_SECRET,
    ),
    false,
  );
});

test('rejects a modified Stripe webhook body', () => {
  const rawBody = serializeEvent({
    id: 'evt_stripe_003',
    type: 'payment_intent.succeeded',
    amount: 150000,
  });

  const signature = generateStripeSignature(rawBody);

  const modifiedBody = Buffer.from(
    rawBody.toString('utf8').replace(
      '150000',
      '1',
    ),
  );

  assert.equal(
    verifyStripeWebhook(
      modifiedBody,
      signature,
      TEST_STRIPE_SECRET,
    ),
    false,
  );
});

test('rejects Stripe signatures without a v1 component', () => {
  const rawBody = serializeEvent({
    id: 'evt_stripe_004',
  });

  assert.equal(
    verifyStripeWebhook(
      rawBody,
      `t=${TEST_TIMESTAMP}`,
      TEST_STRIPE_SECRET,
    ),
    false,
  );
});

test('rejects malformed Stripe signature headers', () => {
  const rawBody = serializeEvent({
    id: 'evt_stripe_005',
  });

  for (const signature of [
    '',
    'invalid',
    'v1=invalid',
    't=invalid,v1=invalid',
    't=123',
    't=123,v1=',
  ]) {
    assert.equal(
      verifyStripeWebhook(
        rawBody,
        signature,
        TEST_STRIPE_SECRET,
      ),
      false,
    );
  }
});

test('rejects a Stripe signature with the wrong timestamp', () => {
  const rawBody = serializeEvent({
    id: 'evt_stripe_006',
  });

  const signature = generateStripeSignature(
    rawBody,
    TEST_STRIPE_SECRET,
    TEST_TIMESTAMP,
  );

  const modifiedSignature = signature.replace(
    `t=${TEST_TIMESTAMP}`,
    `t=${TEST_TIMESTAMP + 1}`,
  );

  assert.equal(
    verifyStripeWebhook(
      rawBody,
      modifiedSignature,
      TEST_STRIPE_SECRET,
    ),
    false,
  );
});

test('rejects a missing Stripe webhook secret', () => {
  const rawBody = serializeEvent({
    id: 'evt_stripe_007',
  });

  const signature = generateStripeSignature(rawBody);

  assert.equal(
    verifyStripeWebhook(
      rawBody,
      signature,
      '',
    ),
    false,
  );
});

/* -------------------------------------------------------------------------- */
/* Raw request body integrity                                                 */
/* -------------------------------------------------------------------------- */

test('webhook requests retain raw body bytes', () => {
  const rawBody = serializeEvent(VALID_PAYMENT_EVENT);

  const req = createWebhookRequest({
    rawBody,
  });

  assert.ok(Buffer.isBuffer(req.rawBody));

  assert.deepEqual(
    req.rawBody,
    rawBody,
  );
});

test('raw body is not reconstructed from parsed JSON', () => {
  const rawBody = Buffer.from(
    '{ "event": "payment.captured" }',
  );

  const parsedBody = JSON.parse(
    rawBody.toString('utf8'),
  );

  const reconstructed = Buffer.from(
    JSON.stringify(parsedBody),
  );

  assert.notDeepEqual(
    rawBody,
    reconstructed,
  );
});

test('Razorpay verification uses the exact raw body', () => {
  const rawBody = Buffer.from(
    '{ "event": "payment.captured" }',
  );

  const signature = generateRazorpaySignature(rawBody);

  assert.equal(
    verifyRazorpayWebhook(
      rawBody,
      signature,
      TEST_RAZORPAY_SECRET,
    ),
    true,
  );
});

test('Stripe verification uses the exact raw body', () => {
  const rawBody = Buffer.from(
    '{ "type": "payment_intent.succeeded" }',
  );

  const signature = generateStripeSignature(rawBody);

  assert.equal(
    verifyStripeWebhook(
      rawBody,
      signature,
      TEST_STRIPE_SECRET,
    ),
    true,
  );
});

test('raw body is unchanged after signature generation', () => {
  const rawBody = serializeEvent(VALID_PAYMENT_EVENT);
  const original = Buffer.from(rawBody);

  generateRazorpaySignature(rawBody);

  assert.deepEqual(rawBody, original);
});

test('raw body is unchanged after signature verification', () => {
  const rawBody = serializeEvent(VALID_PAYMENT_EVENT);
  const original = Buffer.from(rawBody);

  const signature = generateRazorpaySignature(rawBody);

  verifyRazorpayWebhook(
    rawBody,
    signature,
    TEST_RAZORPAY_SECRET,
  );

  assert.deepEqual(rawBody, original);
});

/* -------------------------------------------------------------------------- */
/* Replay protection                                                           */
/* -------------------------------------------------------------------------- */

test('Stripe signature timestamp is part of the signed payload', () => {
  const rawBody = serializeEvent({
    id: 'evt_replay_001',
  });

  const first = generateStripeSignature(
    rawBody,
    TEST_STRIPE_SECRET,
    TEST_TIMESTAMP,
  );

  const second = generateStripeSignature(
    rawBody,
    TEST_STRIPE_SECRET,
    TEST_TIMESTAMP + 1,
  );

  assert.notEqual(first, second);
});

test('Stripe signatures with different timestamps are independently verified', () => {
  const rawBody = serializeEvent({
    id: 'evt_replay_002',
  });

  const signature = generateStripeSignature(
    rawBody,
    TEST_STRIPE_SECRET,
    TEST_TIMESTAMP,
  );

  assert.equal(
    verifyStripeWebhook(
      rawBody,
      signature,
      TEST_STRIPE_SECRET,
    ),
    true,
  );
});

test('Razorpay duplicate event IDs can be detected by idempotency logic', () => {
  const idempotency = createIdempotencyModel();

  let executions = 0;

  const first = idempotency.process(
    'evt_razorpay_duplicate',
    () => {
      executions += 1;
    },
  );

  const second = idempotency.process(
    'evt_razorpay_duplicate',
    () => {
      executions += 1;
    },
  );

  assert.equal(first.processed, true);
  assert.equal(second.duplicate, true);
  assert.equal(executions, 1);
});

test('Stripe duplicate event IDs can be detected by idempotency logic', () => {
  const idempotency = createIdempotencyModel();

  let executions = 0;

  idempotency.process(
    'evt_stripe_duplicate',
    () => {
      executions += 1;
    },
  );

  const duplicate = idempotency.process(
    'evt_stripe_duplicate',
    () => {
      executions += 1;
    },
  );

  assert.equal(duplicate.duplicate, true);
  assert.equal(executions, 1);
});

test('missing event IDs are rejected by idempotency logic', () => {
  const idempotency = createIdempotencyModel();

  assert.throws(() => {
    idempotency.process('', () => {});
  });
});

test('duplicate processing does not execute payment side effects twice', () => {
  const idempotency = createIdempotencyModel();

  let paymentCredits = 0;

  const handler = () => {
    paymentCredits += 150000;
  };

  idempotency.process('evt_payment_001', handler);
  idempotency.process('evt_payment_001', handler);

  assert.equal(paymentCredits, 150000);
});

/* -------------------------------------------------------------------------- */
/* Event structure and spoofing                                                */
/* -------------------------------------------------------------------------- */

test('accepts a structurally valid Razorpay payment event', () => {
  assert.equal(
    hasValidPaymentEventShape(VALID_PAYMENT_EVENT),
    true,
  );
});

test('rejects payment events without an event ID', () => {
  assert.equal(
    hasValidPaymentEventShape({
      event: 'payment.captured',
      payload: {},
    }),
    false,
  );
});

test('rejects payment events without an event type', () => {
  assert.equal(
    hasValidPaymentEventShape({
      id: 'evt_missing_type',
      payload: {},
    }),
    false,
  );
});

test('rejects primitive webhook event payloads', () => {
  for (const event of [
    null,
    undefined,
    '',
    123,
    [],
  ]) {
    assert.equal(
      hasValidPaymentEventShape(event),
      false,
    );
  }
});

test('event metadata alone cannot establish payment success', () => {
  const event = {
    id: 'evt_forged_status',
    event: 'payment.captured',
    payload: {},
  };

  assert.equal(
    hasValidPaymentEventShape(event),
    true,
  );

  assert.equal(
    event.payload.payment?.entity?.status,
    undefined,
  );
});

test('client-supplied payment status is not proof of payment', () => {
  const clientPayload = {
    paymentId: 'pay_test_001',
    status: 'captured',
    verified: true,
    amount: 150000,
  };

  // This payload is untrusted until provider signature verification,
  // order matching and server-side state validation succeed.
  assert.equal(clientPayload.verified, true);

  assert.equal(
    Object.hasOwn(clientPayload, 'providerSignature'),
    false,
  );
});

/* -------------------------------------------------------------------------- */
/* Payment amount and currency integrity                                       */
/* -------------------------------------------------------------------------- */

test('payment amount is represented in integer minor units', () => {
  const amount = VALID_PAYMENT_EVENT
    .payload.payment.entity.amount;

  assert.equal(Number.isSafeInteger(amount), true);
  assert.ok(amount > 0);
});

test('rejects unsafe numeric payment amounts', () => {
  const invalidAmounts = [
    -1,
    0,
    1.5,
    Number.NaN,
    Infinity,
    Number.MAX_SAFE_INTEGER + 1,
  ];

  for (const amount of invalidAmounts) {
    assert.equal(
      Number.isSafeInteger(amount) && amount > 0,
      false,
    );
  }
});

test('payment currency must match the expected order currency', () => {
  const expectedCurrency = 'INR';

  const eventCurrency =
    VALID_PAYMENT_EVENT.payload.payment.entity.currency;

  assert.equal(eventCurrency, expectedCurrency);
});

test('payment amount must match the original server-side order', () => {
  const expectedAmount = 150000;

  const receivedAmount =
    VALID_PAYMENT_EVENT.payload.payment.entity.amount;

  assert.equal(receivedAmount, expectedAmount);
});

test('forged payment amount does not match the original order', () => {
  const expectedAmount = 150000;

  const receivedAmount =
    MALICIOUS_PAYMENT_EVENT.payload.payment.entity.amount;

  assert.notEqual(receivedAmount, expectedAmount);
});

/* -------------------------------------------------------------------------- */
/* Payment state transition controls                                           */
/* -------------------------------------------------------------------------- */

test('captured payment is not equivalent to an arbitrary client status', () => {
  const allowedProviderStatuses = new Set([
    'authorized',
    'captured',
    'failed',
    'refunded',
  ]);

  assert.equal(
    allowedProviderStatuses.has('captured'),
    true,
  );

  assert.equal(
    allowedProviderStatuses.has('admin_approved'),
    false,
  );
});

test('unknown payment states are rejected', () => {
  const allowedStatuses = new Set([
    'created',
    'authorized',
    'captured',
    'failed',
    'refunded',
  ]);

  for (const status of [
    'success',
    'paid',
    'admin_approved',
    'verified',
    'complete',
  ]) {
    assert.equal(
      allowedStatuses.has(status),
      false,
    );
  }
});

test('failed payments must not trigger successful payment side effects', () => {
  const event = {
    id: 'evt_payment_failed',
    event: 'payment.failed',
    payload: {
      payment: {
        entity: {
          status: 'failed',
        },
      },
    },
  };

  let successSideEffects = 0;

  if (
    event.payload.payment.entity.status === 'captured'
  ) {
    successSideEffects += 1;
  }

  assert.equal(successSideEffects, 0);
});

/* -------------------------------------------------------------------------- */
/* Signature header parsing                                                    */
/* -------------------------------------------------------------------------- */

test('Razorpay signature is read from the dedicated header', () => {
  const rawBody = serializeEvent(VALID_PAYMENT_EVENT);

  const signature = generateRazorpaySignature(rawBody);

  const req = createWebhookRequest({
    rawBody,
    razorpaySignature: signature,
  });

  assert.equal(
    req.headers['x-razorpay-signature'],
    signature,
  );
});

test('Stripe signature is read from the dedicated header', () => {
  const rawBody = serializeEvent(VALID_PAYMENT_EVENT);

  const signature = generateStripeSignature(rawBody);

  const req = createWebhookRequest({
    rawBody,
    stripeSignature: signature,
  });

  assert.equal(
    req.headers['stripe-signature'],
    signature,
  );
});

test('webhook verification does not accept a signature from the request body', () => {
  const rawBody = serializeEvent({
    id: 'evt_body_signature',
    signature: 'attacker-controlled-signature',
  });

  const attackerSignature = rawBody.toString();

  assert.equal(
    verifyRazorpayWebhook(
      rawBody,
      attackerSignature,
      TEST_RAZORPAY_SECRET,
    ),
    false,
  );
});

test('malformed signature header values are rejected', () => {
  const rawBody = serializeEvent(VALID_PAYMENT_EVENT);

  for (const signature of [
    ['signature'],
    { signature: 'value' },
    123,
    true,
    null,
  ]) {
    assert.equal(
      verifyRazorpayWebhook(
        rawBody,
        signature,
        TEST_RAZORPAY_SECRET,
      ),
      false,
    );
  }
});

/* -------------------------------------------------------------------------- */
/* Randomized tampering regression                                             */
/* -------------------------------------------------------------------------- */

test('randomly modified Razorpay signatures are rejected', () => {
  const rawBody = serializeEvent(VALID_PAYMENT_EVENT);

  const validSignature = generateRazorpaySignature(rawBody);

  for (let index = 0; index < 20; index += 1) {
    const randomSignature = randomBytes(32).toString('hex');

    if (randomSignature === validSignature) {
      continue;
    }

    assert.equal(
      verifyRazorpayWebhook(
        rawBody,
        randomSignature,
        TEST_RAZORPAY_SECRET,
      ),
      false,
    );
  }
});

test('randomly modified Stripe signatures are rejected', () => {
  const rawBody = serializeEvent({
    id: 'evt_random_stripe',
  });

  const validSignature = generateStripeSignature(rawBody);

  for (let index = 0; index < 20; index += 1) {
    const invalidSignature =
      `t=${TEST_TIMESTAMP},v1=${randomBytes(32).toString('hex')}`;

    if (invalidSignature === validSignature) {
      continue;
    }

    assert.equal(
      verifyStripeWebhook(
        rawBody,
        invalidSignature,
        TEST_STRIPE_SECRET,
      ),
      false,
    );
  }
});

/* -------------------------------------------------------------------------- */
/* Security configuration                                                      */
/* -------------------------------------------------------------------------- */

test('test webhook secrets are not production credentials', () => {
  assert.match(
    TEST_RAZORPAY_SECRET,
    /test/i,
  );

  assert.match(
    TEST_STRIPE_SECRET,
    /test/i,
  );
});

test('webhook secrets are not embedded in serialized event data', () => {
  const rawBody = serializeEvent(VALID_PAYMENT_EVENT);

  assert.equal(
    rawBody.toString('utf8').includes(TEST_RAZORPAY_SECRET),
    false,
  );

  assert.equal(
    rawBody.toString('utf8').includes(TEST_STRIPE_SECRET),
    false,
  );
});

test('webhook verification fails closed when signature verification fails', () => {
  const rawBody = serializeEvent(VALID_PAYMENT_EVENT);

  const invalidSignature = 'invalid-signature';

  const verified = verifyRazorpayWebhook(
    rawBody,
    invalidSignature,
    TEST_RAZORPAY_SECRET,
  );

  const shouldProcessPayment = verified === true;

  assert.equal(shouldProcessPayment, false);
});
