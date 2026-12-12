import test from "node:test";
import assert from "node:assert/strict";

import { createAiAuthMiddleware } from "../middleware/ai-auth.middleware.js";

function createMockResponse() {
  return {
    statusCode: 200,
    body: null,

    status(code) {
      this.statusCode = code;
      return this;
    },

    json(body) {
      this.body = body;
      return this;
    }
  };
}

function createMockRequest(authorization = "") {
  return {
    get(headerName) {
      return headerName.toLowerCase() === "authorization"
        ? authorization
        : undefined;
    }
  };
}

test("AI auth rejects missing authorization token", () => {
  const middleware = createAiAuthMiddleware({
    token: "x".repeat(40)
  });

  const req = createMockRequest();
  const res = createMockResponse();

  middleware(req, res, () => {
    assert.fail("next must not run when authorization is missing");
  });

  assert.equal(res.statusCode, 401);
  assert.ok(res.body);
});

test("AI auth accepts a valid Bearer token", () => {
  const token = "a".repeat(40);

  const middleware = createAiAuthMiddleware({ token });
  const req = createMockRequest(`Bearer ${token}`);
  const res = createMockResponse();

  let nextCalled = false;

  middleware(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.equal(res.statusCode, 200);
});

test("AI auth rejects an incorrect Bearer token", () => {
  const middleware = createAiAuthMiddleware({
    token: "a".repeat(40)
  });

  const req = createMockRequest(`Bearer ${"b".repeat(40)}`);
  const res = createMockResponse();

  middleware(req, res, () => {
    assert.fail("next must not run for an invalid token");
  });

  assert.equal(res.statusCode, 401);
});

test("AI auth rejects malformed authorization schemes", () => {
  const middleware = createAiAuthMiddleware({
    token: "a".repeat(40)
  });

  const req = createMockRequest(`Basic ${"a".repeat(40)}`);
  const res = createMockResponse();

  middleware(req, res, () => {
    assert.fail("next must not run for a non-Bearer authorization scheme");
  });

  assert.equal(res.statusCode, 401);
});

test("AI auth fails closed when server token is not configured", () => {
  const middleware = createAiAuthMiddleware({
    token: undefined
  });

  const req = createMockRequest(`Bearer ${"a".repeat(40)}`);
  const res = createMockResponse();

  middleware(req, res, () => {
    assert.fail("next must not run when the server token is missing");
  });

  assert.equal(res.statusCode, 503);
  assert.ok(res.body);
});

test("AI auth rejects an empty configured token", () => {
  const middleware = createAiAuthMiddleware({
    token: ""
  });

  const req = createMockRequest("Bearer token");
  const res = createMockResponse();

  middleware(req, res, () => {
    assert.fail("next must not run when the configured token is empty");
  });

  assert.equal(res.statusCode, 503);
});
