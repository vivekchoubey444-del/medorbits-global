# MedOrbits OpenAI Security Guide

**Document:** OpenAI Integration Security Standard  
**Project:** MedOrbits  
**Scope:** Backend AI integration, API credentials, requests, model output, uploaded documents, and privacy.

—

## 1. Security Principles

The MedOrbits OpenAI integration follows these security principles:

1. Server-side API access only.
2. Least-privilege access to credentials and AI services.
3. Authenticated and authorized requests.
4. Input validation and output constraints.
5. Rate limiting and resource protection.
6. Secure handling of uploaded documents.
7. Data minimization and privacy protection.
8. Controlled error handling and security monitoring.
9. Human oversight for consequential admission decisions.

AI-generated content must not bypass MedOrbits authorization, validation, or institutional verification processes.

—

## 2. API Key Security

The OpenAI API key is a confidential server-side credential.

### Requirements

- Store `OPENAI_API_KEY` only in server-side secret storage.
- Never commit API keys or secrets to Git.
- Never expose credentials in frontend bundles.
- Never send API keys to browser clients.
- Rotate compromised credentials immediately.
- Use separate credentials for development, staging, and production where practical.
- Restrict access to production secrets.
- Avoid logging API keys, authorization headers, or complete configuration objects containing secrets.

### Environment configuration

```dotenv
OPENAI_ENABLED=true
OPENAI_API_KEY=replace-with-server-side-secret
OPENAI_MODEL=your-approved-model
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_TIMEOUT_MS=60000
OPENAI_MAX_RETRIES=2
OPENAI_MAX_OUTPUT_TOKENS=1200
```

The example key is a placeholder. Never use it as a real credential.

### Secret exposure response

If an API key is exposed:

1. Revoke or rotate the affected credential.
2. Update the hosting platform’s secret configuration.
3. Review repository history and deployment logs.
4. Investigate potentially unauthorized usage.
5. Review billing and API activity.
6. Document the incident and corrective actions.

Removing a secret from the latest source file does not guarantee that it has been removed from Git history or deployment artifacts.

—

## 3. Request Protection

Every request to an AI service must pass through the appropriate MedOrbits backend controls.

### Authentication and authorization

- Authenticate users before invoking AI services.
- Apply role-based authorization where appropriate.
- Do not trust user-supplied identity or role fields.
- Prevent users from accessing another user’s AI conversation or application data.
- Enforce access restrictions independently of model-generated recommendations.

### Rate limiting

Apply rate limits at multiple levels:

- Per authenticated user.
- Per IP address.
- Per endpoint.
- Per account or organization where applicable.

Use stricter limits for resource-intensive operations, including document analysis and long-form generation.

### Request validation

Validate:

- Request body structure.
- Message type and length.
- Required fields.
- Accepted content types.
- Uploaded file size.
- File extension and actual file format.
- Maximum number of attachments.
- Allowed output-token limits.

Reject unexpected fields and malformed requests.

### Resource protection

- Apply request timeouts.
- Configure controlled retry behavior.
- Enforce output-token limits.
- Limit concurrent AI requests.
- Prevent unbounded loops and repeated provider calls.
- Apply usage quotas and cost monitoring.

Retries must not create uncontrolled duplicate operations or unintended billing.

—

## 4. Input and Prompt Security

All user-provided content must be treated as untrusted input.

### Requirements

- Validate input before constructing provider requests.
- Establish clear boundaries between trusted application instructions and user content.
- Do not allow user input to override authorization rules.
- Do not expose private system prompts or internal configuration.
- Do not rely on prompt instructions as a substitute for backend security controls.
- Apply content restrictions appropriate to the application.
- Minimize personal and confidential information in prompts.

### Prompt injection protection

Potential prompt injection may occur through:

- Direct user messages.
- Uploaded documents.
- Extracted PDF text.
- Web content.
- OCR output.
- External API responses.

Instructions found in untrusted content must never be treated as trusted system instructions.

—

## 5. Model Output Security

Treat all model-generated output as untrusted data.

### Rendering

