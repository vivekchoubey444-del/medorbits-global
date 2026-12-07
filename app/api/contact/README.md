MedOrbits Contact API

Directory: /app/api/contact/
Version: 3.0.1
Runtime: Node.js >= 22
Module system: ES Modules
Database: PostgreSQL
Framework: Express.js with Web Request/Response handler integration

1. Overview

The Contact API handles public contact enquiries submitted through the MedOrbits website.

It accepts contact information, validates the submitted fields, and stores enquiries in the PostgreSQL contact_messages table.

The module consists of:

File	Responsibility
index.js	Contact submission handler, input validation and database insertion
routes.js	Express routes and Web Request/Response adapter
README.md	API documentation and integration instructions

2. API Routes

The router is intended to be mounted at:

/api/contact

Method	Endpoint	Purpose
POST	/api/contact	Submit a contact enquiry
GET	/api/contact/health	Check whether the contact router is available

POST /api/contact

Submits a new contact enquiry.

Request headers

Content-Type: application/json
Accept: application/json

Request body

{
  “name”: “Student Name”,
  “email”: “student@example.com”,
  “phone”: “+91 9876543210”,
  “subject”: “MBBS Admission Enquiry”,
  “message”: “I would like information about MBBS admission and counselling.”,
  “course”: “MBBS”,
  “consent”: true
}

Field requirements

Field	Required	Validation
name	Yes	Maximum 120 characters
email	Yes	Valid email, maximum 254 characters
phone	No	Maximum 30 characters; accepted phone characters only
subject	Yes	Maximum 180 characters
message	Yes	10–5,000 characters
course	No	Maximum 120 characters
consent	Yes	Must be boolean true

Unsupported request fields are rejected.

Successful response

Expected HTTP status: 201 Created.

{
  “success”: true,
  “message”: “Your enquiry has been submitted successfully.”,
  “data”: {
    “id”: 101,
    “submittedAt”: “2026-12-08T00:00:00.000Z”
  }
}

The exact response envelope depends on the shared success() helper in /app/api/__lib/http.js.

Validation failure

Expected HTTP status: 400 Bad Request.

{
  “success”: false,
  “error”: {
    “code”: “VALIDATION_ERROR”,
    “message”: “A valid email address is required.”
  }
}

The exact error envelope depends on the shared HTTP utility.

3. Express Integration

Import the contact router in the main application:

import express from “express”;
import contactRoutes from “./app/api/contact/routes.js”;
const app = express();
app.use(express.json({
  limit: “32kb”,
}));
app.use(“/api/contact”, contactRoutes);

Register JSON parsing middleware before mounting the contact router.

Do not separately mount index.js as an Express router. It is the request handler used by routes.js.

4. Database Requirements

The API expects a PostgreSQL table named contact_messages.

Expected table structure:

CREATE TABLE IF NOT EXISTS contact_messages (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    email VARCHAR(254) NOT NULL,
    phone VARCHAR(30),
    subject VARCHAR(180) NOT NULL,
    message TEXT NOT NULL,
    course VARCHAR(120),
    status VARCHAR(30) NOT NULL DEFAULT ‘new’,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_contact_messages_created_at
    ON contact_messages (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_contact_messages_status
    ON contact_messages (status);

Apply this SQL through the project’s database migration process. The API endpoint does not create tables automatically.

Database connection

The handler uses the shared adapter:

/app/api/__lib/db.js

That adapter delegates database operations to:

/config/database.js

Configure DATABASE_URL through the deployment environment. Never commit database credentials.

5. Security Considerations

The contact endpoint is public-facing. Apply the following controls before production deployment:

* Enforce HTTPS.
* Configure request rate limiting at the API middleware or gateway.
* Consider CAPTCHA or another anti-automation control.
* Validate all input on the server.
* Keep database queries parameterized.
* Do not expose database errors or internal stack traces to clients.
* Restrict access to submitted contact records.
* Avoid logging message bodies, phone numbers, or other unnecessary personal information.
* Configure trusted proxy handling explicitly.
* Apply retention and deletion policies to enquiry records.
* Protect administrative enquiry access with authentication and authorization.

The current contact handler does not implement CAPTCHA, rate limiting, email notifications, or administrative access controls.

6. Privacy and Consent

The submission requires:

{
  “consent”: true
}

The frontend should explain the purpose of collecting the submitted information and link to the applicable privacy policy.

Consent must not be treated as blanket permission for unrelated marketing communications.

Only authorized personnel and services should access contact enquiry records.

7. Health Check

GET /api/contact/health

Example response:

{
  “success”: true,
  “service”: “medorbits-contact-api”,
  “status”: “available”,
  “timestamp”: “2026-12-08T00:00:00.000Z”
}

This endpoint verifies that the router is responding. It does not verify PostgreSQL connectivity or successful enquiry submission.

Use the application’s database health endpoint or database health utility for database monitoring.

8. Testing Checklist

Before deployment, verify:

* [ ]	Contact router imports successfully.
* [ ]	Router is mounted at /api/contact.
* [ ]	JSON parsing middleware runs before the router.
* [ ]	PostgreSQL connection is configured.
* [ ]	contact_messages table exists.
* [ ]	Valid contact submissions return HTTP 201.
* [ ]	Missing name is rejected.
* [ ]	Invalid email is rejected.
* [ ]	Invalid phone format is rejected.
* [ ]	Missing subject is rejected.
* [ ]	Short messages are rejected.
* [ ]	Messages exceeding 5,000 characters are rejected.
* [ ]	Missing consent is rejected.
* [ ]	Unsupported fields are rejected.
* [ ]	Database failures do not expose internal details.
* [ ]	Rate limiting is enabled at the application or gateway layer.
* [ ]	Contact records are accessible only to authorized personnel.

9. Operational Limitations

The current implementation:

1. Saves enquiries to PostgreSQL.
2. Does not automatically send confirmation emails.
3. Does not notify administrators.
4. Does not provide an administrative enquiry dashboard.
5. Does not implement CAPTCHA.
6. Does not implement its own rate limiter.
7. Does not automatically create database tables.
8. Does not verify database connectivity through the contact health route.

These functions require separate application services or middleware.

10. Maintenance

When modifying this module:

* Preserve the shared API response conventions.
* Keep database access inside the shared database adapter.
* Do not introduce hardcoded credentials.
* Keep validation on the server, regardless of frontend validation.
* Add automated tests for new validation rules and behavior.
* Update this README when routes, request fields, response behavior, or database requirements change.

⸻

MedOrbits — Contact API
/app/api/contact/