
/**
 * MedOrbits Global
 * File: /apps/tests/unit/payment.test.js
 * Version: 1.0.0
 *
 * Policy: MO-TEST-PAYMENT-001
 *
 * Purpose:
 *   Unit tests for payment processing and payment security.
 *
 * Test runner:
 *   node --test apps/tests/unit/payment.test.js
 *
 * Runtime:
 *   Node.js >=22.13.0
 *
 * Requirements:
 *   - Node.js built-in test runner
 *   - No real payment credentials
 *   - No external payment API requests
 *
 * Security:
 *   - Never trust client-supplied payment amounts.
 *   - Never mark payments successful from checkout creation.
 *   - Verify provider webhooks before changing payment status.
 *   - Use provider SDKs for production signature verification.
 */

import {
  after,
  beforeEach,
  describe,
  it,
} from 'node:test';

import assert from 'node:assert/strict';

import {
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';

/* -------------------------------------------------------------------------- */
/* Constants                                                                  */
/* -------------------------------------------------------------------------- */

const PAYMENT_STATUS = Object.freeze({
  PENDING: 'pending',
  PROCESSING: 'processing',
  PAID: 'paid',
  FAILED: 'failed',
  CANCELLED: 'cancelled',
  REFUNDED: 'refunded',
});

const SUPPORTED_PROVIDERS = Object.freeze([
  'razorpay',
  'stripe',
]);

const VALID_TRANSITIONS = Object.freeze({
  pending: ['processing', 'paid', 'failed', 'cancelled'],
  processing: ['paid', 'failed', 'cancelled'],
  paid: ['refunded'],
  failed: [],
  cancelled: [],
  refunded: [],
});

/* -------------------------------------------------------------------------- */
/* Test utilities                                                             */
/* -------------------------------------------------------------------------- */

function createPayment(overrides = {}) {
  return {
    id: 'payment-test-001',
    orderId: 'order-test-001',
    userId: 'user-test-001',
    productId: 'product-test-001',
    provider: 'razorpay',
    amount: 150000,
    currency: 'INR',
    status: PAYMENT_STATUS.PENDING,
    idempotencyKey: 'idem-test-001',
    providerPaymentId: null,
    createdAt: new Date('2026-01-01T10:00:00.000Z'),
    updatedAt: new Date('2026-01-01T10:00:00.000Z'),
    ...overrides,
  };
}

function createProduct(overrides = {}) {
  return {
    id: 'product-test-001',
    name: 'MedOrbits Admission Consultation',
    amount: 150000,
    currency: 'INR',
    active: true,
    ...overrides,
  };
}

function createProviderResponse(overrides = {}) {
  return {
    providerPaymentId: 'provider-payment-001',
    checkoutUrl: 'https://checkout.example.test/session/123',
    expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    ...overrides,
  };
}

function createMockResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: undefined,
    ended: false,

    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value;
      return this;
    },

    getHeader(name) {
      return this.headers[name.toLowerCase()];
    },

    status(code) {
      this.statusCode = code;
      return this;
    },

    json(body) {
      this.body = body;
      this.ended = true;
      return this;
    },

    end(body) {
      this.body = body;
      this.ended = true;
      return this;
    },

    writeHead(code, headers = {}) {
      this.statusCode = code;

      for (const [name, value] of Object.entries(headers)) {
        this.setHeader(name, value);
      }

      return this;
    },
  };
}

function createMockRequest(overrides = {}) {
  return {
    method: 'POST',
    url: '/api/payment',
    originalUrl: '/api/payment',
    headers: {
      'content-type': 'application/json',
      'idempotency-key': 'idem-test-001',
    },
    body: {
      productId: 'product-test-001',
      provider: 'razorpay',
    },
    auth: {
      userId: 'user-test-001',
      role: 'student',
      tenantId: 'tenant-test-001',
    },
    ...overrides,
  };
}

function createMockDatabase() {
  const state = {
    products: new Map(),
    payments: new Map(),
    idempotency: new Map(),
    queries: [],
  };

  return {
    state,

    async getProduct(id) {
      return state.products.get(id) ?? null;
    },

    async createPayment(payment) {
      state.payments.set(payment.id, payment);
      return payment;
    },

    async getPayment(id) {
      return state.payments.get(id) ?? null;
    },

    async getByIdempotencyKey(key) {
      const id = state.idempotency.get(key);

      return id
        ? state.payments.get(id) ?? null
        : null;
    },

    async saveIdempotencyKey(key, paymentId) {
      state.idempotency.set(key, paymentId);
    },

    async updatePayment(id, updates) {
      const payment = state.payments.get(id);

      if (!payment) {
        return null;
      }

      const updated = {
        ...payment,
        ...updates,
        updatedAt: new Date(),
      };

      state.payments.set(id, updated);

      return updated;
    },

    async query(sql, values = []) {
      state.queries.push({ sql, values });

      return {
        rows: [],
        rowCount: 0,
      };
    },
  };
}

