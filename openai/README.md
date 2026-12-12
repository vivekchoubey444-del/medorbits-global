MedOrbits OpenAI Integration

Secure server-side OpenAI API integration for the MedOrbits platform.

Property	Details
Project	MedOrbits
Directory	/openai/
Package	@medorbits/openai-integration
API Provider	OpenAI
Specification	openapi.yaml
Architecture	Server-side integration
Module System	ECMAScript Modules (ESM)
Minimum Node.js	22.0.0
Minimum npm	10.8.0
Maintainer	MedOrbits
Website	https://medorbits.in
Production Status	Configuration, testing and approval required

⸻

1. Overview

The /openai/ directory contains the official OpenAI API specification and the supporting server-side integration resources used by MedOrbits.

It establishes a modular foundation for integrating OpenAI-powered capabilities into the MedOrbits platform while maintaining security, request validation, controlled API access, response handling and maintainable service boundaries.

The integration supports the development of:

* AI-powered educational assistance.
* College and course information assistance.
* Admission-process guidance.
* Document analysis and summarization.
* Career exploration and guidance.
* AI-powered search and discovery.
* Administrative assistance and automation.
* Internal AI-enabled services.

All OpenAI API communication must take place through authorized backend services.

The integration must not expose provider credentials or unrestricted AI operations to browser-based applications.

2. Directory structure

The integration follows a modular structure:

/openai/
│
├── README.md
├── openapi.yaml
├── package.json
├── .gitignore
│
├── config/
│   ├── openai.config.js
│   └── environment.config.js
│
├── clients/
│   └── openai.client.js
│
├── services/
│   ├── ai-assistant.service.js
│   ├── education.service.js
│   ├── admission-guidance.service.js
│   ├── document-analysis.service.js
│   └── career-guidance.service.js
│
├── middleware/
│   ├── ai-auth.middleware.js
│   ├── ai-rate-limit.middleware.js
│   └── ai-validation.middleware.js
│
├── schemas/
│   ├── chat-request.schema.json
│   ├── chat-response.schema.json
│   ├── document-analysis.schema.json
│   ├── document-analysis-response.schema.json
│   ├── education-query.schema.json
│   └── education-response.schema.json
│
├── validators/
│   └── openai-response.validator.js
│
├── scripts/
│   ├── download-openapi.js
│   ├── validate-openapi.js
│   └── check-api-version.js
│
├── tests/
│   ├── openai-client.test.js
│   ├── ai-assistant.test.js
│   └── api-security.test.js
│
└── docs/
    ├── integration-guide.md
    ├── security-guide.md
    ├── model-configuration.md
    └── troubleshooting.md

Supporting files may be added as additional capabilities are implemented.

The directory structure represents the integration architecture; it does not imply that every listed capability is already connected to a production endpoint.

3. Official OpenAI API specification

Primary file: /openai/openapi.yaml

Official upstream repository:

https://github.com/openai/openai-openapi

The openapi.yaml file represents the published OpenAI API specification.

It is maintained as an upstream reference for understanding available API operations, request structures, response structures and API contracts.

It is not a custom MedOrbits application API definition.

Specification maintenance

Download the upstream specification using:

npm run download:openapi

The equivalent direct download command is:

curl -fL \
  https://raw.githubusercontent.com/openai/openai-openapi/main/openapi.yaml \
  -o openai/openapi.yaml

Validate the downloaded specification:

npm run validate:openapi

Check its version metadata:

npm run check:version

Update policy

Before committing an upstream specification update:

1. Download the official specification.
2. Validate the YAML structure.
3. Review changes against the previously committed version.
4. Check compatibility with the installed OpenAI SDK.
5. Review affected API operations and request schemas.
6. Update integration code and tests where necessary.
7. Commit the reviewed specification.

For reproducible production builds, consider pinning updates to a specific upstream commit rather than automatically tracking the moving main branch.

The availability of an operation in the specification does not guarantee that it is enabled for every account, model or API configuration.

4. Technology and dependencies

The integration uses the following technologies:

