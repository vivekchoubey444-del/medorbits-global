# MedOrbits Function API

**Directory:** `function/api/`  
**Project:** MedOrbits — Education, Admissions, Careers & Recruitment  
**Website:** https://www.medorbits.in/  
**Version:** 3.0.0  
**Maintainer:** MedOrbits Engineering  
**Status:** Architecture and implementation documentation

—

## 1. Overview

The `function/api/` directory contains the API handler layer for MedOrbits Global.

It is designed to support serverless request handling, form submissions, resource delivery, health checks, validation, security controls, and external service integrations.

### Primary responsibilities

- Admission enquiries and lead generation.
- Contact form submissions.
- Brochure and resource requests.
- API request and response handling.
- Input validation and normalization.
- Security and request protection.
- WhatsApp Business notifications.
- Health checks and operational monitoring.
- Shared error handling.

The API layer should remain independent of frontend presentation logic.

**Deployment warning:** The directory name `function/api/` does not automatically establish serverless routing. The deployment platform must explicitly support or be configured to use this directory.

—

## 2. Current Directory Structure

The following structure reflects the files visible in the supplied repository screenshots.

```text
function/
└── api/
    ├── README.md
    │
    ├── lead.js
    ├── contact.js
    ├── download.js
    ├── health.js
    │
    ├── error-handler.ts
    ├── index.ts
    ├── request.ts
    ├── response.ts
    │
    └── shared/
        ├── response.js
        ├── security.js
        ├── validation.js
        └── whatsapp.js
```

This is the observed file inventory, not a guarantee that every file contains a completed implementation.

### 2.1 Root API files

| File | Responsibility |
|—|—|
| `lead.js` | Admission enquiries and lead submissions |
| `contact.js` | General contact form submissions |
| `download.js` | Resource and brochure delivery |
| `health.js` | API health and availability checks |
| `index.ts` | Central API exports or entrypoint coordination |
| `request.ts` | Request utilities and request contracts |
| `response.ts` | TypeScript response utilities and contracts |
| `error-handler.ts` | Shared API error handling |
| `README.md` | API architecture and implementation documentation |

### 2.2 Shared utilities

| File | Responsibility |
|—|—|
| `shared/response.js` | Common JSON response helpers |
| `shared/security.js` | Security and request protection |
| `shared/validation.js` | Input validation and normalization |
| `shared/whatsapp.js` | WhatsApp Business integration |

### 2.3 File format consistency

The current structure contains both JavaScript and TypeScript files.

Maintain clear module boundaries:

- JavaScript handlers must use compatible JavaScript modules.
- TypeScript utilities must be compiled or executed by a compatible runtime.
- Avoid importing TypeScript files directly into a runtime that cannot process TypeScript.
- Avoid duplicating response implementations between `response.ts` and `shared/response.js`.
- Keep shared validation and security behavior consistent across handlers.

—

## 3. API Architecture

The API layer follows a separation-of-responsibilities model.

```text
Client / Frontend
       |
       v
API Entry Point
       |
       v
Request Processing
       |
       v
Validation and Security
       |
       v
Business Handler
       |
       +———————+
       |                    |
       v                    v
External Services       Resource Services
       |                    |
       v                    v
WhatsApp / Email       Brochures / Downloads
       |
       v
Response Handling
       |
       v
Client / Frontend
```

### Architecture responsibilities

**Request layer**
- HTTP method validation.
- Content-type validation.
- Body parsing.
- Request-size enforcement.

**Validation layer**
- Required field validation.
- Email and phone validation.
- Input normalization.
- Field-length restrictions.

**Security layer**
- Origin checks.
- Rate limiting integration.
- Bot verification.
- Authentication and authorization checks where required.

**Handler layer**
- Lead submission.
- Contact submission.
- Resource delivery.
- Health checks.

**Integration layer**
- WhatsApp Business.
- External email providers.
- Storage services.
- Other approved third-party APIs.

**Response layer**
- Standard JSON responses.
- HTTP status handling.
- Safe error messages.
- Consistent error classification.

—

## 4. Endpoint Responsibilities

The following endpoint names are logical responsibilities. Their actual public URLs depend on deployment routing.

| Handler | Intended responsibility | Access |
|—|—|—|
| `lead.js` | Admission and consultancy enquiries | Public, protected |
| `contact.js` | Contact form submissions | Public, protected |
| `download.js` | Brochure and resource delivery | Public or authorized |
| `health.js` | Basic service availability | Public or restricted |

### Lead handler

Expected responsibilities:

