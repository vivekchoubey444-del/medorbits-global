
/**
 * MedOrbits -- Contact API
 * File: /app/api/contact/index.js
 * Version: 3.0.1
 *
 * Node.js >= 22
 * ES Modules
 *
 * POST /api/contact
 *
 * Required environment:
 * - DATABASE_URL
 *
 * Database table expected:
 * - contact_messages
 *
 * This endpoint does not send email automatically.
 */

import {
  HttpError,
  success,
  requireMethod,
  readJson,
  withApiHandler,
} from "../__lib/http.js";

import {
  query,
} from "../__lib/db.js";

import {
  HTTP_STATUS,
  ERROR_CODES,
} from "../../../config/constants.js";

const MAX_BODY_BYTES = 32 * 1024;
const MAX_NAME_LENGTH = 120;
const MAX_EMAIL_LENGTH = 254;
const MAX_PHONE_LENGTH = 30;
const MAX_SUBJECT_LENGTH = 180;
const MAX_MESSAGE_LENGTH = 5000;

const EMAIL_PATTERN =
  /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const PHONE_PATTERN =
  /^[+()\d\s.-]{7,30}$/;

const ALLOWED_FIELDS = new Set([
  "name",
  "email",
  "phone",
  "subject",
  "message",
  "course",
  "consent",
]);

function normalizeText(value) {
  if (typeof value !== "string") {
    return "";
  }

  return value
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, " ");
}

function validateLength(value, field, maximum) {
  if (value.length > maximum) {
    throw new HttpError(
      `${field} must not exceed ${maximum} characters.`,
      HTTP_STATUS.BAD_REQUEST,
      {
        code: ERROR_CODES.VALIDATION_ERROR,
      },
    );
  }
}

function validateInput(body) {
  if (
    body === null ||
    typeof body !== "object" ||
    Array.isArray(body)
  ) {
    throw new HttpError(
      "Request body must be a JSON object.",
      HTTP_STATUS.BAD_REQUEST,
      {
        code: ERROR_CODES.VALIDATION_ERROR,
      },
    );
  }

  const unexpectedFields = Object.keys(body).filter(
    (key) => !ALLOWED_FIELDS.has(key),
  );

  if (unexpectedFields.length > 0) {
    throw new HttpError(
      "Request contains unsupported fields.",
      HTTP_STATUS.BAD_REQUEST,
      {
        code: ERROR_CODES.VALIDATION_ERROR,
        details: {
          fields: unexpectedFields,
        },
      },
    );
  }

  const name = normalizeText(body.name);
  const email = normalizeText(body.email).toLowerCase();
  const phone = normalizeText(body.phone);
  const subject = normalizeText(body.subject);
  const message = typeof body.message === "string"
    ? body.message.normalize("NFKC").trim()
    : "";
  const course = normalizeText(body.course);

  validateLength(name, "Name", MAX_NAME_LENGTH);
  validateLength(email, "Email", MAX_EMAIL_LENGTH);
  validateLength(phone, "Phone", MAX_PHONE_LENGTH);
  validateLength(subject, "Subject", MAX_SUBJECT_LENGTH);
  validateLength(message, "Message", MAX_MESSAGE_LENGTH);
  validateLength(course, "Course", 120);

  if (!name) {
    throw new HttpError(
      "Name is required.",
      HTTP_STATUS.BAD_REQUEST,
      { code: ERROR_CODES.VALIDATION_ERROR },
    );
  }

  if (!email || !EMAIL_PATTERN.test(email)) {
    throw new HttpError(
      "A valid email address is required.",
      HTTP_STATUS.BAD_REQUEST,
      { code: ERROR_CODES.VALIDATION_ERROR },
    );
  }

  if (phone && !PHONE_PATTERN.test(phone)) {
    throw new HttpError(
      "Enter a valid phone number.",
      HTTP_STATUS.BAD_REQUEST,
      { code: ERROR_CODES.VALIDATION_ERROR },
    );
  }

  if (!subject) {
    throw new HttpError(
      "Subject is required.",
      HTTP_STATUS.BAD_REQUEST,
      { code: ERROR_CODES.VALIDATION_ERROR },
    );
  }

  if (message.length < 10) {
    throw new HttpError(
      "Message must contain at least 10 characters.",
      HTTP_STATUS.BAD_REQUEST,
      { code: ERROR_CODES.VALIDATION_ERROR },
    );
  }

  if (body.consent !== true) {
    throw new HttpError(
      "Consent is required before submitting this enquiry.",
      HTTP_STATUS.BAD_REQUEST,
      { code: ERROR_CODES.VALIDATION_ERROR },
    );
  }

  return {
    name,
    email,
    phone: phone || null,
    subject,
    message,
    course: course || null,
  };
}

function getClientIp(request) {
  /*
   * Do not trust arbitrary X-Forwarded-For values here.
   * Configure trusted proxy handling at the deployment layer
   * before adding IP-based rate limiting or audit attribution.
   */
  return null;
}

async function saveContactMessage(contact) {
  const result = await query(
    `
      INSERT INTO contact_messages (
        name,
        email,
        phone,
        subject,
        message,
        course,
        status,
        created_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
      RETURNING id, created_at
    `,
    [
      contact.name,
      contact.email,
      contact.phone,
      contact.subject,
      contact.message,
      contact.course,
      "new",
    ],
  );

  const record = result.rows?.[0];

  if (!record) {
    throw new Error(
      "Contact enquiry could not be saved.",
    );
  }

  return record;
}

async function handler(request) {
  return withApiHandler(request, async (req) => {
    requireMethod(req, ["POST"]);

    const body = await readJson(req, {
      maxBytes: MAX_BODY_BYTES,
      required: true,
    });

    const contact = validateInput(body);

    const saved = await saveContactMessage(contact);

    return success(
      {
        id: saved.id,
        submittedAt: saved.created_at,
      },
      {
        status: HTTP_STATUS.CREATED,
        message: "Your enquiry has been submitted successfully.",
      },
    );
  });
}

export default handler;
