# MedOrbits Model Configuration

**Document:** Model Configuration Standard  
**Project:** MedOrbits  
**Integration:** OpenAI API  
**Configuration Module:** `openai/config/openai.config.js`  
**Environment Module:** `openai/config/environment.config.js`

—

## 1. Purpose

This document defines how MedOrbits configures, selects, validates, and manages OpenAI models.

Model selection must remain centralized in the backend configuration layer.

Individual services must not hardcode model identifiers throughout the application.

The configured model must be available to the project’s OpenAI API account and compatible with the API endpoint and request parameters used by the relevant service.

—

## 2. Environment Configuration

Configure model selection using the server-side `OPENAI_MODEL` environment variable.

Example:

```dotenv
OPENAI_ENABLED=true
OPENAI_API_KEY=replace-with-server-side-secret
OPENAI_MODEL=your-approved-model
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_TIMEOUT_MS=60000
OPENAI_MAX_RETRIES=2
OPENAI_MAX_OUTPUT_TOKENS=1200
```

### Configuration reference

| Variable | Description | Default |
|—|—|—|
| `OPENAI_ENABLED` | Enables or disables the integration | `false` |
| `OPENAI_API_KEY` | Server-side API credential | Empty |
| `OPENAI_MODEL` | Configured model identifier | Empty |
| `OPENAI_BASE_URL` | API endpoint | OpenAI API URL |
| `OPENAI_TIMEOUT_MS` | Request timeout | `60000` |
| `OPENAI_MAX_RETRIES` | SDK retry limit | `2` |
| `OPENAI_MAX_OUTPUT_TOKENS` | Application output-token limit | `1200` |

The API key and model are required when `OPENAI_ENABLED=true`.

Do not commit actual credentials to the repository.

—

## 3. Centralized Configuration

Model configuration is managed by:

```text
/openai/config/openai.config.js
```

Use the exported configuration function:

```javascript
import {
  getOpenAIConfig
} from “../config/openai.config.js”;

const config = getOpenAIConfig();

console.log(config.model);
```

For deterministic tests, use `createOpenAIConfig()` with an explicitly supplied environment object:

```javascript
import {
  createOpenAIConfig
} from “../config/openai.config.js”;

const config = createOpenAIConfig({
  OPENAI_ENABLED: “true”,
  OPENAI_API_KEY: “test-api-key”,
  OPENAI_MODEL: “your-approved-model”,
  OPENAI_TIMEOUT_MS: “60000”,
  OPENAI_MAX_RETRIES: “2”,
  OPENAI_MAX_OUTPUT_TOKENS: “1200”
});
```

The returned configuration object is immutable.

—

## 4. Model Selection Policy

Choose a model that:

1. Is available to the project’s API account.
2. Supports the API endpoint used by the service.
3. Supports the required request parameters.
4. Meets the application’s quality requirements.
5. Meets the application’s latency and cost requirements.
6. Satisfies applicable safety and privacy requirements.

Verify model availability and supported parameters using the current official OpenAI documentation.

Official resources:

