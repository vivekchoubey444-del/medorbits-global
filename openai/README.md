# MedOrbits OpenAI Integration

**Package:** `@medorbits/openai-integration`  
**Version:** `3.2.2`  
**Status:** Development  
**Runtime:** Node.js  
**Module system:** ES Modules (ESM)

The MedOrbits OpenAI Integration provides a controlled server-side integration layer for OpenAI-powered capabilities across the MedOrbits Global platform.

It is designed to support AI-assisted education guidance, admission workflows, student support, document analysis, career guidance, and internal operational services.

—

## 1. Objectives

- Centralize OpenAI API integration.
- Keep API credentials exclusively on the server.
- Provide reusable AI client and service interfaces.
- Validate requests and model responses.
- Apply authentication, authorization, and rate limiting.
- Enforce privacy and data-minimization policies.
- Support structured AI responses and controlled tool execution.
- Provide API documentation through OpenAPI.
- Maintain automated tests and security checks.

—

## 2. Architecture

```text
/openai
│
├── clients/
│   └── openai.client.js
│
├── config/
│   ├── environment.config.js
│   └── openai.config.js
│
├── middleware/
│   ├── ai-auth.middleware.js
│   ├── ai-rate-limit.middleware.js
│   └── ai-validation.middleware.js
│
├── validators/
│   └── openai-response.validator.js
│
├── services/
│   ├── assistant.service.js
│   ├── chat.service.js
│   ├── embeddings.service.js
│   ├── moderation.service.js
│   └── document-analysis.service.js
│
├── controllers/
│   └── openai.controller.js
│
├── routes/
│   └── openai.routes.js
│
├── schemas/
│   └── openai.schema.json
│
├── tests/
│   ├── ai-assistant.test.js
│   ├── api-security.test.js
│   └── openai-client.test.js
│
├── docs/
│   └── API.md
│
├── scripts/
│   ├── check-version.js
│   ├── download-openapi.js
│   └── validate-openapi.js
│
├── .gitignore
├── manifest.json
├── openapi.yaml
├── package.json
└── README.md
```

> This is the intended package architecture. Directories and files not yet created or verified should be treated as planned components, not implemented functionality.

—

## 3. Installation

From the MedOrbits project root:

```bash
cd openai
npm install
```

For a clean dependency installation:

```bash
npm ci
```

Requirements:

- Node.js `^22.19.0`, `^24.0.0`, or `>=26.0.0`
- npm `>=10.9.0`
- A valid server-side OpenAI API key
- MedOrbits authentication and authorization integration

—

## 4. Environment Configuration

Configure environment variables through the server deployment environment or a protected local environment file.

Example:

```dotenv
# OpenAI integration
OPENAI_ENABLED=false
OPENAI_API_KEY=
OPENAI_MODEL=
OPENAI_TIMEOUT_MS=30000
OPENAI_MAX_RETRIES=2

# AI security
AI_SERVICE_TOKEN=
AI_RATE_LIMIT_ENABLED=true

# Privacy
AI_LOG_PROMPTS=false
AI_LOG_COMPLETIONS=false

# Application
NODE_ENV=development
```

### Environment security rules

1. Never expose `OPENAI_API_KEY` in frontend code.
2. Never commit `.env` files or API credentials.
3. Do not return secrets through API responses.
4. Use separate credentials for development, staging, and production.
5. Rotate credentials immediately if exposed.
6. Restrict API key permissions and monitor usage.
7. Keep production secrets in a managed secret store.

—

## 5. Configuration

The integration configuration is managed through:

```text
config/openai.config.js
```

Primary configuration responsibilities:

- Feature availability
- Model selection
- Request timeouts
- Retry policies
- Token and output limits
- Privacy controls
- Tool execution policies
- Usage controls
- Rate-limit settings

Example:

```javascript
import {
  getOpenAIConfig,
  getOpenAISafeConfig,
} from ‘./config/openai.config.js’;

const config = getOpenAIConfig();

console.log(‘OpenAI enabled:’, config.enabled);

// Safe configuration for diagnostics.
// Never expose the API key.
console.log(getOpenAISafeConfig());
```

Only expose explicitly approved, non-sensitive configuration values to diagnostic endpoints.

—

## 6. Integration Capabilities

| Capability | Purpose |
|—|—|
| Assistant | AI-assisted student guidance |
| Chat | Conversational support |
| Embeddings | Semantic search and retrieval |
| Moderation | Content safety checks |
| Document analysis | Authorized document processing |
| Conversations | Conversation management |
| Usage | Usage and cost monitoring |

Capabilities must remain disabled until their corresponding services, routes, authorization rules, and tests are implemented.

—

## 7. API Integration

The intended API base path is:

```text
/api/ai
```

The API contract is documented in:

```text
openapi.yaml
```

Planned endpoints:

| Method | Endpoint | Purpose |
|—|—|—|
| POST | `/assistant` | Assistant interaction |
| POST | `/chat/completions` | Chat generation |
| POST | `/embeddings` | Generate embeddings |
| POST | `/moderations` | Moderate content |
| GET | `/conversations` | List conversations |
| POST | `/conversations` | Create conversation |
| GET | `/conversations/{conversationId}` | Retrieve conversation |
| DELETE | `/conversations/{conversationId}` | Delete conversation |
| GET | `/conversations/{conversationId}/messages` | Retrieve messages |
| POST | `/documents/analyze` | Analyze an authorized document |
| GET | `/usage` | Retrieve usage information |

These endpoints describe the intended API contract. Do not assume they are operational until their routes and controllers are implemented and tested.

