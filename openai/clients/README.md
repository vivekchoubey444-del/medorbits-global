# MEDORBITS GLOBAL
# OpenAI Clients

**File:** `openai/clients/README.md`  
**Version:** 2.0.0  
**Project Version:** 3.2.3  
**Policy:** MO-OPENAI-CLIENTS-001  
**Classification:** Internal Engineering Documentation  
**Status:** Active Architecture Standard

—

## 1. Purpose

The `openai/clients/` directory contains reusable, secure, maintainable
client integrations for OpenAI services and APIs.

It establishes a centralized implementation standard for:

- OpenAI API communication.
- Responses API integrations.
- Model request and response handling.
- Structured output processing.
- Tool and function calling.
- Streaming response handling.
- File and multimodal workflows.
- Request validation.
- Retry and timeout management.
- Error normalization.
- Usage and token tracking.
- Observability and diagnostics.

The primary client entry point is:

`openai/clients/openai.client.js`

This module provides the central application-facing interface for
OpenAI operations. It MUST delegate specialized responsibilities to
dedicated modules where appropriate.

All client implementations MUST follow the security, reliability,
configuration and lifecycle requirements defined in this document.

—

## 2. Architecture Principles

The client architecture follows these principles:

1. Centralized API communication.
2. Explicit configuration.
3. Secure credential management.
4. Server-side API execution.
5. Strict input and output validation.
6. Bounded retries and timeouts.
7. Predictable error handling.
8. Structured logging.
9. Testable dependencies.
10. No hidden network operations.
11. No unnecessary global state.
12. Backward-compatible interface management.
13. Clear separation of client and adapter responsibilities.
14. Explicit resource lifecycle management.

Client implementations MUST NOT contain business-specific admission,
counselling, payment or user-management logic.

Business workflows belong in their respective application services.

—

## 3. Directory Structure

Recommended architecture:

```text
openai/
|
+— clients/
|   |
|   +— README.md
|   |
|   +— openai.client.js
|   +— index.js
|   +— client.js
|   +— client.factory.js
|   +— client.config.js
|   +— client.errors.js
|   +— client.constants.js
|   +— client.lifecycle.js
|   +— client.telemetry.js
|   +— client.retry.js
|   +— client.timeout.js
|   +— client.validation.js
|   +— client.types.d.ts
|   |
|   +— adapters/
|   |   +— responses.adapter.js
|   |   +— embeddings.adapter.js
|   |   +— files.adapter.js
|   |   +— audio.adapter.js
|   |   +— image.adapter.js
|   |
|   +— middleware/
|   |   +— request-context.js
|   |   +— request-validation.js
|   |   +— error-normalizer.js
|   |
|   +— schemas/
|   |   +— request.schema.json
|   |   +— response.schema.json
|   |   +— configuration.schema.json
|   |
|   +— utils/
|   |   +— redact.js
|   |   +— normalize.js
|   |   +— correlation-id.js
|   |
|   +— tests/
|       +— openai.client.test.js
|       +— client.test.js
|       +— configuration.test.js
|       +— errors.test.js
|       +— retry.test.js
|       +— validation.test.js
|       +— adapters/
|
+— services/
|
+— config/
|
+— schemas/
|
+— tests/
```

This is the recommended logical structure. Create only the modules
required by the actual application.

Do not create duplicate client implementations simply to match
the directory tree.

—

## 4. Primary Client Module

### 4.1 Canonical file

**Path:** `openai/clients/openai.client.js`

**Role:** Central application-facing OpenAI client.

This module is the primary integration boundary between MedOrbits
application services and the OpenAI SDK.

It MUST provide a consistent interface for supported OpenAI operations
without embedding business-specific application workflows.

### 4.2 Responsibilities

The primary client module is responsible for:

- Creating or receiving an OpenAI SDK client.
- Applying validated client configuration.
- Exposing supported API operations.
- Delegating endpoint-specific operations to adapters.
- Applying request validation.
- Applying timeout and cancellation policies.
- Applying the configured retry strategy.
- Normalizing provider errors.
- Recording safe operational telemetry.
- Preserving request correlation information.
- Supporting dependency injection in tests.

### 4.3 Responsibilities outside this module

The primary client MUST NOT independently implement:

- Application authentication.
- User or tenant authorization.
- Admission or counselling business rules.
- Payment processing.
- Subscription management.
- Student or applicant data access.
- Unrestricted database operations.
- Private document authorization.
- Administrative approval workflows.

