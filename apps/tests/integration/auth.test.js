/**
 * MedOrbits Global -- Authentication Integration Tests
 * File: /apps/tests/integration/auth.test.js
 * Version: 3.0.0
 *
 * Runtime: Node.js >=22
 * Test runner: Node.js built-in test runner
 *
 * Run:
 *   node --test tests/integration/auth.test.js
 *
 * Expected auth module exports:
 *   authenticate
 *   optionalAuthenticate
 *   requireRoles
 *   requirePermissions
 *   requireOwnership
 *   requireTenant
 */

import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";

const originalEnv = { ...process.env };

let auth;
let verifyAccessToken;
let loadPrincipal;
let mockPrincipal;
let mockToken;
let verificationError;

function createRequest(token = null) {
  return {
    headers: token
      ? { authorization: `Bearer ${token}` }
      : {},
    auth: null,
    user: null,
    params: {},
    body: {},
  };
}

function createResponse() {
  return {
    statusCode: 200,
    body: null,
    headers: {},
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value;
      return this;
    },
  };
}

function createNext() {
  const next = (error) => {
    next.called = true;
    next.error = error || null;
  };

  next.called = false;
  next.error = null;

  return next;
}

function validClaims(overrides = {}) {
  const now = Math.floor(Date.now() / 1000);

  return {
    sub: "user-1001",
    iss: "https://auth.medorbits.in",
    aud: "medorbits-api",
    iat: now,
    nbf: now - 10,
    exp: now + 300,
    jti: "token-1001",
    ...overrides,
  };
}

function validPrincipal(overrides = {}) {
  return {
    id: "user-1001",
    email: "student@example.com",
    status: "active",
    roles: ["student"],
    permissions: ["profile:read"],
    tenantId: "tenant-001",
    ...overrides,
  };
}

before(async () => {
  process.env.NODE_ENV = "test";
  process.env.JWT_ISSUER = "https://auth.medorbits.in";
  process.env.JWT_AUDIENCE = "medorbits-api";

  auth = await import("../../api/_lib/auth.js");
});

after(() => {
  process.env = originalEnv;
});

beforeEach(() => {
  verificationError = null;
  mockToken = validClaims();
  mockPrincipal = validPrincipal();

  verifyAccessToken = async () => {
    if (verificationError) throw verificationError;
    return mockToken;
  };

  loadPrincipal = async () => mockPrincipal;
});

function configureAuthentication() {
  // The auth module should expose injectable dependencies for tests.
  if (typeof auth.configureAuth !== "function") {
    throw new Error(
      "auth.js must export configureAuth({ verifyAccessToken, loadPrincipal }) for isolated tests."
    );
  }

  auth.configureAuth({
    verifyAccessToken,
    loadPrincipal,
  });
}

async function runMiddleware(middleware, req) {
  const res = createResponse();
  const next = createNext();

  await middleware(req, res, next);

  return { req, res, next };
}

test("authentication module exports required middleware", () => {
  for (const name of [
    "authenticate",
    "optionalAuthenticate",
    "requireRoles",
    "requirePermissions",
    "requireOwnership",
    "requireTenant",
  ]) {
    assert.equal(typeof auth[name], "function", `${name} must be exported`);
  }
});

test("rejects requests without bearer credentials", async () => {
  configureAuthentication();

  const result = await runMiddleware(
    auth.authenticate(),
    createRequest()
  );

  assert.equal(result.next.called, false);
  assert.equal(result.res.statusCode, 401);
});

test("rejects malformed authorization headers", async () => {
  configureAuthentication();

  const req = createRequest();
  req.headers.authorization = "Basic invalid-token";

  const result = await runMiddleware(auth.authenticate(), req);

  assert.equal(result.next.called, false);
  assert.equal(result.res.statusCode, 401);
});

test("rejects empty bearer tokens", async () => {
  configureAuthentication();

  const req = createRequest();
  req.headers.authorization = "Bearer ";

  const result = await runMiddleware(auth.authenticate(), req);

  assert.equal(result.next.called, false);
  assert.equal(result.res.statusCode, 401);
});

test("accepts valid authenticated users", async () => {
  configureAuthentication();

  const result = await runMiddleware(
    auth.authenticate(),
    createRequest("valid-token")
  );

  assert.equal(result.next.called, true);
  assert.equal(result.next.error, null);
  assert.ok(result.req.auth);
  assert.equal(result.req.auth.userId, "user-1001");
});

test("rejects expired access tokens", async () => {
  mockToken = validClaims({
    exp: Math.floor(Date.now() / 1000) - 60,
  });

  configureAuthentication();

  const result = await runMiddleware(
    auth.authenticate(),
    createRequest("expired-token")
  );

  assert.equal(result.next.called, false);
  assert.equal(result.res.statusCode, 401);
});

test("rejects tokens with future not-before claims", async () => {
  mockToken = validClaims({
    nbf: Math.floor(Date.now() / 1000) + 600,
  });

  configureAuthentication();

  const result = await runMiddleware(
    auth.authenticate(),
    createRequest("future-token")
  );

  assert.equal(result.next.called, false);
  assert.equal(result.res.statusCode, 401);
});

test("rejects tokens with incorrect issuer", async () => {
  mockToken = validClaims({
    iss: "https://untrusted.example.com",
  });

  configureAuthentication();

  const result = await runMiddleware(
    auth.authenticate(),
    createRequest("wrong-issuer-token")
  );

  assert.equal(result.next.called, false);
  assert.equal(result.res.statusCode, 401);
});

test("rejects tokens with incorrect audience", async () => {
  mockToken = validClaims({
    aud: "untrusted-service",
  });

  configureAuthentication();

  const result = await runMiddleware(
    auth.authenticate(),
    createRequest("wrong-audience-token")
  );

  assert.equal(result.next.called, false);
  assert.equal(result.res.statusCode, 401);
});