Technology	Purpose
Node.js	Server-side JavaScript runtime
ECMAScript Modules	Module system
OpenAI SDK	OpenAI API communication
Ajv	JSON Schema validation
ajv-formats	JSON Schema format validation
dotenv	Environment configuration
express-rate-limit	Request rate limiting
Swagger Parser	OpenAPI validation
Node Test Runner	Automated testing

Runtime requirements

{
  “engines”: {
    “node”: “>=22.0.0”,
    “npm”: “>=10.8.0”
  },
  “type”: “module”
}

All JavaScript modules must use ESM syntax:

import { getOpenAIClient } from “../clients/openai.client.js”;
export async function exampleService() {
  // Service implementation
}

Use explicit .js extensions for local JavaScript imports.

5. Installation

Navigate to the integration directory:

cd openai

Install dependencies:

npm install

Verify the installation:

npm ls —depth=0

The package is private and is intended for use within the MedOrbits application architecture.

6. Environment configuration

Configure the following variables in the secure backend environment:

OPENAI_ENABLED=true
OPENAI_API_KEY=
OPENAI_MODEL=
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_TIMEOUT_MS=60000
OPENAI_MAX_RETRIES=2
OPENAI_MAX_OUTPUT_TOKENS=1200
MEDORBITS_AI_ACCESS_TOKEN=

Environment variable reference

Variable	Purpose
OPENAI_ENABLED	Enables or disables the integration
OPENAI_API_KEY	OpenAI API credential
OPENAI_MODEL	Configured model identifier
OPENAI_BASE_URL	OpenAI API base URL
OPENAI_TIMEOUT_MS	Request timeout
OPENAI_MAX_RETRIES	SDK retry configuration
OPENAI_MAX_OUTPUT_TOKENS	Maximum generated output tokens
MEDORBITS_AI_ACCESS_TOKEN	Optional shared-token authentication for protected AI routes

The configuration module is responsible for reading and validating supported settings.

Credential handling

* Never commit actual API credentials.
* Never expose secrets in browser JavaScript.
* Never include API keys in public JSON files.
* Never return provider credentials in API responses.
* Use deployment-provider environment settings for production.
* Rotate credentials immediately if they are exposed.

The .gitignore file helps prevent accidental credential commits but does not remove secrets already tracked by Git.

7. Integration architecture

The intended request-processing architecture is:

                MEDORBITS FRONTEND
                        |
                        v
                MEDORBITS BACKEND
                        |
                        v
              USER AUTHENTICATION
                        |
                        v
                  AI AUTH
                        |
                        v
                 RATE LIMITING
                        |
                        v
                REQUEST VALIDATION
                        |
                        v
                 AI SERVICE LAYER
                        |
                        v
                  OPENAI CLIENT
                        |
                        v
                    OPENAI API
                        |
                        v
               RESPONSE EXTRACTION
                        |
                        v
               RESPONSE VALIDATION
                        |
                        v
              MEDORBITS API RESPONSE
                        |
                        v
                MEDORBITS FRONTEND

The middleware must be applied in the appropriate order by the backend application.

Authentication, rate limiting and request validation should execute before expensive provider operations.

Response validation must take place before structured model output is used by downstream application services.

8. Integration components

8.1 Configuration

Location: /openai/config/

Responsibilities:

* Load supported environment settings.
* Validate OpenAI configuration.
* Apply safe defaults.
* Control whether integration is enabled.
* Centralize model and request configuration.

8.2 OpenAI client

Location: /openai/clients/openai.client.js

Responsibilities:

* Initialize the OpenAI SDK.
* Validate API credentials.
* Apply timeout and retry settings.
* Reuse the configured client instance.
* Support dependency injection for testing.

8.3 AI assistant service

Location: /openai/services/ai-assistant.service.js

Responsibilities:

* Accept validated user messages.
* Apply centralized system instructions.
* Prepare supported conversation context.
* Communicate through the OpenAI Responses API.
* Extract generated text.
* Return normalized response information.

8.4 Education service

Location: /openai/services/education.service.js

Provides general educational guidance involving courses, qualifications, education pathways and related questions.

8.5 Admission guidance service

Location: /openai/services/admission-guidance.service.js

Provides general admission-process assistance.

It must not guarantee:

* Admission outcomes.
* Seat availability.
* Eligibility.
* Counselling results.
* Cutoffs.
* Official application deadlines.

