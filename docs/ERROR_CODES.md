/docs/ERROR_CODES.md
# MedOrbits — Centralized Error Code Registry
**File:** `docs/ERROR_CODES.md`
**Project:** MedOrbits Global
**Category:** Backend Engineering / API Standards
**Version:** 1.0.0
**Status:** Engineering Reference
—
## 1. Purpose
This document defines the centralized error-code registry for the MedOrbits platform.
It establishes consistent error identifiers, HTTP status mappings, error classifications and response conventions across backend services and frontend applications.
All API errors should use stable, machine-readable error codes.
### Objectives
- Standardize API error responses.
- Improve debugging and incident investigation.
- Simplify frontend error handling.
- Maintain consistent validation behavior.
- Support monitoring and analytics.
- Prevent exposure of sensitive internal information.
- Establish a common error-handling contract.
## 2. Standard Error Response
All API errors should follow this structure:
```json
{
  “success”: false,
  “message”: “The requested resource could not be found.”,
  “error”: {
    “code”: “RESOURCE_NOT_FOUND”,
    “category”: “RESOURCE”,
    “details”: []
  },
  “meta”: {
    “requestId”: “req_123456”,
    “timestamp”: “2026-12-16T12:00:00.000Z”
  }
}
```
### Field definitions
| Field | Type | Description |
|—|—|—|
| `success` | Boolean | Always `false` |
| `message` | String | Safe, human-readable message |
| `error.code` | String | Stable error identifier |
| `error.category` | String | Error classification |
| `error.details` | Array | Optional validation details |
| `meta.requestId` | String | Request correlation identifier |
| `meta.timestamp` | String | ISO 8601 timestamp |
Never expose stack traces, SQL statements, filesystem paths, credentials or internal infrastructure details in production responses.
## 3. HTTP Status Code Reference
| HTTP status | Meaning |
|—|—|
| `400` | Bad Request |
| `401` | Unauthorized |
| `403` | Forbidden |
| `404` | Not Found |
| `405` | Method Not Allowed |
| `408` | Request Timeout |
| `409` | Conflict |
| `410` | Gone |
| `413` | Content Too Large |
| `415` | Unsupported Media Type |
| `422` | Unprocessable Content |
| `423` | Locked |
| `425` | Too Early |
| `429` | Too Many Requests |
| `500` | Internal Server Error |
| `501` | Not Implemented |
| `502` | Bad Gateway |
| `503` | Service Unavailable |
| `504` | Gateway Timeout |
## 4. Error Code Naming Convention
Use uppercase `SCREAMING_SNAKE_CASE`.
Recommended pattern:
```text
CATEGORY_SPECIFIC_ERROR
```
Examples:
```text
AUTH_INVALID_CREDENTIALS
USER_NOT_FOUND
APPLICATION_ALREADY_SUBMITTED
DOCUMENT_VERIFICATION_FAILED
PAYMENT_FAILED
VALIDATION_ERROR
DATABASE_UNAVAILABLE
```
Rules:
- Error codes must be unique.
- Error codes must remain stable.
- Never use HTTP status numbers as the only error identifier.
- Do not expose internal exception names as public error codes.
- Do not reuse retired codes for different meanings.
- New codes must be documented before production use.
## 5. Error Categories
| Category | Description |
|—|—|
| `VALIDATION` | Invalid or incomplete input |
| `AUTHENTICATION` | Identity verification failure |
| `AUTHORIZATION` | Insufficient permissions |
| `USER` | User account errors |
| `RESOURCE` | Missing or unavailable resources |
| `APPLICATION` | Admission application errors |
| `ADMISSION` | Admission workflow errors |
| `DOCUMENT` | Document handling errors |
| `PAYMENT` | Payment processing errors |
| `COURSE` | Course catalogue errors |
| `COLLEGE` | College directory errors |
| `UNIVERSITY` | University directory errors |
| `COUNSELLING` | Counselling workflow errors |
| `SCHOLARSHIP` | Scholarship workflow errors |
| `NOTIFICATION` | Notification delivery errors |
| `CAREER` | Career service errors |
| `RECRUITMENT` | Recruitment workflow errors |
| `RATE_LIMIT` | Request throttling |
| `INTEGRATION` | External service errors |
| `DATABASE` | Database operation errors |
| `STORAGE` | File storage errors |
| `SYSTEM` | Internal system errors |
## 6. Validation Errors
| Error code | HTTP | Description |
|—|—:|—|
| `VALIDATION_ERROR` | 422 | Request validation failed |
| `INVALID_REQUEST` | 400 | Request structure is invalid |
| `INVALID_PARAMETER` | 400 | Invalid route parameter |
| `INVALID_QUERY_PARAMETER` | 400 | Invalid query parameter |
| `MISSING_REQUIRED_FIELD` | 422 | Required field is missing |
| `INVALID_FIELD_FORMAT` | 422 | Field format is invalid |
| `FIELD_LENGTH_EXCEEDED` | 422 | Field exceeds permitted length |
| `INVALID_ENUM_VALUE` | 422 | Unsupported enumerated value |
| `INVALID_DATE_FORMAT` | 422 | Invalid date value |
| `INVALID_EMAIL_FORMAT` | 422 | Invalid email address |
| `INVALID_PHONE_FORMAT` | 422 | Invalid phone number |
| `INVALID_IDENTIFIER` | 422 | Invalid resource identifier |
| `INVALID_JSON` | 400 | Malformed JSON payload |
| `UNSUPPORTED_CONTENT_TYPE` | 415 | Unsupported request content type |
## 7. Authentication Errors
| Error code | HTTP | Description |
|—|—:|—|
| `AUTHENTICATION_REQUIRED` | 401 | Authentication is required |
| `AUTH_INVALID_CREDENTIALS` | 401 | Credentials are invalid |
| `AUTH_INVALID_TOKEN` | 401 | Authentication token is invalid |
| `AUTH_TOKEN_EXPIRED` | 401 | Authentication token has expired |
| `AUTH_TOKEN_REVOKED` | 401 | Authentication token was revoked |
| `AUTH_SESSION_EXPIRED` | 401 | Session has expired |
| `AUTH_ACCOUNT_DISABLED` | 403 | Account is disabled |
| `AUTH_ACCOUNT_SUSPENDED` | 403 | Account is suspended |
| `AUTH_ACCOUNT_UNVERIFIED` | 403 | Account verification is required |
| `AUTH_PASSWORD_MISMATCH` | 401 | Password verification failed |
| `AUTH_PASSWORD_POLICY_FAILED` | 422 | Password does not meet policy |
| `AUTH_TOO_MANY_ATTEMPTS` | 429 | Authentication attempt limit reached |
| `AUTH_REFRESH_TOKEN_INVALID` | 401 | Refresh token is invalid |
## 8. Authorization Errors
| Error code | HTTP | Description |
|—|—:|—|
| `ACCESS_DENIED` | 403 | Access is denied |
| `INSUFFICIENT_PERMISSIONS` | 403 | Required permission is missing |
| `ROLE_NOT_ALLOWED` | 403 | User role is not permitted |
| `RESOURCE_OWNERSHIP_REQUIRED` | 403 | Resource ownership is required |
| `ADMIN_ACCESS_REQUIRED` | 403 | Administrative access is required |
| `SUPER_ADMIN_ACCESS_REQUIRED` | 403 | Super-admin access is required |
| `OPERATION_NOT_PERMITTED` | 403 | Operation is not permitted |
## 9. User Errors
| Error code | HTTP | Description |
|—|—:|—|
| `USER_NOT_FOUND` | 404 | User does not exist |
| `USER_ALREADY_EXISTS` | 409 | User already exists |
| `USER_EMAIL_ALREADY_REGISTERED` | 409 | Email is already registered |
| `USER_PHONE_ALREADY_REGISTERED` | 409 | Phone number is already registered |
| `USER_PROFILE_INCOMPLETE` | 422 | Profile information is incomplete |
| `USER_VERIFICATION_REQUIRED` | 403 | User verification is required |
| `USER_UPDATE_FAILED` | 500 | User update failed |
| `USER_DELETION_NOT_ALLOWED` | 409 | User cannot be deleted |
## 10. Resource Errors
| Error code | HTTP | Description |
|—|—:|—|
| `RESOURCE_NOT_FOUND` | 404 | Requested resource does not exist |
| `RESOURCE_ALREADY_EXISTS` | 409 | Resource already exists |
| `RESOURCE_CONFLICT` | 409 | Resource state conflict |
| `RESOURCE_LOCKED` | 423 | Resource is locked |
| `RESOURCE_EXPIRED` | 410 | Resource has expired |
| `RESOURCE_UNAVAILABLE` | 503 | Resource is temporarily unavailable |
| `RESOURCE_UPDATE_FAILED` | 500 | Resource update failed |
| `RESOURCE_DELETE_FAILED` | 500 | Resource deletion failed |
## 11. Application Errors
| Error code | HTTP | Description |
|—|—:|—|
| `APPLICATION_NOT_FOUND` | 404 | Application does not exist |
| `APPLICATION_ALREADY_EXISTS` | 409 | Duplicate application |
| `APPLICATION_ALREADY_SUBMITTED` | 409 | Application was already submitted |
| `APPLICATION_NOT_SUBMITTED` | 409 | Application has not been submitted |
| `APPLICATION_STATUS_INVALID` | 422 | Invalid application status |
| `APPLICATION_STATUS_TRANSITION_INVALID` | 409 | Status transition is not allowed |
| `APPLICATION_UPDATE_NOT_ALLOWED` | 409 | Application cannot be updated |
| `APPLICATION_WITHDRAWAL_NOT_ALLOWED` | 409 | Application cannot be withdrawn |
| `APPLICATION_INCOMPLETE` | 422 | Required application information is missing |
| `APPLICATION_DEADLINE_PASSED` | 409 | Application deadline has passed |
| `APPLICATION_SUBMISSION_FAILED` | 500 | Application submission failed |
| `APPLICATION_REVIEW_FAILED` | 500 | Application review failed |
## 12. Admission and Counselling Errors
| Error code | HTTP | Description |
|—|—:|—|
| `ADMISSION_NOT_AVAILABLE` | 409 | Admission is unavailable |
| `ADMISSION_CYCLE_NOT_FOUND` | 404 | Admission cycle does not exist |
| `ADMISSION_CLOSED` | 409 | Admission process is closed |
| `ADMISSION_INELIGIBLE` | 422 | Applicant does not meet eligibility criteria |
| `ADMISSION_RULES_UNAVAILABLE` | 503 | Admission rules are unavailable |
| `COUNSELLING_NOT_FOUND` | 404 | Counselling record does not exist |
| `COUNSELLING_NOT_OPEN` | 409 | Counselling registration is not open |
| `COUNSELLING_DEADLINE_PASSED` | 409 | Counselling deadline has passed |
| `COUNSELLING_SLOT_UNAVAILABLE` | 409 | Requested slot is unavailable |
| `COUNSELLING_REGISTRATION_FAILED` | 500 | Counselling registration failed |
## 13. Document Errors
| Error code | HTTP | Description |
|—|—:|—|
| `DOCUMENT_NOT_FOUND` | 404 | Document does not exist |
| `DOCUMENT_UPLOAD_FAILED` | 500 | Document upload failed |
| `DOCUMENT_TOO_LARGE` | 413 | File exceeds upload limit |
| `DOCUMENT_TYPE_NOT_ALLOWED` | 415 | Unsupported file type |
| `DOCUMENT_FORMAT_INVALID` | 422 | Invalid document format |
| `DOCUMENT_CORRUPTED` | 422 | Document is corrupted |
| `DOCUMENT_VERIFICATION_FAILED` | 422 | Document verification failed |
| `DOCUMENT_ALREADY_VERIFIED` | 409 | Document is already verified |
| `DOCUMENT_ACCESS_DENIED` | 403 | Document access is denied |
| `DOCUMENT_DELETE_NOT_ALLOWED` | 409 | Document cannot be deleted |
| `DOCUMENT_MALWARE_DETECTED` | 422 | File failed security scanning |
## 14. Payment Errors
| Error code | HTTP | Description |
|—|—:|—|
| `PAYMENT_NOT_FOUND` | 404 | Payment record does not exist |
| `PAYMENT_FAILED` | 402 | Payment was unsuccessful |
| `PAYMENT_PENDING` | 409 | Payment is pending |
| `PAYMENT_ALREADY_COMPLETED` | 409 | Payment is already completed |
| `PAYMENT_AMOUNT_INVALID` | 422 | Invalid payment amount |
| `PAYMENT_CURRENCY_INVALID` | 422 | Unsupported currency |
| `PAYMENT_GATEWAY_UNAVAILABLE` | 503 | Payment gateway is unavailable |
| `PAYMENT_VERIFICATION_FAILED` | 422 | Payment verification failed |
| `PAYMENT_REFUND_FAILED` | 500 | Refund operation failed |
| `PAYMENT_SIGNATURE_INVALID` | 401 | Payment signature is invalid |
| `PAYMENT_WEBHOOK_INVALID` | 400 | Invalid payment webhook |
## 15. Course, College and University Errors
| Error code | HTTP | Description |
|—|—:|—|
| `COURSE_NOT_FOUND` | 404 | Course does not exist |
| `COURSE_INACTIVE` | 409 | Course is inactive |
| `COURSE_ALREADY_EXISTS` | 409 | Course already exists |
| `COLLEGE_NOT_FOUND` | 404 | College does not exist |
| `COLLEGE_INACTIVE` | 409 | College is inactive |
| `COLLEGE_ALREADY_EXISTS` | 409 | College already exists |
| `UNIVERSITY_NOT_FOUND` | 404 | University does not exist |
| `UNIVERSITY_INACTIVE` | 409 | University is inactive |
| `UNIVERSITY_ALREADY_EXISTS` | 409 | University already exists |
| `CATALOG_DATA_UNAVAILABLE` | 503 | Catalogue data is unavailable |
## 16. Scholarship Errors
| Error code | HTTP | Description |
|—|—:|—|
| `SCHOLARSHIP_NOT_FOUND` | 404 | Scholarship does not exist |
| `SCHOLARSHIP_CLOSED` | 409 | Scholarship application is closed |
| `SCHOLARSHIP_INELIGIBLE` | 422 | Applicant is not eligible |
| `SCHOLARSHIP_ALREADY_APPLIED` | 409 | Duplicate scholarship application |
| `SCHOLARSHIP_DOCUMENT_REQUIRED` | 422 | Required supporting document is missing |
| `SCHOLARSHIP_SUBMISSION_FAILED` | 500 | Scholarship submission failed |
## 17. Career and Recruitment Errors
| Error code | HTTP | Description |
|—|—:|—|
| `JOB_NOT_FOUND` | 404 | Job listing does not exist |
| `JOB_EXPIRED` | 410 | Job listing has expired |
| `JOB_APPLICATION_CLOSED` | 409 | Job applications are closed |
| `JOB_ALREADY_APPLIED` | 409 | Duplicate job application |
| `JOB_INELIGIBLE` | 422 | Applicant does not meet job requirements |
| `RECRUITER_NOT_VERIFIED` | 403 | Recruiter verification is required |
| `RECRUITMENT_ACCESS_DENIED` | 403 | Recruitment access is denied |
| `INTERNSHIP_NOT_FOUND` | 404 | Internship does not exist |
| `INTERNSHIP_APPLICATION_FAILED` | 500 | Internship application failed |
## 18. Rate Limiting Errors
| Error code | HTTP | Description |
|—|—:|—|
| `RATE_LIMIT_EXCEEDED` | 429 | Request limit exceeded |
| `AUTH_RATE_LIMIT_EXCEEDED` | 429 | Authentication request limit exceeded |
| `UPLOAD_RATE_LIMIT_EXCEEDED` | 429 | Upload request limit exceeded |
| `API_QUOTA_EXCEEDED` | 429 | API quota exceeded |
Include a `Retry-After` header when a retry interval is known.
## 19. Integration Errors
| Error code | HTTP | Description |
|—|—:|—|
| `INTEGRATION_UNAVAILABLE` | 503 | External integration unavailable |
| `INTEGRATION_TIMEOUT` | 504 | External integration timed out |
| `INTEGRATION_AUTH_FAILED` | 502 | External integration authentication failed |
| `INTEGRATION_RESPONSE_INVALID` | 502 | External service returned an invalid response |
| `INTEGRATION_REQUEST_FAILED` | 502 | External integration request failed |
| `WEBHOOK_SIGNATURE_INVALID` | 401 | Webhook signature validation failed |
| `WEBHOOK_PROCESSING_FAILED` | 500 | Webhook processing failed |
## 20. Database and Storage Errors
| Error code | HTTP | Description |
|—|—:|—|
| `DATABASE_UNAVAILABLE` | 503 | Database is unavailable |
| `DATABASE_QUERY_FAILED` | 500 | Database query failed |
| `DATABASE_TRANSACTION_FAILED` | 500 | Database transaction failed |
| `DATABASE_CONSTRAINT_VIOLATION` | 409 | Database constraint conflict |
| `STORAGE_UNAVAILABLE` | 503 | Storage service unavailable |
| `STORAGE_OPERATION_FAILED` | 500 | Storage operation failed |
| `STORAGE_QUOTA_EXCEEDED` | 507 | Storage capacity exceeded |
## 21. System Errors
| Error code | HTTP | Description |
|—|—:|—|
| `INTERNAL_SERVER_ERROR` | 500 | Unexpected server error |
| `SERVICE_UNAVAILABLE` | 503 | Service temporarily unavailable |
| `REQUEST_TIMEOUT` | 408 | Request timed out |
| `UPSTREAM_TIMEOUT` | 504 | Upstream service timed out |
| `METHOD_NOT_ALLOWED` | 405 | HTTP method is unsupported |
| `ENDPOINT_NOT_IMPLEMENTED` | 501 | Endpoint is not implemented |
| `MAINTENANCE_MODE` | 503 | Service is under maintenance |
| `CONFIGURATION_ERROR` | 500 | Application configuration failure |
## 22. Frontend Error Handling
Frontend applications should use error codes rather than parsing message text.
Example:
```javascript
function handleApiError(error) {
  const code = error?.error?.code;
  switch (code) {
    case ‘AUTH_TOKEN_EXPIRED’:
      // Start the configured session renewal flow.
      break;
    case ‘AUTHENTICATION_REQUIRED’:
      // Redirect to the login experience.
      break;
    case ‘VALIDATION_ERROR’:
      // Display field-level validation feedback.
      break;
    case ‘APPLICATION_ALREADY_SUBMITTED’:
      // Display the current application status.
      break;
    case ‘RATE_LIMIT_EXCEEDED’:
      // Display a retry message.
      break;
    default:
      // Display a generic safe error message.
      break;
  }
}
```
Frontend applications must not display internal exception messages or raw server responses directly.
## 23. Logging and Monitoring
Each server-side error event should capture:
- Error code.
- Error category.
- Request ID.
- Timestamp.
- HTTP method.
- Route template.
- HTTP status.
- Service or module name.
- Sanitized error context.
- Stack trace in restricted server logs, where appropriate.
Never log:
- Passwords.
- Access tokens.
- Refresh tokens.
- Payment credentials.
- Private document contents.
- Unnecessary personal data.
Use request IDs to correlate frontend reports, backend logs and monitoring events.
## 24. Error Registry Maintenance
When introducing a new error code:
1. Confirm that an existing code does not already represent the same condition.
2. Choose the correct category.
3. Assign the appropriate HTTP status.
4. Define a clear description.
5. Add the code to this registry.
6. Update backend error handling.
7. Update frontend error mapping where necessary.
8. Add automated tests.
9. Update API documentation.
10. Review backward compatibility.
Never silently change the meaning of an existing code.
## 25. Implementation Checklist
- [ ] Centralized error constants are maintained.
- [ ] Error codes are unique.
- [ ] HTTP status mappings are consistent.
- [ ] Error response structure is standardized.
- [ ] Validation errors support field-level details.
- [ ] Authentication errors are handled securely.
- [ ] Authorization failures do not leak resource information.
- [ ] Database errors are sanitized.
- [ ] External integration failures are normalized.
- [ ] Request IDs are included.
- [ ] Frontend error mappings are maintained.
- [ ] Automated tests cover important error conditions.
- [ ] Production responses do not expose internal details.
—
## 26. Governance
| Responsibility | Owner |
|—|—|
| Error registry | Backend Engineering |
| Error constants | Backend Engineering |
| HTTP mapping | API Architecture |
| Frontend mapping | Frontend Engineering |
| Error monitoring | DevOps |
| Security review | Security Engineering |
| Documentation | Engineering |
**Project:** MedOrbits Global
**Registry:** Centralized API Error Codes
**File:** `docs/ERROR_CODES.md`
**Format:** Markdown
**Review frequency:** Whenever API behavior or error contracts change.
**Important:** This registry is the documentation contract. Only codes implemented and mapped by the application should be returned by production endpoints.
