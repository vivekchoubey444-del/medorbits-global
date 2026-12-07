MedOrbits Health API

Overview

The Health API provides application health monitoring and database connectivity checks for MedOrbits.

Endpoint

GET /api/health

Returns the application status, database connectivity, uptime, and timestamp.

Response

Healthy — HTTP 200

{
  “status”: “ok”,
  “service”: “MedOrbits API”,
  “database”: “connected”,
  “uptime_seconds”: 120,
  “timestamp”: “2026-12-08T00:00:00.000Z”
}

Unhealthy — HTTP 503

{
  “status”: “error”,
  “service”: “MedOrbits API”,
  “database”: “unavailable”,
  “timestamp”: “2026-12-08T00:00:00.000Z”
}

Implementation

* route.js — Health-check request handler.
* route.test.js — Automated route smoke tests.

Dependencies

* Node.js 22 or later.
* PostgreSQL database connection.
* Database query helper at ../__lib/db.js.

Testing

Run the route tests from the repository root:

node —test app/api/health/route.test.js

Monitoring

Use the endpoint for deployment health checks and monitoring integrations.

A successful HTTP 200 response indicates that the database connectivity check passed. HTTP 503 indicates that the database is unavailable.

Security

* Does not expose database credentials.
* Does not return internal exception details.
* Disables response caching.
* Uses HTTP status codes to report health.

Integration Note

This route uses standard Web Request and Response APIs. The application runtime must support exported GET route handlers. It is separate from the Express router in index.js.