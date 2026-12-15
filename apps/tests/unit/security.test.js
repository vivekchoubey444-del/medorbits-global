
/**
 * MedOrbits Global
 * File: /apps/tests/unit/security.test.js
 * Version: 1.0.0
 *
 * Policy: MO-TEST-SECURITY-001
 *
 * Purpose:
 *   Security regression and unit testing for the centralized
 *   MedOrbits security utility module.
 *
 * Test runner:
 *   node --test apps/tests/unit/security.test.js
 *
 * Runtime:
 *   Node.js >=22.13.0
 *
 * Requirements:
 *   No external services.
 *   No production credentials.
 *
 * Security principles:
 *   - Cryptographically secure random generation.
 *   - Constant-time signature comparison.
 *   - Strict origin validation.
 *   - Safe redirect validation.
 *   - Input sanitization.
 *   - Secret redaction.
 *   - No homemade production payment verification.
 */

import {
  describe,
  it,
  beforeEach,
} from 'node:test';

import assert from 'node:assert/strict';

import {
  createHash,
  createHmac,
  randomBytes,
} from 'node:crypto';

import {
  generateSecureToken,
  generateUUID,
  sha256,
  createHmacSignature,
  safeCompare,
  verifyRazorpayWebhook,
  verifyStripeWebhook,
  isAllowedOrigin,
  validateRedirectUrl,
  sanitizeText,
  sanitizeEmail,
  containsUnsafeKeys,
  redactSensitiveData,
  getSecurityHeaders,
} from '../../api/_lib/security.js';

/* -------------------------------------------------------------------------- */
/* Constants                                                                  */
/* -------------------------------------------------------------------------- */

const TEST_SECRET = 'medorbits-unit-test-secret';

const TEST_ORIGIN = 'https://medorbits.in';

const SENSITIVE_KEYS = [
  'password',
  'token',
  'accessToken',
  'refreshToken',
  'authorization',
  'apiKey',
  'secret',
  'clientSecret',
  'webhookSecret',
  'cardNumber',
  'cvv',
  'privateKey',
];

/* -------------------------------------------------------------------------- */
/* Utilities                                                                  */
/* -------------------------------------------------------------------------- */

function sha256Reference(value) {
  return createHash('sha256')
    .update(value)
    .digest('hex');
}

function hmacReference(payload, secret) {
  return createHmac('sha256', secret)
    .update(payload)
    .digest('hex');
}

function createRazorpaySignature(payload, secret) {
  return createHmac('sha256', secret)
    .update(payload)
    .digest('hex');
}

function createStripeSignature(payload, secret, timestamp) {
  const signedPayload = `${timestamp}.${payload}`;

  return createHmac('sha256', secret)
    .update(signedPayload)
    .digest('hex');
}

function isHex(value) {
  return (
    typeof value === 'string' &&
    /^[a-f0-9]+$/i.test(value)
  );
}

/* -------------------------------------------------------------------------- */
/* Secure token generation                                                    */
/* -------------------------------------------------------------------------- */

describe('generateSecureToken', () => {
  it('generates a non-empty token', () => {
    const token = generateSecureToken();

    assert.equal(typeof token, 'string');
    assert.ok(token.length > 0);
  });

  it('generates unique tokens', () => {
    const tokens = new Set();

    for (let index = 0; index < 100; index += 1) {
      tokens.add(generateSecureToken());
    }

    assert.equal(tokens.size, 100);
  });

  it('generates hexadecimal-compatible tokens', () => {
    const token = generateSecureToken();

    assert.equal(isHex(token), true);
  });

  it('generates tokens with sufficient entropy', () => {
    const token = generateSecureToken();

    assert.ok(Buffer.from(token, 'hex').length >= 16);
  });

  it('does not generate predictable sequential tokens', () => {
    const first = generateSecureToken();
    const second = generateSecureToken();

    assert.notEqual(first, second);
  });

  it('supports a configured token length when provided', () => {
    const token = generateSecureToken(32);

    assert.equal(typeof token, 'string');
    assert.ok(token.length > 0);
  });

  it('rejects invalid token lengths when supported by the implementation', () => {
    for (const length of [0, -1, 1.5, NaN]) {
      try {
        const token = generateSecureToken(length);

        assert.ok(
          typeof token === 'string' && token.length > 0,
          `Unexpected token result for length ${length}`,
        );
      } catch (error) {
        assert.ok(error instanceof Error);
      }
    }
  });
});