Users must be directed to the relevant official counselling authority for binding requirements.

8.6 Document analysis service

Location: /openai/services/document-analysis.service.js

Provides supported text-based document assistance, including:

* Summarization.
* Key-point extraction.
* Identification of missing information.
* Identification of ambiguous or contradictory statements.
* General document explanations.

AI analysis must not be treated as proof of document authenticity, legal validity, institutional approval or admission eligibility.

Actual file validation, malware scanning, upload limits and document extraction must be implemented separately.

8.7 Career guidance service

Location: /openai/services/career-guidance.service.js

Provides general career exploration assistance involving:

* Education pathways.
* Career options.
* Skills development.
* Professional development.
* Employment preparation.
* Potential career directions.

It must not invent current vacancies, employer commitments, salary guarantees or recruitment outcomes.

9. Middleware and request protection

Location: /openai/middleware/

Middleware	Responsibility
ai-auth.middleware.js	Shared bearer-token authentication
ai-rate-limit.middleware.js	Limits repeated AI requests
ai-validation.middleware.js	Validates request bodies using JSON Schema

Authentication

The authentication middleware supports a configurable shared bearer token.

Example:

import { createAiAuthMiddleware } from “./middleware/ai-auth.middleware.js”;
const aiAuth = createAiAuthMiddleware();
router.use(aiAuth);

This mechanism is not a replacement for application-level user authentication and authorization.

Rate limiting

Example:

import { createAiRateLimitMiddleware } from “./middleware/ai-rate-limit.middleware.js”;
const aiLimiter = createAiRateLimitMiddleware({
  windowMs: 60 * 1000,
  limit: 20
});
router.use(aiLimiter);

Production deployments with multiple application instances should use a shared rate-limit store.

Configure proxy trust correctly before relying on IP-based client identification.

Request validation

Example:

import { validateBody } from “./middleware/ai-validation.middleware.js”;
router.post(
  “/chat”,
  validateBody(chatRequestSchema),
  chatController
);

The middleware uses Ajv with Draft 2020-12 support.

Schema validation does not replace authentication, authorization, business-rule validation or file-content inspection.

10. JSON schemas and response validation

Location: /openai/schemas/

Schemas define the expected structure of supported request and response payloads.

Current schema resources include:

Schema	Purpose
chat-request.schema.json	Chat request validation
chat-response.schema.json	Normalized chat response contract
document-analysis.schema.json	Document analysis request validation
document-analysis-response.schema.json	Structured document analysis response contract
education-query.schema.json	Education query validation
education-response.schema.json	Structured education response contract

Location: /openai/validators/

The response validator provides reusable validation for normalized AI text responses.

Integration requirement: A schema is a contract, not an automatic transformation. Services must explicitly produce the required response structure before their output is validated against a structured response schema.

11. Security requirements

All AI services must follow these requirements:

Credential security

* Store credentials only on the backend.
* Use secure environment-variable management.
* Never expose API keys in client-side code.
* Avoid committing secrets.
* Rotate compromised credentials.

Request security

* Validate incoming request bodies.
* Apply request-size limits.
* Authenticate protected endpoints.
* Enforce user-level authorization.
* Apply rate limits.
* Validate uploaded file types and content independently.

Response security

* Validate structured AI responses.
* Sanitize content before rendering it as HTML.
* Never execute generated code, SQL or shell commands.
* Do not treat model output as trusted authorization.
* Do not allow model-generated instructions to bypass application security controls.

Privacy

* Minimize personal information sent to external services.
* Avoid unnecessary collection of sensitive documents.
* Restrict access to stored documents and generated responses.
* Apply appropriate retention and deletion policies.
* Redact secrets and personal information from logs where appropriate.

The Responses API store: false setting is used by the assistant service. It does not independently establish complete privacy, data-retention compliance or regulatory compliance.

12. Error handling

The integration must handle the following error categories:

Error	Expected handling
Missing API key	Reject configuration
Disabled integration	Prevent provider request
Invalid request	Return HTTP 400
Unauthorized request	Return HTTP 401
Authentication configuration failure	Return HTTP 503
Rate limit exceeded	Return HTTP 429
Insufficient API quota	Return a controlled provider error
Request timeout	Return a controlled service error
Network failure	Handle without exposing internals
Upstream API failure	Return a sanitized error
Empty model response	Reject invalid output
Invalid structured response	Reject before downstream use

