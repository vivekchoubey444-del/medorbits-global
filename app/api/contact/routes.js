
/**
 * MedOrbits -- Contact API Routes
 * File: /app/api/contact/routes.js
 * Version: 3.0.1
 *
 * Node.js >= 22
 * ES Modules
 *
 * Mount in the main Express application:
 * app.use("/api/contact", contactRoutes);
 *
 * Routes:
 * POST /api/contact
 * GET  /api/contact/health
 */

import { Router } from "express";

import contactHandler from "./index.js";

const router = Router();

/**
 * Basic route health endpoint.
 *
 * This confirms that the route module is mounted.
 * It does not verify database connectivity.
 */
router.get("/health", (_req, res) => {
  res.status(200).json({
    success: true,
    service: "medorbits-contact-api",
    status: "available",
    timestamp: new Date().toISOString(),
  });
});

/**
 * Submit a contact enquiry.
 *
 * The handler in index.js uses the standard Web
 * Request/Response API, not Express req/res objects.
 *
 * This adapter converts the Express request into a
 * Web Request and forwards the Web Response to Express.
 */
router.post("/", async (req, res, next) => {
  try {
    const protocol = req.protocol;
    const host = req.get("host");

    if (!host) {
      return res.status(400).json({
        success: false,
        error: {
          code: "INVALID_REQUEST",
          message: "Invalid request host.",
        },
      });
    }

    const url = new URL(
      req.originalUrl || req.url,
      `${protocol}://${host}`,
    );

    const headers = new Headers();

    for (const [name, value] of Object.entries(req.headers)) {
      if (Array.isArray(value)) {
        headers.set(name, value.join(", "));
      } else if (typeof value === "string") {
        headers.set(name, value);
      }
    }

    const body = JSON.stringify(req.body ?? {});

    const webRequest = new Request(url, {
      method: req.method,
      headers,
      body,
    });

    const webResponse = await contactHandler(webRequest);

    const responseBody = await webResponse.text();

    res.status(webResponse.status);

    webResponse.headers.forEach((value, name) => {
      res.setHeader(name, value);
    });

    return res.send(responseBody);
  } catch (error) {
    return next(error);
  }
});

export default router;