These responsibilities MUST remain within their respective
application services and security boundaries.

### 4.4 Initialization contract

The client MUST:

1. Receive or resolve validated configuration.
2. Validate required credentials before network operations.
3. Use the approved OpenAI SDK.
4. Support an injected SDK client for automated tests.
5. Avoid unnecessary duplicate SDK instances.
6. Avoid network requests during module import.
7. Avoid logging credentials or authorization headers.
8. Expose a predictable error contract.
9. Respect the configured timeout and retry limits.
10. Keep provider-specific details behind the client boundary.

### 4.5 Public interface expectations

The actual exported interface MUST match the implementation.

The following are architectural capabilities, not mandatory export
names:

- Client creation.
- Client retrieval.
- Responses API access.
- Embeddings access.
- File operations.
- Audio operations.
- Image operations.
- Streaming operations.
- Health or configuration inspection.
- Controlled shutdown or disposal, where required.

Do not expose unsupported methods or fabricate successful API
responses to satisfy an interface.

### 4.6 SDK client ownership

The application MUST define who owns the underlying SDK instance.

Recommended rules:

- A factory-created client owns the SDK instance it creates.
- An injected SDK instance remains externally owned unless explicitly
  documented otherwise.
- Shared clients MUST NOT be closed by individual request handlers.
- Shutdown MUST release only resources owned by the client.
- Client recreation MUST follow a documented lifecycle policy.

—

## 5. Supporting Module Responsibilities

The following responsibilities should remain separated where
the application requires dedicated modules.

| Module | Responsibility |
|—|—|
| `openai.client.js` | Main application-facing client |
| `client.js` | Low-level SDK integration, if separately required |
| `client.factory.js` | Client construction and dependency injection |
| `client.config.js` | Configuration loading and validation |
| `client.errors.js` | Client-specific error definitions |
| `client.constants.js` | Shared constants and limits |
| `client.lifecycle.js` | Initialization and shutdown management |
| `client.telemetry.js` | Safe operational telemetry |
| `client.retry.js` | Retry eligibility and backoff policy |
| `client.timeout.js` | Timeout and cancellation utilities |
| `client.validation.js` | Request and response validation |
| `client.types.d.ts` | Shared TypeScript declarations |

Avoid circular imports between the primary client and supporting
modules.

The dependency direction SHOULD remain:

```text
Application Services
        |
        v
openai.client.js
        |
        +—> Client Factory
        |
        +—> Configuration
        |
        +—> Validation
        |
        +—> Retry and Timeout
        |
        +—> API Adapters
        |
        +—> Error Normalization
        |
        +—> Telemetry
        |
        v
Official OpenAI SDK
        |
        v
OpenAI API
```

The diagram describes the intended logical dependency flow.
Actual imports MUST reflect the implemented module boundaries.

—

## 6. Supported Runtime

The implementation MUST comply with the MedOrbits runtime policy.

| Component | Requirement |
|—|—|
| Node.js | ^22.19.0 or ^24.0.0 or >=26.0.0 |
| npm | >=10.9.0 |
| JavaScript | ECMAScript Modules |
| Python tooling | >=3.12 |
| Transport | HTTPS |
| API credentials | Environment or approved secret manager |

The OpenAI SDK version MUST be explicitly declared and locked in the
appropriate package manifest.

Do not install or upgrade dependencies dynamically at runtime.

—

## 7. Configuration Management

All client configuration MUST be centralized.

Recommended configuration variables:

| Variable | Purpose |
|—|—|
| `OPENAI_API_KEY` | Server-side API authentication |
| `OPENAI_BASE_URL` | Optional approved API endpoint |
| `OPENAI_MODEL` | Default model selection |
| `OPENAI_TIMEOUT_MS` | Request timeout |
| `OPENAI_MAX_RETRIES` | Retry limit |
| `OPENAI_ORG_ID` | Optional organization identifier |
| `OPENAI_PROJECT_ID` | Optional project identifier |
| `OPENAI_LOG_LEVEL` | Logging verbosity |

### Configuration requirements

- API credentials MUST never be committed to Git.
- Secrets MUST NOT be exposed through browser bundles.
- Public environment variables MUST NOT contain API credentials.
- Configuration MUST be validated during application startup.
- Missing required configuration MUST produce a clear startup error.
- Production configuration MUST NOT silently fall back to development
  credentials.
- Model identifiers MUST be configurable.
- Configuration MUST NOT be logged with secret values.
- Custom API endpoints MUST be explicitly approved.
- Configuration values MUST be type-checked and range-checked.

