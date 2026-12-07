Lead Management API

The MedOrbits Lead Management API handles student enquiries, admission interests, and prospective customer records through a centralized PostgreSQL-backed service.

Features

* Public student enquiry submission.
* Input validation and consent verification.
* Duplicate enquiry detection.
* Lead listing, search, and pagination.
* Lead status management.
* Role-based access for administrators and counsellors.

Endpoints

Base URL: /api/leads

Method	Endpoint	Access
POST	/	Public
GET	/	Authorized staff
GET	/:id	Authorized staff
PATCH	/:id/status	Authorized staff

Lead Statuses

new · contacted · qualified · converted · not_interested · closed

Integration

* Service: index.js
* Router: route.js
* Tests: route.test.js
* Database: PostgreSQL leads table

Mount the service in the Express application at /api/leads.

Security

Use authentication and role-based authorization for management operations. Apply rate limiting and bot protection to public submissions. Store only necessary enquiry information and protect student contact details.

Testing

Run the API test file using:

node —test app/api/lead/route.test.js

Note: The current test file uses an isolated in-memory implementation. It does not yet verify the production router or PostgreSQL integration.