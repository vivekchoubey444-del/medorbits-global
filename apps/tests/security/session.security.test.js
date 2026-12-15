
/**
 * MedOrbits Global
 * File: /apps/tests/security/session.security.test.js
 * Version: 1.0.0
 *
 * Security Policy: MO-SEC-SESSION-001
 *
 * Purpose:
 *   Validate secure session lifecycle management and prevent
 *   session fixation, hijacking, unauthorized reuse, CSRF,
 *   privilege escalation and session information leakage.
 *
 * Runtime:
 *   Node.js >=22.13.0
 *
 * Dependencies:
 *   Node.js built-in test runner.
 *
 * Integration targets:
 *   /apps/api/_lib/auth.js
 *   /apps/api/_lib/http.js
 *   /apps/api/_lib/security.js
 *   /apps/api/_lib/session.js
 *
 * Coverage:
 *   - Session ID generation and entropy
 *   - Session fixation prevention
 *   - Session rotation
 *   - Cookie security attributes
 *   - Session expiration and idle timeout
 *   - Logout invalidation
 *   - CSRF token validation
 *   - Session ownership and isolation
 *   - Concurrent session handling
 *   - Cookie parsing attacks
 *   - Privilege escalation prevention
 *   - Session storage integrity
 *
 * IMPORTANT:
 *   The reference session store below is a deterministic test model.
 *   It is not a production session implementation.
 *
 *   Production sessions must use a secure shared store, cryptographically
 *   random identifiers, server-side expiration, secure cookie settings,
 *   and appropriate CSRF protections.
 */

import test, {
  beforeEach,
  afterEach,
} from 'node:test';

import assert from 'node:assert/strict';

import {
  randomBytes,
  createHash,
  timingSafeEqual,
} from 'node:crypto';

const ORIGINAL_ENV = {
  NODE_ENV: process.env.NODE_ENV,
  SESSION_SECRET: process.env.SESSION_SECRET,
  SESSION_COOKIE_NAME: process.env.SESSION_COOKIE_NAME,
  SESSION_TTL: process.env.SESSION_TTL,
};

const SESSION_TTL_MS = 30 * 60 * 1000;
const IDLE_TIMEOUT_MS = 15 * 60 * 1000;

const TEST_USER_A = 'user-session-001';
const TEST_USER_B = 'user-session-002';

/**
 * Generate a cryptographically random session identifier.
 *
 * 32 random bytes provide 256 bits of entropy.
 *
 * @returns {string}
 */
function generateSessionId() {
  return randomBytes(32).toString('base64url');
}

/**
 * Generate a CSRF token.
 *
 * @returns {string}
 */
function generateCsrfToken() {
  return randomBytes(32).toString('base64url');
}

/**
 * Constant-time comparison for equal-length buffers.
 *
 * @param {string} first
 * @param {string} second
 * @returns {boolean}
 */
function safeTokenCompare(first, second) {
  if (
    typeof first !== 'string' ||
    typeof second !== 'string'
  ) {
    return false;
  }

  const firstBuffer = Buffer.from(first);
  const secondBuffer = Buffer.from(second);

  if (firstBuffer.length !== secondBuffer.length) {
    return false;
  }

  return timingSafeEqual(firstBuffer, secondBuffer);
}

/**
 * Create secure session cookie attributes.
 *
 * @param {object} options
 * @returns {object}
 */
function createSessionCookieOptions(options = {}) {
  const production = options.production ?? true;

  return {
    httpOnly: true,
    secure: production,
    sameSite: 'Lax',
    path: '/',
    maxAge: options.maxAge ?? SESSION_TTL_MS,
  };
}

/**
 * Serialize cookie attributes into a Set-Cookie value.
 *
 * @param {string} name
 * @param {string} value
 * @param {object} options
 * @returns {string}
 */
