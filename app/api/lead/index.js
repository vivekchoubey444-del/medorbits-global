
/**
 * MedOrbits -- Lead Management API
 * File: /app/api/lead/index.js
 *
 * Purpose:
 *   Capture and manage prospective student enquiries.
 *
 * Runtime:
 *   Node.js >= 22
 *   Express
 *   PostgreSQL
 *
 * Database:
 *   Uses the shared query helper from ../__lib/db.js
 *
 * Routes when mounted at /api/leads:
 *   POST  /             Create a lead
 *   GET   /             List leads (admin/counsellor)
 *   GET   /:id           Get a lead (admin/counsellor)
 *   PATCH /:id/status    Update lead status (admin/counsellor)
 *
 * Security:
 *   - No client-controlled owner assignment.
 *   - No client-controlled status on creation.
 *   - Parameterized SQL queries.
 *   - Input validation and bounded pagination.
 *   - Access control is required for management routes.
 *
 * IMPORTANT:
 *   Mount this router behind your existing authentication and
 *   authorization middleware for GET and PATCH management routes.
 */

import express from "express";
import crypto from "node:crypto";
import { query } from "../__lib/db.js";

const router = express.Router();

const MAX_PAGE_SIZE = 100;
const DEFAULT_PAGE_SIZE = 20;
const DUPLICATE_WINDOW_MINUTES = 10;

const LEAD_STATUSES = Object.freeze([
  "new",
  "contacted",
  "qualified",
  "converted",
  "not_interested",
  "closed"
]);

const LEAD_SOURCES = Object.freeze([
  "website",
  "instagram",
  "facebook",
  "youtube",
  "whatsapp",
  "referral",
  "advertisement",
  "other"
]);

const LEAD_COURSES = Object.freeze([
  "MBBS",
  "BDS",
  "BAMS",
  "BHMS",
  "BUMS",
  "BPT",
  "NURSING",
  "PARAMEDICAL",
  "ENGINEERING",
  "MANAGEMENT",
  "OTHER"
]);

class LeadError extends Error {
  constructor(message, statusCode = 400, code = "LEAD_ERROR") {
    super(message);
    this.name = "LeadError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

function normalizeString(value, maxLength) {
  if (typeof value !== "string") {
    return "";
  }

  return value.trim().replace(/\s+/g, " ").slice(0, maxLength);
}

function normalizeEmail(value) {
  return normalizeString(value, 254).toLowerCase();
}

function isValidEmail(value) {
  return (
    typeof value === "string" &&
    value.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
  );
}

function normalizePhone(value) {
  if (typeof value !== "string" && typeof value !== "number") {
    return "";
  }

  return String(value).replace(/[^\d+]/g, "").slice(0, 20);
}

function isValidPhone(value) {
  return /^\+?[1-9]\d{7,14}$/.test(value);
}

function normalizeEnum(value, allowedValues) {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim().toUpperCase();

  return allowedValues.find(
    (item) => item.toUpperCase() === normalized
  ) ?? null;
}

function validateLeadInput(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new LeadError("A valid JSON object is required");
  }

  const name = normalizeString(body.name, 120);
  const email = normalizeEmail(body.email);
  const phone = normalizePhone(body.phone);
  const course = normalizeEnum(body.course, LEAD_COURSES);
  const source = normalizeEnum(body.source, LEAD_SOURCES) ?? "website";
  const city = normalizeString(body.city, 100);
  const state = normalizeString(body.state, 100);
  const message = normalizeString(body.message, 3000);

  if (name.length < 2) {
    throw new LeadError("Name must contain at least 2 characters");
  }

  if (!isValidEmail(email)) {
    throw new LeadError("A valid email address is required");
  }

  if (!isValidPhone(phone)) {
    throw new LeadError("A valid phone number is required");
  }

  if (!course) {
    throw new LeadError("Select a valid course");
  }

  if (body.consent !== true) {
    throw new LeadError(
      "Consent is required before submitting an enquiry",
      400,
      "CONSENT_REQUIRED"
    );
  }

  return {
    name,
    email,
    phone,
    course,
    source,
    city: city || null,
    state: state || null,
    message: message || null
  };
}

function getAuthenticatedUserId(req) {
  const id = req.user?.id;

  if (!id) {
    throw new LeadError(
      "Authentication is required",
      401,
      "AUTHENTICATION_REQUIRED"
    );
  }

  return id;
}

function getAuthenticatedRole(req) {
  return String(req.user?.role ?? "").toLowerCase();
}

function requireLeadManager(req, _res, next) {
  const role = getAuthenticatedRole(req);

  if (!["admin", "super_admin", "counsellor"].includes(role)) {
    return next(
      new LeadError(
        "You are not authorized to manage leads",
        403,
        "FORBIDDEN"
      )
    );
  }

  return next();
}

function validateLeadId(value) {
  const id = normalizeString(value, 80);

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    throw new LeadError("Invalid lead ID", 400, "INVALID_LEAD_ID");
  }