Use the official OpenAI SDK configuration where applicable.

—

## 8. Client Initialization

Client creation MUST be centralized through a factory or equivalent
dependency-injection boundary.

Requirements:

- Validate configuration before initialization.
- Avoid creating unnecessary duplicate clients.
- Reuse clients according to the SDK lifecycle contract.
- Support dependency injection for automated testing.
- Keep initialization separate from business operations.
- Do not initialize clients during module import when that creates
  unwanted startup side effects.
- Define ownership of SDK instances.
- Define shutdown behavior for owned resources.

The application MUST have a defined strategy for handling unavailable
OpenAI services.

—

## 9. API Integration Standards

Integrations MUST use supported OpenAI API endpoints and documented
SDK interfaces.

Preferred capabilities include:

- Responses API.
- Structured Outputs.
- Function and tool calling.
- Embeddings.
- File workflows.
- Image understanding and generation.
- Audio processing.
- Streaming responses.

Use the Responses API for new general-purpose model integrations unless
a specific supported API provides a better fit.

Do not assume that every model supports every capability.

Verify model and endpoint compatibility before enabling a feature.

Do not hardcode undocumented API endpoints or internal SDK methods.

The primary client SHOULD delegate endpoint-specific behavior to
dedicated adapters when that improves separation and testability.

—

## 10. Request Validation

All externally influenced requests MUST be validated before reaching
the OpenAI client.

Validation MUST cover:

- Input type.
- Required fields.
- Maximum input size.
- Supported content types.
- Allowed model identifiers.
- Tool definitions.
- Structured output schemas.
- File references.
- Request metadata.
- User and tenant authorization.

Reject malformed or unauthorized requests before making API calls.

Do not rely exclusively on frontend validation.

Authorization MUST be performed by application services before
calling the primary client. The client MUST NOT treat model selection
or tool definitions supplied by an untrusted caller as authorization.

—

## 11. Response Validation

Responses MUST be handled according to their actual API response type.

Implementations MUST account for:

- Successful responses.
- Incomplete responses.
- Refusal outputs.
- Tool calls.
- Streaming events.
- API errors.
- Rate-limit errors.
- Invalid response formats.
- Empty or unexpected output.

Structured Outputs MUST be validated against the intended application
schema before downstream processing.

Never treat model-generated content as trusted executable instructions.

—

## 12. Timeout and Retry Policy

Every network operation MUST have a bounded execution policy.

### Retry requirements

- Respect SDK retry behavior and avoid accidental retry multiplication.
- Retry only eligible transient failures.
- Respect server-provided retry guidance where available.
- Apply bounded exponential backoff with jitter.
- Enforce a maximum retry count.
- Do not retry authentication or validation failures blindly.
- Do not automatically repeat non-idempotent operations without
  an appropriate idempotency strategy.
- Account for the total request deadline when applying retries.

### Timeout requirements

- Set explicit request timeouts.
- Support cancellation where the SDK permits it.
- Avoid unbounded waiting.
- Handle aborted requests cleanly.
- Do not interpret a timeout as proof that the remote operation
  was never processed.
- Ensure streaming operations have a defined cancellation policy.

—

## 13. Error Handling

Errors MUST be normalized into application-safe categories.

Recommended categories:

| Category | Description |
|—|—|
| `CONFIGURATION_ERROR` | Invalid or missing client configuration |
| `AUTHENTICATION_ERROR` | Authentication failure |
| `AUTHORIZATION_ERROR` | Permission failure |
| `VALIDATION_ERROR` | Invalid request or response |
| `RATE_LIMIT_ERROR` | Rate-limit response |
| `TIMEOUT_ERROR` | Request timeout |
| `NETWORK_ERROR` | Transport failure |
| `API_ERROR` | OpenAI API failure |
| `RESPONSE_ERROR` | Unexpected response |
| `INTERNAL_ERROR` | Unexpected application failure |

Error handling MUST:

- Preserve the original error as an internal cause when appropriate.
- Avoid exposing credentials or sensitive request data.
- Preserve useful HTTP status and error metadata.
- Produce consistent application error responses.
- Avoid swallowing unexpected exceptions.
- Never return raw stack traces to end users in production.
- Avoid exposing internal SDK details through public API responses.

—

## 14. Security Requirements

Security is mandatory for all client implementations.

### Credential security

- Never hardcode API keys.
- Never commit `.env` files containing real secrets.
- Never expose secrets in client-side JavaScript.
- Never include secrets in URLs.
- Never print secrets in logs.
- Rotate credentials when compromise is suspected.