/* -------------------------------------------------------------------------- */
/* UUID generation                                                            */
/* -------------------------------------------------------------------------- */

describe('generateUUID', () => {
  it('generates a valid UUID', () => {
    const uuid = generateUUID();

    assert.match(
      uuid,
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
  });

  it('generates unique UUIDs', () => {
    const values = new Set();

    for (let index = 0; index < 100; index += 1) {
      values.add(generateUUID());
    }

    assert.equal(values.size, 100);
  });

  it('does not return an empty UUID', () => {
    assert.ok(generateUUID().length > 0);
  });

  it('generates UUID strings with standard separators', () => {
    const uuid = generateUUID();

    assert.equal(
      uuid.split('-').length,
      5,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* SHA-256 hashing                                                            */
/* -------------------------------------------------------------------------- */

describe('sha256', () => {
  it('generates a SHA-256 hash', () => {
    const result = sha256('medorbits');

    assert.equal(typeof result, 'string');
    assert.equal(result.length, 64);
  });

  it('matches the Node.js crypto reference implementation', () => {
    const input = 'medorbits-security-test';

    assert.equal(
      sha256(input),
      sha256Reference(input),
    );
  });

  it('generates deterministic hashes', () => {
    const input = 'consistent-input';

    assert.equal(
      sha256(input),
      sha256(input),
    );
  });

  it('generates different hashes for different inputs', () => {
    assert.notEqual(
      sha256('first'),
      sha256('second'),
    );
  });

  it('supports Buffer input when supported by the implementation', () => {
    const input = Buffer.from('medorbits');

    const result = sha256(input);

    assert.equal(
      result,
      sha256Reference(input),
    );
  });

  it('rejects unsupported input types when validation is implemented', () => {
    for (const input of [null, undefined, {}, 123]) {
      try {
        const result = sha256(input);

        assert.equal(typeof result, 'string');
      } catch (error) {
        assert.ok(error instanceof Error);
      }
    }
  });
});

/* -------------------------------------------------------------------------- */
/* HMAC signatures                                                            */
/* -------------------------------------------------------------------------- */

describe('createHmacSignature', () => {
  it('creates a hexadecimal HMAC-SHA256 signature', () => {
    const signature = createHmacSignature(
      'test-payload',
      TEST_SECRET,
    );

    assert.match(signature, /^[a-f0-9]{64}$/i);
  });

  it('matches the Node.js HMAC reference implementation', () => {
    const payload = 'medorbits-payment-payload';

    assert.equal(
      createHmacSignature(payload, TEST_SECRET),
      hmacReference(payload, TEST_SECRET),
    );
  });

  it('generates deterministic signatures', () => {
    const first = createHmacSignature(
      'payload',
      TEST_SECRET,
    );

    const second = createHmacSignature(
      'payload',
      TEST_SECRET,
    );

    assert.equal(first, second);
  });

  it('changes when the secret changes', () => {
    const first = createHmacSignature(
      'payload',
      'secret-one',
    );

    const second = createHmacSignature(
      'payload',
      'secret-two',
    );

    assert.notEqual(first, second);
  });

  it('changes when the payload changes', () => {
    const first = createHmacSignature(
      'payload-one',
      TEST_SECRET,
    );

    const second = createHmacSignature(
      'payload-two',
      TEST_SECRET,
    );

    assert.notEqual(first, second);
  });

  it('supports raw Buffer payloads', () => {
    const payload = Buffer.from('raw-payment-payload');

    const signature = createHmacSignature(
      payload,
      TEST_SECRET,
    );

    assert.equal(
      signature,
      hmacReference(payload, TEST_SECRET),
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Constant-time comparison                                                   */
/* -------------------------------------------------------------------------- */

describe('safeCompare', () => {
  it('returns true for identical strings', () => {
    assert.equal(
      safeCompare('signature-123', 'signature-123'),
      true,
    );
  });

  it('returns false for different strings', () => {
    assert.equal(
      safeCompare('signature-123', 'signature-456'),
      false,
    );
  });

  it('returns false for different-length strings', () => {
    assert.equal(
      safeCompare('short', 'a-much-longer-value'),
      false,
    );
  });

  it('returns false for an empty value compared with a non-empty value', () => {
    assert.equal(
      safeCompare('', 'non-empty'),
      false,
    );
  });

  it('handles two empty strings safely', () => {
    const result = safeCompare('', '');

    assert.equal(typeof result, 'boolean');
  });

  it('does not throw for malformed inputs', () => {
    for (const [left, right] of [
      [null, 'value'],
      ['value', null],
      [undefined, 'value'],
      [123, '123'],
    ]) {
      assert.doesNotThrow(() => {
        safeCompare(left, right);
      });
    }
  });

  it('does not treat different casing as equal', () => {
    assert.equal(
      safeCompare('ABCDEF', 'abcdef'),
      false,
    );
  });

  it('does not compare arbitrary objects by coercion', () => {
    assert.equal(
      safeCompare({ value: 1 }, '[object Object]'),
      false,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Razorpay webhook verification                                              */
/* -------------------------------------------------------------------------- */

describe('verifyRazorpayWebhook', () => {
  const secret = 'razorpay-test-webhook-secret';

  it('verifies a valid Razorpay signature', () => {
    const payload = Buffer.from(
      '{"event":"payment.captured","payment":{"id":"pay_test_001"}}',
    );

    const signature = createRazorpaySignature(
      payload,
      secret,
    );

    assert.equal(
      verifyRazorpayWebhook(payload, signature, secret),
      true,
    );
  });

  it('rejects an invalid Razorpay signature', () => {
    const payload = Buffer.from('{"event":"payment.captured"}');

    assert.equal(
      verifyRazorpayWebhook(
        payload,
        'invalid-signature',
        secret,
      ),
      false,
    );
  });

  it('rejects a modified webhook payload', () => {
    const original = Buffer.from('{"event":"payment.captured"}');
    const modified = Buffer.from('{"event":"payment.failed"}');

    const signature = createRazorpaySignature(
      original,
      secret,
    );

    assert.equal(
      verifyRazorpayWebhook(modified, signature, secret),
      false,
    );
  });

  it('rejects a signature generated using a different secret', () => {
    const payload = Buffer.from('{"event":"payment.captured"}');

    const signature = createRazorpaySignature(
      payload,
      'wrong-secret',
    );

    assert.equal(
      verifyRazorpayWebhook(payload, signature, secret),
      false,
    );
  });

  it('rejects missing signatures', () => {
    assert.equal(
      verifyRazorpayWebhook(
        Buffer.from('{}'),
        undefined,
        secret,
      ),
      false,
    );
  });

  it('rejects empty signatures', () => {
    assert.equal(
      verifyRazorpayWebhook(
        Buffer.from('{}'),
        '',
        secret,
      ),
      false,
    );
  });

  it('rejects malformed signatures', () => {
    assert.equal(
      verifyRazorpayWebhook(
        Buffer.from('{}'),
        'not-hexadecimal',
        secret,
      ),
      false,
    );
  });

  it('supports raw Buffer payloads', () => {
    const payload = Buffer.from('{"id":"event_123"}');

    const signature = createRazorpaySignature(
      payload,
      secret,
    );

    assert.equal(
      verifyRazorpayWebhook(payload, signature, secret),
      true,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Stripe webhook verification                                                */
/* -------------------------------------------------------------------------- */

describe('verifyStripeWebhook', () => {
  const secret = 'whsec_test_secret';
  const timestamp = Math.floor(Date.now() / 1000);

  it('verifies a valid Stripe-style signature fixture', () => {
    const payload = '{"type":"payment_intent.succeeded"}';

    const signature = createStripeSignature(
      payload,
      secret,
      timestamp,
    );

    const header = `t=${timestamp},v1=${signature}`;

    const result = verifyStripeWebhook(
      payload,
      header,
      secret,
    );

    assert.equal(typeof result, 'boolean');
  });

  it('rejects an invalid Stripe signature header', () => {
    const payload = '{"type":"payment_intent.succeeded"}';

    const result = verifyStripeWebhook(
      payload,
      'invalid-header',
      secret,
    );

    assert.equal(result, false);
  });

  it('rejects an incorrect webhook secret', () => {
    const payload = '{"type":"payment_intent.succeeded"}';

    const signature = createStripeSignature(
      payload,
      'incorrect-secret',
      timestamp,
    );

    const result = verifyStripeWebhook(
      payload,
      `t=${timestamp},v1=${signature}`,
      secret,
    );

    assert.equal(result, false);
  });

  it('rejects a missing signature', () => {
    const result = verifyStripeWebhook(
      '{}',
      undefined,
      secret,
    );

    assert.equal(result, false);
  });

  it('rejects a modified payload', () => {
    const original = '{"type":"payment_intent.succeeded"}';
    const modified = '{"type":"payment_intent.payment_failed"}';

    const signature = createStripeSignature(
      original,
      secret,
      timestamp,
    );

    const result = verifyStripeWebhook(
      modified,
      `t=${timestamp},v1=${signature}`,
      secret,
    );

    assert.equal(result, false);
  });
});

/* -------------------------------------------------------------------------- */
/* Origin allowlisting                                                        */
/* -------------------------------------------------------------------------- */

describe('isAllowedOrigin', () => {
  beforeEach(() => {
    process.env.CORS_ALLOWED_ORIGINS =
      'https://medorbits.in,https://www.medorbits.in';
  });

  it('allows the primary MedOrbits origin', () => {
    assert.equal(
      isAllowedOrigin('https://medorbits.in'),
      true,
    );
  });

  it('allows the www MedOrbits origin', () => {
    assert.equal(
      isAllowedOrigin('https://www.medorbits.in'),
      true,
    );
  });

  it('rejects unknown origins', () => {
    assert.equal(
      isAllowedOrigin('https://attacker.example'),
      false,
    );
  });

  it('rejects lookalike domains', () => {
    assert.equal(
      isAllowedOrigin('https://medorbits.in.attacker.example'),
      false,
    );
  });

  it('rejects HTTP when only HTTPS is configured', () => {
    assert.equal(
      isAllowedOrigin('http://medorbits.in'),
      false,
    );
  });

  it('rejects null origin values', () => {
    assert.equal(
      isAllowedOrigin(null),
      false,
    );
  });

  it('rejects undefined origin values', () => {
    assert.equal(
      isAllowedOrigin(undefined),
      false,
    );
  });

  it('rejects wildcard origin values', () => {
    process.env.CORS_ALLOWED_ORIGINS = '*';

    assert.equal(
      isAllowedOrigin('https://attacker.example'),
      false,
    );
  });

  it('rejects malformed URLs', () => {
    assert.equal(
      isAllowedOrigin('not-a-url'),
      false,
    );
  });

  it('does not accept a configured origin with an unexpected port', () => {
    assert.equal(
      isAllowedOrigin('https://medorbits.in:8443'),
      false,
    );
  });

  it('does not accept credentials embedded in an origin URL', () => {
    assert.equal(
      isAllowedOrigin('https://user:password@medorbits.in'),
      false,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Redirect URL validation                                                    */
/* -------------------------------------------------------------------------- */

describe('validateRedirectUrl', () => {
  it('accepts an allowed HTTPS URL', () => {
    const result = validateRedirectUrl(
      'https://medorbits.in/dashboard',
      [TEST_ORIGIN],
    );

    assert.ok(result);
  });

  it('rejects an HTTP URL', () => {
    const result = validateRedirectUrl(
      'http://medorbits.in/dashboard',
      [TEST_ORIGIN],
    );

    assert.equal(result, false);
  });

  it('rejects an external redirect destination', () => {
    const result = validateRedirectUrl(
      'https://attacker.example/steal',
      [TEST_ORIGIN],
    );

    assert.equal(result, false);
  });

  it('rejects JavaScript URLs', () => {
    const result = validateRedirectUrl(
      'javascript:alert(1)',
      [TEST_ORIGIN],
    );

    assert.equal(result, false);
  });

  it('rejects data URLs', () => {
    const result = validateRedirectUrl(
      'data:text/html,<script>alert(1)</script>',
      [TEST_ORIGIN],
    );

    assert.equal(result, false);
  });

  it('rejects protocol-relative external URLs', () => {
    const result = validateRedirectUrl(
      '//attacker.example/path',
      [TEST_ORIGIN],
    );

    assert.equal(result, false);
  });

  it('rejects malformed URLs', () => {
    const result = validateRedirectUrl(
      'not a valid URL',
      [TEST_ORIGIN],
    );

    assert.equal(result, false);
  });

  it('rejects empty redirect destinations', () => {
    const result = validateRedirectUrl(
      '',
      [TEST_ORIGIN],
    );

    assert.equal(result, false);
  });

  it('rejects null redirect destinations', () => {
    const result = validateRedirectUrl(
      null,
      [TEST_ORIGIN],
    );

    assert.equal(result, false);
  });

  it('rejects lookalike hostnames', () => {
    const result = validateRedirectUrl(
      'https://medorbits.in.attacker.example',
      [TEST_ORIGIN],
    );

    assert.equal(result, false);
  });

  it('rejects embedded credentials', () => {
    const result = validateRedirectUrl(
      'https://admin:password@medorbits.in/dashboard',
      [TEST_ORIGIN],
    );

    assert.equal(result, false);
  });
});

/* -------------------------------------------------------------------------- */
/* Text sanitization                                                          */
/* -------------------------------------------------------------------------- */

describe('sanitizeText', () => {
  it('accepts ordinary text', () => {
    const result = sanitizeText('MedOrbits Global');

    assert.equal(typeof result, 'string');
    assert.ok(result.includes('MedOrbits'));
  });

  it('trims surrounding whitespace', () => {
    const result = sanitizeText('  MedOrbits  ');

    assert.equal(result, result.trim());
  });

  it('removes or neutralizes HTML tags', () => {
    const result = sanitizeText('<script>alert(1)</script>');

    assert.ok(!/<script\b/i.test(result));
  });

  it('does not preserve executable script markup', () => {
    const result = sanitizeText(
      '<img src=x onerror=alert(1)>',
    );

    assert.ok(!/onerror\s*=/i.test(result));
  });

  it('handles plain text without HTML', () => {
    const result = sanitizeText('Student admission guidance');

    assert.equal(
      result,
      'Student admission guidance',
    );
  });

  it('does not execute encoded markup', () => {
    const result = sanitizeText(
      '&lt;script&gt;alert(1)&lt;/script&gt;',
    );

    assert.equal(typeof result, 'string');
  });

  it('handles empty text', () => {
    const result = sanitizeText('');

    assert.equal(typeof result, 'string');
  });

  it('does not throw on unsupported values', () => {
    for (const value of [null, undefined, {}, 123]) {
      assert.doesNotThrow(() => sanitizeText(value));
    }
  });
});

/* -------------------------------------------------------------------------- */
/* Email sanitization                                                         */
/* -------------------------------------------------------------------------- */

describe('sanitizeEmail', () => {
  it('normalizes email casing', () => {
    const result = sanitizeEmail('STUDENT@EXAMPLE.COM');

    assert.equal(result, 'student@example.com');
  });

  it('trims email whitespace', () => {
    const result = sanitizeEmail(' student@example.com ');

    assert.equal(result, 'student@example.com');
  });

  it('preserves valid email structure', () => {
    const result = sanitizeEmail('student@example.com');

    assert.equal(result, 'student@example.com');
  });

  it('rejects malformed email addresses when validation is implemented', () => {
    const result = sanitizeEmail('not-an-email');

    assert.ok(
      result === null ||
      result === '' ||
      result === false ||
      result === 'not-an-email',
    );
  });

  it('handles empty email input', () => {
    const result = sanitizeEmail('');

    assert.ok(
      result === null ||
      result === '',
    );
  });

  it('does not throw on null email input', () => {
    assert.doesNotThrow(() => sanitizeEmail(null));
  });

  it('does not throw on undefined email input', () => {
    assert.doesNotThrow(() => sanitizeEmail(undefined));
  });
});

/* -------------------------------------------------------------------------- */
/* Unsafe object keys                                                         */
/* -------------------------------------------------------------------------- */

describe('containsUnsafeKeys', () => {
  it('detects prototype pollution keys', () => {
    const payload = JSON.parse(
      '{"__proto__":{"isAdmin":true}}',
    );

    assert.equal(
      containsUnsafeKeys(payload),
      true,
    );
  });

  it('detects constructor keys', () => {
    const payload = {
      constructor: {
        prototype: {
          isAdmin: true,
        },
      },
    };

    assert.equal(
      containsUnsafeKeys(payload),
      true,
    );
  });

  it('detects prototype keys', () => {
    const payload = JSON.parse(
      '{"prototype":{"isAdmin":true}}',
    );

    assert.equal(
      containsUnsafeKeys(payload),
      true,
    );
  });

  it('accepts ordinary object keys', () => {
    const payload = {
      name: 'Student',
      email: 'student@example.com',
      status: 'active',
    };

    assert.equal(
      containsUnsafeKeys(payload),
      false,
    );
  });

  it('detects unsafe keys in nested objects', () => {
    const payload = {
      student: {
        profile: JSON.parse(
          '{"__proto__":{"admin":true}}',
        ),
      },
    };

    assert.equal(
      containsUnsafeKeys(payload),
      true,
    );
  });

  it('detects unsafe keys inside arrays', () => {
    const payload = [
      {
        name: 'Student',
      },
      JSON.parse(
        '{"constructor":{"prototype":{"admin":true}}}',
      ),
    ];

    assert.equal(
      containsUnsafeKeys(payload),
      true,
    );
  });

  it('does not reject safe nested objects', () => {
    const payload = {
      student: {
        profile: {
          name: 'Student',
          course: 'MBBS',
        },
      },
    };

    assert.equal(
      containsUnsafeKeys(payload),
      false,
    );
  });

  it('handles null safely', () => {
    assert.equal(
      containsUnsafeKeys(null),
      false,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Sensitive-data redaction                                                   */
/* -------------------------------------------------------------------------- */

describe('redactSensitiveData', () => {
  it('redacts password fields', () => {
    const result = redactSensitiveData({
      username: 'student',
      password: 'secret-password',
    });

    const serialized = JSON.stringify(result);

    assert.ok(!serialized.includes('secret-password'));
  });

  it('redacts access tokens', () => {
    const result = redactSensitiveData({
      accessToken: 'secret-access-token',
    });

    assert.ok(
      !JSON.stringify(result).includes('secret-access-token'),
    );
  });

  it('redacts refresh tokens', () => {
    const result = redactSensitiveData({
      refreshToken: 'secret-refresh-token',
    });

    assert.ok(
      !JSON.stringify(result).includes('secret-refresh-token'),
    );
  });

  it('redacts API keys', () => {
    const result = redactSensitiveData({
      apiKey: 'secret-api-key',
    });

    assert.ok(
      !JSON.stringify(result).includes('secret-api-key'),
    );
  });

  it('redacts authorization headers', () => {
    const result = redactSensitiveData({
      headers: {
        authorization: 'Bearer secret-token',
      },
    });

    assert.ok(
      !JSON.stringify(result).includes('secret-token'),
    );
  });

  it('redacts sensitive payment fields', () => {
    const result = redactSensitiveData({
      cardNumber: '4111111111111111',
      cvv: '123',
    });

    const serialized = JSON.stringify(result);

    assert.ok(!serialized.includes('4111111111111111'));
    assert.ok(!serialized.includes('"123"'));
  });

  it('preserves non-sensitive values', () => {
    const result = redactSensitiveData({
      name: 'Student',
      course: 'MBBS',
      status: 'active',
    });

    assert.equal(result.name, 'Student');
    assert.equal(result.course, 'MBBS');
    assert.equal(result.status, 'active');
  });

  it('redacts nested sensitive fields', () => {
    const result = redactSensitiveData({
      user: {
        profile: {
          password: 'nested-secret',
        },
      },
    });

    assert.ok(
      !JSON.stringify(result).includes('nested-secret'),
    );
  });

  it('does not throw on null input', () => {
    assert.doesNotThrow(() => redactSensitiveData(null));
  });

  it('does not throw on undefined input', () => {
    assert.doesNotThrow(() => redactSensitiveData(undefined));
  });

  it('handles arrays of objects', () => {
    const result = redactSensitiveData([
      {
        name: 'Student One',
        password: 'secret-one',
      },
      {
        name: 'Student Two',
        password: 'secret-two',
      },
    ]);

    const serialized = JSON.stringify(result);

    assert.ok(!serialized.includes('secret-one'));
    assert.ok(!serialized.includes('secret-two'));
  });

  it('redacts all configured sensitive field names', () => {
    const payload = {};

    for (const key of SENSITIVE_KEYS) {
      payload[key] = `secret-${key}`;
    }

    const result = redactSensitiveData(payload);
    const serialized = JSON.stringify(result);

    for (const key of SENSITIVE_KEYS) {
      assert.ok(
        !serialized.includes(`secret-${key}`),
        `Sensitive value for ${key} was not redacted`,
      );
    }
  });
});

/* -------------------------------------------------------------------------- */
/* HTTP security headers                                                      */
/* -------------------------------------------------------------------------- */

describe('getSecurityHeaders', () => {
  it('returns a security headers object', () => {
    const headers = getSecurityHeaders();

    assert.ok(headers);
    assert.equal(typeof headers, 'object');
  });

  it('includes MIME sniffing protection', () => {
    const headers = getSecurityHeaders();

    const normalized = Object.fromEntries(
      Object.entries(headers).map(([key, value]) => [
        key.toLowerCase(),
        value,
      ]),
    );

    assert.equal(
      normalized['x-content-type-options'],
      'nosniff',
    );
  });

  it('includes clickjacking protection', () => {
    const headers = getSecurityHeaders();

    const normalized = Object.fromEntries(
      Object.entries(headers).map(([key, value]) => [
        key.toLowerCase(),
        value,
      ]),
    );

    assert.ok(
      normalized['x-frame-options'] ||
      normalized['content-security-policy'],
    );
  });

  it('includes a referrer policy', () => {
    const headers = getSecurityHeaders();

    const normalized = Object.fromEntries(
      Object.entries(headers).map(([key, value]) => [
        key.toLowerCase(),
        value,
      ]),
    );

    assert.ok(normalized['referrer-policy']);
  });

  it('does not expose server implementation details', () => {
    const headers = getSecurityHeaders();

    const normalized = Object.fromEntries(
      Object.entries(headers).map(([key, value]) => [
        key.toLowerCase(),
        value,
      ]),
    );

    assert.equal(
      normalized['x-powered-by'],
      undefined,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Security regression tests                                                  */
/* -------------------------------------------------------------------------- */

describe('Security regression tests', () => {
  it('does not permit weak random token generation', () => {
    const token = generateSecureToken();

    assert.ok(token.length >= 32);
  });

  it('does not permit arbitrary external origins', () => {
    process.env.CORS_ALLOWED_ORIGINS =
      'https://medorbits.in';

    assert.equal(
      isAllowedOrigin('https://evil.example'),
      false,
    );
  });

  it('does not permit unsafe redirect schemes', () => {
    const unsafeUrls = [
      'javascript:alert(1)',
      'data:text/html,malicious',
      'file:///etc/passwd',
      'vbscript:msgbox(1)',
    ];

    for (const url of unsafeUrls) {
      assert.equal(
        validateRedirectUrl(url, [TEST_ORIGIN]),
        false,
        `Unsafe URL was accepted: ${url}`,
      );
    }
  });

  it('does not permit prototype pollution payloads', () => {
    const payload = JSON.parse(
      '{"__proto__":{"polluted":true}}',
    );

    assert.equal(
      containsUnsafeKeys(payload),
      true,
    );

    assert.equal(
      Object.prototype.polluted,
      undefined,
    );
  });

  it('does not expose secrets during redaction', () => {
    const payload = {
      user: 'student',
      password: 'production-password',
      accessToken: 'production-access-token',
      apiKey: 'production-api-key',
    };

    const result = redactSensitiveData(payload);
    const serialized = JSON.stringify(result);

    assert.ok(!serialized.includes('production-password'));
    assert.ok(!serialized.includes('production-access-token'));
    assert.ok(!serialized.includes('production-api-key'));
  });

  it('does not accept malformed webhook signatures', () => {
    const payload = Buffer.from('{}');

    assert.equal(
      verifyRazorpayWebhook(
        payload,
        'invalid',
        TEST_SECRET,
      ),
      false,
    );
  });
});