  return id;
}

function parsePagination(req) {
  const page = Number.parseInt(req.query.page ?? "1", 10);
  const limit = Number.parseInt(
    req.query.limit ?? String(DEFAULT_PAGE_SIZE),
    10
  );

  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !Number.isSafeInteger(limit) ||
    limit < 1
  ) {
    throw new LeadError("Invalid pagination parameters");
  }

  return {
    page: Math.min(page, 100000),
    limit: Math.min(limit, MAX_PAGE_SIZE),
    offset: (Math.min(page, 100000) - 1) *
      Math.min(limit, MAX_PAGE_SIZE)
  };
}

function validateStatus(value) {
  if (
    typeof value !== "string" ||
    !LEAD_STATUSES.includes(value.trim().toLowerCase())
  ) {
    throw new LeadError(
      `Status must be one of: ${LEAD_STATUSES.join(", ")}`
    );
  }

  return value.trim().toLowerCase();
}

function safeLead(lead) {
  if (!lead) {
    return null;
  }

  return {
    id: lead.id,
    name: lead.name,
    email: lead.email,
    phone: lead.phone,
    course: lead.course,
    source: lead.source,
    city: lead.city,
    state: lead.state,
    message: lead.message,
    status: lead.status,
    assigned_to: lead.assigned_to,
    created_at: lead.created_at,
    updated_at: lead.updated_at
  };
}

/**
 * POST /
 *
 * Public lead submission.
 *
 * Authentication is not required for this endpoint.
 * Apply a rate limiter and bot protection at the application
 * level before exposing it publicly.
 */
router.post(
  "/",
  asyncHandler(async (req, res) => {
    const lead = validateLeadInput(req.body);

    const duplicate = await query(
      `SELECT id
       FROM leads
       WHERE email = $1
         AND phone = $2
         AND created_at >= NOW() - ($3 * INTERVAL '1 minute')
       ORDER BY created_at DESC
       LIMIT 1`,
      [
        lead.email,
        lead.phone,
        DUPLICATE_WINDOW_MINUTES
      ]
    );

    if (duplicate.rowCount > 0) {
      return res.status(409).json({
        success: false,
        code: "DUPLICATE_LEAD",
        message:
          "An enquiry with these contact details was recently submitted"
      });
    }

    const id = crypto.randomUUID();

    const result = await query(
      `INSERT INTO leads (
         id,
         name,
         email,
         phone,
         course,
         source,
         city,
         state,
         message,
         status,
         consent_at,
         created_at,
         updated_at
       )
       VALUES (
         $1, $2, $3, $4, $5, $6, $7, $8, $9,
         'new', NOW(), NOW(), NOW()
       )
       RETURNING
         id,
         name,
         course,
         status,
         created_at`,
      [
        id,
        lead.name,
        lead.email,
        lead.phone,
        lead.course,
        lead.source,
        lead.city,
        lead.state,
        lead.message
      ]
    );

    return res.status(201).json({
      success: true,
      message: "Your enquiry has been submitted successfully",
      data: result.rows[0]
    });
  })
);