- Validate applicant or enquiry information.
- Validate email and phone formats.
- Validate course and admission-related fields.
- Apply consent and anti-spam checks.
- Process the enquiry through the configured backend.
- Trigger authorized notifications.
- Return a safe submission response.

### Contact handler

Expected responsibilities:

- Validate sender details.
- Validate message content.
- Apply request limits.
- Apply anti-spam protection.
- Process the contact request.
- Return a consistent response.

### Download handler

Expected responsibilities:

- Validate resource identifiers.
- Distinguish public from private resources.
- Verify authorization for private resources.
- Deliver only approved resources.
- Prevent arbitrary file access.

### Health handler

Expected responsibilities:

- Report basic function availability.
- Return a stable health response.
- Avoid exposing secrets or internal infrastructure.
- Separate liveness checks from dependency readiness checks where appropriate.

—

## 5. Request Processing Standards

Every handler should follow the appropriate request-processing sequence:

1. Validate HTTP method.
2. Validate request content type.
3. Enforce request-size limits.
4. Parse the request safely.
5. Validate required fields.
6. Reject unexpected or invalid input where appropriate.
7. Normalize accepted values.
8. Apply origin and security checks.
9. Apply rate limits and bot verification.
10. Execute the business operation.
11. Handle external service failures.
12. Return a consistent JSON response.

### Input validation requirements

Validate all externally supplied values, including:

- Full name.
- Email address.
- Mobile number.
- Course identifier.
- Admission session.
- Enquiry message.
- Resource identifier.
- Document identifier.

Do not trust frontend validation as a security boundary.

—

## 6. Shared Utilities

### `shared/response.js`

Responsible for:

- Success responses.
- Validation failure responses.
- Error responses.
- Consistent response structures.
- Appropriate HTTP status codes.

Avoid maintaining multiple conflicting JSON response conventions.

### `shared/security.js`

Responsible for security-related shared logic, such as:

- Origin validation.
- Request protection.
- Security header integration where applicable.
- Bot verification integration.
- Rate-limit integration.

CORS must not be treated as authentication.

### `shared/validation.js`

Responsible for:

- Required field checks.
- Email validation.
- Phone validation.
- String length restrictions.
- Request field normalization.
- Resource identifier validation.

Validation rules should remain consistent with the backend’s actual business contracts.

### `shared/whatsapp.js`

Responsible for:

- WhatsApp provider request construction.
- Authentication headers.
- Template-based notifications.
- Request timeouts.
- Provider response validation.
- Error classification.

An accepted provider request does not necessarily mean that a WhatsApp message was delivered.

—

## 7. Request and Response Contracts

The root TypeScript modules should provide a consistent contract for API request and response handling.

### Recommended successful response

```json
{
  “success”: true,
  “message”: “Your request has been received.”
}
```

### Recommended validation failure

```json
{
  “success”: false,
  “error”: “invalid_request”,
  “message”: “Please check the submitted information.”
}
```

### Recommended service failure

```json
{
  “success”: false,
  “error”: “service_unavailable”,
  “message”: “The service is temporarily unavailable.”
}
```

### Contract requirements

- Use stable error codes.
- Do not return internal stack traces.
- Do not expose database errors.
- Do not expose provider credentials.
- Avoid returning unnecessary personal information.
- Keep HTTP status codes consistent with the response body.

If `request.ts`, `response.ts`, and `error-handler.ts` define shared types or utilities, keep all handlers aligned with those contracts.

—

## 8. HTTP Status Codes

| Status | Meaning |
|—|—|
| `200` | Successful processing |
| `201` | Resource created |
| `204` | Successful response without a body |
| `400` | Malformed request |
| `401` | Authentication required |
| `403` | Access denied |
| `404` | Resource not found |
| `405` | Unsupported HTTP method |
| `413` | Request body too large |
| `415` | Unsupported content type |
| `422` | Invalid field values |
| `429` | Rate limit exceeded |
| `500` | Unexpected server failure |
| `502` | Upstream provider failure |
| `503` | Service unavailable |
| `504` | Upstream timeout |

—

## 9. Environment Variables

Keep secrets and server-side configuration outside source control.

Example configuration:

```dotenv
# Application
APP_BASE_URL=https://www.medorbits.in
ALLOWED_ORIGINS=https://www.medorbits.in,https://medorbits.in

# WhatsApp Business Cloud API
WHATSAPP_ACCESS_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=
ADMIN_WHATSAPP=
WHATSAPP_TEMPLATE_NAME=
WHATSAPP_TEMPLATE_LANGUAGE=en
WHATSAPP_GRAPH_VERSION=

# Cloudflare Turnstile
TURNSTILE_SECRET_KEY=

# Request controls
MAX_BODY_BYTES=20000
MAX_MESSAGE_LENGTH=5000
```

