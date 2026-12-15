/**
 * MedOrbits Global | Contact API
 * File: apps/api/contact/index.js
 * Version: 3.0.0
 * Policy: MO-CONTACT-001
 * Runtime: Node.js >=22.13.0 | ESM
 *
 * Endpoint: POST /api/contact
 */

import HTTP from "../_lib/http.js";
import db from "../_lib/db.js";

import {
  validateObject,
} from "../_lib/validation.js";

import {
  AppError,
  errorHandler,
  sendSuccess,
} from "../_lib/errors.js";

const SCHEMA = Object.freeze({
  name: {
    type: "string",
    minLength: 2,
    maxLength: 100,
  },
  email: {
    type: "email",
    maxLength: 254,
  },
  phone: {
    type: "phone",
    required: false,
  },
  subject: {
    type: "string",
    required: false,
    minLength: 2,
    maxLength: 150,
  },
  message: {
    type: "string",
    minLength: 10,
    maxLength: 5000,
  },
});

const INSERT_CONTACT = `
  INSERT INTO contact_messages
    (name, email, phone, subject, message, status, created_at)
  VALUES
    ($1, $2, $3, $4, $5, 'new', NOW())
  RETURNING id, created_at
`;

/**
 * POST /api/contact
 */
export default async function contactHandler(req, res) {
  const requestId = HTTP.getRequestId(req);

  try {
    if (!HTTP.prepareRequest(req, res, {
      methods: ["POST", "OPTIONS"],
    })) return;

    const body = await HTTP.readJson(req);

    const contact = validateObject(body, SCHEMA, {
      rejectUnknown: true,
    });

    const result = await db.query(INSERT_CONTACT, [
      contact.name,
      contact.email,
      contact.phone,
      contact.subject,
      contact.message,
    ]);

    const record = result.rows[0];

    if (!record) {
      throw new AppError("Contact submission could not be saved.", {
        statusCode: 500,
        code: "CONTACT_SAVE_FAILED",
        expose: false,
      });
    }

    return sendSuccess(res, {
      reference: record.id,
      submittedAt: record.created_at,
    }, {
      statusCode: 201,
      message: "Your message has been submitted successfully.",
      requestId,
    });
  } catch (error) {
    return errorHandler(error, req, res);
  }
}
