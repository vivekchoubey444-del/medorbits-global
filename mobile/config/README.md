# Mobile Configuration

**Project:** MedOrbits Global  
**Version:** 3.2.2  
**Directory:** `/mobile/config`  
**Runtime:** Capacitor 7  
**Status:** Configuration documentation

—

## 1. Purpose

The `config/` directory contains application-level configuration files used by the MedOrbits Global mobile application.

It centralizes non-secret settings for:

- Application identity.
- Environment selection.
- Backend API connectivity.
- Navigation and external links.
- Feature availability.
- Authentication preferences.
- Document uploads.
- Notifications.
- Offline capabilities.
- Logging.
- Security and privacy.
- Branding.
- Android and iOS platform settings.

Configuration files must not contain passwords, API secrets, private keys, access tokens or signing credentials.

## 2. Directory Structure

```text
mobile/
└── config/
    ├── README.md
    └── mobile.example.json
```

Recommended future structure:

```text
mobile/
└── config/
    ├── README.md
    ├── mobile.example.json
    ├── environments/
    │   ├── development.example.json
    │   ├── staging.example.json
    │   └── production.example.json
    └── schemas/
        └── mobile-config.schema.json
```

Create additional files only when the application has a configuration loader and validation process capable of using them.

## 3. Configuration Files

### `mobile.example.json`

The reference configuration template for the mobile application.

It defines:

| Section | Responsibility |
|—|—|
| `application` | App identity, version and environment |
| `runtime` | Runtime and language settings |
| `api` | Backend URL and request behavior |
| `navigation` | External URL handling |
| `features` | Feature availability |
| `authentication` | Session and token preferences |
| `documents` | Document upload restrictions |
| `uploads` | Upload concurrency and timeout |
| `notifications` | In-app and push notifications |
| `offline` | Offline behavior |
| `logging` | Diagnostic logging |
| `security` | Application security requirements |
| `privacy` | Privacy and support URLs |
| `branding` | MedOrbits visual identity |
| `platforms` | Android and iOS configuration |
| `support` | Customer support information |

The file is an example configuration. It is not automatically loaded by Capacitor or Node.js.

## 4. Environment Configuration

Use separate configuration values for development, staging and production.

| Environment | Purpose |
|—|—|
| Development | Local development and debugging |
| Staging | Pre-production testing |
| Production | Public release |

Recommended environment identifiers:

```text
development
staging
production
```

### Development

Recommended API URL:

```text
https://medorbits.in/api
```

A local backend may be used during development when the device or emulator can reach it.

Do not assume that `localhost` on a physical mobile device points to the developer’s computer.

### Staging

Use a dedicated staging backend and test accounts.

Do not use real student documents or production credentials in staging unless explicitly authorized and protected.

### Production

Production must use:

- HTTPS API endpoints.
- Valid TLS certificates.
- Secure token storage.
- Production backend authorization.
- Redacted diagnostic logs.
- Verified privacy and terms URLs.
- Approved application identifiers.

Never enable development debugging settings in a production build.

## 5. Configuration Authority

The mobile project uses multiple configuration files with different responsibilities.

| File | Responsibility |
|—|—|
| `package.json` | Dependencies, scripts and runtime requirements |
| `capacitor.config.ts` | Capacitor runtime and native integration |
| `tsconfig.json` | TypeScript compiler configuration |
| `eslint.config.js` | JavaScript and TypeScript linting |
| `.env.example` | Environment variable documentation |
| `config/mobile.example.json` | Application-level configuration template |
| `manifest.json` | Custom mobile project metadata |
| `app.json` | Supplementary application metadata |

Do not duplicate platform settings unnecessarily.

`capacitor.config.ts` remains the authoritative Capacitor configuration.

`package.json` remains the dependency and script authority.

## 6. API Configuration

The API configuration identifies the backend used by the mobile application.

Example:

```json
{
  “baseUrl”: “https://medorbits.in/api”,
  “timeoutMs”: 15000
}
```

The centralized API client is:

```text
src/api-client.js
```

All application services should use this client instead of implementing separate HTTP request logic.

### API requirements

- Use HTTPS in production.
- Validate API URLs before use.
- Apply request timeouts.
- Handle network failures.
- Normalize backend errors.
- Avoid exposing authorization headers.
- Retry only operations that are safe to retry.
- Do not automatically retry application submissions or document uploads without idempotency support.

The actual API routes must match the backend implementation.

## 7. Authentication Configuration

Authentication settings describe expected application behavior.

The backend remains responsible for:

- Identity verification.
- Access-token issuance.
- Refresh-token validation.
- Session revocation.
- Role-based permissions.
- Resource ownership.
- Administrative authorization.

### Token storage

Use platform-secure storage for authentication credentials.

Recommended storage:

- iOS: Keychain.
- Android: Android Keystore-backed secure storage.

Do not store access tokens in:

- Plain local storage.
- Unencrypted JSON files.
- Browser cookies without an approved security design.
- Application logs.
- Analytics events.

The secure storage implementation must be integrated and tested separately.

## 8. Document Configuration

MedOrbits may process:

- Academic marksheets.
- Identity documents.
- Entrance examination records.
- Admission application documents.
- Certificates.
- Supporting application files.

Document configuration should define:

- Accepted file types.
- Maximum file size.
- Upload timeout.
- Private storage requirements.
- Secure download requirements.