These are example variables, not verified existing production settings.

### Environment security

- Never commit actual credentials.
- Never expose server secrets through `NEXT_PUBLIC_*`.
- Keep development, staging, and production credentials separate.
- Validate mandatory variables at initialization.
- Do not print secret values in logs.
- Fail safely when required configuration is missing.

—

## 10. Security Requirements

### CORS and origin validation

- Maintain an explicit allowed-origin list.
- Handle browser preflight requests.
- Do not reflect arbitrary origins.
- Avoid unrestricted wildcard origins with credentialed requests.

CORS does not prevent non-browser clients from calling an endpoint.

### Rate limiting

Apply rate limits to:

- Lead submissions.
- Contact submissions.
- Resource requests.
- Authentication-related operations.
- OTP and verification workflows.

For distributed serverless execution, use platform-level controls or a shared rate-limit store.

### Bot protection

Where appropriate, use Cloudflare Turnstile.

Server-side verification must:

1. Receive the submitted token.
2. Send it to the official verification service.
3. Use the private secret key.
4. Validate the provider response.
5. Reject invalid or expired tokens.
6. Avoid logging token values.

### Authentication and authorization

Private operations must verify:

- User identity.
- Resource ownership or permission.
- Requested operation.
- Access validity.

Never rely only on client-supplied user IDs or resource identifiers.

—

## 11. WhatsApp Business Integration

WhatsApp notifications may support:

- Admission enquiry acknowledgements.
- Contact request notifications.
- Brochure request acknowledgements.
- Application status notifications.
- Authorized administrative alerts.

### Requirements

- Use approved templates where required.
- Validate recipient numbers.
- Keep access tokens server-side.
- Apply bounded timeouts.
- Validate provider responses.
- Implement duplicate-send prevention.
- Respect user consent and applicable messaging requirements.

### Delivery states

Distinguish between:

1. Local API request accepted.
2. Provider request accepted.
3. Message queued.
4. Message delivered.
5. Message read, when available.

Do not report successful delivery solely because the provider accepted the request.

—

## 12. File Uploads and Downloads

Public brochure delivery and private application-document delivery must use separate security policies.

### Public resources

Examples:

- Course brochures.
- Public admission guides.
- General information documents.

### Private resources

Examples:

- Student identity documents.
- Academic certificates.
- Application attachments.
- Financial documents.
- Verification records.

### Required controls

- Explicitly allow supported file types.
- Enforce file-size limits.
- Inspect actual file content.
- Do not trust filenames or MIME types alone.
- Generate safe storage names.
- Reject path traversal attempts.
- Store confidential files outside public directories.
- Apply resource-level authorization.
- Use short-lived signed URLs where supported.
- Establish document retention and deletion rules.

—

## 13. Privacy and Personal Information

API handlers may process personal information such as:

- Names.
- Phone numbers.
- Email addresses.
- Course preferences.
- Admission enquiries.
- Application references.
- Uploaded documents.

Apply data minimization and appropriate access restrictions.

Requirements:

- Collect only necessary information.
- Explain the purpose of collection.
- Record consent where required.
- Restrict access to personal information.
- Define retention periods.
- Protect information in transit and at rest.
- Avoid unnecessary personal data in logs.
- Establish appropriate correction and deletion procedures.
- Follow the applicable MedOrbits privacy policy and legal requirements.

—

## 14. Error Handling and Logging

The `error-handler.ts` module should provide a consistent error-handling contract for compatible handlers.

### Recommended error categories

| Category | Error code |
|—|—|
| Validation | `INVALID_REQUEST` |
| Authentication | `AUTHENTICATION_REQUIRED` |
| Authorization | `ACCESS_DENIED` |
| Rate limiting | `RATE_LIMITED` |
| Configuration | `MISSING_CONFIGURATION` |
| External provider | `UPSTREAM_FAILURE` |
| Timeout | `UPSTREAM_TIMEOUT` |
| Internal | `INTERNAL_ERROR` |

### Operational logging

Where appropriate, record:

- Timestamp.
- Function identifier.
- Request correlation ID.
- HTTP status.
- Error classification.
- Execution duration.
- Upstream provider status.

Never log:

- Access tokens.
- Passwords.
- OTPs.
- Payment credentials.
- Private document contents.
- Unnecessary personal information.

—

## 15. Testing Strategy

