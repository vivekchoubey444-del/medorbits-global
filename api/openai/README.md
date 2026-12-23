MedOrbits Global – OpenAI Integration

Directory: /api/openai/
Version: 3.0.0
Provider: OpenAI
Specification: OpenAPI 3.1.0
Status: Production Integration Documentation

1. Overview

This directory contains the essential API specification and configuration resources required to integrate OpenAI services with MedOrbits Global.

The integration supports:

* AI-powered educational assistance.
* MBBS, BDS and other admission guidance.
* Career and recruitment assistance.
* Conversational AI.
* Structured response generation.
* Intelligent information processing.

All OpenAI communication must be performed through authorized backend services.

2. Directory Structure

/api/openai/
├── openai.yaml
├── README.md
├── config/
│   ├── models.config.json
│   └── security.config.json
├── schemas/
│   └── responses.schema.json
└── tests/
    └── openai.contract.test.js

3. Essential Files

File	Responsibility
openai.yaml	OpenAI API specification and endpoint contracts
models.config.json	Model selection and configuration
security.config.json	Credential and security policies
responses.schema.json	Response validation
openai.contract.test.js	Integration contract testing

Avoid duplicating provider schemas or configuration unnecessarily.

4. Environment Configuration

Required backend environment variable:

OPENAI_API_KEY=your_secret_api_key
OPENAI_MODEL=gpt-4.1
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_TIMEOUT_MS=60000

These are deployment configuration examples. Never commit actual credentials to Git.

5. API Integration

Primary endpoint:

POST /v1/responses

Compatibility endpoint:

POST /v1/chat/completions

Model discovery:

GET /v1/models

All provider requests must use HTTPS and server-side Bearer authentication.

6. Security Requirements

* Store API credentials in environment variables or an approved secrets manager.
* Never expose credentials in frontend applications.
* Validate incoming requests before provider submission.
* Minimize personal and confidential information.
* Sanitize application logs.
* Apply user-level authorization and rate limits.
* Validate provider responses before processing.
* Never store production credentials in examples or fixtures.

7. Operational Requirements

The integration must implement:

* Request timeout handling.
* Controlled retry policies.
* Exponential backoff for eligible transient failures.
* Rate-limit handling using provider response headers.
* Request correlation and sanitized logging.
* Streaming connection management.
* Usage monitoring and cost controls.
* Graceful provider failure handling.

Do not automatically retry requests where doing so could cause duplicate operations or unexpected charges.

8. Validation and Testing

Before deployment:

1. Validate openai.yaml against OpenAPI 3.1.0.
2. Validate JSON configuration files.
3. Verify required environment variables.
4. Test authentication handling.
5. Test request and response validation.
6. Test rate-limit and timeout scenarios.
7. Test streaming and non-streaming responses.
8. Verify that credentials are never exposed.

9. Deployment Policy

* Development and staging must use separate configurations.
* Production credentials must be stored securely.
* Model selection must be configurable.
* Integration changes must undergo code review.
* API contract tests must pass before release.
* Provider compatibility must be reviewed periodically.

10. Official Documentation

* OpenAI API: https://platform.openai.com/docs/api-reference
* Responses API: https://platform.openai.com/docs/api-reference/responses
* Models: https://platform.openai.com/docs/api-reference/models
* Authentication: https://platform.openai.com/docs/api-reference/authentication

11. Ownership

Responsible Team: Backend Engineering
Integration Owner: API Engineering
Security Review: Required
Contract Validation: Required
Release Approval: Required

⸻

MedOrbits Global – OpenAI Integration

Centralized, secure and maintainable AI service integration.