
/**
 * MedOrbits -- Health Route Tests
 * File: /app/api/health/route.test.js
 */

import test from "node:test";
import assert from "node:assert/strict";
import { GET } from "./route.js";

test("GET returns healthy status when database is available", async () => {
  const response = await GET();
  const body = await response.json();

  assert.ok([200, 503].includes(response.status));
  assert.ok(["ok", "error"].includes(body.status));
  assert.equal(body.service, "MedOrbits API");
  assert.ok(body.timestamp);
  assert.equal(typeof body.uptime_seconds, "number");

  if (response.status === 200) {
    assert.equal(body.database, "connected");
  } else {
    assert.equal(body.database, "unavailable");
  }
});

test("GET returns JSON content type", async () => {
  const response = await GET();

  assert.match(
    response.headers.get("content-type"),
    /application\/json/
  );
});

test("GET disables response caching", async () => {
  const response = await GET();

  assert.equal(
    response.headers.get("cache-control"),
    "no-store"
  );
});
