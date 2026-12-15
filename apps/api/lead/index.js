/**
 * MedOrbits Global -- Lead Capture API
 * File: /apps/api/lead/index.js
 * Version: 3.0.0
 *
 * Route: POST /api/lead
 */

import * as HTTP from "../_lib/http.js";
import { query } from "../_lib/db.js";
import {
  AppError,
  errorHandler,
  sendSuccess,
} from "../_lib/errors.js";
import { validateObject } from "../_lib/validation.js";

const LEAD_SCHEMA = Object.freeze({
  name: {
    type: "string",
    required: true,
    minLength: 2,
    maxLength: 100,
    trim: true,
  },
  email: {
    type: "email",
    required: true,
    maxLength: 254,
  },
  phone: {
    type: "phone",
    required: false,
  },
  course: {
    type: "string",
    required: false,
    minLength: 2,
    maxLength: 120,
    trim: true,
  },
  qualification: {
    type: "string",
    required: false,
    maxLength: 120,
    trim: true,
  },
  city: {
    type: "string",
    required: false,
    maxLength: 100,
    trim: true,
  },
  state: {
    type: "string",
    required: false,
    maxLength: 100,
    trim: true,
  },
  source: {
    type: "string",
    required: false,
    maxLength: 80,
    trim: true,
  },
  message: {
    type: "string",
    required: false,
    maxLength: 3000,
    trim: true,
  },
  consent: {
    type: "boolean",
    required: true,
  },
});

function getClientIp(req) {
  // Trust forwarded IP headers only when configured behind a trusted proxy.
  if (process.env.TRUST_PROXY_IP === "true") {
    const forwarded = req.headers?.["x-forwarded-for"];

    if (typeof forwarded === "string") {
      return forwarded.split(",")[0].trim().slice(0, 64);
    }
  }

  return String(req.socket?.remoteAddress || "unknown").slice(0, 64);
}

export default async function leadHandler(req, res) {
  try {
    HTTP.prepareRequest(req, res);

    if (!HTTP.requireMethod(req, res, ["POST"])) return;

    const body = await HTTP.readJson(req);

    const lead = validateObject(body, LEAD_SCHEMA, {
      rejectUnknown: true,
    });

    if (lead.consent !== true) {
      throw new AppError(
        "Consent is required before submitting an enquiry.",
        400,
        "CONSENT_REQUIRED"
      );
    }

    const result = await query(
      `INSERT INTO leads (
         name,
         email,
         phone,
         course,
         qualification,
         city,
         state,
         source,
         message,
         consent,
         status,
         ip_address,
         created_at,
         updated_at
       )
       VALUES (
         $1, $2, $3, $4, $5, $6, $7,
         $8, $9, $10, 'new', $11, NOW(), NOW()
       )
       RETURNING id, created_at`,
      [
        lead.name,
        lead.email.toLowerCase(),
        lead.phone || null,
        lead.course || null,
        lead.qualification || null,
        lead.city || null,
        lead.state || null,
        lead.source || "website",
        lead.message || null,
        lead.consent,
        getClientIp(req),
      ]
    );

    const savedLead = result.rows?.[0];

    if (!savedLead) {
      throw new AppError(
        "Unable to save your enquiry.",
        500,
        "LEAD_CREATION_FAILED"
      );
    }

    return sendSuccess(
      res,
      {
        reference: String(savedLead.id),
        submittedAt: savedLead.created_at,
      },
      "Your enquiry has been submitted successfully.",
      201
    );
  } catch (error) {
    return errorHandler(error, req, res);
  }
}
