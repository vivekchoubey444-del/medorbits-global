# MedOrbits OpenAI Troubleshooting Guide

**Document:** OpenAI Integration Troubleshooting  
**Project:** MedOrbits  
**Scope:** Backend configuration, SDK initialization, API requests, model responses, validation, and deployment.

—

## 1. OPENAI_API_KEY Is Missing

**Symptom**

The integration reports:

```text
Missing OPENAI_API_KEY.
```

**Possible causes**

- API key is not configured.
- Environment variable name is incorrect.
- Hosting environment does not contain the secret.
- Environment variables were loaded after configuration initialization.

**Resolution**

1. Confirm the API key exists in backend secret storage.
2. Verify the variable is named `OPENAI_API_KEY`.
3. Confirm the application has access to the configured secret.
4. Restart or redeploy the backend if required.
5. Verify that configuration initialization occurs after environment loading.

Example:

```dotenv
OPENAI_ENABLED=true
OPENAI_API_KEY=your-server-side-secret
```

Never put the API key in frontend code or commit it to Git.

—

## 2. OPENAI_MODEL Is Missing

**Symptom**

The integration reports:

```text
OPENAI_MODEL is required when OPENAI_ENABLED=true.
```

**Possible causes**

- Model variable is missing.
- Environment variable is empty.
- Deployment configuration was not updated.
- Model selection is not configured for the intended environment.

**Resolution**

Set `OPENAI_MODEL` to a model available to the API account and supported by the integration.

```dotenv
OPENAI_MODEL=your-approved-model
```

Verify:

- Model availability.
- Responses API compatibility.
- Supported request parameters.
- Output-token parameter compatibility.

Do not hardcode model identifiers in individual service modules.

—

## 3. HTTP 401 Authentication Errors

**Symptom**

The OpenAI API rejects the request with an authentication error.

**Possible causes**

- Invalid API key.
- Revoked or expired credential.
- Incorrect project association.
- Incorrect credential configuration.
- Unexpected authorization configuration.

**Resolution**

1. Verify that the configured key is valid and active.
2. Confirm that it belongs to the intended OpenAI project.
3. Check backend secret configuration.
4. Confirm that the application is using the expected environment.
5. Rotate the key if compromise is suspected.

Do not log or expose the API key while troubleshooting.

—

## 4. HTTP 429 Rate-Limit or Quota Errors

**Symptom**

Requests are rejected because of rate limits or insufficient quota.

**Possible causes**

- Project rate limits have been reached.
- Available billing quota is insufficient.
- Excessive concurrent requests.
- Repeated user requests.
- Uncontrolled retry behavior.

**Resolution**

1. Review project limits and billing.
2. Check request volume and usage.
3. Apply per-user and per-IP rate limiting.
4. Limit concurrent provider requests.
5. Use bounded retry behavior.
6. Respect provider retry guidance where applicable.

Do not retry indefinitely.

Distinguish rate-limit errors from quota or billing errors because they may require different corrective actions.

—

## 5. Request Timeout

**Symptom**

An OpenAI request fails because the configured timeout is exceeded.

**Possible causes**

- Network connectivity problems.
- Large input payload.
- Large document extraction.
- Slow upstream processing.
- Timeout configuration is too restrictive.

**Resolution**

Review:

```dotenv
OPENAI_TIMEOUT_MS=60000
```

Check:

1. Backend network connectivity.
2. Provider service availability.
3. Request payload size.
4. Document extraction workload.
5. Configured SDK timeout.
6. Retry behavior.

Avoid increasing timeout values without considering concurrent requests and server resource consumption.

—

## 6. Empty Model Response

**Symptom**

The request succeeds, but the application receives an empty or unexpected response.

**Possible causes**

- Response output is not being extracted correctly.
- Model response status is not checked.
- Selected model does not support the expected API.
- Response was incomplete or interrupted.
- The application assumes a response structure that differs from the actual SDK response.

**Resolution**

Inspect the response status and structured output safely.

For the Responses API, examine:

```javascript
const response = await client.responses.create({
  model: config.model,
  input: message,
  max_output_tokens: config.maxOutputTokens,
  store: false
});

if (response.status !== “completed”) {
  throw new Error(
    `OpenAI response was not completed: ${response.status}`
  );
}

const text = response.output_text;

if (typeof text !== “string” || !text.trim()) {
  throw new Error(“OpenAI returned no usable text output.”);
}
```

