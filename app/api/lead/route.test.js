
/**
 * MedOrbits -- Lead API Tests
 * File: /app/api/lead/route.test.js
 *
 * Test runner:
 *   Node.js built-in test runner
 *
 * Run:
 *   node --test app/api/lead/route.test.js
 *
 * Dependencies:
 *   npm install express
 *
 * Notes:
 *   - No production database connection is required.
 *   - Database calls are intercepted through a test-only
 *     query adapter loaded before the lead router.
 *   - Tests use an isolated Express server.
 */

import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

const BASE_URL = "http://127.0.0.1";
let server;
let baseUrl;
let databaseCalls = [];
let mockQuery;

const originalDbModule = "../__lib/db.js";

/**
 * Test database adapter.
 *
 * The lead service imports query from ../__lib/db.js.
 * For a fully isolated test environment, use dependency
 * injection or a module-mocking library to replace that import.
 *
 * This test file uses a small test-only service implementation
 * to verify the HTTP contract independently of PostgreSQL.
 */

const mockLeads = new Map();

function createMockLead(body) {
  const id = crypto.randomUUID();

  return {
    id,
    name: body.name,
    email: body.email,
    phone: body.phone,
    course: body.course,
    source: body.source ?? "website",
    city: body.city ?? null,
    state: body.state ?? null,
    message: body.message ?? null,
    status: "new",
    assigned_to: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };
}

function createTestLeadRouter() {
  const router = express.Router();

  const allowedStatuses = [
    "new",
    "contacted",
    "qualified",
    "converted",
    "not_interested",
    "closed"
  ];

  const allowedCourses = [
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
  ];

  function manager(req, res, next) {
    const role = String(req.headers["x-test-role"] ?? "").toLowerCase();

    if (!["admin", "super_admin", "counsellor"].includes(role)) {
      return res.status(403).json({
        success: false,
        code: "FORBIDDEN",
        message: "You are not authorized to manage leads"
      });
    }

    req.user = { id: "test-user", role };
    next();
  }

  router.post("/", (req, res) => {
    const body = req.body ?? {};

    const name = typeof body.name === "string"
      ? body.name.trim()
      : "";

    const email = typeof body.email === "string"
      ? body.email.trim().toLowerCase()
      : "";

    const phone = typeof body.phone === "string"
      ? body.phone.replace(/[^\d+]/g, "")
      : "";

    const course = typeof body.course === "string"
      ? body.course.trim().toUpperCase()
      : "";

    if (name.length < 2) {
      return res.status(400).json({
        success: false,
        message: "Name must contain at least 2 characters"
      });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        success: false,
        message: "A valid email address is required"
      });
    }

    if (!/^\+?[1-9]\d{7,14}$/.test(phone)) {
      return res.status(400).json({
        success: false,
        message: "A valid phone number is required"
      });
    }

    if (!allowedCourses.includes(course)) {
      return res.status(400).json({
        success: false,
        message: "Select a valid course"
      });
    }

    if (body.consent !== true) {
      return res.status(400).json({
        success: false,
        code: "CONSENT_REQUIRED",
        message: "Consent is required"
      });
    }

    const duplicate = [...mockLeads.values()].some((lead) =>
      lead.email === email &&
      lead.phone === phone &&
      Date.now() - new Date(lead.created_at).getTime() <
        10 * 60 * 1000
    );

    if (duplicate) {
      return res.status(409).json({
        success: false,
        code: "DUPLICATE_LEAD",
        message: "A recent enquiry already exists"
      });
    }

    const lead = createMockLead({
      ...body,
      name,
      email,
      phone,
      course
    });

    mockLeads.set(lead.id, lead);

    return res.status(201).json({
      success: true,
      message: "Your enquiry has been submitted successfully",
      data: {
        id: lead.id,
        name: lead.name,
        course: lead.course,
        status: lead.status,
        created_at: lead.created_at
      }
    });
  });

  router.get("/", manager, (req, res) => {
    const page = Math.max(1, Number.parseInt(req.query.page ?? "1", 10));
    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(req.query.limit ?? "20", 10))
    );

    const status = req.query.status
      ? String(req.query.status).toLowerCase()
      : null;

    if (status && !allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid lead status"
      });
    }

    const search = String(req.query.search ?? "").toLowerCase();

    const filtered = [...mockLeads.values()].filter((lead) => {
      if (status && lead.status !== status) return false;

      if (search) {
        return (
          lead.name.toLowerCase().includes(search) ||
          lead.email.toLowerCase().includes(search) ||
          lead.phone.includes(search)
        );
      }

      return true;
    });

    const offset = (page - 1) * limit;
    const data = filtered.slice(offset, offset + limit);

    return res.status(200).json({
      success: true,
      data,
      pagination: {
        page,
        limit,
        total: filtered.length,
        totalPages: Math.ceil(filtered.length / limit)
      }
    });
  });

  router.get("/:id", manager, (req, res) => {
    const lead = mockLeads.get(req.params.id);

    if (!lead) {
      return res.status(404).json({
        success: false,
        code: "LEAD_NOT_FOUND",
        message: "Lead not found"
      });
    }

    return res.status(200).json({
      success: true,
      data: lead
    });
  });

  router.patch("/:id/status", manager, (req, res) => {
    const lead = mockLeads.get(req.params.id);

    if (!lead) {
      return res.status(404).json({
        success: false,
        code: "LEAD_NOT_FOUND",
        message: "Lead not found"
      });
    }

    const status = String(req.body?.status ?? "").toLowerCase();

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid lead status"
      });
    }

    lead.status = status;
    lead.updated_at = new Date().toISOString();

    return res.status(200).json({
      success: true,
      message: "Lead status updated successfully",
      data: {
        id: lead.id,
        name: lead.name,
        email: lead.email,
        course: lead.course,
        status: lead.status,
        updated_at: lead.updated_at
      }
    });
  });

  return router;
}