### Request security

- Enforce authentication and authorization before API access.
- Apply user-level and tenant-level access controls.
- Restrict available tools and operations.
- Validate file ownership and access permissions.
- Apply request-size limits.
- Apply application-level rate limits.
- Prevent unauthorized model access.

### Data protection

- Minimize personal and sensitive information sent to external APIs.
- Avoid sending unnecessary student, applicant or customer records.
- Apply data retention requirements.
- Redact sensitive values from telemetry.
- Review applicable privacy and contractual requirements before
  processing regulated information.

### Prompt injection

- Treat external documents and retrieved content as untrusted data.
- Do not allow model output to override application authorization.
- Validate tool arguments independently.
- Require application-side permission checks before executing tools.
- Never grant unrestricted database or filesystem access to a model.

—

## 15. Logging and Observability

Client integrations MUST provide structured operational telemetry.

Recommended fields:

- Timestamp.
- Application environment.
- Service name.
- Operation name.
- Correlation ID.
- Request duration.
- Response status.
- Retry count.
- Model identifier.
- Token usage, when available.
- Error category.
- API request identifier, when available.

Logging MUST NOT include:

- API keys.
- Authorization headers.
- Passwords.
- Session tokens.
- Unredacted sensitive prompts.
- Private documents.
- Unnecessary personal information.

Telemetry MUST be suitable for monitoring failures, latency, usage
and service availability.

—

## 16. Rate Limiting and Cost Controls

OpenAI client access MUST be controlled by application-level policies.

Recommended controls:

- Per-user request limits.
- Per-tenant request limits.
- Global concurrency limits.
- Maximum input size.
- Maximum output token limits.
- Model allowlists.
- Usage accounting.
- Budget alerts.
- Request deduplication where appropriate.

Do not assume provider rate limits are equivalent to application
business limits.

The application MUST have an explicit strategy for handling usage
exhaustion and provider rate limits.

—

## 17. Streaming Requirements

Streaming integrations MUST:

- Handle partial events.
- Handle completion events.
- Handle errors during streaming.
- Support client cancellation.
- Release resources after completion or failure.
- Avoid buffering unlimited output.
- Avoid treating partial output as a completed response.
- Validate final output before downstream actions.

Streaming responses MUST NOT bypass application authorization,
content validation or audit requirements.

—

## 18. Tool Calling Requirements

Tool execution MUST remain under application control.

Every tool MUST define:

- Unique name.
- Clear description.
- Strict argument schema.
- Input validation.
- Authorization rules.
- Execution timeout.
- Error handling.
- Audit requirements.

The model MUST NOT directly receive unrestricted access to:

- Production databases.
- Filesystem operations.
- Payment systems.
- Authentication credentials.
- Administrative controls.
- Private document repositories.

Sensitive actions MUST require appropriate application-side approval.

—

## 19. Testing Requirements

Client implementations MUST include automated tests.

### Unit tests

- Configuration validation.
- Client construction.
- Dependency injection.
- Request normalization.
- Response normalization.
- Error mapping.
- Retry behavior.
- Timeout behavior.
- Secret redaction.
- Client lifecycle.
- Resource ownership.

### Integration tests

- SDK compatibility.
- Request serialization.
- Response parsing.
- Structured output validation.
- Tool calling.
- Streaming lifecycle.
- Cancellation behavior.

### Security tests

- Secret leakage.
- Invalid configuration.
- Unauthorized access.
- Oversized requests.
- Malformed tool arguments.
- Prompt injection boundaries.
- Sensitive log redaction.
- Unauthorized file access.

### Testing policy

- Use mocks or controlled test doubles for unit tests.
- Do not require production API credentials for ordinary CI tests.
- Keep live API tests explicitly opt-in.
- Never use production customer data in test fixtures.
- Do not make tests depend on undocumented provider behavior.

The primary client MUST have tests covering both successful and
failed operations.

—

## 20. Dependency Management

The OpenAI SDK MUST be declared in the appropriate package manifest.

Requirements:

- Pin the dependency through the package lockfile.
- Review dependency updates before merging.
- Run dependency vulnerability audits.
- Avoid duplicate SDK versions.
- Avoid unmaintained HTTP client wrappers.
- Review transitive dependency changes.
- Document compatibility changes.

Do not dynamically download SDK code during application startup.

—

## 21. API Compatibility and Versioning

Client interfaces MUST be versioned deliberately.