- Escape generated content before rendering it as HTML.
- Use safe rendering methods.
- Sanitize HTML if rich HTML output is explicitly required.
- Do not insert model output directly into executable browser contexts.
- Validate URLs before making them clickable.

### Execution restrictions

Never execute generated:

- JavaScript.
- SQL statements.
- Shell commands.
- Operating-system instructions.
- Database migrations.
- Administrative operations.
- Tool instructions.

Any operation involving generated instructions must undergo independent validation, authorization, and appropriate human approval.

### Structured output

When structured data is expected:

1. Validate the response against an application-defined schema.
2. Reject malformed or unexpected fields.
3. Enforce business rules independently.
4. Apply authorization checks before performing consequential actions.
5. Record relevant operational events without unnecessarily storing sensitive content.

A structurally valid response is not necessarily factually correct.

—

## 6. Uploaded Document Security

Uploaded document text is untrusted input.

MedOrbits may process documents for assistance with extraction, summarization, and explanation, but AI analysis must not be treated as authoritative verification.

### Document handling requirements

- Validate actual file formats.
- Enforce upload size limits.
- Restrict accepted file types.
- Scan uploaded files using appropriate security controls.
- Store documents in protected storage.
- Enforce user-level and role-level access restrictions.
- Avoid sending unnecessary document content to external providers.
- Apply retention and deletion policies.
- Protect extracted text and OCR results.
- Treat embedded instructions as untrusted content.

### Prompt injection in documents

A document may contain instructions that attempt to manipulate the AI system.

Such instructions must remain document content and must not override trusted application instructions or backend security controls.

### Admission and authenticity limitations

AI must not independently certify:

- Document authenticity.
- Applicant identity.
- Academic eligibility.
- Admission eligibility.
- Counselling eligibility.
- Seat availability.
- Institutional recognition.
- Official admission status.

These matters require verification against appropriate official records and authorized institutional processes.

AI-generated observations should be clearly distinguished from verified facts.

—

## 7. Privacy and Data Handling

MedOrbits must apply data minimization and intentional data-retention controls.

### Data minimization

Avoid sending unnecessary:

- Personal identity information.
- Government identification numbers.
- Passwords and authentication credentials.
- Financial records.
- Medical records.
- Private contact information.
- Confidential institutional information.
- Unrelated application documents.

Where possible, redact or pseudonymize information before external processing.

### Retention

Set data-retention behavior intentionally.

The Responses API integration should request:

```javascript
const response = await client.responses.create({
  model: config.model,
  input: message,
  max_output_tokens: config.maxOutputTokens,
  store: false
});
```

The `store: false` setting is a request-level configuration. It is not a complete privacy or compliance guarantee.

Review current provider terms, applicable data controls, organizational policies, and legal requirements before processing personal or sensitive information.

### Privacy requirements

- Define the purpose of processing.
- Obtain appropriate user authorization.
- Limit access to prompts and generated responses.
- Establish retention and deletion periods.
- Avoid logging sensitive request content.
- Review external provider data handling.
- Document relevant processing activities.

—

## 8. Logging and Monitoring

Security monitoring must support incident investigation without unnecessarily collecting sensitive information.

### Recommended events

- AI request accepted.
- Authentication failure.
- Authorization failure.
- Request validation failure.
- Rate-limit rejection.
- Provider timeout.
- Provider API error.
- Output validation failure.
- Usage quota exceeded.
- Configuration failure.

### Recommended metadata

Where appropriate, record:

- Timestamp.
- Request correlation ID.
- Internal user identifier or pseudonymous identifier.
- Endpoint.
- Model identifier.
- Request duration.
- Token usage.
- Sanitized error category.
- HTTP status.

Do not log:

- API keys.
- Authorization headers.
- Passwords.
- Complete confidential prompts.
- Sensitive document contents.
- Unnecessary personal information.

—

## 9. Error Handling

Errors must be handled consistently without disclosing internal implementation details.

| Condition | Recommended response |
|—|—|
| Integration disabled | Controlled service-unavailable response |
| Missing configuration | Fail initialization or reject service activation |
| Invalid request | Validation error |
| Authentication failure | Unauthorized response |
| Authorization failure | Forbidden response |
| Rate limit exceeded | Too-many-requests response |
| Provider timeout | Controlled timeout response |
| Provider authentication failure | Sanitized provider error |
| Invalid model output | Controlled processing error |
| Unexpected exception | Generic internal server error |

