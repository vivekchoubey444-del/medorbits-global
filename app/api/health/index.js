
/**
 * MedOrbits -- Health Check API
 * File: /app/api/health/index.js
 *
 * Runtime: Node.js >= 22
 * Module: ES Modules
 *
 * Endpoint:
 *   GET /health
 *
 * Optional:
 *   GET /health/live
 *   GET /health/ready
 */

import { Router } from "express";
import { query } from "../__lib/db.js";

const router = Router();

const SERVICE_NAME = "MedOrbits API";
const STARTED_AT = new Date().toISOString();

const CHECK_TIMEOUT_MS = 3000;

function getUptime() {
  return Math.floor(process.uptime());
}

function createResponse(status, checks) {
  const healthy = Object.values(checks).every(
    (check) => check.status === "ok"
  );

  return {
    status: healthy ? "ok" : "degraded",
    service: SERVICE_NAME,
    timestamp: new Date().toISOString(),
    uptime_seconds: getUptime(),
    started_at: STARTED_AT,
    checks,
  };
}

async function checkDatabase() {
  let timeout;

  try {
    await Promise.race([
      query("SELECT 1 AS health_check"),
      new Promise((_, reject) => {
        timeout = setTimeout(
          () => reject(new Error("Database check timed out")),
          CHECK_TIMEOUT_MS
        );
      }),
    ]);

    return {
      status: "ok",
    };
  } catch {
    return {
      status: "error",
    };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * GET /health
 * Full application health status.
 */
router.get("/", async (_req, res) => {
  const database = await checkDatabase();

  const response = createResponse({
    database,
    application: {
      status: "ok",
    },
  });

  return res.status(
    response.status === "ok" ? 200 : 503
  ).json(response);
});

/**
 * GET /health/live
 * Confirms that the application process is running.
 */
router.get("/live", (_req, res) => {
  return res.status(200).json({
    status: "ok",
    service: SERVICE_NAME,
    timestamp: new Date().toISOString(),
    uptime_seconds: getUptime(),
  });
});

/**
 * GET /health/ready
 * Confirms that the application can accept traffic.
 */
router.get("/ready", async (_req, res) => {
  const database = await checkDatabase();
  const ready = database.status === "ok";

  return res.status(ready ? 200 : 503).json({
    status: ready ? "ready" : "not_ready",
    service: SERVICE_NAME,
    timestamp: new Date().toISOString(),
    checks: {
      database,
    },
  });
});

export default router;