Confirm that the selected model supports the Responses API and the configured parameters.

Do not log sensitive prompt contents or confidential response data.

—

## 7. Invalid Request Schema

**Symptom**

The backend rejects an AI request before sending it to OpenAI, or the provider rejects the request.

**Possible causes**

- Missing required fields.
- Invalid field types.
- Unexpected properties.
- Incorrect request structure.
- Unsupported model parameters.
- Invalid output-token configuration.

**Resolution**

1. Validate incoming request bodies against the appropriate JSON schemas.
2. Check required fields.
3. Verify field types and accepted values.
4. Reject unexpected fields where strict validation is required.
5. Confirm model-specific API parameter compatibility.
6. Validate normalized service responses.

Use the project’s JSON schemas in:

```text
schemas/
```

Request validation must occur before invoking the AI service.

Do not rely on model prompts to enforce backend request schemas.

—

## 8. YAML Validation Failure

**Symptom**

OpenAPI specification validation fails.

**Possible causes**

- Invalid YAML indentation.
- Incorrect property types.
- Missing schema references.
- Invalid OpenAPI structure.
- Outdated upstream specification.
- Incompatible API specification version.

**Resolution**

1. Inspect the reported YAML validation error.
2. Identify the affected section of `openapi.yaml`.
3. Refresh from the official upstream repository when appropriate.
4. Review upstream changes before incorporating them.
5. Run the project’s OpenAPI validation script.
6. Verify local API paths, request schemas, and response definitions.
7. Commit only reviewed and validated changes.

Do not blindly replace the local specification with upstream content. MedOrbits-specific endpoints and schemas must be preserved.

—

## 9. OpenAI Integration Is Disabled

**Symptom**

The application reports:

```text
OpenAI integration is disabled.
Set OPENAI_ENABLED=true to enable it.
```

**Possible causes**

- `OPENAI_ENABLED` is missing.
- The variable is set to `false`.
- Environment configuration was not loaded.
- The wrong deployment environment is being used.

**Resolution**

Set:

```dotenv
OPENAI_ENABLED=true
```

Confirm that the backend environment has the required API key and model configured.

Do not enable production traffic until authentication, request validation, rate limiting, privacy controls, and error handling are operational.

—

## 10. Invalid OPENAI_BASE_URL

**Symptom**

The application reports:

```text
OPENAI_BASE_URL must be a valid URL.
```

Or:

```text
Non-local OpenAI endpoints must use HTTPS.
```

**Possible causes**

- Invalid URL syntax.
- Unsupported URL protocol.
- HTTP used for a non-local endpoint.
- Credentials embedded in the URL.
- Query parameters or fragments included in the base URL.

**Resolution**

Use a valid API endpoint:

```dotenv
OPENAI_BASE_URL=https://api.openai.com/v1
```

For local development, HTTP is permitted only for the local hosts allowed by the configuration validator.

Never disable HTTPS restrictions to bypass configuration errors in production.

—

## 11. SDK Initialization Failure

**Symptom**

The backend fails while creating the OpenAI client.

**Possible causes**

- OpenAI SDK dependency is missing.
- Dependency installation is incomplete.
- Incorrect import syntax.
- CommonJS and ES module syntax are mixed.
- Configuration initialization fails.

**Resolution**

Verify the dependency:

```bash
npm ls openai
```

Install it if necessary:

```bash
npm install openai
```

Confirm that the project uses ES modules.

Expected import:

```javascript
import OpenAI from “openai”;
```

Expected configuration import:

```javascript
import {
  getOpenAIConfig
} from “../config/openai.config.js”;
```

Use explicit `.js` extensions for local ES module imports.

—

## 12. Configuration Validation Errors

**Symptom**

The integration rejects timeout, retry, or output-token configuration.

**Possible causes**

- Non-numeric environment values.
- Zero or negative values.
- Decimal values where integers are required.
- Values exceeding JavaScript’s safe integer range.

**Resolution**

Review:

```dotenv
OPENAI_TIMEOUT_MS=60000
OPENAI_MAX_RETRIES=2
OPENAI_MAX_OUTPUT_TOKENS=1200
```