Each handler should be tested independently and in the deployed environment.

### Required test scenarios

- [ ] Valid requests.
- [ ] Missing required fields.
- [ ] Invalid field formats.
- [ ] Malformed JSON.
- [ ] Unsupported content types.
- [ ] Oversized request bodies.
- [ ] Unsupported HTTP methods.
- [ ] Invalid browser origins.
- [ ] Failed bot verification.
- [ ] Missing environment variables.
- [ ] External provider timeouts.
- [ ] External provider failures.
- [ ] Rate-limit enforcement.
- [ ] Duplicate request prevention.
- [ ] Unauthorized resource access.
- [ ] Safe error responses.
- [ ] Sensitive information excluded from logs.

### Test isolation

- Mock external providers in unit tests.
- Use test credentials for integration tests.
- Avoid sending real customer notifications from ordinary test suites.
- Use dedicated test storage for document workflows.
- Never use production applicant data in ordinary test fixtures.

The actual test command depends on the root project configuration.

Examples:

```bash
npm test
```

```bash
npx vitest run
```

—

## 16. Deployment and Routing

Before deploying, verify the actual hosting platform’s function conventions.

### Deployment checks

- [ ] Hosting provider confirmed.
- [ ] Function directory convention confirmed.
- [ ] Handler export format verified.
- [ ] JavaScript and TypeScript runtime compatibility verified.
- [ ] Function entrypoints configured.
- [ ] Public route ownership documented.
- [ ] Duplicate routes resolved.
- [ ] Runtime version verified.
- [ ] Environment variables configured.
- [ ] Request-size and timeout limits reviewed.
- [ ] Rate limiting configured.
- [ ] Bot protection configured where required.
- [ ] External integrations tested.
- [ ] Private resource access verified.
- [ ] Automated tests completed.
- [ ] Production endpoints verified.

### Next.js route compatibility

If Next.js App Router endpoints exist under `app/api/` or `src/app/api/`, define which implementation owns each public route.

Do not assume files in `function/api/` automatically become Next.js routes.

### Serverless runtime compatibility

The presence of `.js` and `.ts` files does not establish that a hosting provider can execute both formats directly.

Verify:

- TypeScript compilation.
- Module format.
- Import extensions.
- Runtime support.
- Build output.
- Entry point configuration.

—

## 17. Troubleshooting

### Function returns 404

Check the hosting provider’s directory conventions, handler export format, route mapping, and deployment configuration.

### Function returns 500

Inspect protected server-side logs for missing environment variables, unhandled exceptions, runtime incompatibilities, or upstream failures.

Do not expose stack traces to clients.

### TypeScript imports fail

Check whether the deployment runtime supports TypeScript directly or whether compilation is required.

Verify that JavaScript handlers do not import uncompiled TypeScript modules.

### WhatsApp notifications fail

Verify credentials, recipient format, template approval, language, parameters, API version, and provider response.

### Local requests work but production fails

Check production configuration, runtime version, deployment packaging, filesystem assumptions, request-size restrictions, CORS policy, and provider network restrictions.

### Duplicate endpoint conflicts

Assign one canonical route owner or configure an explicit proxy/rewrite strategy.

—

## 18. Reference Documentation

### Next.js

- Route Handlers: https://nextjs.org/docs/app/building-your-application/routing/route-handlers
- Environment Variables: https://nextjs.org/docs/app/guides/environment-variables

### Serverless platforms

- Cloudflare Pages Functions: https://developers.cloudflare.com/pages/functions/
- Vercel Functions: https://vercel.com/docs/functions
- Netlify Functions: https://docs.netlify.com/build/functions/overview/

### Security and integrations

- WhatsApp Cloud API: https://developers.facebook.com/docs/whatsapp/cloud-api/
- Cloudflare Turnstile: https://developers.cloudflare.com/turnstile/

—

## 19. Maintenance Policy

Update this document whenever:

- API handlers are added or removed.
- Shared utilities change.
- Request or response contracts change.
- Hosting or runtime configuration changes.
- Public routes are added or reassigned.
- Environment variables change.
- Security controls change.
- External service integrations change.
- File access policies change.
- Deployment or monitoring procedures change.

Document proposed functionality separately from implemented functionality.

Do not describe a handler, integration, endpoint, or security control as operational until it has been implemented and verified.

—

**Maintainer:** MedOrbits Engineering  
**Project:** MedOrbits Global  
**Directory:** `function/api/`  
**Document:** `README.md`  
**Version:** `3.0.0`  
**Status:** Architecture and implementation documentation
