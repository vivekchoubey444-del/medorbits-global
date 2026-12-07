
/**
 * MedOrbits -- Lead API Route Adapter
 * File: /app/api/lead/route.js
 *
 * Purpose:
 *   Mount and protect the lead-management endpoints.
 *
 * Service:
 *   ./index.js
 *
 * Routes:
 *   POST  /             Public lead submission
 *   GET   /             Authenticated lead listing
 *   GET   /:id           Authenticated lead retrieval
 *   PATCH /:id/status    Authenticated lead status update
 *
 * Expected middleware:
 *   req.user = {
 *     id: string,
 *     role: "admin" | "super_admin" | "counsellor"
 *   }
 *
 * IMPORTANT:
 *   Replace the authentication middleware import below with
 *   the actual authentication middleware used by your application.
 */

import express from "express";
import leadService from "./index.js";

const router = express.Router();

/**
 * Authentication middleware placeholder.
 *
 * This deliberately fails closed. Do not replace it with a
 * middleware that simply trusts client-supplied headers or body data.
 *
 * Integrate your real session/JWT authentication middleware here.
 */
function requireAuthentication(_req, res, next) {
  return res.status(501).json({
    success: false,
    code: "AUTHENTICATION_MIDDLEWARE_NOT_CONFIGURED",
    message: "Lead management authentication is not configured"
  });
}

function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

/**
 * Public endpoint:
 * Create a new lead.
 *
 * The lead service validates the request body and consent.
 */
router.post(
  "/",
  asyncHandler(async (req, res, next) => {
    // Delegate to the lead service router's POST handler.
    return next();
  })
);

/**
 * Protected management endpoints.
 *
 * The service router also checks staff roles.
 */
router.use(requireAuthentication);

/**
 * Management endpoints are delegated to the service router.
 *
 * Express routers are mounted as middleware; this preserves
 * the service router's validation and error handling.
 */
router.use(leadService);

/**
 * Route-level fallback error handler.
 */
router.use((error, _req, res, _next) => {
  const statusCode =
    Number.isInteger(error?.statusCode) &&
    error.statusCode >= 400 &&
    error.statusCode <= 599
      ? error.statusCode
      : 500;

  if (statusCode >= 500) {
    console.error("[MedOrbits Lead Routes]", {
      message: error?.message ?? "Unknown route error"
    });
  }

  return res.status(statusCode).json({
    success: false,
    code: error?.code ?? "LEAD_ROUTE_ERROR",
    message:
      statusCode >= 500
        ? "Unable to process lead request"
        : error.message
  });
});

export default router;