Breaking changes MUST include:

- Updated interface documentation.
- Migration guidance.
- Updated automated tests.
- Compatibility review.
- Release notes.

Deprecated interfaces MUST have a documented removal plan.

Do not assume model identifiers or API capabilities remain unchanged
indefinitely.

Review official OpenAI documentation when updating API integrations.

—

## 22. Operational Readiness

Before production deployment, verify:

- [ ] Required configuration is present.
- [ ] Credentials are stored securely.
- [ ] Model and endpoint compatibility is confirmed.
- [ ] Timeouts are configured.
- [ ] Retry policy is bounded.
- [ ] Rate limits are configured.
- [ ] Error normalization is implemented.
- [ ] Sensitive logging is disabled.
- [ ] Input and output validation is active.
- [ ] Tool permissions are enforced.
- [ ] Client lifecycle and ownership are defined.
- [ ] Automated tests pass.
- [ ] Dependency audits pass.
- [ ] Monitoring and alerting are configured.
- [ ] Failure and recovery behavior is documented.
- [ ] Privacy and retention requirements are reviewed.

—

## 23. Development Commands

Use the repository’s established tooling.

Recommended commands:

```bash
# Validate project runtime
make environment

# Validate root package configuration
make check-package

# Validate JavaScript syntax
make check-syntax

# Run Node.js tests
make test-node

# Run Vitest
make test-vitest

# Run Python tests
make test-python

# Run dependency security audits
make security

# Run comprehensive validation
make check-all
```

Only execute commands supported by the actual repository configuration.

—

## 24. Implementation Rules

All new client modules MUST:

1. Use ESM imports and exports.
2. Follow project naming conventions.
3. Use explicit error handling.
4. Validate external inputs.
5. Avoid hardcoded secrets.
6. Avoid unnecessary global mutable state.
7. Support dependency injection where appropriate.
8. Use bounded network operations.
9. Include automated tests.
10. Document public interfaces.
11. Preserve compatibility where possible.
12. Follow the project’s linting and formatting rules.
13. Respect client ownership and lifecycle contracts.
14. Avoid circular dependencies.
15. Keep business logic outside the client layer.

The `openai.client.js` module MUST remain the primary integration
boundary unless an approved architecture change supersedes it.

—

## 25. Prohibited Practices

The following practices are prohibited:

- Hardcoded API credentials.
- Client-side exposure of private API keys.
- Unbounded retries.
- Unbounded network timeouts.
- Unvalidated tool execution.
- Unrestricted database access.
- Logging complete sensitive prompts by default.
- Trusting model output as authorization.
- Silent API failures.
- Production credentials in automated tests.
- Undocumented direct HTTP calls to private endpoints.
- Unreviewed SDK upgrades.
- Automatic production actions initiated solely by model output.
- Network requests during module import.
- Duplicate uncontrolled SDK client instances.
- Closing shared SDK clients from individual request handlers.
- Fabricated responses used as substitutes for API failures.

—

## 26. Ownership and Maintenance

The OpenAI client architecture MUST be maintained alongside the
MedOrbits application architecture.

Engineering changes MUST be reviewed for:

- Security impact.
- API compatibility.
- Dependency compatibility.
- Performance impact.
- Cost implications.
- Privacy implications.
- Operational impact.
- Resource lifecycle impact.

Architecture documentation MUST be updated whenever a structural
change affects the client integration contract.

—

## 27. References

Use official documentation as the authoritative source:

- OpenAI API documentation:
  https://platform.openai.com/docs

- API reference:
  https://platform.openai.com/docs/api-reference

- Responses API:
  https://platform.openai.com/docs/api-reference/responses

- Structured Outputs:
  https://platform.openai.com/docs/guides/structured-outputs

- Function calling:
  https://platform.openai.com/docs/guides/function-calling

- OpenAI Node.js SDK:
  https://github.com/openai/openai-node

- API authentication:
  https://platform.openai.com/docs/api-reference/authentication

Provider documentation takes precedence over assumptions made by
this architecture document.

—

## 28. Change Control

| Version | Change |
|—|—|
| 1.0.0 | Initial OpenAI client architecture and governance standard |
| 2.0.0 | Added `openai.client.js` as the canonical client entry point; documented module responsibilities, initialization, ownership, lifecycle and testing requirements |

**Document Owner:** MedOrbits Global Engineering  
**Policy ID:** MO-OPENAI-CLIENTS-001  
**Project Version:** 3.2.3

—

**END OF DOCUMENT**
