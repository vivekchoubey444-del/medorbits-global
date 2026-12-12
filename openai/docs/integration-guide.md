# MedOrbits OpenAI Integration Guide

**Document:** OpenAI Backend Integration  
**Project:** MedOrbits  
**Directory:** `/openai/`  
**Integration Type:** Server-side API integration  
**Module System:** ECMAScript Modules (ESM)

—

## 1. Architecture

MedOrbits integrates with OpenAI through its backend application.

The browser must never communicate directly with OpenAI using a secret API key.

### Request lifecycle

1. The browser sends a request to a MedOrbits backend endpoint.
2. The backend authenticates the requesting user.
3. Request validation checks the input format, content, and size.
4. AI-specific rate limits and usage restrictions are applied.
5. The backend obtains the configured OpenAI client.
6. The backend sends an authorized request to the OpenAI API.
7. The response is checked and normalized by the appropriate service.
8. The backend returns a controlled response to the browser.

### Architecture overview

```text
Browser / Frontend
        |
        v
MedOrbits API Endpoint
        |
        v
Authentication Middleware
        |
        v
Request Validation
        |
        v
AI Rate Limiting
        |
        v
AI Assistant Service
        |
        v
OpenAI Client
        |
        v
OpenAI API
        |
        v
Response Validation
        |
        v
Controlled API Response
        |
        v
Browser / Frontend
```

—

## 2. Directory Structure

The integration is organized into the following modules:

```text
openai/
│
├── clients/
│   └── openai.client.js
│
├── config/
│   ├── environment.config.js
│   └── openai.config.js
│
├── docs/
│   └── integration-guide.md
│
├── services/
│   └── ai-assistant.service.js
│
├── package.json
└── README.md
```

Additional modules may be introduced for specialized AI functionality, request validation, usage tracking, and provider-specific integrations.

—

## 3. Installation

Install dependencies from the repository root.

```bash
npm install openai dotenv
```

If these dependencies are already declared in the root `package.json`, do not install duplicate versions in the `/openai/` directory.

The project must use the ES module configuration:

```json
{
  “type”: “module”
}
```

—

## 4. Environment Configuration

Configure the following variables in the backend environment.

```dotenv
OPENAI_ENABLED=false

OPENAI_API_KEY=
OPENAI_MODEL=

OPENAI_BASE_URL=https://api.openai.com/v1

OPENAI_TIMEOUT_MS=60000
OPENAI_MAX_RETRIES=2
OPENAI_MAX_OUTPUT_TOKENS=1200
```

### Configuration reference

| Variable | Purpose |
|—|—|
| `OPENAI_ENABLED` | Enables or disables the integration |
| `OPENAI_API_KEY` | Server-side API authentication key |
| `OPENAI_MODEL` | Model identifier used by the AI service |
| `OPENAI_BASE_URL` | OpenAI API endpoint |
| `OPENAI_TIMEOUT_MS` | Request timeout in milliseconds |
| `OPENAI_MAX_RETRIES` | Maximum SDK retry attempts |
| `OPENAI_MAX_OUTPUT_TOKENS` | Application-level output token limit |

The integration remains disabled unless `OPENAI_ENABLED=true`.

The API key and model are required when the integration is enabled.

### Production requirements

- Configure environment variables through the hosting platform.
- Never commit `.env` files.
- Never expose API credentials to frontend JavaScript.
- Do not log API keys or authorization headers.
- Rotate credentials if they are accidentally exposed.

—

## 5. Importing the OpenAI Client

Use ES module imports.

```javascript
import {
  getOpenAIClient
} from “../clients/openai.client.js”;
```

The client module provides:

- `createOpenAIClient()` — creates a new SDK instance.
- `getOpenAIClient()` — returns the shared singleton instance.
- `resetOpenAIClientForTests()` — resets the singleton for isolated tests.

The shared client should normally be used by application services.

—

## 6. Example Service Usage

The following example assumes that an `ai-assistant.service.js` module exports a named `askAssistant` function.

```javascript
import {
  askAssistant
} from “./services/ai-assistant.service.js”;

const result = await askAssistant({
  message: “Explain the difference between MBBS and BDS.”
});

console.log(result.text);
```

This example assumes execution from the `/openai/` directory and valid server-side configuration.

The service is responsible for:

1. Validating the incoming message.
2. Applying configured output limits.
3. Calling the OpenAI client.
4. Handling provider errors.
5. Normalizing the response.
6. Returning a controlled result.

The example describes the expected service interface; it does not establish that the service implementation already exists.