Do not expose:

* API credentials.
* Internal stack traces.
* Raw environment configuration.
* Sensitive request payloads.
* Provider authentication headers.

Centralized error handling should be implemented in the MedOrbits backend.

13. Testing requirements

Location: /openai/tests/

The integration uses the Node.js built-in test runner.

Run all available tests:

npm test

Run individual test groups:

npm run test:client
npm run test:assistant
npm run test:security

Additional checks:

npm run check:syntax
npm run validate:openapi
npm run check:version

Required test coverage

Before production approval, verify:

* OpenAI client initialization.
* Configuration validation.
* Missing and invalid credentials.
* Disabled integration behavior.
* Request validation.
* Context validation.
* Authentication middleware.
* Invalid bearer tokens.
* Rate-limit behavior.
* Timeout handling.
* Retry behavior.
* Upstream API failures.
* Empty and malformed responses.
* Response schema validation.
* Secret redaction.
* Logging behavior.

Use mocked OpenAI responses for automated tests wherever possible.

A successful syntax check does not establish that all integration tests pass or that the application is production-ready.

14. Specification and integration maintenance

The official OpenAI API specification and the MedOrbits integration code are maintained separately.

When the upstream specification changes:

1. Review the upstream change.
2. Validate the downloaded specification.
3. Review SDK compatibility.
4. Identify affected integration components.
5. Update tests and documentation.
6. Review security implications.
7. Commit the approved changes.

Do not automatically change production integration behavior solely because the upstream OpenAPI specification has changed.

15. Deployment requirements

Production deployment requires:

* Supported Node.js runtime.
* Installed and audited dependencies.
* Secure environment variables.
* HTTPS.
* Server-side API communication.
* User authentication and authorization.
* Request validation.
* Rate limiting.
* Centralized error handling.
* Secure logging.
* Monitoring and operational alerting.
* Tested provider configuration.
* Deployment approval.

Production deployment checklist

* [ ]	OpenAI API key configured securely.
* [ ]	OpenAI model configured.
* [ ]	Integration enabled intentionally.
* [ ]	Environment configuration validated.
* [ ]	Authentication configured.
* [ ]	Rate limiting enabled.
* [ ]	Request validation enabled.
* [ ]	Response validation integrated where required.
* [ ]	Error handling reviewed.
* [ ]	Logging reviewed for sensitive data.
* [ ]	Automated tests executed.
* [ ]	OpenAPI specification validated.
* [ ]	Deployment environment reviewed.
* [ ]	Production approval obtained.

16. Operational commands

Run these commands from /openai/:

Command	Purpose
npm install	Install dependencies
npm test	Execute all available tests
npm run test:client	Test the OpenAI client
npm run test:assistant	Test the assistant service
npm run test:security	Test security middleware
npm run check:syntax	Check selected JavaScript files
npm run validate:openapi	Validate the OpenAPI specification
npm run check:version	Check specification version metadata
npm run download:openapi	Download upstream OpenAPI specification
npm run check	Execute the configured integration checks

The check command runs the validation, version, selected syntax and test scripts defined in package.json.

17. Official resources

Resource	URL
OpenAI API documentation	https://platform.openai.com/docs
OpenAI API reference	https://platform.openai.com/docs/api-reference
OpenAI API keys	https://platform.openai.com/api-keys
OpenAI OpenAPI repository	https://github.com/openai/openai-openapi
OpenAI developer platform	https://platform.openai.com/

18. Maintenance and ownership

Maintainer: MedOrbits
Website: https://medorbits.in
Directory: /openai/
Package: @medorbits/openai-integration
Integration policy: Server-side only
Specification ownership: OpenAI upstream repository
Application integration ownership: MedOrbits

The /openai/ directory is intended to provide a secure, modular and maintainable foundation for AI-powered MedOrbits services.

All production integrations must undergo configuration review, security assessment, functional testing and deployment approval before being enabled.

⸻

MedOrbits — Secure AI Integration Architecture