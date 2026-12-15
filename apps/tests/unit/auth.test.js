/**
 * MedOrbits Global -- Authentication Unit Tests
 * File: /apps/tests/unit/auth.test.js
 * Version: 3.0.0
 *
 * Runtime: Node.js >=22
 * Framework: node:test
 *
 * Run:
 *   node --test apps/tests/unit/auth.test.js
 */

import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";

let auth;

const NOW = Math.floor(Date.now() / 1000);

function createClaims(overrides = {}) {
  return {
    sub: "user-1001",
    iss: "https://auth.medorbits.in",
    aud: "medorbits-api",
    iat: NOW,
    nbf: NOW - 10,
    exp: NOW + 300,
    jti: "token-1001",
    ...overrides,
  };
}

function createPrincipal(overrides = {}) {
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

function createRequest(token = "valid-token") {
  return {
    headers: token
      ? { authorization: `Bearer ${token}` }
      : {},
    params: {},
    body: {},
    auth: null,
    user: null,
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

async function execute(middleware, req = createRequest()) {
  const res = createResponse();
  const next = createNext();

  await middleware(req, res, next);

  return { req, res, next };
}

beforeEach(async () => {
  auth = await import("../../api/_lib/auth.js");

  if (typeof auth.resetAuthForTests === "function") {
    auth.resetAuthForTests();
  }
});

function configureAuth({
  claims = createClaims(),
  principal = createPrincipal(),
  verificationError = null,
  principalError = null,
} = {}) {
  assert.equal(
    typeof auth.configureAuth,
    "function",
    "auth.js must export configureAuth() for dependency injection."
  );

  auth.configureAuth({
    verifyAccessToken: async () => {
      if (verificationError) throw verificationError;
      return claims;
    },

    loadPrincipal: async () => {
      if (principalError) throw principalError;
      return principal;
    },
  });
}

test("exports the authentication API", () => {
  for (const name of [
    "authenticate",
    "optionalAuthenticate",
    "requireRoles",
    "requirePermissions",
    "requireOwnership",
    "requireTenant",
  ]) {
    assert.equal(typeof auth[name], "function");
  }
});

test("exports an authentication configuration interface", () => {
  assert.equal(typeof auth.configureAuth, "function");
});

test("rejects requests without authorization headers", async () => {
  configureAuth();

  const result = await execute(
    auth.authenticate(),
    createRequest(null)
  );

  assert.equal(result.next.called, false);
  assert.equal(result.res.statusCode, 401);
});

test("rejects malformed bearer authorization", async () => {
  configureAuth();

  const req = createRequest();
  req.headers.authorization = "Basic invalid-token";

  const result = await execute(auth.authenticate(), req);

  assert.equal(result.next.called, false);
  assert.equal(result.res.statusCode, 401);
});

test("rejects empty bearer tokens", async () => {
  configureAuth();

  const req = createRequest();
  req.headers.authorization = "Bearer ";

  const result = await execute(auth.authenticate(), req);

  assert.equal(result.next.called, false);
  assert.equal(result.res.statusCode, 401);
});

test("rejects expired tokens", async () => {
  configureAuth({
    claims: createClaims({ exp: NOW - 60 }),
  });

  const result = await execute(auth.authenticate());

  assert.equal(result.next.called, false);
  assert.equal(result.res.statusCode, 401);
});

test("rejects future not-before claims", async () => {
  configureAuth({
    claims: createClaims({ nbf: NOW + 600 }),
  });

  const result = await execute(auth.authenticate());

  assert.equal(result.next.called, false);
  assert.equal(result.res.statusCode, 401);
});

test("rejects invalid issuer claims", async () => {
  configureAuth({
    claims: createClaims({
      iss: "https://untrusted.example.com",
    }),
  });

  const result = await execute(auth.authenticate());

  assert.equal(result.next.called, false);
  assert.equal(result.res.statusCode, 401);
});

test("rejects invalid audience claims", async () => {
  configureAuth({
    claims: createClaims({ aud: "another-api" }),
  });

  const result = await execute(auth.authenticate());

  assert.equal(result.next.called, false);
  assert.equal(result.res.statusCode, 401);
});

test("rejects tokens without subject claims", async () => {
  configureAuth({
    claims: createClaims({ sub: undefined }),
  });

  const result = await execute(auth.authenticate());

  assert.equal(result.next.called, false);
  assert.equal(result.res.statusCode, 401);
});

test("rejects tokens with invalid signatures", async () => {
  configureAuth({
    verificationError: new Error("Invalid token signature"),
  });

  const result = await execute(auth.authenticate());

  assert.equal(result.next.called, false);
  assert.equal(result.res.statusCode, 401);
});

test("accepts a valid authenticated principal", async () => {
  configureAuth();

  const result = await execute(auth.authenticate());

  assert.equal(result.next.called, true);
  assert.equal(result.next.error, null);
  assert.ok(result.req.auth);
  assert.equal(result.req.auth.userId, "user-1001");
});

test("rejects inactive accounts", async () => {
  configureAuth({
    principal: createPrincipal({ status: "disabled" }),
  });

  const result = await execute(auth.authenticate());

  assert.equal(result.next.called, false);
  assert.equal(result.res.statusCode, 401);
});

test("rejects missing database principals", async () => {
  configureAuth({ principal: null });

  const result = await execute(auth.authenticate());

  assert.equal(result.next.called, false);
  assert.equal(result.res.statusCode, 401);
});

test("rejects principal loading failures safely", async () => {
  configureAuth({
    principalError: new Error("Database connection failed"),
  });

  const result = await execute(auth.authenticate());

  assert.equal(result.next.called, false);
  assert.ok([401, 500, 503].includes(result.res.statusCode));
});

test("does not trust roles embedded in token claims", async () => {
  configureAuth({
    claims: createClaims({
      roles: ["super_admin"],
      permissions: ["*"],
    }),
    principal: createPrincipal({
      roles: ["student"],
      permissions: ["profile:read"],
    }),
  });

  const result = await execute(auth.authenticate());

  assert.equal(result.next.called, true);
  assert.deepEqual(result.req.auth.roles, ["student"]);
  assert.deepEqual(result.req.auth.permissions, ["profile:read"]);
});

test("rejects users without required roles", async () => {
  configureAuth();

  const authenticated = await execute(auth.authenticate());

  const result = await execute(
    auth.requireRoles("admin"),
    authenticated.req
  );

  assert.equal(result.next.called, false);
  assert.equal(result.res.statusCode, 403);
});

test("accepts users with matching roles", async () => {
  configureAuth({
    principal: createPrincipal({ roles: ["admin"] }),
  });

  const authenticated = await execute(auth.authenticate());

  const result = await execute(
    auth.requireRoles("admin"),
    authenticated.req
  );

  assert.equal(result.next.called, true);
});

test("supports multiple allowed roles", async () => {
  configureAuth({
    principal: createPrincipal({ roles: ["admin"] }),
  });

  const authenticated = await execute(auth.authenticate());

  const result = await execute(
    auth.requireRoles("admin", "super_admin"),
    authenticated.req
  );

  assert.equal(result.next.called, true);
});

test("rejects users without required permissions", async () => {
  configureAuth();

  const authenticated = await execute(auth.authenticate());

  const result = await execute(
    auth.requirePermissions("documents:delete"),
    authenticated.req
  );

  assert.equal(result.next.called, false);
  assert.equal(result.res.statusCode, 403);
});

test("accepts users with required permissions", async () => {
  configureAuth({
    principal: createPrincipal({
      permissions: ["documents:read", "documents:download"],
    }),
  });

  const authenticated = await execute(auth.authenticate());

  const result = await execute(
    auth.requirePermissions("documents:download"),
    authenticated.req
  );

  assert.equal(result.next.called, true);
});

test("rejects cross-tenant access", async () => {
  configureAuth();

  const authenticated = await execute(auth.authenticate());

  authenticated.req.params.tenantId = "tenant-999";

  const result = await execute(
    auth.requireTenant(),
    authenticated.req
  );

  assert.equal(result.next.called, false);
  assert.equal(result.res.statusCode, 403);
});

test("allows matching tenant access", async () => {
  configureAuth();

  const authenticated = await execute(auth.authenticate());

  authenticated.req.params.tenantId = "tenant-001";

  const result = await execute(
    auth.requireTenant(),
    authenticated.req
  );

  assert.equal(result.next.called, true);
});

test("optional authentication permits anonymous requests", async () => {
  configureAuth();

  const result = await execute(
    auth.optionalAuthenticate(),
    createRequest(null)
  );

  assert.equal(result.next.called, true);
  assert.equal(result.req.auth, null);
});

test("optional authentication attaches valid identities", async () => {
  configureAuth();

  const result = await execute(
    auth.optionalAuthenticate()
  );

  assert.equal(result.next.called, true);
  assert.equal(result.req.auth.userId, "user-1001");
});

test("does not expose cryptographic verification errors", async () => {
  configureAuth({
    verificationError: new Error("PRIVATE_SIGNING_SECRET"),
  });

  const result = await execute(auth.authenticate());

  assert.equal(result.res.statusCode, 401);

  assert.equal(
    JSON.stringify(result.res.body).includes("PRIVATE_SIGNING_SECRET"),
    false
  );
});

test("rejects missing authenticated context in authorization middleware", async () => {
  const result = await execute(
    auth.requireRoles("admin"),
    createRequest(null)
  );

  assert.equal(result.next.called, false);
  assert.ok([401, 403].includes(result.res.statusCode));
});

test("authentication context cannot be modified by downstream code", async () => {
  configureAuth();

  const result = await execute(auth.authenticate());

  assert.equal(result.next.called, true);

  const originalUserId = result.req.auth.userId;

  try {
    result.req.auth.userId = "attacker";
  } catch {
    // Frozen objects may throw in strict mode.
  }

  assert.equal(result.req.auth.userId, originalUserId);
});

test("does not accept authorization tokens from query parameters", async () => {
  configureAuth();

  const req = createRequest(null);
  req.query = { token: "valid-token" };

  const result = await execute(auth.authenticate(), req);

  assert.equal(result.next.called, false);
  assert.equal(result.res.statusCode, 401);
});