—

## 7. Backend Route Integration

AI functionality must be exposed through authenticated MedOrbits backend endpoints.

A route should apply the following controls:

- User authentication.
- Authorization and role checks where required.
- Request schema validation.
- AI-specific rate limiting.
- Request size restrictions.
- Usage and quota enforcement.
- Consistent error handling.

Example endpoint design:

```text
POST /api/ai/assistant
```

Example request:

```json
{
  “message”: “Explain the difference between MBBS and BDS.”
}
```

Example controlled response:

```json
{
  “success”: true,
  “data”: {
    “text”: “MBBS is a medical degree focused on medicine and surgery, while BDS is a dental degree focused on oral health and dental treatment.”
  }
}
```

These examples describe the intended API contract. They do not imply that the endpoint or response format has already been implemented.

—

## 8. Security and Data Handling

MedOrbits must minimize the information sent to external AI providers.

### Sensitive information

Avoid sending unnecessary:

- Personal identity information.
- Government identification numbers.
- Medical records.
- Financial information.
- Passwords and authentication credentials.
- Private application documents.
- Contact information.
- Confidential institutional records.

Before processing uploaded documents or personal information:

1. Obtain appropriate user authorization.
2. Establish a valid processing purpose.
3. Minimize or redact unnecessary information.
4. Apply organizational privacy and retention policies.
5. Restrict access to generated outputs.
6. Record relevant processing activity where required.

### Additional security controls

- Validate and sanitize user input.
- Treat AI-generated content as untrusted.
- Do not execute generated code or commands automatically.
- Do not allow AI responses to bypass authorization controls.
- Avoid exposing internal prompts, credentials, and system configuration.
- Apply appropriate output validation before returning responses.

—

## 9. Error Handling

The integration should handle errors without exposing internal implementation details.

Recommended error categories:

| Error | Expected handling |
|—|—|
| Integration disabled | Return a controlled service-unavailable response |
| Missing API configuration | Fail during configuration initialization |
| Invalid request | Return a validation error |
| Authentication failure | Reject the request |
| Rate limit exceeded | Return a rate-limit response |
| Provider timeout | Return a controlled timeout response |
| Provider authentication failure | Log a sanitized operational error |
| Invalid provider response | Reject or normalize the response safely |
| Unexpected internal error | Return a generic server error |

Never return API keys, stack traces, internal prompts, or provider authorization headers to the browser.

—

## 10. Testing

Test the integration with mocked OpenAI responses before enabling production traffic.

### Recommended test coverage

- Configuration defaults.
- Disabled integration behavior.
- Missing API key handling.
- Missing model handling.
- Invalid base URL rejection.
- Positive integer validation.
- Client singleton behavior.
- Client reset behavior.
- Request validation.
- Empty message rejection.
- Output limit enforcement.
- Provider timeout handling.
- Provider error handling.
- Response normalization.
- Authentication enforcement.
- AI rate limiting.
- Sensitive data redaction.

### Syntax checks

Run from the repository root:

```bash
node —check openai/config/environment.config.js
node —check openai/config/openai.config.js
node —check openai/clients/openai.client.js
```

Run the relevant unit and integration test commands configured in the root `package.json`.

—

## 11. Production Activation

Before enabling the integration:

- [ ] OpenAI SDK dependency is installed.
- [ ] Environment configuration is valid.
- [ ] API credentials are stored securely.
- [ ] Model identifier is configured.
- [ ] Backend client initialization works.
- [ ] AI service implementation is available.
- [ ] Backend routes are authenticated.
- [ ] Rate limiting is enabled.
- [ ] Request and response validation is implemented.
- [ ] Mocked tests pass.
- [ ] Error handling is verified.
- [ ] Privacy and retention requirements are addressed.
- [ ] Usage limits and cost monitoring are configured.

Enable the integration only after the required controls are implemented.

```dotenv
OPENAI_ENABLED=true
```

—

## 12. Operational Principles

The MedOrbits OpenAI integration follows these principles:

1. Server-side API access only.
2. Secure credential management.
3. Explicit configuration and controlled activation.
4. Authenticated and validated requests.
5. Rate-limited AI usage.
6. Minimal disclosure of personal information.
7. Controlled response handling.
8. Mock-based testing before production activation.
9. Centralized error handling and operational monitoring.
10. Separation between AI-generated suggestions and authoritative admission decisions.

AI-generated information must not replace official admission notifications, university regulations, counselling rules, or verified institutional records.

—

**End of Document**

MedOrbits — OpenAI Integration Guide
