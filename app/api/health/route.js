
/**
 * MedOrbits -- Health Route
 * File: /app/api/health/route.js
 */

import { query } from "../__lib/db.js";

const SERVICE = "MedOrbits API";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export async function GET() {
  try {
    await query("SELECT 1");

    return json({
      status: "ok",
      service: SERVICE,
      database: "connected",
      uptime_seconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  } catch {
    return json({
      status: "error",
      service: SERVICE,
      database: "unavailable",
      timestamp: new Date().toISOString(),
    }, 503);
  }
}