### Security requirements

1. Validate file size on the client and server.
2. Validate actual file content on the server.
3. Scan files for malware.
4. Verify application ownership.
5. Restrict access to authorized users.
6. Avoid public document URLs.
7. Audit uploads and downloads.
8. Apply retention and deletion policies.

Client-side validation is for usability. It does not replace backend security validation.

## 9. Feature Flags

Feature flags control whether supported application functionality is available.

Examples:

```json
{
  “features”: {
    “admissions”: true,
    “applications”: true,
    “documentManagement”: true,
    “careerGuidance”: true,
    “notifications”: true,
    “payments”: false,
    “offlineMode”: false
  }
}
```

A feature flag does not implement a feature.

Before enabling a feature, verify:

- Required backend endpoints exist.
- Authentication and authorization work.
- UI workflows are implemented.
- Error handling is available.
- Security requirements are satisfied.
- Tests cover the workflow.

For sensitive or business-critical features, backend feature enforcement is also required.

## 10. Logging Configuration

Logging must support debugging without exposing private information.

Recommended rules:

- Disable verbose production logging.
- Never log access tokens.
- Never log passwords.
- Never log complete document contents.
- Redact personal information.
- Avoid logging full request or response bodies.
- Keep diagnostic events free of sensitive student data.

Production log levels should normally be `warn` or `error`.

## 11. Offline Configuration

Offline mode should remain disabled until its implementation is verified.

If introduced, it must define:

- Public content caching.
- Cache expiration.
- Authentication behavior.
- Local draft storage.
- Synchronization rules.
- Conflict resolution.
- Retry behavior.
- Data deletion.
- Encryption of sensitive local records.

Do not queue application submissions or document uploads without a reliable idempotency and synchronization design.

## 12. Branding Configuration

MedOrbits brand colors:

| Token | Hex |
|—|—|
| Forest Green | `#162D25` |
| Deep Green | `#203B30` |
| Champagne Gold | `#D6B779` |
| Warm Cream | `#F5EBD8` |
| Warm Sand | `#E8DDC9` |

Design requirements:

- Maintain strong text contrast.
- Use consistent design tokens.
- Support responsive layouts.
- Respect device accessibility settings.
- Avoid pure-white sections in the application interface.
- Keep native status bar and navigation colors consistent with the brand.

## 13. Configuration Loading

The application must explicitly load and validate its configuration.

Recommended flow:

```text
Application Startup
       |
       v
Load Environment
       |
       v
Load Configuration
       |
       v
Validate Required Values
       |
       v
Apply Safe Defaults
       |
       v
Initialize API Client
       |
       v
Initialize Application
```

Do not silently continue when mandatory production configuration is invalid.

### Important

`mobile.example.json` is a reference file.

Do not import it directly into production code unless the application has an explicit configuration-loading strategy.

For browser builds, only intentionally public configuration values should be bundled.

Never expose secrets through frontend environment variables.

## 14. Configuration Validation

Before building the application, validate:

- Application ID.
- Application version.
- Environment name.
- API base URL.
- HTTPS enforcement.
- Request timeout.
- Feature flag types.
- Platform identifiers.
- Document restrictions.
- Privacy URLs.
- Support information.
- Secure-storage requirements.

Recommended checks:

```bash
npm run check:environment
npm run typecheck
npm run lint:check
npm test
```

Run these commands from:

```text
/mobile
```

A dedicated configuration validation script should be added to the package scripts before documenting it as an available command.

## 15. Security Rules

The following values must never be committed:

```text
ACCESS_TOKEN
REFRESH_TOKEN
API_SECRET
DATABASE_URL
PRIVATE_KEY
SIGNING_KEY
KEYSTORE_PASSWORD
APPLE_CERTIFICATE_PASSWORD
PAYMENT_SECRET
```

Keep secrets in the appropriate secure environment or deployment secret manager.

Use `.gitignore` to exclude local environment files and credentials.

Keep `mobile.example.json` safe for version control by using only public, non-secret values.

## 16. Configuration Change Management

Every configuration change should be reviewed for:

- Environment compatibility.
- Backward compatibility.
- API behavior.
- Security implications.
- Privacy implications.
- Native platform compatibility.
- Mobile application version compatibility.

For production releases:

1. Review the configuration change.
2. Validate required values.
3. Run relevant tests.
4. Build the mobile application.
5. Test on physical devices.
6. Record the release configuration.
7. Keep a rollback or recovery plan.

Do not modify production configuration manually without an audit trail.

## 17. Implementation Status

| Capability | Status |
|—|—|
| Example configuration | Defined |
| Environment separation | Recommended |
| Configuration loader | Requires implementation |
| JSON schema validation | Requires implementation |
| API client | Source module defined |
| Secure token storage | Requires native integration |
| Document security | Requires backend verification |
| Push notifications | Disabled pending integration |
| Payments | Disabled pending integration |
| Offline synchronization | Disabled pending implementation |
| Production validation | Requires verification |

—

## 18. Maintenance

The configuration directory should remain limited to configuration and its supporting documentation.

Keep application business logic in `src/`, native runtime configuration in `capacitor.config.ts`, and environment-specific secrets outside version control.

**Document Owner:** MedOrbits Global Engineering  
**Document Version:** 3.2.2  
**Directory:** `/mobile/config`  
**Review Frequency:** Before each major mobile release