/**
 * GET /
 *
 * List leads.
 * Requires admin, super_admin, or counsellor role.
 */
router.get(
  "/",
  requireLeadManager,
  asyncHandler(async (req, res) => {
    const { page, limit, offset } = parsePagination(req);

    const status = req.query.status
      ? validateStatus(String(req.query.status))
      : null;

    const course = req.query.course
      ? normalizeEnum(String(req.query.course), LEAD_COURSES)
      : null;

    if (req.query.course && !course) {
      throw new LeadError("Invalid course filter");
    }

    const search = normalizeString(req.query.search, 100);

    const result = await query(
      `SELECT
         id,
         name,
         email,
         phone,
         course,
         source,
         city,
         state,
         message,
         status,
         assigned_to,
         created_at,
         updated_at
       FROM leads
       WHERE ($1::text IS NULL OR status = $1)
         AND ($2::text IS NULL OR course = $2)
         AND (
           $3::text = ''
           OR name ILIKE '%' || $3 || '%'
           OR email ILIKE '%' || $3 || '%'
           OR phone ILIKE '%' || $3 || '%'
         )
       ORDER BY created_at DESC
       LIMIT $4 OFFSET $5`,
      [status, course, search, limit, offset]
    );

    const countResult = await query(
      `SELECT COUNT(*)::integer AS total
       FROM leads
       WHERE ($1::text IS NULL OR status = $1)
         AND ($2::text IS NULL OR course = $2)
         AND (
           $3::text = ''
           OR name ILIKE '%' || $3 || '%'
           OR email ILIKE '%' || $3 || '%'
           OR phone ILIKE '%' || $3 || '%'
         )`,
      [status, course, search]
    );

    const total = countResult.rows[0]?.total ?? 0;

    return res.status(200).json({
      success: true,
      data: result.rows.map(safeLead),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });
  })
);

/**
 * GET /:id
 *
 * Retrieve one lead.
 */
router.get(
  "/:id",
  requireLeadManager,
  asyncHandler(async (req, res) => {
    const id = validateLeadId(req.params.id);

    const result = await query(
      `SELECT
         id,
         name,
         email,
         phone,
         course,
         source,
         city,
         state,
         message,
         status,
         assigned_to,
         created_at,
         updated_at
       FROM leads
       WHERE id = $1
       LIMIT 1`,
      [id]
    );

    if (result.rowCount === 0) {
      throw new LeadError("Lead not found", 404, "LEAD_NOT_FOUND");
    }

    return res.status(200).json({
      success: true,
      data: safeLead(result.rows[0])
    });
  })
);

/**
 * PATCH /:id/status
 *
 * Update lead status.
 */
router.patch(
  "/:id/status",
  requireLeadManager,
  asyncHandler(async (req, res) => {
    const id = validateLeadId(req.params.id);
    const status = validateStatus(req.body?.status);

    const result = await query(
      `UPDATE leads
       SET status = $1,
           updated_at = NOW()
       WHERE id = $2
       RETURNING
         id,
         name,
         email,
         course,
         status,
         updated_at`,
      [status, id]
    );

    if (result.rowCount === 0) {
      throw new LeadError("Lead not found", 404, "LEAD_NOT_FOUND");
    }

    return res.status(200).json({
      success: true,
      message: "Lead status updated successfully",
      data: result.rows[0]
    });
  })
);

/**
 * Router-level error handler.
 */
router.use((error, _req, res, _next) => {
  const statusCode =
    Number.isInteger(error?.statusCode) &&
    error.statusCode >= 400 &&
    error.statusCode <= 599
      ? error.statusCode
      : 500;

  if (statusCode >= 500) {
    console.error("[MedOrbits Lead API]", {
      message: error?.message ?? "Unknown error"
    });
  }

  return res.status(statusCode).json({
    success: false,
    code: error?.code ?? "LEAD_REQUEST_FAILED",
    message:
      statusCode >= 500
        ? "Unable to process the lead request"
        : error.message
  });
});

export default router;