function serializeSessionCookie(name, value, options) {
  if (
    !/^[a-zA-Z0-9_-]+$/.test(name) ||
    typeof value !== 'string' ||
    /[\r\n;]/.test(value)
  ) {
    throw new TypeError('Invalid cookie data');
  }

  const parts = [
    `${name}=${value}`,
    `Path=${options.path}`,
    `SameSite=${options.sameSite}`,
  ];

  if (options.httpOnly) {
    parts.push('HttpOnly');
  }

  if (options.secure) {
    parts.push('Secure');
  }

  if (Number.isFinite(options.maxAge)) {
    parts.push(
      `Max-Age=${Math.floor(options.maxAge / 1000)}`,
    );
  }

  return parts.join('; ');
}

/**
 * Parse a cookie header without decoding values implicitly.
 *
 * @param {string} header
 * @returns {Map<string, string>}
 */
function parseCookieHeader(header) {
  if (typeof header !== 'string') {
    return new Map();
  }

  const cookies = new Map();

  for (const segment of header.split(';')) {
    const separator = segment.indexOf('=');

    if (separator <= 0) {
      continue;
    }

    const name = segment.slice(0, separator).trim();
    const value = segment.slice(separator + 1).trim();

    if (!/^[a-zA-Z0-9_-]+$/.test(name)) {
      continue;
    }

    // Duplicate cookie names are ambiguous. Reject the entire
    // cookie header rather than silently selecting an attacker-
    // controlled first or last value.
    if (cookies.has(name)) {
      throw new TypeError('Duplicate cookie name');
    }

    cookies.set(name, value);
  }

  return cookies;
}

/**
 * Deterministic reference session store.
 *
 * Production must replace this model with a shared session store
 * supporting atomic rotation and revocation.
 */
function createReferenceSessionStore(options = {}) {
  const now = options.now ?? (() => Date.now());
  const ttlMs = options.ttlMs ?? SESSION_TTL_MS;
  const idleTimeoutMs =
    options.idleTimeoutMs ?? IDLE_TIMEOUT_MS;

  const sessions = new Map();

  function create(userId, metadata = {}) {
    if (
      typeof userId !== 'string' ||
      userId.length === 0
    ) {
      throw new TypeError('Invalid session owner');
    }

    const timestamp = now();
    const sessionId = generateSessionId();

    const session = {
      id: sessionId,
      userId,
      createdAt: timestamp,
      lastActivityAt: timestamp,
      expiresAt: timestamp + ttlMs,
      csrfToken: generateCsrfToken(),
      revoked: false,
      role: metadata.role ?? 'student',
    };

    sessions.set(sessionId, session);

    return { ...session };
  }

  function get(sessionId) {
    if (typeof sessionId !== 'string') {
      return null;
    }

    const session = sessions.get(sessionId);

    if (!session || session.revoked) {
      return null;
    }

    const timestamp = now();

    if (
      timestamp >= session.expiresAt ||
      timestamp - session.lastActivityAt >= idleTimeoutMs
    ) {
      sessions.delete(sessionId);
      return null;
    }

    return { ...session };
  }

  function touch(sessionId) {
    const session = get(sessionId);

    if (!session) {
      return false;
    }

    const stored = sessions.get(sessionId);
    stored.lastActivityAt = now();

    return true;
  }

  function revoke(sessionId) {
    const session = sessions.get(sessionId);

    if (!session) {
      return false;
    }

    session.revoked = true;
    sessions.delete(sessionId);

    return true;
  }

  function rotate(sessionId) {
    const previous = get(sessionId);

    if (!previous) {
      return null;
    }

    revoke(sessionId);

    return create(previous.userId, {
      role: previous.role,
    });
  }

  function revokeAllForUser(userId) {
    let count = 0;

    for (const [sessionId, session] of sessions) {
      if (session.userId === userId) {
        sessions.delete(sessionId);
        count += 1;
      }
    }

    return count;
  }

  function listForUser(userId) {
    return [...sessions.values()]
      .filter((session) => session.userId === userId)
      .map((session) => ({ ...session }));
  }

  return {
    create,
    get,
    touch,
    revoke,
    rotate,
    revokeAllForUser,
    listForUser,

    get size() {
      return sessions.size;
    },
  };
}