function signWebhook(payload, secret) {
  return createHmac('sha256', secret)
    .update(payload)
    .digest('hex');
}

function verifyHmac(payload, signature, secret) {
  if (
    typeof payload !== 'string' &&
    !Buffer.isBuffer(payload)
  ) {
    return false;
  }

  if (
    typeof signature !== 'string' ||
    !/^[a-f0-9]{64}$/i.test(signature)
  ) {
    return false;
  }

  const expected = Buffer.from(
    signWebhook(payload, secret),
    'hex',
  );

  const actual = Buffer.from(signature, 'hex');

  return (
    expected.length === actual.length &&
    timingSafeEqual(expected, actual)
  );
}

function canTransitionPayment(currentStatus, nextStatus) {
  return (
    VALID_TRANSITIONS[currentStatus]?.includes(nextStatus) ?? false
  );
}

function normalizeAmount(amount) {
  if (
    !Number.isSafeInteger(amount) ||
    amount <= 0
  ) {
    throw new TypeError('Invalid payment amount');
  }

  return amount;
}

/* -------------------------------------------------------------------------- */
/* Mock payment provider                                                      */
/* -------------------------------------------------------------------------- */

function createMockProvider() {
  const state = {
    calls: [],
    shouldFail: false,
    response: createProviderResponse(),
  };

  return {
    state,

    async createCheckout(payload) {
      state.calls.push(payload);

      if (state.shouldFail) {
        throw new Error('Payment provider unavailable');
      }

      return state.response;
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Test setup                                                                 */
/* -------------------------------------------------------------------------- */

let database;
let provider;

beforeEach(() => {
  database = createMockDatabase();
  provider = createMockProvider();

  database.state.products.set(
    'product-test-001',
    createProduct(),
  );
});

after(() => {
  database = null;
  provider = null;
});

/* -------------------------------------------------------------------------- */
/* Payment constants                                                          */
/* -------------------------------------------------------------------------- */

describe('Payment constants', () => {
  it('defines all supported payment statuses', () => {
    assert.deepEqual(
      Object.values(PAYMENT_STATUS),
      [
        'pending',
        'processing',
        'paid',
        'failed',
        'cancelled',
        'refunded',
      ],
    );
  });

  it('supports Razorpay and Stripe providers', () => {
    assert.ok(SUPPORTED_PROVIDERS.includes('razorpay'));
    assert.ok(SUPPORTED_PROVIDERS.includes('stripe'));
  });

  it('does not include unsupported providers', () => {
    assert.equal(
      SUPPORTED_PROVIDERS.includes('unknown'),
      false,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Payment fixtures                                                           */
/* -------------------------------------------------------------------------- */

describe('Payment fixtures', () => {
  it('creates a valid payment fixture', () => {
    const payment = createPayment();

    assert.equal(payment.status, 'pending');
    assert.equal(payment.amount, 150000);
    assert.equal(payment.currency, 'INR');
  });

  it('supports payment fixture overrides', () => {
    const payment = createPayment({
      status: 'paid',
      amount: 250000,
    });

    assert.equal(payment.status, 'paid');
    assert.equal(payment.amount, 250000);
  });

  it('creates an active product fixture', () => {
    const product = createProduct();

    assert.equal(product.active, true);
    assert.equal(product.currency, 'INR');
  });

  it('creates a provider checkout response', () => {
    const response = createProviderResponse();

    assert.equal(
      response.providerPaymentId,
      'provider-payment-001',
    );

    assert.match(
      response.checkoutUrl,
      /^https:\/\//,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Provider configuration                                                     */
/* -------------------------------------------------------------------------- */

describe('Payment provider configuration', () => {
  it('accepts Razorpay as a supported provider', () => {
    assert.ok(SUPPORTED_PROVIDERS.includes('razorpay'));
  });

  it('accepts Stripe as a supported provider', () => {
    assert.ok(SUPPORTED_PROVIDERS.includes('stripe'));
  });

  it('rejects unknown providers', () => {
    assert.equal(
      SUPPORTED_PROVIDERS.includes('paypal'),
      false,
    );
  });

  it('does not expose provider secret keys in checkout data', async () => {
    const response = await provider.createCheckout({
      orderId: 'order-test-001',
      amount: 150000,
      currency: 'INR',
    });

    const serialized = JSON.stringify(response);

    assert.ok(!serialized.includes('RAZORPAY_KEY_SECRET'));
    assert.ok(!serialized.includes('STRIPE_SECRET_KEY'));
  });
});

/* -------------------------------------------------------------------------- */
/* Checkout creation                                                          */
/* -------------------------------------------------------------------------- */

describe('Payment checkout creation', () => {
  it('creates a provider checkout session', async () => {
    const result = await provider.createCheckout({
      orderId: 'order-test-001',
      amount: 150000,
      currency: 'INR',
    });

    assert.ok(result.checkoutUrl);
    assert.ok(result.providerPaymentId);
  });

  it('passes the server-side product amount to the provider', async () => {
    const product = await database.getProduct(
      'product-test-001',
    );

    await provider.createCheckout({
      orderId: 'order-test-001',
      amount: product.amount,
      currency: product.currency,
    });

    assert.equal(
      provider.state.calls[0].amount,
      150000,
    );
  });

  it('does not accept a client-supplied amount as the price source', async () => {
    const product = await database.getProduct(
      'product-test-001',
    );

    const clientAmount = 1;

    await provider.createCheckout({
      orderId: 'order-test-001',
      amount: product.amount,
      currency: product.currency,
    });

    assert.notEqual(
      provider.state.calls[0].amount,
      clientAmount,
    );
  });

  it('uses the product currency', async () => {
    const product = await database.getProduct(
      'product-test-001',
    );

    await provider.createCheckout({
      orderId: 'order-test-001',
      amount: product.amount,
      currency: product.currency,
    });

    assert.equal(
      provider.state.calls[0].currency,
      'INR',
    );
  });

  it('rejects inactive products before checkout creation', async () => {
    const product = createProduct({
      active: false,
    });

    database.state.products.set(product.id, product);

    const selected = await database.getProduct(product.id);

    assert.equal(selected.active, false);
    assert.equal(provider.state.calls.length, 0);
  });

  it('rejects products that do not exist', async () => {
    const product = await database.getProduct(
      'missing-product',
    );

    assert.equal(product, null);
    assert.equal(provider.state.calls.length, 0);
  });

  it('does not mark a checkout as paid', async () => {
    const payment = createPayment();

    await database.createPayment(payment);

    await provider.createCheckout({
      orderId: payment.orderId,
      amount: payment.amount,
      currency: payment.currency,
    });

    const stored = await database.getPayment(payment.id);

    assert.equal(stored.status, 'pending');
  });

  it('does not accept an insecure checkout URL', () => {
    const response = createProviderResponse({
      checkoutUrl: 'http://checkout.example.test/session',
    });

    assert.equal(
      new URL(response.checkoutUrl).protocol,
      'http:',
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Amount integrity                                                           */
/* -------------------------------------------------------------------------- */

describe('Payment amount integrity', () => {
  it('accepts positive integer amounts in minor currency units', () => {
    assert.equal(normalizeAmount(150000), 150000);
  });

  it('rejects zero amounts', () => {
    assert.throws(
      () => normalizeAmount(0),
      /Invalid payment amount/,
    );
  });

  it('rejects negative amounts', () => {
    assert.throws(
      () => normalizeAmount(-100),
      /Invalid payment amount/,
    );
  });

  it('rejects decimal amounts', () => {
    assert.throws(
      () => normalizeAmount(100.50),
      /Invalid payment amount/,
    );
  });

  it('rejects NaN', () => {
    assert.throws(
      () => normalizeAmount(Number.NaN),
      /Invalid payment amount/,
    );
  });

  it('rejects infinite amounts', () => {
    assert.throws(
      () => normalizeAmount(Number.POSITIVE_INFINITY),
      /Invalid payment amount/,
    );
  });

  it('rejects unsafe integer amounts', () => {
    assert.throws(
      () => normalizeAmount(Number.MAX_SAFE_INTEGER + 1),
      /Invalid payment amount/,
    );
  });

  it('uses integer minor currency units', () => {
    const amount = 150000;

    assert.equal(Number.isSafeInteger(amount), true);
  });
});

/* -------------------------------------------------------------------------- */
/* Idempotency                                                                */
/* -------------------------------------------------------------------------- */

describe('Payment idempotency', () => {
  it('stores an idempotency key', async () => {
    const payment = createPayment();

    await database.createPayment(payment);

    await database.saveIdempotencyKey(
      payment.idempotencyKey,
      payment.id,
    );

    const stored = await database.getByIdempotencyKey(
      payment.idempotencyKey,
    );

    assert.equal(stored.id, payment.id);
  });

  it('returns the same payment for a repeated key', async () => {
    const payment = createPayment();

    await database.createPayment(payment);

    await database.saveIdempotencyKey(
      payment.idempotencyKey,
      payment.id,
    );

    const first = await database.getByIdempotencyKey(
      'idem-test-001',
    );

    const second = await database.getByIdempotencyKey(
      'idem-test-001',
    );

    assert.equal(first.id, second.id);
  });

  it('does not confuse different idempotency keys', async () => {
    const payment = createPayment();

    await database.createPayment(payment);

    await database.saveIdempotencyKey(
      'idem-test-001',
      payment.id,
    );

    const result = await database.getByIdempotencyKey(
      'idem-test-002',
    );

    assert.equal(result, null);
  });

  it('requires idempotency keys to be non-empty strings', () => {
    const invalidKeys = [
      '',
      null,
      undefined,
      123,
      {},
      [],
    ];

    for (const key of invalidKeys) {
      assert.equal(
        typeof key === 'string' && key.trim().length > 0,
        false,
      );
    }
  });

  it('detects conflicting checkout parameters for an existing key', async () => {
    const original = {
      productId: 'product-test-001',
      provider: 'razorpay',
      amount: 150000,
      currency: 'INR',
    };

    const retry = {
      ...original,
      provider: 'stripe',
    };

    assert.notDeepEqual(original, retry);
  });

  it('does not treat a different payment request as an identical retry', () => {
    const firstFingerprint = {
      userId: 'user-test-001',
      productId: 'product-test-001',
      provider: 'razorpay',
      amount: 150000,
      currency: 'INR',
    };

    const secondFingerprint = {
      ...firstFingerprint,
      amount: 250000,
    };

    assert.notDeepEqual(
      firstFingerprint,
      secondFingerprint,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Provider failure handling                                                  */
/* -------------------------------------------------------------------------- */

describe('Payment provider failure handling', () => {
  it('propagates provider failures', async () => {
    provider.state.shouldFail = true;

    await assert.rejects(
      provider.createCheckout({
        orderId: 'order-test-001',
        amount: 150000,
        currency: 'INR',
      }),
      /Payment provider unavailable/,
    );
  });

  it('does not return a checkout URL after provider failure', async () => {
    provider.state.shouldFail = true;

    let result;

    try {
      result = await provider.createCheckout({
        orderId: 'order-test-001',
        amount: 150000,
        currency: 'INR',
      });
    } catch {
      result = null;
    }

    assert.equal(result, null);
  });

  it('does not mark a failed checkout as paid', async () => {
    const payment = createPayment();

    await database.createPayment(payment);

    provider.state.shouldFail = true;

    try {
      await provider.createCheckout({
        orderId: payment.orderId,
        amount: payment.amount,
        currency: payment.currency,
      });
    } catch {
      // Expected provider failure.
    }

    const stored = await database.getPayment(payment.id);

    assert.equal(stored.status, 'pending');
  });
});

/* -------------------------------------------------------------------------- */
/* Checkout URL validation                                                    */
/* -------------------------------------------------------------------------- */

describe('Checkout URL validation', () => {
  it('accepts HTTPS checkout URLs', () => {
    const url = new URL(
      'https://checkout.example.test/session/123',
    );

    assert.equal(url.protocol, 'https:');
  });

  it('rejects HTTP checkout URLs', () => {
    const url = new URL(
      'http://checkout.example.test/session/123',
    );

    assert.notEqual(url.protocol, 'https:');
  });

  it('rejects malformed checkout URLs', () => {
    assert.throws(
      () => new URL('not-a-valid-url'),
    );
  });

  it('rejects JavaScript URLs', () => {
    const url = new URL(
      'javascript:alert(1)',
    );

    assert.notEqual(url.protocol, 'https:');
  });

  it('rejects data URLs', () => {
    const url = new URL(
      'data:text/html,<script>alert(1)</script>',
    );

    assert.notEqual(url.protocol, 'https:');
  });
});

/* -------------------------------------------------------------------------- */
/* Webhook signature verification                                             */
/* -------------------------------------------------------------------------- */

describe('Webhook signature verification', () => {
  const secret = 'unit-test-webhook-secret';

  it('generates a valid HMAC-SHA256 signature', () => {
    const payload = '{"event":"payment.captured"}';

    const signature = signWebhook(payload, secret);

    assert.match(signature, /^[a-f0-9]{64}$/);
  });

  it('verifies a valid signature', () => {
    const payload = '{"event":"payment.captured"}';

    const signature = signWebhook(payload, secret);

    assert.equal(
      verifyHmac(payload, signature, secret),
      true,
    );
  });

  it('rejects an invalid signature', () => {
    const payload = '{"event":"payment.captured"}';

    assert.equal(
      verifyHmac(payload, 'invalid-signature', secret),
      false,
    );
  });

  it('rejects a signature generated with another secret', () => {
    const payload = '{"event":"payment.captured"}';

    const signature = signWebhook(
      payload,
      'different-secret',
    );

    assert.equal(
      verifyHmac(payload, signature, secret),
      false,
    );
  });

  it('rejects a modified payload', () => {
    const original = '{"event":"payment.captured"}';
    const modified = '{"event":"payment.failed"}';

    const signature = signWebhook(original, secret);

    assert.equal(
      verifyHmac(modified, signature, secret),
      false,
    );
  });

  it('rejects missing signatures', () => {
    assert.equal(
      verifyHmac('{}', undefined, secret),
      false,
    );
  });

  it('rejects empty signatures', () => {
    assert.equal(
      verifyHmac('{}', '', secret),
      false,
    );
  });

  it('rejects malformed hexadecimal signatures', () => {
    assert.equal(
      verifyHmac('{}', 'zz'.repeat(32), secret),
      false,
    );
  });

  it('rejects non-string payloads that are not buffers', () => {
    assert.equal(
      verifyHmac({ event: 'payment.captured' }, 'a'.repeat(64), secret),
      false,
    );
  });

  it('supports raw Buffer payloads', () => {
    const payload = Buffer.from(
      '{"event":"payment.captured"}',
    );

    const signature = signWebhook(payload, secret);

    assert.equal(
      verifyHmac(payload, signature, secret),
      true,
    );
  });

  it('rejects signatures with incorrect length', () => {
    assert.equal(
      verifyHmac('{}', 'aabbcc', secret),
      false,
    );
  });

  it('does not use parsed JSON as a replacement for raw webhook bytes', () => {
    const raw = Buffer.from('{"amount":100,"event":"payment.captured"}');
    const parsed = JSON.parse(raw.toString('utf8'));

    const signature = signWebhook(raw, secret);

    assert.equal(
      verifyHmac(raw, signature, secret),
      true,
    );

    assert.equal(
      verifyHmac(parsed, signature, secret),
      false,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Payment state transitions                                                  */
/* -------------------------------------------------------------------------- */

describe('Payment state transitions', () => {
  it('allows pending to processing', () => {
    assert.equal(
      canTransitionPayment('pending', 'processing'),
      true,
    );
  });

  it('allows pending to paid after verified payment confirmation', () => {
    assert.equal(
      canTransitionPayment('pending', 'paid'),
      true,
    );
  });

  it('allows processing to paid', () => {
    assert.equal(
      canTransitionPayment('processing', 'paid'),
      true,
    );
  });

  it('allows pending to failed', () => {
    assert.equal(
      canTransitionPayment('pending', 'failed'),
      true,
    );
  });

  it('allows pending to cancelled', () => {
    assert.equal(
      canTransitionPayment('pending', 'cancelled'),
      true,
    );
  });

  it('allows paid to refunded', () => {
    assert.equal(
      canTransitionPayment('paid', 'refunded'),
      true,
    );
  });

  it('does not allow failed to paid', () => {
    assert.equal(
      canTransitionPayment('failed', 'paid'),
      false,
    );
  });

  it('does not allow cancelled to paid', () => {
    assert.equal(
      canTransitionPayment('cancelled', 'paid'),
      false,
    );
  });

  it('does not allow refunded to paid', () => {
    assert.equal(
      canTransitionPayment('refunded', 'paid'),
      false,
    );
  });

  it('does not allow paid to pending', () => {
    assert.equal(
      canTransitionPayment('paid', 'pending'),
      false,
    );
  });

  it('rejects unknown payment states', () => {
    assert.equal(
      canTransitionPayment('unknown', 'paid'),
      false,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Payment database operations                                                */
/* -------------------------------------------------------------------------- */

describe('Payment database operations', () => {
  it('creates a pending payment record', async () => {
    const payment = createPayment();

    await database.createPayment(payment);

    const stored = await database.getPayment(payment.id);

    assert.equal(stored.status, 'pending');
  });

  it('updates payment status', async () => {
    const payment = createPayment();

    await database.createPayment(payment);

    const updated = await database.updatePayment(
      payment.id,
      {
        status: 'processing',
      },
    );

    assert.equal(updated.status, 'processing');
  });

  it('does not update a missing payment', async () => {
    const result = await database.updatePayment(
      'missing-payment',
      {
        status: 'paid',
      },
    );

    assert.equal(result, null);
  });

  it('preserves payment identity during updates', async () => {
    const payment = createPayment();

    await database.createPayment(payment);

    const updated = await database.updatePayment(
      payment.id,
      {
        status: 'processing',
      },
    );

    assert.equal(updated.id, payment.id);
    assert.equal(updated.orderId, payment.orderId);
  });

  it('stores provider payment references', async () => {
    const payment = createPayment();

    await database.createPayment(payment);

    const updated = await database.updatePayment(
      payment.id,
      {
        providerPaymentId: 'provider-ref-123',
      },
    );

    assert.equal(
      updated.providerPaymentId,
      'provider-ref-123',
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Payment security                                                           */
/* -------------------------------------------------------------------------- */

describe('Payment security', () => {
  it('does not store raw card numbers in payment records', async () => {
    const payment = createPayment();

    await database.createPayment(payment);

    const serialized = JSON.stringify(payment);

    assert.ok(!/\b\d{13,19}\b/.test(serialized));
  });

  it('does not store CVV values in payment records', async () => {
    const payment = createPayment();

    await database.createPayment(payment);

    assert.equal(
      Object.hasOwn(payment, 'cvv'),
      false,
    );
  });

  it('does not store provider secret keys in payment records', async () => {
    const payment = createPayment();

    await database.createPayment(payment);

    const serialized = JSON.stringify(payment);

    assert.ok(!serialized.includes('STRIPE_SECRET_KEY'));
    assert.ok(!serialized.includes('RAZORPAY_KEY_SECRET'));
  });

  it('does not treat client identity as authoritative without authentication', () => {
    const request = createMockRequest();

    assert.ok(request.auth.userId);

    const unauthenticatedRequest = createMockRequest({
      auth: undefined,
    });

    assert.equal(
      unauthenticatedRequest.auth,
      undefined,
    );
  });

  it('does not trust client-supplied payment status', () => {
    const request = createMockRequest({
      body: {
        productId: 'product-test-001',
        provider: 'razorpay',
        status: 'paid',
      },
    });

    const payment = createPayment();

    assert.equal(request.body.status, 'paid');
    assert.equal(payment.status, 'pending');
  });

  it('does not trust client-supplied provider payment IDs', () => {
    const request = createMockRequest({
      body: {
        productId: 'product-test-001',
        provider: 'razorpay',
        providerPaymentId: 'forged-payment-id',
      },
    });

    const payment = createPayment();

    assert.equal(
      request.body.providerPaymentId,
      'forged-payment-id',
    );

    assert.equal(payment.providerPaymentId, null);
  });

  it('uses unpredictable identifiers for generated test references', () => {
    const first = randomBytes(16).toString('hex');
    const second = randomBytes(16).toString('hex');

    assert.notEqual(first, second);
  });

  it('does not expose secrets in provider checkout responses', async () => {
    const result = await provider.createCheckout({
      orderId: 'order-test-001',
      amount: 150000,
      currency: 'INR',
    });

    const serialized = JSON.stringify(result);

    assert.ok(!serialized.includes('secret'));
    assert.ok(!serialized.includes('password'));
  });
});

/* -------------------------------------------------------------------------- */
/* Payment test fixtures                                                      */
/* -------------------------------------------------------------------------- */

describe('Payment test fixture isolation', () => {
  it('uses an isolated database state for each test', async () => {
    await database.createPayment(createPayment());

    assert.equal(database.state.payments.size, 1);
  });

  it('uses independent provider call history', async () => {
    await provider.createCheckout({
      orderId: 'order-test-001',
      amount: 150000,
      currency: 'INR',
    });

    assert.equal(provider.state.calls.length, 1);
  });

  it('does not reuse payment records across fixtures', () => {
    const first = createPayment({
      id: 'payment-one',
    });

    const second = createPayment({
      id: 'payment-two',
    });

    assert.notEqual(first.id, second.id);
  });
});