test("rejects invalid cryptographic signatures", async () => {
  verificationError = new Error("Invalid signature");

  configureAuthentication();

  const result = await runMiddleware(
    auth.authenticate(),
    createRequest("tampered-token")
  );

  assert.equal(result.next.called, false);
  assert.equal(result.res.statusCode, 401);
});

test("rejects tokens without a subject", async () => {
  mockToken = validClaims({ sub: undefined });

  configureAuthentication();

  const result = await runMiddleware(
    auth.authenticate(),
    createRequest("missing-subject-token")
  );

  assert.equal(result.next.called, false);
  assert.equal(result.res.statusCode, 401);
});

test("rejects inactive accounts", async () => {
  mockPrincipal = validPrincipal({ status: "disabled" });

  configureAuthentication();

  const result = await runMiddleware(
    auth.authenticate(),
    createRequest("valid-token")
  );

  assert.equal(result.next.called, false);
  assert.equal(result.res.statusCode, 401);
});

test("rejects deleted accounts", async () => {
  mockPrincipal = null;

  configureAuthentication();

  const result = await runMiddleware(
    auth.authenticate(),
    createRequest("valid-token")
  );

  assert.equal(result.next.called, false);
  assert.equal(result.res.statusCode, 401);
});

test("does not trust roles supplied by token claims", async () => {
  mockToken = validClaims({
    roles: ["super_admin"],
    permissions: ["*"],
  });

  mockPrincipal = validPrincipal({
    roles: ["student"],
    permissions: ["profile:read"],
  });

  configureAuthentication();

  const result = await runMiddleware(
    auth.authenticate(),
    createRequest("valid-token")
  );

  assert.equal(result.next.called, true);
  assert.deepEqual(result.req.auth.roles, ["student"]);
  assert.deepEqual(result.req.auth.permissions, ["profile:read"]);
});

test("rejects users without required roles", async () => {
  configureAuthentication();

  const authenticated = await runMiddleware(
    auth.authenticate(),
    createRequest("valid-token")
  );

  assert.equal(authenticated.next.called, true);

  const authorization = await runMiddleware(
    auth.requireRoles("admin"),
    authenticated.req
  );

  assert.equal(authorization.next.called, false);
  assert.equal(authorization.res.statusCode, 403);
});

test("allows users with matching roles", async () => {
  mockPrincipal = validPrincipal({
    roles: ["admin"],
  });

  configureAuthentication();

  const authenticated = await runMiddleware(
    auth.authenticate(),
    createRequest("valid-token")
  );

  const authorization = await runMiddleware(
    auth.requireRoles("admin"),
    authenticated.req
  );

  assert.equal(authorization.next.called, true);
});

test("rejects users without required permissions", async () => {
  configureAuthentication();

  const authenticated = await runMiddleware(
    auth.authenticate(),
    createRequest("valid-token")
  );

  const authorization = await runMiddleware(
    auth.requirePermissions("documents:delete"),
    authenticated.req
  );

  assert.equal(authorization.next.called, false);
  assert.equal(authorization.res.statusCode, 403);
});

test("allows users with required permissions", async () => {
  mockPrincipal = validPrincipal({
    permissions: ["documents:read", "documents:download"],
  });

  configureAuthentication();

  const authenticated = await runMiddleware(
    auth.authenticate(),
    createRequest("valid-token")
  );

  const authorization = await runMiddleware(
    auth.requirePermissions("documents:download"),
    authenticated.req
  );

  assert.equal(authorization.next.called, true);
});

test("rejects cross-tenant access", async () => {
  configureAuthentication();

  const authenticated = await runMiddleware(
    auth.authenticate(),
    createRequest("valid-token")
  );

  authenticated.req.params.tenantId = "tenant-999";

  const authorization = await runMiddleware(
    auth.requireTenant(),
    authenticated.req
  );

  assert.equal(authorization.next.called, false);
  assert.equal(authorization.res.statusCode, 403);
});

test("allows matching tenant access", async () => {
  configureAuthentication();

  const authenticated = await runMiddleware(
    auth.authenticate(),
    createRequest("valid-token")
  );

  authenticated.req.params.tenantId = "tenant-001";

  const authorization = await runMiddleware(
    auth.requireTenant(),
    authenticated.req
  );

  assert.equal(authorization.next.called, true);
});

test("optional authentication allows anonymous requests", async () => {
  configureAuthentication();

  const result = await runMiddleware(
    auth.optionalAuthenticate(),
    createRequest()
  );

  assert.equal(result.next.called, true);
  assert.equal(result.req.auth, null);
});

test("optional authentication attaches valid identities", async () => {
  configureAuthentication();

  const result = await runMiddleware(
    auth.optionalAuthenticate(),
    createRequest("valid-token")
  );

  assert.equal(result.next.called, true);
  assert.equal(result.req.auth.userId, "user-1001");
});

test("does not expose internal verification errors", async () => {
  verificationError = new Error("Sensitive signing configuration");

  configureAuthentication();

  const result = await runMiddleware(
    auth.authenticate(),
    createRequest("invalid-token")
  );

  assert.equal(result.res.statusCode, 401);

  const serialized = JSON.stringify(result.res.body || {});

  assert.equal(
    serialized.includes("Sensitive signing configuration"),
    false
  );
});

test("rejects requests when principal loading fails", async () => {
  loadPrincipal = async () => {
    throw new Error("Database connection failed");
  };

  configureAuthentication();

  const result = await runMiddleware(
    auth.authenticate(),
    createRequest("valid-token")
  );

  assert.equal(result.next.called, false);
  assert.ok([401, 500, 503].includes(result.res.statusCode));
});
