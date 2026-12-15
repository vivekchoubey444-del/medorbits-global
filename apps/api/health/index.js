/**
 * MedOrbits Global -- Health API
 * File: /apps/api/health/index.js
 * Version: 3.0.0
 *
 * Routes:
 *   GET /api/health
 *   GET /api/health/live
 *   GET /api/health/ready
 */

import { randomUUID } from "node:crypto";
import { healthCheck } from "../_lib/db.js";

const SERVICE = "medorbits-api";
const VERSION = process.env.APP_VERSION || "3.0.0";
const TIMEOUT_MS = 4000;

function respond(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Request-ID", randomUUID());
  res.end(JSON.stringify(payload));
}

function getPath(req) {
  const url = new URL(req.url || "/", "http://localhost");
  return url.pathname.replace(/\/+$/, "") || "/";
}

function isShuttingDown() {
  return (
    process.env.APP_SHUTTING_DOWN === "true" ||
    process.env.NODE_ENV === "shutting_down"
  );
}

async function withTimeout(promise, timeoutMs) {
  let timer;

  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("Health check timed out.")),
          timeoutMs
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function checkDatabase() {
  await withTimeout(healthCheck(), TIMEOUT_MS);
  return "ok";
}

async function liveness() {
  return {
    status: isShuttingDown() ? "shutting_down" : "ok",
    service: SERVICE,
    version: VERSION,
    timestamp: new Date().toISOString(),
  };
}

async function readiness() {
  if (isShuttingDown()) {
    return {
      status: "not_ready",
      checks: { application: "shutting_down" },
    };
  }

  const checks = {
    application: "ok",
    database: "unknown",
  };

  try {
    checks.database = await checkDatabase();

    return {
      status: "ready",
      service: SERVICE,
      version: VERSION,
      timestamp: new Date().toISOString(),
      checks,
    };
  } catch {
    checks.database = "unavailable";

    return {
      status: "not_ready",
      service: SERVICE,
      timestamp: new Date().toISOString(),
      checks,
    };
  }
}

export default async function healthHandler(req, res) {
  const method = String(req.method || "GET").toUpperCase();

  if (method !== "GET" && method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    return respond(res, 405, {
      success: false,
      error: "Method not allowed.",
    });
  }

  const path = getPath(req);

  if (path.endsWith("/live")) {
    const result = await liveness();

    return respond(
      res,
      result.status === "ok" ? 200 : 503,
      method === "HEAD" ? {} : result
    );
  }

  if (path.endsWith("/ready")) {
    const result = await readiness();

    return respond(
      res,
      result.status === "ready" ? 200 : 503,
      method === "HEAD" ? {} : result
    );
  }

  if (!path.endsWith("/health")) {
    return respond(res, 404, {
      success: false,
      error: "Health endpoint not found.",
    });
  }

  const result = await readiness();

  return respond(
    res,
    result.status === "ready" ? 200 : 503,
    method === "HEAD" ? {} : result
  );
}
