
'use strict';

/**
 * =============================================================================
 * MedOrbits API - Authentication Service Tests
 * File: /api/tests/auth-service.test.js
 * Version: 1.0.0
 *
 * Tests:
 *   1. Email normalization.
 *   2. Registration password validation.
 *   3. Account type validation and admin role protection.
 *   4. Explicit terms acceptance.
 *   5. Session cookie parsing.
 *   6. Password reset token validation.
 *   7. Password reset minimum length.
 *   8. Password confirmation matching.
 *
 * Requirements:
 *   - Node.js >= 22
 *   - node:test
 *   - node:assert/strict
 *
 * =============================================================================
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const auth = require('../services/auth-service');

// =============================================================================
// TEST DATA
// =============================================================================

const VALID_PASSWORD = 'A-very-long-password-123';

function validRegistration(overrides = {}) {
    return {
        name: 'Test User',
        email: 'test@example.com',
        password: VALID_PASSWORD,
        accountType: 'student',
        termsAccepted: true,
        ...overrides,
    };
}

// =============================================================================
// EMAIL NORMALIZATION
// =============================================================================

test('normalizes email addresses', () => {
    assert.equal(
        auth.normalizeEmail('  USER@Example.COM '),
        'user@example.com'
    );
});

// =============================================================================
// REGISTRATION VALIDATION
// =============================================================================

test('rejects short passwords at registration validation', () => {
    assert.throws(
        () => auth.validateRegistration(
            validRegistration({
                password: 'short',
            })
        ),
        /Password must contain/
    );
});

test('rejects client-selected admin role/account type', () => {
    assert.throws(
        () => auth.validateRegistration(
            validRegistration({
                accountType: 'admin',
            })
        ),
        /valid account type/
    );
});

test('requires explicit terms acceptance', () => {
    assert.throws(
        () => auth.validateRegistration({
            name: 'Test User',
            email: 'test@example.com',
            password: VALID_PASSWORD,
            accountType: 'student',
        }),
        /accept the terms/
    );
});

// =============================================================================
// COOKIE PARSING
// =============================================================================

test('cookie parser extracts session cookie', () => {
    const cookies = auth.parseCookies(
        'a=b; medorbits_session=abc123'
    );

    assert.equal(
        cookies.medorbits_session,
        'abc123'
    );
});

// =============================================================================
// PASSWORD RESET VALIDATION
// =============================================================================

test('password reset rejects malformed one-time tokens before database access', async () => {
    await assert.rejects(
        auth.resetPassword({
            token: 'bad',
            newPassword: VALID_PASSWORD,
        }),
        (error) => error.code === 'INVALID_TOKEN'
    );
});

test('password reset enforces the server-side minimum length', async () => {
    await assert.rejects(
        auth.resetPassword({
            token: 'x'.repeat(40),
            newPassword: 'short',
        }),
        (error) => error.code === 'WEAK_PASSWORD'
    );
});

test('password reset rejects mismatched confirmation values', async () => {
    await assert.rejects(
        auth.resetPassword({
            token: 'x'.repeat(40),
            newPassword: VALID_PASSWORD,
            confirmPassword: 'not-the-same',
        }),
        (error) => error.code === 'PASSWORD_MISMATCH'
    );
});