These values must be positive safe integers under the current configuration validator.

—

## 13. Environment Variables Are Not Loading

**Symptom**

The application cannot read values that exist in the local `.env` file.

**Possible causes**

- Incorrect `.env` location.
- Environment loader not called.
- Incorrect module initialization order.
- Hosting environment does not contain the required variables.
- Application is running in production, where automatic `.env` loading is intentionally skipped.

**Resolution**

Check:

1. The working directory.
2. The `.env` file location.
3. The environment loader call.
4. The hosting platform’s environment configuration.
5. The order of module initialization.

Expected usage:

```javascript
import {
  loadEnvironment
} from “./environment.config.js”;

loadEnvironment();
```

For modules that read environment values during initialization, ensure environment loading occurs before those modules are imported or initialized.

Never print the complete environment object for debugging.

—

## 14. Responses API Parameter Errors

**Symptom**

The provider rejects an otherwise valid request.

**Possible causes**

- Selected model does not support the Responses API.
- Unsupported request parameter.
- Incorrect parameter name.
- Invalid token limit.
- Incompatible input format.

**Resolution**

1. Confirm model compatibility.
2. Check the current Responses API documentation.
3. Verify supported parameters for the selected model.
4. Check the configured output-token limit.
5. Compare the request payload with the official API reference.

Official documentation:

- https://platform.openai.com/docs/api-reference/responses
- https://platform.openai.com/docs/models

Do not assume that parameters supported by one model are supported by every model.

—

## 15. Safe Diagnostic Procedure

Use the following sequence when troubleshooting a production issue.

1. Identify the failing backend endpoint.
2. Record the request correlation ID.
3. Check authentication and authorization results.
4. Review sanitized application logs.
5. Confirm integration activation.
6. Verify configuration availability without printing secrets.
7. Check request validation results.
8. Review rate-limit and usage information.
9. Inspect provider error categories.
10. Confirm model and endpoint compatibility.
11. Apply the smallest corrective change.
12. Re-run relevant automated tests.

Never include API keys, complete confidential prompts, or sensitive document contents in diagnostic logs.

—

## 16. Security During Troubleshooting

Troubleshooting must not weaken production security.

Never:

- Put API keys in browser code.
- Disable authentication to test production endpoints.
- Remove rate limits as a permanent workaround.
- Expose raw provider errors to users.
- Log confidential prompts.
- Execute AI-generated code to diagnose failures.
- Treat AI-generated document analysis as official verification.
- Disable TLS validation in production.

Use mocked responses and isolated test credentials wherever practical.

—

## 17. Production Recovery Checklist

- [ ] Identify the affected environment.
- [ ] Identify the failing endpoint or service.
- [ ] Check sanitized logs and correlation IDs.
- [ ] Verify API configuration.
- [ ] Confirm model availability.
- [ ] Review provider authentication and quota.
- [ ] Check rate limits and timeout settings.
- [ ] Verify request and response schemas.
- [ ] Confirm privacy controls.
- [ ] Run relevant tests.
- [ ] Deploy the reviewed correction.
- [ ] Monitor error rates after recovery.
- [ ] Document the root cause and corrective action.

—

## 18. Escalation

Escalate unresolved issues when:

- API credentials may have been compromised.
- Unexpected provider usage or billing is detected.
- Personal or confidential information may have been exposed.
- Authentication or authorization controls are bypassed.
- Provider errors persist after configuration verification.
- Production requests fail across multiple services.
- Model behavior creates an admission or document-verification risk.

Security incidents must follow the MedOrbits incident-response procedure.

—

## 19. Final Troubleshooting Standard

All OpenAI integration issues must be investigated using controlled diagnostics, sanitized logging, and reproducible tests.

Production fixes must preserve:

- Server-side credential security.
- Centralized model configuration.
- Backend authentication.
- Request and response validation.
- Rate limiting.
- Privacy controls.
- Controlled provider retries.
- Human oversight for consequential decisions.

**Document Status:** Operational Troubleshooting Standard  
**Project:** MedOrbits  
**Integration:** OpenAI Backend  
**Configuration Authority:** `openai/config/openai.config.js`

—

**MedOrbits — OpenAI Troubleshooting Guide**