—

## 8. Authentication and Authorization

All AI API requests must pass through MedOrbits authentication.

Security requirements:

- Require authenticated users for protected endpoints.
- Enforce role-based permissions.
- Apply resource ownership checks.
- Restrict administrative operations.
- Validate service-to-service credentials.
- Reject unauthorized tool execution.
- Never trust user-supplied role or permission values.

Permissions should be resolved from trusted server-side identity data, verified token claims, or an authoritative permissions service.

—

## 9. Rate Limiting

AI endpoints can generate external API costs. Rate limiting is mandatory before production deployment.

Recommended controls:

- Per-user request limits
- Per-IP request limits
- Anonymous request restrictions
- Concurrent request limits
- Endpoint-specific limits
- Maximum request body size
- Token and output limits
- Usage and cost monitoring

For multi-instance deployments, use a shared distributed rate-limit store such as Redis. Process-local memory stores are suitable only for development or limited testing.

—

## 10. Privacy and Data Protection

MedOrbits may process educational records and sensitive student documents. AI integration must follow strict data-handling controls.

### Required safeguards

- Obtain appropriate user authorization before processing documents.
- Collect only information necessary for the requested task.
- Avoid sending medical, identity, financial, or other sensitive records unless explicitly authorized and legally permitted.
- Redact unnecessary personal identifiers.
- Apply access controls to uploaded documents and generated results.
- Define retention and deletion policies.
- Protect data in transit and at rest.
- Prevent confidential information from appearing in application logs.
- Review applicable privacy and data-protection obligations.

### Logging policy

Default settings:

```dotenv
AI_LOG_PROMPTS=false
AI_LOG_COMPLETIONS=false
```

Log operational metadata where necessary, such as request IDs, latency, status, model identifiers, and token usage. Avoid logging raw prompts, completions, credentials, or document contents.

—

## 11. Error Handling

AI integration errors should use consistent application-level error responses.

Recommended structure:

```json
{
  “success”: false,
  “error”: {
    “code”: “AI_REQUEST_FAILED”,
    “message”: “The AI request could not be completed.”,
    “requestId”: “request-id”
  }
}
```

Never expose:

- API keys
- Internal stack traces
- Provider credentials
- Private prompts or document contents
- Internal infrastructure details

Use stable error codes for frontend handling and operational monitoring.

—

## 12. Testing

Run the available test scripts:

```bash
npm test
```

Individual test commands:

```bash
npm run test:client
npm run test:assistant
npm run test:security
npm run test:validation
npm run test:middleware
```

Additional checks:

```bash
npm run check:syntax
npm run check:version
npm run validate:openapi
npm run audit
```

Run only scripts that are present and implemented in `package.json`.

Tests should cover:

- Client initialization
- Configuration validation
- Response validation
- Authentication and permissions
- Request validation
- Rate limiting
- Error handling
- Privacy controls
- Tool authorization
- API contract consistency

Use mocked provider responses in automated tests. Do not require live API calls for ordinary CI runs.

—

## 13. OpenAPI Documentation

The API specification is maintained at:

```text
openapi.yaml
```

It should be updated whenever:

- An endpoint is added or removed.
- Request or response schemas change.
- Authentication requirements change.
- Error codes change.
- Rate limits or API behavior change.

Validate the specification before publishing it:

```bash
npm run validate:openapi
```

The OpenAPI contract must be reconciled with the implemented routes, controllers, validators, and response formats before being treated as authoritative.

—

## 14. Production Deployment Checklist

### Application

- [ ] All required services implemented.
- [ ] All routes and controllers implemented.
- [ ] OpenAPI contract matches actual responses.
- [ ] Configuration validated at startup.
- [ ] Provider timeout and retry policies configured.
- [ ] Error handling standardized.

### Security

- [ ] API key stored in a secret manager.
- [ ] Authentication enabled.
- [ ] Authorization verified server-side.
- [ ] Rate limiting enabled.
- [ ] Request size limits configured at the HTTP parser.
- [ ] File upload inspection enabled.
- [ ] Tool execution restricted.
- [ ] Security tests passing.

### Privacy

- [ ] Data processing authorization established.
- [ ] Sensitive data minimization implemented.
- [ ] Logging policy enforced.
- [ ] Retention and deletion policies documented.
- [ ] Access controls verified.

### Operations

- [ ] Monitoring enabled.
- [ ] Usage and cost tracking enabled.
- [ ] Alerts configured.
- [ ] Backup and recovery procedures documented.
- [ ] CI checks passing.
- [ ] Dependency audit reviewed.

—

## 15. Development Status

The package should be considered under development until all production requirements are satisfied.

| Area | Status |
|—|—|
| Package configuration | Defined |
| Integration configuration | Defined |
| OpenAPI specification | Drafted |
| Client implementation | Requires verification |
| Middleware | Requires integration testing |
| AI services | Requires implementation verification |
| API routes | Requires implementation verification |
| Automated tests | Requires execution |
| Privacy review | Required |
| Production readiness | Not approved |

—

## 16. Maintenance Policy

- Keep package and root project versions aligned.
- Review OpenAI SDK changes before upgrading.
- Pin and audit production dependencies.
- Update API schemas with implementation changes.
- Review model availability and pricing before changing defaults.
- Re-run security and integration tests after updates.
- Document breaking changes.
- Never enable production AI features solely by changing an environment flag.

—

## 17. License

This package is private and proprietary to MedOrbits Global.

Unauthorized distribution, credential sharing, or use outside approved MedOrbits systems is prohibited.