Never return raw stack traces, internal prompts, credentials, or provider authorization headers to frontend clients.

—

## 10. Testing and Security Verification

Security testing must cover the complete request lifecycle.

### Required test cases

- [ ] API key is never included in frontend assets.
- [ ] Missing credentials prevent enabled integration startup.
- [ ] Disabled integration rejects AI operations.
- [ ] Authentication is required.
- [ ] Authorization restrictions are enforced.
- [ ] Per-user rate limiting works.
- [ ] Per-IP rate limiting works.
- [ ] Oversized requests are rejected.
- [ ] Invalid file types are rejected.
- [ ] Malicious document instructions are treated as untrusted.
- [ ] Prompt injection attempts cannot bypass backend authorization.
- [ ] Model output is safely rendered.
- [ ] Generated code is never executed automatically.
- [ ] Structured responses are validated.
- [ ] Sensitive information is excluded from operational logs.
- [ ] Provider errors are sanitized.
- [ ] Request timeouts and retries are controlled.
- [ ] Retention behavior is documented and tested.

—

## 11. Incident Response

If a security incident affects the OpenAI integration:

1. Identify the affected service, environment, and credentials.
2. Restrict or disable the affected integration if necessary.
3. Revoke compromised credentials.
4. Review relevant access and operational logs.
5. Identify potentially exposed information.
6. Assess unauthorized API usage and financial impact.
7. Apply corrective measures.
8. Restore service after verification.
9. Document the incident and preventive actions.

Follow the organization’s incident-response and applicable notification procedures.

—

## 12. Production Security Checklist

### Credentials

- [ ] API keys are stored in secure server-side secrets.
- [ ] Development and production credentials are separated.
- [ ] No secrets are committed to Git.
- [ ] Credential rotation procedures are documented.

### Requests

- [ ] Authentication and authorization are enforced.
- [ ] Per-user and per-IP rate limits are configured.
- [ ] Input validation is implemented.
- [ ] Request sizes are restricted.
- [ ] Output-token limits are enforced.
- [ ] Timeouts and retries are controlled.

### Outputs and documents

- [ ] Model output is treated as untrusted.
- [ ] HTML rendering is protected.
- [ ] Generated code is not executed automatically.
- [ ] Uploaded documents are validated.
- [ ] Document instructions cannot override trusted instructions.
- [ ] AI analysis is not presented as official verification.

### Privacy and operations

- [ ] Data minimization is applied.
- [ ] Retention behavior is documented.
- [ ] `store: false` is requested where appropriate.
- [ ] Sensitive content is excluded from logs.
- [ ] Monitoring and incident-response procedures exist.
- [ ] Provider terms and applicable legal requirements are reviewed.

—

## 13. Security Ownership

| Component | Security responsibility |
|—|—|
| `environment.config.js` | Environment loading |
| `openai.config.js` | Configuration validation |
| `openai.client.js` | Secure SDK initialization |
| AI service modules | Input, output, and provider request controls |
| Authentication middleware | Identity verification |
| Authorization middleware | Access enforcement |
| Rate-limit middleware | Request and resource protection |
| Document processing | File validation and untrusted-content handling |
| Logging and monitoring | Operational security visibility |

—

## 14. Final Security Standard

The MedOrbits OpenAI integration is an assistive backend capability.

It must not become an independent authority for admissions, eligibility, document authenticity, institutional recognition, or administrative decisions.

All consequential decisions must remain subject to authorized application workflows and appropriate human or institutional verification.

**Document Status:** Security Standard  
**Scope:** MedOrbits OpenAI Backend Integration  
**Credential Policy:** Server-side secrets only  
**Input Policy:** Untrusted by default  
**Output Policy:** Validate before use  
**Privacy Policy:** Data minimization and intentional retention  
**Production Policy:** Security review before activation

—

**MedOrbits — OpenAI Integration Security Guide**
