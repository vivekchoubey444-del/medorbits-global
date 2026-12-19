API Errors

Project: MedOrbits Global
Status: Proposed
Version: 1.0.0

1. Standard Error Response

All API errors should follow a consistent JSON structure.

{
  “success”: false,
  “error”: {
    “code”: “VALIDATION_ERROR”,
    “message”: “One or more fields are invalid.”,
    “details”: [
      {
        “field”: “courseId”,
        “issue”: “This field is required.”
      }
    ]
  },
  “meta”: {
    “requestId”: “req_example”
  }
}

Response fields

Field	Type	Required	Description
success	Boolean	Yes	Always false for errors
error.code	String	Yes	Stable machine-readable error code
error.message	String	Yes	Safe human-readable error message
error.details	Array	No	Field-level validation details
error.details[].field	String	Yes	Invalid field or parameter
error.details[].issue	String	Yes	Explanation of the validation issue
meta.requestId	String	Recommended	Request correlation identifier

2. Standard Error Codes

HTTP	Code	Meaning	Client behavior
400	INVALID_REQUEST	Malformed request or unsupported parameter	Correct request
401	UNAUTHENTICATED	Missing, invalid, or expired authentication	Re-authenticate if appropriate
403	FORBIDDEN	Authenticated user lacks permission	Do not retry without permission change
404	RESOURCE_NOT_FOUND	Resource unavailable or access intentionally concealed	Show safe not-found state
409	CONFLICT	Resource state conflicts with operation	Refresh resource and resolve
409	INVALID_STATE_TRANSITION	Requested workflow transition is not allowed	Show current valid next steps
409	IDEMPOTENCY_CONFLICT	Same key reused for a different request	Generate a new key only for a genuinely new operation
413	FILE_TOO_LARGE	Upload exceeds configured limit	Ask user to choose a smaller file
415	UNSUPPORTED_MEDIA_TYPE	Unsupported body or file type	Explain accepted types
422	VALIDATION_ERROR	Field values fail business validation	Show field-specific errors
422	DEADLINE_PASSED	Submission window is closed	Show verified deadline and status
422	DOCUMENTS_INCOMPLETE	Required documents are missing	Show document checklist
429	RATE_LIMITED	Request rate exceeded	Honor Retry-After if present
500	INTERNAL_ERROR	Unexpected server error	Show generic failure and request ID
503	SERVICE_UNAVAILABLE	Temporarily unavailable	Retry safely with backoff

3. Error Handling Requirements

3.1 Information disclosure prevention

Never expose:

* Stack traces.
* SQL statements or database errors.
* Internal hostnames or network details.
* Filesystem paths.
* Secrets, API keys, or access tokens.
* Internal implementation details.
* Sensitive document contents.

Error messages must not reveal whether another user’s private application, account, or document exists.

3.2 Stable error codes

* Error codes must remain stable across releases.
* Client logic must depend on error codes, not exact message text.
* Message wording may change without changing the error code.
* New error codes must be documented before client integration.
* Unknown error codes must be handled safely by clients.

3.3 Request correlation

* Generate a unique request ID for each API request where supported.
* Include the request ID in error metadata when available.
* Include the same identifier in server-side diagnostic logs.
* Never use request IDs as authentication credentials.
* Avoid exposing sensitive internal correlation data.

3.4 Retry policy

* Never automatically retry non-idempotent operations unless idempotency is guaranteed.
* Honor Retry-After when supplied by the server.
* Use bounded exponential backoff with jitter for eligible transient failures.
* Do not retry authentication, authorization, validation, or workflow-state errors without correcting the underlying issue.
* Use idempotency keys for supported operations such as application creation and submission.
* Treat an idempotency conflict as a request-integrity issue, not as a transient failure.

3.5 File upload errors

For upload failures:

* Return 413 FILE_TOO_LARGE when configured upload limits are exceeded.
* Return 415 UNSUPPORTED_MEDIA_TYPE when the media type is unsupported.
* Validate file contents server-side; do not trust filename extensions or client-provided MIME types.
* Return safe field-level details where applicable.
* Never disclose private storage locations or filesystem paths.

4. Mobile Client Handling

The mobile client should:

1. Check the HTTP status code.
2. Parse the standard error response.
3. Read error.code for programmatic handling.
4. Display a safe, localized message.
5. Map field-level details to the relevant form fields.
6. Preserve user-entered data when a recoverable operation fails.
7. Display the request ID when support diagnostics are necessary.
8. Apply the documented retry policy.

If the response body is missing or malformed, the client must fall back to a generic error state based on the HTTP status.

5. Backend Implementation Requirements

The backend should:

* Use a centralized error-response formatter.
* Map application exceptions to documented HTTP statuses and error codes.
* Avoid returning raw exception messages.
* Log detailed diagnostic information securely on the server.
* Ensure validation errors use a consistent details structure.
* Apply authorization checks before returning private resource information.
* Ensure error responses do not expose sensitive data.
* Keep error formatting consistent across all API modules.

6. Compatibility with OpenAPI

The proposed /mobile/api-contracts/openapi.yaml contract should use the same response structure and error codes.

The shared ErrorResponse schema should represent:

* success: false
* error.code
* error.message
* Optional error.details
* Optional meta.requestId

Document the supported HTTP responses for each endpoint. Endpoint-specific errors should be added only when that endpoint can actually produce them.

7. Implementation Boundary

This document defines the proposed API error contract. It does not confirm that the backend currently implements these codes, HTTP statuses, response formatting, request IDs, or retry behavior.

The backend implementation and OpenAPI specification must be validated against this contract before production release.