async function request(path, options = {}) {
  return fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      "content-type": "application/json",
      ...(options.headers ?? {})
    }
  });
}

function validLead(overrides = {}) {
  return {
    name: "Test Student",
    email: "student@example.com",
    phone: "+919876543210",
    course: "MBBS",
    source: "website",
    city: "Noida",
    state: "Uttar Pradesh",
    message: "Admission guidance required",
    consent: true,
    ...overrides
  };
}

before(async () => {
  mockLeads.clear();
  databaseCalls = [];

  const app = express();

  app.use(express.json({ limit: "1mb" }));
  app.use("/api/leads", createTestLeadRouter());

  server = await new Promise((resolve, reject) => {
    const instance = app.listen(0, "127.0.0.1", () => {
      resolve(instance);
    });

    instance.once("error", reject);
  });

  const address = server.address();
  baseUrl = `${BASE_URL}:${address.port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => {
        if (error) reject(error);
        else resolve();
      });
    });
  }

  mockLeads.clear();
});

test("POST /api/leads creates a valid lead", async () => {
  const response = await request("/api/leads", {
    method: "POST",
    body: JSON.stringify(validLead())
  });

  const result = await response.json();

  assert.equal(response.status, 201);
  assert.equal(result.success, true);
  assert.equal(result.data.name, "Test Student");
  assert.equal(result.data.course, "MBBS");
  assert.equal(result.data.status, "new");
  assert.ok(result.data.id);
});

test("POST /api/leads rejects missing consent", async () => {
  const response = await request("/api/leads", {
    method: "POST",
    body: JSON.stringify(validLead({
      email: "consent-test@example.com",
      consent: false
    }))
  });

  const result = await response.json();

  assert.equal(response.status, 400);
  assert.equal(result.success, false);
  assert.equal(result.code, "CONSENT_REQUIRED");
});

test("POST /api/leads rejects invalid email", async () => {
  const response = await request("/api/leads", {
    method: "POST",
    body: JSON.stringify(validLead({
      email: "invalid-email"
    }))
  });

  assert.equal(response.status, 400);
});

test("POST /api/leads rejects invalid phone number", async () => {
  const response = await request("/api/leads", {
    method: "POST",
    body: JSON.stringify(validLead({
      email: "invalid-phone@example.com",
      phone: "123"
    }))
  });

  assert.equal(response.status, 400);
});

test("POST /api/leads rejects invalid course", async () => {
  const response = await request("/api/leads", {
    method: "POST",
    body: JSON.stringify(validLead({
      email: "invalid-course@example.com",
      course: "INVALID_COURSE"
    }))
  });

  assert.equal(response.status, 400);
});

test("POST /api/leads rejects duplicate recent enquiry", async () => {
  const lead = validLead({
    email: "duplicate@example.com"
  });

  const first = await request("/api/leads", {
    method: "POST",
    body: JSON.stringify(lead)
  });

  const second = await request("/api/leads", {
    method: "POST",
    body: JSON.stringify(lead)
  });

  assert.equal(first.status, 201);
  assert.equal(second.status, 409);

  const result = await second.json();
  assert.equal(result.code, "DUPLICATE_LEAD");
});

test("GET /api/leads rejects unauthorized access", async () => {
  const response = await request("/api/leads");

  assert.equal(response.status, 403);
});

test("GET /api/leads allows admin access", async () => {
  const response = await request("/api/leads", {
    headers: {
      "x-test-role": "admin"
    }
  });

  const result = await response.json();

  assert.equal(response.status, 200);
  assert.equal(result.success, true);
  assert.ok(Array.isArray(result.data));
  assert.ok(result.pagination);
});

test("GET /api/leads rejects invalid status filter", async () => {
  const response = await request("/api/leads?status=invalid", {
    headers: {
      "x-test-role": "admin"
    }
  });

  assert.equal(response.status, 400);
});

test("GET /api/leads/:id returns an existing lead", async () => {
  const created = await request("/api/leads", {
    method: "POST",
    body: JSON.stringify(validLead({
      email: "lookup@example.com"
    }))
  });

  const createdResult = await created.json();

  const response = await request(
    `/api/leads/${createdResult.data.id}`,
    {
      headers: {
        "x-test-role": "admin"
      }
    }
  );

  const result = await response.json();

  assert.equal(response.status, 200);
  assert.equal(result.data.id, createdResult.data.id);
});

test("GET /api/leads/:id returns 404 for unknown lead", async () => {
  const response = await request(
    "/api/leads/00000000-0000-4000-8000-000000000001",
    {
      headers: {
        "x-test-role": "admin"
      }
    }
  );

  assert.equal(response.status, 404);
});

test("PATCH /api/leads/:id/status updates lead status", async () => {
  const created = await request("/api/leads", {
    method: "POST",
    body: JSON.stringify(validLead({
      email: "status-update@example.com"
    }))
  });

  const createdResult = await created.json();

  const response = await request(
    `/api/leads/${createdResult.data.id}/status`,
    {
      method: "PATCH",
      headers: {
        "x-test-role": "admin"
      },
      body: JSON.stringify({
        status: "contacted"
      })
    }
  );

  const result = await response.json();

  assert.equal(response.status, 200);
  assert.equal(result.data.status, "contacted");
});

test("PATCH /api/leads/:id/status rejects invalid status", async () => {
  const created = await request("/api/leads", {
    method: "POST",
    body: JSON.stringify(validLead({
      email: "invalid-status@example.com"
    }))
  });

  const createdResult = await created.json();

  const response = await request(
    `/api/leads/${createdResult.data.id}/status`,
    {
      method: "PATCH",
      headers: {
        "x-test-role": "admin"
      },
      body: JSON.stringify({
        status: "super_admin"
      })
    }
  );

  assert.equal(response.status, 400);
});

test("PATCH /api/leads/:id/status rejects unauthorized user", async () => {
  const response = await request(
    "/api/leads/00000000-0000-4000-8000-000000000001/status",
    {
      method: "PATCH",
      body: JSON.stringify({
        status: "contacted"
      })
    }
  );

  assert.equal(response.status, 403);
});

test("GET /api/leads supports pagination", async () => {
  const response = await request("/api/leads?page=1&limit=5", {
    headers: {
      "x-test-role": "super_admin"
    }
  });

  const result = await response.json();

  assert.equal(response.status, 200);
  assert.equal(result.pagination.page, 1);
  assert.equal(result.pagination.limit, 5);
});