- [OpenAI API Documentation](https://platform.openai.com/docs)
- [OpenAI Models](https://platform.openai.com/docs/models)
- [OpenAI API Reference](https://platform.openai.com/docs/api-reference)

Do not assume that every model supports the same endpoints, input modalities, output formats, or token parameters.

—

## 5. Service-Level Model Usage

Services must obtain the configured model from the centralized configuration.

Example:

```javascript
import {
  getOpenAIConfig
} from “../config/openai.config.js”;

import {
  getOpenAIClient
} from “../clients/openai.client.js”;

export async function generateResponse(message) {
  const config = getOpenAIConfig();
  const client = getOpenAIClient();

  if (!config.enabled) {
    throw new Error(“OpenAI integration is disabled.”);
  }

  if (typeof message !== “string” || !message.trim()) {
    throw new TypeError(“A non-empty message is required.”);
  }

  const response = await client.responses.create({
    model: config.model,
    input: message,
    max_output_tokens: config.maxOutputTokens
  });

  return response;
}
```

This is an illustrative service example. Confirm that the selected model supports the Responses API and the specified request parameters before using it.

The service should additionally implement:

- Input validation.
- Output validation.
- Error normalization.
- Request timeout handling.
- Usage tracking.
- Appropriate rate limiting.
- Privacy and data-minimization controls.

—

## 6. Configuration Rules

The following rules apply throughout the integration:

### Rule 1 — No hardcoded model identifiers

Do not embed model identifiers directly in individual service modules.

Avoid:

```javascript
const model = “hardcoded-model-name”;
```

Prefer:

```javascript
const model = getOpenAIConfig().model;
```

### Rule 2 — Server-side configuration only

Never expose `OPENAI_API_KEY` or other private configuration values to browser code.

### Rule 3 — Validate before activation

The integration must validate required configuration before processing requests.

### Rule 4 — Use supported parameters

Do not assume that a model supports parameters simply because another model supports them.

### Rule 5 — Controlled configuration changes

Model changes must be reviewed and tested before production deployment.

—

## 7. Model Change Management

Every proposed model change should be evaluated before rollout.

| Evaluation area | Required review |
|—|—|
| Quality | Accuracy and relevance of generated responses |
| Latency | Response time under expected workloads |
| Cost | Input and output usage costs |
| Safety | Policy compliance and harmful-output handling |
| Compatibility | Endpoint and parameter support |
| Reliability | Error rates and availability |
| Privacy | Data handling and processing requirements |

### Recommended rollout procedure

1. Identify the reason for changing the model.
2. Verify the replacement model’s API availability.
3. Review endpoint and parameter compatibility.
4. Run existing automated tests.
5. Compare output quality against the current configuration.
6. Measure latency and usage costs.
7. Test failure and timeout scenarios.
8. Deploy to a controlled environment.
9. Monitor production behavior after approval.
10. Retain a documented rollback configuration.

—

## 8. Testing Requirements

Model configuration tests should cover:

- Integration disabled by default.
- Missing API key rejection when enabled.
- Missing model rejection when enabled.
- Valid model configuration.
- Invalid timeout values.
- Invalid retry values.
- Invalid output-token limits.
- Invalid API base URLs.
- Configuration immutability.
- Service use of the configured model.
- Unsupported request parameter handling.

Example syntax checks:

```bash
node —check openai/config/openai.config.js
node —check openai/clients/openai.client.js
```

Run the project’s relevant unit and integration tests after changing model configuration.

Syntax checks alone do not establish model availability or API compatibility.

—

## 9. Production Configuration

Production model configuration must be supplied through the hosting platform’s secure environment-variable management.

Example:

```dotenv
OPENAI_ENABLED=true
OPENAI_MODEL=your-approved-model
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_TIMEOUT_MS=60000
OPENAI_MAX_RETRIES=2
OPENAI_MAX_OUTPUT_TOKENS=1200
```

Set `OPENAI_API_KEY` separately as a protected secret.

Production deployment must not depend on a committed `.env` file.

Do not log API credentials or include them in diagnostic output.

—

## 10. Operational Monitoring

Monitor the following metrics:

- Model identifier in use.
- Request volume.
- Successful request rate.
- Provider error rate.
- Timeout frequency.
- Request latency.
- Input and output token consumption.
- Estimated API expenditure.
- Rate-limit events.
- Application-level validation failures.

Monitoring records must not contain unnecessary user messages, personal information, API keys, or sensitive documents.

—

## 11. Configuration Checklist

- [ ] `OPENAI_ENABLED` is explicitly configured.
- [ ] `OPENAI_API_KEY` is securely stored.
- [ ] `OPENAI_MODEL` identifies an approved model.
- [ ] Model availability has been verified.
- [ ] API endpoint compatibility has been checked.
- [ ] Request parameters are supported.
- [ ] Timeout and retry settings are appropriate.
- [ ] Output-token limits are enforced by the service.
- [ ] Automated tests cover configuration behavior.
- [ ] Model changes have been reviewed.
- [ ] Production monitoring is enabled.
- [ ] Rollback configuration is documented.

—

## 12. Configuration Ownership

The following modules are responsible for the model configuration lifecycle:

| Module | Responsibility |
|—|—|
| `environment.config.js` | Loads environment variables |
| `openai.config.js` | Validates and creates configuration |
| `openai.client.js` | Creates and manages the SDK client |
| AI service modules | Use the configured model for requests |
| Backend middleware | Enforces authentication and request controls |
| Monitoring modules | Track operational performance and usage |

—

**Document Status:** Integration Standard  
**Configuration Authority:** Backend Environment  
**Model Selection:** Centralized  
**Credential Exposure:** Prohibited in frontend code

**MedOrbits — OpenAI Model Configuration Standard**