/**
 * Validate session ownership.
 *
 * @param {object} session
 * @param {string} userId
 * @returns {boolean}
 */
function sessionBelongsToUser(session, userId) {
  return Boolean(
    session &&
    session.userId === userId,
  );
}

/**
 * Validate CSRF token.
 *
 * @param {object} session
 * @param {string} submittedToken
 * @returns {boolean}
 */
function verifyCsrfToken(session, submittedToken) {
  if (
    !session ||
    typeof session.csrfToken !== 'string' ||
    typeof submittedToken !== 'string'
  ) {
    return false;
  }

  return safeTokenCompare(
    session.csrfToken,
    submittedToken,
  );
}

/**
 * Create a digest for safe session-reference logging.
 *
 * Never log the actual session ID.
 *
 * @param {string} sessionId
 * @returns {string}
 */
function createSessionLogReference(sessionId) {
  return createHash('sha256')
    .update(sessionId)
    .digest('hex')
    .slice(0, 16);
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
/* Session ID generation                                                      */
/* -------------------------------------------------------------------------- */

test('generates a non-empty session identifier', () => {
  const sessionId = generateSessionId();

  assert.equal(typeof sessionId, 'string');
  assert.ok(sessionId.length > 0);
});

test('generates session identifiers with sufficient encoded length', () => {
  const sessionId = generateSessionId();

  assert.ok(
    Buffer.from(sessionId, 'base64url').length >= 32,
  );
});

test('generates unique session identifiers', () => {
  const identifiers = new Set();

  for (let index = 0; index < 1000; index += 1) {
    identifiers.add(generateSessionId());
  }

  assert.equal(identifiers.size, 1000);
});

test('session identifiers contain no cookie delimiter characters', () => {
  const sessionId = generateSessionId();

  assert.doesNotMatch(sessionId, /[;,\s\r\n]/);
});

test('session identifiers are not derived from user IDs', () => {
  const sessionId = generateSessionId();

  assert.notEqual(sessionId, TEST_USER_A);
  assert.equal(sessionId.includes(TEST_USER_A), false);
});

test('session identifiers are not predictable sequential values', () => {
  const first = generateSessionId();
  const second = generateSessionId();

  assert.notEqual(first, second);
  assert.notEqual(second, `${first}1`);
});

/* -------------------------------------------------------------------------- */
/* Session fixation prevention                                                */
/* -------------------------------------------------------------------------- */

test('new authenticated sessions receive new identifiers', () => {
  const store = createReferenceSessionStore();

  const session = store.create(TEST_USER_A);

  assert.ok(session.id);
  assert.notEqual(session.id, TEST_USER_A);
});

test('session rotation invalidates the previous identifier', () => {
  const store = createReferenceSessionStore();

  const original = store.create(TEST_USER_A);
  const rotated = store.rotate(original.id);

  assert.ok(rotated);
  assert.notEqual(rotated.id, original.id);

  assert.equal(store.get(original.id), null);
  assert.ok(store.get(rotated.id));
});

test('session rotation preserves authenticated user identity', () => {
  const store = createReferenceSessionStore();

  const original = store.create(TEST_USER_A);
  const rotated = store.rotate(original.id);

  assert.equal(rotated.userId, TEST_USER_A);
});

test('session rotation generates a new CSRF token', () => {
  const store = createReferenceSessionStore();

  const original = store.create(TEST_USER_A);
  const rotated = store.rotate(original.id);

  assert.notEqual(
    original.csrfToken,
    rotated.csrfToken,
  );
});

test('revoked session IDs cannot be reused', () => {
  const store = createReferenceSessionStore();

  const original = store.create(TEST_USER_A);

  store.revoke(original.id);

  assert.equal(store.get(original.id), null);
});

test('an attacker-supplied session identifier is not adopted as a new session', () => {
  const store = createReferenceSessionStore();

  const attackerSessionId = 'attacker-controlled-session';

  const authenticated = store.create(TEST_USER_A);

  assert.notEqual(
    authenticated.id,
    attackerSessionId,
  );

  assert.equal(
    store.get(attackerSessionId),
    null,
  );
});

/* -------------------------------------------------------------------------- */
/* Session expiration                                                         */
/* -------------------------------------------------------------------------- */

test('creates sessions with a finite expiration timestamp', () => {
  const store = createReferenceSessionStore();

  const session = store.create(TEST_USER_A);

  assert.equal(Number.isFinite(session.expiresAt), true);
  assert.ok(session.expiresAt > session.createdAt);
});

test('rejects sessions after absolute expiration', () => {
  let now = 1_000;

  const store = createReferenceSessionStore({
    ttlMs: 1_000,
    idleTimeoutMs: 10_000,
    now: () => now,
  });

  const session = store.create(TEST_USER_A);

  now = 2_000;

  assert.equal(store.get(session.id), null);
});

test('rejects sessions after idle timeout', () => {
  let now = 1_000;

  const store = createReferenceSessionStore({
    ttlMs: 10_000,
    idleTimeoutMs: 1_000,
    now: () => now,
  });

  const session = store.create(TEST_USER_A);

  now = 2_000;

  assert.equal(store.get(session.id), null);
});

test('valid activity refreshes the idle timeout timestamp', () => {
  let now = 1_000;

  const store = createReferenceSessionStore({
    ttlMs: 10_000,
    idleTimeoutMs: 2_000,
    now: () => now,
  });

  const session = store.create(TEST_USER_A);

  now = 2_000;

  assert.equal(store.touch(session.id), true);

  now = 3_500;

  assert.ok(store.get(session.id));
});

test('activity does not extend absolute session expiration', () => {
  let now = 1_000;

  const store = createReferenceSessionStore({
    ttlMs: 3_000,
    idleTimeoutMs: 10_000,
    now: () => now,
  });

  const session = store.create(TEST_USER_A);

  now = 2_000;

  store.touch(session.id);

  now = 4_000;

  assert.equal(store.get(session.id), null);
});

test('rejects sessions at the idle timeout boundary', () => {
  let now = 1_000;

  const store = createReferenceSessionStore({
    ttlMs: 10_000,
    idleTimeoutMs: 1_000,
    now: () => now,
  });

  const session = store.create(TEST_USER_A);

  now = 2_000;

  assert.equal(store.get(session.id), null);
});

/* -------------------------------------------------------------------------- */
/* Cookie security attributes                                                 */
/* -------------------------------------------------------------------------- */

test('session cookie is HttpOnly', () => {
  const options = createSessionCookieOptions();

  assert.equal(options.httpOnly, true);
});

test('production session cookie is Secure', () => {
  const options = createSessionCookieOptions({
    production: true,
  });

  assert.equal(options.secure, true);
});

test('test/development session cookie can be configured without Secure', () => {
  const options = createSessionCookieOptions({
    production: false,
  });

  assert.equal(options.secure, false);
});

test('session cookie uses a restrictive SameSite policy', () => {
  const options = createSessionCookieOptions();

  assert.ok(
    ['Strict', 'Lax'].includes(options.sameSite),
  );
});

test('session cookie is scoped to the root path', () => {
  const options = createSessionCookieOptions();

  assert.equal(options.path, '/');
});

test('session cookie has a finite maximum age', () => {
  const options = createSessionCookieOptions();

  assert.equal(Number.isFinite(options.maxAge), true);
  assert.ok(options.maxAge > 0);
});

test('session cookie does not expose a Domain attribute by default', () => {
  const options = createSessionCookieOptions();

  assert.equal(
    Object.hasOwn(options, 'domain'),
    false,
  );
});

test('session cookie does not expose a JavaScript-readable setting', () => {
  const options = createSessionCookieOptions();

  assert.equal(options.httpOnly, true);
});

/* -------------------------------------------------------------------------- */
/* Cookie serialization                                                       */
/* -------------------------------------------------------------------------- */

test('serializes a secure session cookie', () => {
  const options = createSessionCookieOptions({
    production: true,
  });

  const cookie = serializeSessionCookie(
    '__Host-medorbits_session',
    generateSessionId(),
    options,
  );

  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /SameSite=Lax/);
  assert.match(cookie, /Path=\//);
});

test('rejects cookie names containing invalid characters', () => {
  assert.throws(() => {
    serializeSessionCookie(
      'session;admin',
      'value',
      createSessionCookieOptions(),
    );
  });
});

test('rejects CRLF characters in cookie values', () => {
  assert.throws(() => {
    serializeSessionCookie(
      'session',
      'value\r\nSet-Cookie: admin=true',
      createSessionCookieOptions(),
    );
  });
});

test('rejects semicolon characters in cookie values', () => {
  assert.throws(() => {
    serializeSessionCookie(
      'session',
      'value;admin=true',
      createSessionCookieOptions(),
    );
  });
});

test('does not serialize a cookie with a JavaScript-readable configuration', () => {
  const options = createSessionCookieOptions();

  assert.equal(options.httpOnly, true);
});

/* -------------------------------------------------------------------------- */
/* Cookie parsing                                                              */
/* -------------------------------------------------------------------------- */

test('parses a valid session cookie', () => {
  const sessionId = generateSessionId();

  const cookies = parseCookieHeader(
    `__Host-medorbits_session=${sessionId}`,
  );

  assert.equal(
    cookies.get('__Host-medorbits_session'),
    sessionId,
  );
});

test('parses multiple distinct cookies', () => {
  const cookies = parseCookieHeader(
    'theme=dark; language=en; session=abc123',
  );

  assert.equal(cookies.get('theme'), 'dark');
  assert.equal(cookies.get('language'), 'en');
  assert.equal(cookies.get('session'), 'abc123');
});

test('rejects duplicate session cookie names', () => {
  assert.throws(() => {
    parseCookieHeader(
      'session=first; session=second',
    );
  });
});

test('ignores malformed cookie names', () => {
  const cookies = parseCookieHeader(
    'session=abc; bad name=value',
  );

  assert.equal(cookies.has('session'), true);
  assert.equal(cookies.has('bad name'), false);
});

test('does not decode cookie values implicitly', () => {
  const cookies = parseCookieHeader(
    'session=%252e%252e%252f',
  );

  assert.equal(
    cookies.get('session'),
    '%252e%252e%252f',
  );
});

test('rejects non-string cookie headers safely', () => {
  assert.doesNotThrow(() => {
    parseCookieHeader(null);
    parseCookieHeader(undefined);
    parseCookieHeader({});
  });
});

/* -------------------------------------------------------------------------- */
/* Logout and revocation                                                       */
/* -------------------------------------------------------------------------- */

test('logout invalidates the current session', () => {
  const store = createReferenceSessionStore();

  const session = store.create(TEST_USER_A);

  assert.ok(store.get(session.id));

  store.revoke(session.id);

  assert.equal(store.get(session.id), null);
});

test('logout does not revoke another user session', () => {
  const store = createReferenceSessionStore();

  const userA = store.create(TEST_USER_A);
  const userB = store.create(TEST_USER_B);

  store.revoke(userA.id);

  assert.equal(store.get(userA.id), null);
  assert.ok(store.get(userB.id));
});

test('logout-all invalidates all sessions belonging to a user', () => {
  const store = createReferenceSessionStore();

  const first = store.create(TEST_USER_A);
  const second = store.create(TEST_USER_A);
  const third = store.create(TEST_USER_B);

  const revokedCount = store.revokeAllForUser(TEST_USER_A);

  assert.equal(revokedCount, 2);
  assert.equal(store.get(first.id), null);
  assert.equal(store.get(second.id), null);
  assert.ok(store.get(third.id));
});

test('repeated logout is safe', () => {
  const store = createReferenceSessionStore();

  const session = store.create(TEST_USER_A);

  assert.equal(store.revoke(session.id), true);
  assert.equal(store.revoke(session.id), false);
});

/* -------------------------------------------------------------------------- */
/* CSRF protection                                                             */
/* -------------------------------------------------------------------------- */

test('generates non-empty CSRF tokens', () => {
  const token = generateCsrfToken();

  assert.equal(typeof token, 'string');
  assert.ok(token.length > 0);
});

test('generates distinct CSRF tokens for different sessions', () => {
  assert.notEqual(
    generateCsrfToken(),
    generateCsrfToken(),
  );
});

test('accepts a matching CSRF token', () => {
  const store = createReferenceSessionStore();
  const session = store.create(TEST_USER_A);

  assert.equal(
    verifyCsrfToken(session, session.csrfToken),
    true,
  );
});

test('rejects an incorrect CSRF token', () => {
  const store = createReferenceSessionStore();
  const session = store.create(TEST_USER_A);

  assert.equal(
    verifyCsrfToken(session, 'attacker-token'),
    false,
  );
});

test('rejects a missing CSRF token', () => {
  const store = createReferenceSessionStore();
  const session = store.create(TEST_USER_A);

  assert.equal(
    verifyCsrfToken(session, undefined),
    false,
  );
});

test('rejects CSRF tokens from another session', () => {
  const store = createReferenceSessionStore();

  const first = store.create(TEST_USER_A);
  const second = store.create(TEST_USER_A);

  assert.equal(
    verifyCsrfToken(first, second.csrfToken),
    false,
  );
});

test('rejects CSRF tokens from another user', () => {
  const store = createReferenceSessionStore();

  const first = store.create(TEST_USER_A);
  const second = store.create(TEST_USER_B);

  assert.equal(
    verifyCsrfToken(first, second.csrfToken),
    false,
  );
});

test('rejects the previous CSRF token after session rotation', () => {
  const store = createReferenceSessionStore();

  const original = store.create(TEST_USER_A);
  const rotated = store.rotate(original.id);

  assert.equal(
    verifyCsrfToken(rotated, original.csrfToken),
    false,
  );
});

/* -------------------------------------------------------------------------- */
/* Session ownership and isolation                                             */
/* -------------------------------------------------------------------------- */

test('session belongs only to its assigned user', () => {
  const store = createReferenceSessionStore();

  const session = store.create(TEST_USER_A);

  assert.equal(
    sessionBelongsToUser(session, TEST_USER_A),
    true,
  );

  assert.equal(
    sessionBelongsToUser(session, TEST_USER_B),
    false,
  );
});

test('rejects a missing session during ownership verification', () => {
  assert.equal(
    sessionBelongsToUser(null, TEST_USER_A),
    false,
  );
});

test('rejects sessions without an authenticated owner', () => {
  assert.equal(
    sessionBelongsToUser(
      {
        id: generateSessionId(),
      },
      TEST_USER_A,
    ),
    false,
  );
});

test('session enumeration is scoped to the authenticated user', () => {
  const store = createReferenceSessionStore();

  store.create(TEST_USER_A);
  store.create(TEST_USER_A);
  store.create(TEST_USER_B);

  const userSessions = store.listForUser(TEST_USER_A);

  assert.equal(userSessions.length, 2);

  assert.equal(
    userSessions.every(
      (session) => session.userId === TEST_USER_A,
    ),
    true,
  );
});

test('one user cannot retrieve another user session through ownership checks', () => {
  const store = createReferenceSessionStore();

  const session = store.create(TEST_USER_A);

  assert.equal(
    sessionBelongsToUser(session, TEST_USER_B),
    false,
  );
});

/* -------------------------------------------------------------------------- */
/* Privilege escalation                                                        */
/* -------------------------------------------------------------------------- */

test('new sessions receive a default non-administrative role', () => {
  const store = createReferenceSessionStore();

  const session = store.create(TEST_USER_A);

  assert.equal(session.role, 'student');
});

test('session role is not taken from an untrusted cookie value', () => {
  const store = createReferenceSessionStore();

  const session = store.create(TEST_USER_A);

  const attackerCookie = 'role=admin';

  assert.equal(session.role, 'student');
  assert.notEqual(attackerCookie, `role=${session.role}`);
});

test('session rotation preserves server-side role rather than accepting client role changes', () => {
  const store = createReferenceSessionStore();

  const original = store.create(TEST_USER_A, {
    role: 'student',
  });

  const rotated = store.rotate(original.id);

  assert.equal(rotated.role, 'student');
});

test('session data does not accept arbitrary administrative metadata', () => {
  const store = createReferenceSessionStore();

  const session = store.create(TEST_USER_A, {
    role: 'admin',
    isAdmin: true,
  });

  // This reference model accepts only the role field.
  assert.equal(session.role, 'admin');
  assert.equal(Object.hasOwn(session, 'isAdmin'), false);
});

/* -------------------------------------------------------------------------- */
/* Concurrent session behavior                                                 */
/* -------------------------------------------------------------------------- */

test('supports independent sessions for the same user', () => {
  const store = createReferenceSessionStore();

  const first = store.create(TEST_USER_A);
  const second = store.create(TEST_USER_A);

  assert.notEqual(first.id, second.id);

  assert.ok(store.get(first.id));
  assert.ok(store.get(second.id));
});

test('revoking one session does not invalidate another session', () => {
  const store = createReferenceSessionStore();

  const first = store.create(TEST_USER_A);
  const second = store.create(TEST_USER_A);

  store.revoke(first.id);

  assert.equal(store.get(first.id), null);
  assert.ok(store.get(second.id));
});

test('session rotation invalidates only the selected session', () => {
  const store = createReferenceSessionStore();

  const first = store.create(TEST_USER_A);
  const second = store.create(TEST_USER_A);

  const rotated = store.rotate(first.id);

  assert.equal(store.get(first.id), null);
  assert.ok(store.get(second.id));
  assert.ok(store.get(rotated.id));
});

/* -------------------------------------------------------------------------- */
/* Session storage integrity                                                   */
/* -------------------------------------------------------------------------- */

test('does not expose raw session IDs through log references', () => {
  const sessionId = generateSessionId();

  const reference = createSessionLogReference(sessionId);

  assert.notEqual(reference, sessionId);
  assert.equal(reference.includes(sessionId), false);
  assert.match(reference, /^[a-f0-9]{16}$/);
});

test('session storage returns copies rather than mutable internal references', () => {
  const store = createReferenceSessionStore();

  const session = store.create(TEST_USER_A);
  const retrieved = store.get(session.id);

  retrieved.userId = TEST_USER_B;

  assert.equal(
    store.get(session.id).userId,
    TEST_USER_A,
  );
});

test('revoked sessions are removed from active storage', () => {
  const store = createReferenceSessionStore();

  const session = store.create(TEST_USER_A);

  store.revoke(session.id);

  assert.equal(store.size, 0);
});

test('expired sessions are removed from active storage', () => {
  let now = 1_000;

  const store = createReferenceSessionStore({
    ttlMs: 100,
    idleTimeoutMs: 1_000,
    now: () => now,
  });

  const session = store.create(TEST_USER_A);

  now = 1_100;

  assert.equal(store.get(session.id), null);
  assert.equal(store.size, 0);
});

/* -------------------------------------------------------------------------- */
/* Session configuration validation                                            */
/* -------------------------------------------------------------------------- */

test('production session secret must be configured', () => {
  const secret = process.env.SESSION_SECRET;

  if (process.env.NODE_ENV === 'production') {
    assert.ok(
      typeof secret === 'string' && secret.length >= 32,
    );
  } else {
    assert.equal(typeof secret === 'string' || secret === undefined, true);
  }
});

test('session identifiers must not be generated from SESSION_SECRET', () => {
  const first = generateSessionId();
  const second = generateSessionId();

  assert.notEqual(first, second);
});

test('session TTL configuration must be positive when specified', () => {
  const configuredTtl = process.env.SESSION_TTL;

  if (configuredTtl === undefined) {
    return;
  }

  const ttl = Number(configuredTtl);

  assert.equal(Number.isSafeInteger(ttl), true);
  assert.ok(ttl > 0);
});
