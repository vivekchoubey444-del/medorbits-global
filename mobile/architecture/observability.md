# MedOrbits Global — Mobile Observability Architecture

**Document ID:** MO-MOBILE-ARCH-010  
**Project:** MedOrbits Global  
**Version:** 3.2.2  
**Runtime:** Capacitor 7  
**Platforms:** Android and iOS  
**Architecture:** Centralized Mobile Observability  
**Status:** Architecture specification

—

## 1. Purpose

This document defines the observability architecture for the MedOrbits Global mobile application.

It establishes standards for collecting, processing, monitoring and analyzing application telemetry to help engineering teams identify failures, investigate performance problems and maintain service reliability.

The observability system covers:

- Application logging.
- Error tracking.
- Crash reporting.
- Performance monitoring.
- API request monitoring.
- Network diagnostics.
- Native platform diagnostics.
- Application lifecycle events.
- Backend service health.
- Release health monitoring.
- Privacy-safe operational analytics.
- Incident investigation.

## 2. Objectives

1. Detect application failures.
2. Identify API connectivity problems.
3. Monitor application startup and responsiveness.
4. Diagnose Android and iOS native failures.
5. Detect performance regressions.
6. Monitor critical student workflows.
7. Correlate frontend and backend errors.
8. Provide actionable operational dashboards.
9. Protect user and student information.
10. Support production incident investigation.
11. Establish measurable reliability targets.
12. Avoid unnecessary collection of personal information.

## 3. Observability Principles

- Collect only telemetry required for operational purposes.
- Never log passwords, authentication tokens or private documents.
- Use structured logs rather than arbitrary console output.
- Distinguish errors from expected application states.
- Correlate related frontend and backend events.
- Use consistent timestamps and event identifiers.
- Protect telemetry transmission with HTTPS.
- Apply retention and access-control policies.
- Avoid collecting sensitive information in analytics.
- Monitor critical workflows without exposing their private content.
- Make telemetry configurable by environment.
- Ensure observability failures do not crash the application.

## 4. Observability Architecture

```text
┌────────────────────────────────────────────┐
│             MEDORBITS MOBILE APP           │
│                                            │
│ Logging | Errors | Performance | Network   │
│ Lifecycle | Native Diagnostics             │
└──────────────────────┬─────────────────────┘
                       │
                       ▼
┌────────────────────────────────────────────┐
│           TELEMETRY COLLECTION             │
│                                            │
│ Event Validation | Redaction | Sampling     │
│ Context Enrichment | Buffering              │
└──────────────────────┬─────────────────────┘
                       │
                       ▼
┌────────────────────────────────────────────┐
│          SECURE TELEMETRY TRANSPORT        │
│                                            │
│ HTTPS | Authentication | Batching           │
│ Retry Policy | Payload Limits               │
└──────────────────────┬─────────────────────┘
                       │
                       ▼
┌────────────────────────────────────────────┐
│         OBSERVABILITY BACKEND               │
│                                            │
│ Log Storage | Error Tracking                │
│ Performance Monitoring | Analytics          │
└──────────────────────┬─────────────────────┘
                       │
                       ▼
┌────────────────────────────────────────────┐
│         MONITORING AND ALERTING             │
│                                            │
│ Dashboards | Alerts | Incident Reports      │
│ Release Health | Reliability Metrics        │
└────────────────────────────────────────────┘
```

This is the target architecture. No external observability provider is assumed to be installed or configured.

## 5. Observability Layers

### 5.1 Application Layer

Monitors application behavior:

- Application startup.
- Screen transitions.
- Feature initialization.
- User-visible errors.
- Form validation failures.
- Notification handling.
- Application lifecycle.
- Unexpected JavaScript exceptions.

### 5.2 API Layer

Monitors communication with the backend:

- Request duration.
- HTTP status codes.
- Network failures.
- Timeout frequency.
- API availability.
- Retry attempts.
- Response parsing failures.
- Request correlation identifiers.

Request and response bodies must not be captured by default.

### 5.3 Native Layer

Monitors platform-specific behavior:

- Android crashes.
- iOS crashes.
- Native plugin errors.
- Permission failures.
- Push registration failures.
- Native lifecycle events.
- Device compatibility issues.

### 5.4 Backend Layer

Backend observability should monitor:

- API availability.
- Database health.
- Authentication failures.
- Application service errors.
- Document processing failures.
- Notification delivery.
- Queue processing.
- Storage availability.
- External provider failures.

Mobile telemetry must not replace backend monitoring.

## 6. Telemetry Categories

| Category | Purpose |
|—|—|
| Logs | Record operational events |
| Errors | Identify application failures |
| Crashes | Detect fatal failures |
| Performance | Measure responsiveness |
| Network | Diagnose connectivity |
| API | Monitor backend communication |
| Lifecycle | Track application state |
| Security | Detect relevant security events |
| Analytics | Understand approved product usage |

Security audit events should be maintained through appropriate backend audit systems rather than relying solely on mobile telemetry.

## 7. Structured Logging

Application logs should use a consistent structured format.

Recommended event structure:

```json
{
  “timestamp”: “2026-12-18T12:00:00.000Z”,
  “level”: “error”,
  “event”: “api.request.failed”,
  “message”: “The API request failed.”,
  “environment”: “production”,
  “appVersion”: “3.2.2”,
  “platform”: “android”,
  “requestId”: “req-example-001”,
  “errorCode”: “NETWORK_TIMEOUT”
}
```

This is an illustrative schema.

### Required fields

| Field | Description |
|—|—|
| timestamp | Event time in UTC |
| level | Log severity |
| event | Stable event identifier |
| message | Sanitized description |
| environment | Deployment environment |
| appVersion | Application version |
| platform | Android, iOS or web |
| requestId | Optional correlation identifier |
| errorCode | Optional normalized error code |

### Log levels

| Level | Usage |
|—|—|
| debug | Development diagnostics |
| info | Important operational events |
| warn | Recoverable issues |
| error | Failed operations |
| fatal | Critical application failures |

Production logging should normally use `warn` and `error`, with carefully approved operational `info` events.

## 8. Logging Rules

### Allowed

- Application startup completed.
- API request timed out.
- Native plugin initialization failed.
- Notification registration failed.
- Document upload failed, without document content.
- Application configuration invalid.
- Unsupported platform feature detected.

### Prohibited

- Passwords.
- Access tokens.
- Refresh tokens.
- API keys.
- OTP values.
- Payment credentials.
- Identity document numbers.
- Full student records.
- Private document contents.
- Private document URLs.
- Sensitive health information.
- Unredacted request or response bodies.

Logs must be sanitized before storage or transmission.

## 9. Error Tracking

Error tracking should capture enough context to diagnose a failure without collecting unnecessary user data.

Recommended error categories:

- JavaScript runtime errors.
- Unhandled promise rejections.
- API errors.
- Network errors.
- Configuration errors.
- Native plugin errors.
- Navigation errors.
- File handling errors.
- Authentication integration errors.

### Error record

```json
{
  “event”: “application.error”,
  “errorCode”: “API_REQUEST_FAILED”,
  “message”: “A service request could not be completed.”,
  “appVersion”: “3.2.2”,
  “platform”: “ios”,
  “environment”: “production”,
  “requestId”: “req-example-002”,
  “recoverable”: true
}
```

Stack traces may be collected for debugging when they are sanitized and access-controlled.

Do not attach sensitive application state to error reports.

## 10. Crash Reporting

Crash reporting should cover:

- Fatal JavaScript errors.
- Android native crashes.
- iOS native crashes.
- Out-of-memory failures where supported.
- Native plugin crashes.
- Startup crashes.
- Release-specific crash regressions.

Crash reporting requires platform-specific SDK integration.

Requirements:

- Upload appropriate source maps or symbol files.
- Preserve release and build identifiers.
- Use privacy-safe crash context.
- Configure data retention.
- Restrict crash-report access.
- Test crash reporting in non-production environments.
- Avoid deliberately crashing production devices for validation.

Crash reporting remains unconfigured until a provider is selected and reviewed.

## 11. Performance Monitoring

Monitor application responsiveness and critical operation duration.

### Application performance metrics

| Metric | Purpose |
|—|—|
| Cold startup duration | Initial application launch |
| Warm startup duration | Application resume |
| Screen load duration | Screen responsiveness |
| API latency | Backend response time |
| API timeout rate | Request reliability |
| JavaScript error rate | Runtime stability |
| Crash-free sessions | Application stability |
| Upload duration | Document workflow performance |
| Memory pressure | Resource utilization |
| Network failure rate | Connectivity reliability |

### Proposed performance targets

These are initial engineering targets, not measured service levels.

| Metric | Proposed target |
|—|—:|
| Cold startup | Under 3 seconds |
| Warm resume | Under 1.5 seconds |
| Typical API request | Under 2 seconds |
| Search response | Under 3 seconds |
| Crash-free sessions | At least 99.5% |
| Critical screen render | Under 2 seconds |

Targets should be refined using real-device measurements and backend performance data.

## 12. API Observability

The centralized API client at:

```text
src/api-client.js
```

should be the primary instrumentation point for HTTP requests.

Recommended telemetry:

- Request method.
- Approved API route template.
- Request duration.
- HTTP status.
- Error classification.
- Timeout occurrence.
- Retry count.
- Correlation identifier.
- Network type where available and permitted.

Do not log query parameters if they can contain personal or confidential information.

### Request correlation

Recommended flow:

```text
Mobile Request
      |
      ▼
Generate / Attach Request ID
      |
      ▼
Send Request Header
      |
      ▼
Backend Receives Request
      |
      ▼
Backend Logs Correlation ID
      |
      ▼
Backend Response
      |
      ▼
Mobile Records Sanitized Result
```

The backend must validate and propagate correlation identifiers according to its own logging policy.

A correlation identifier is not an authentication credential.

## 13. Network Observability

Network diagnostics should distinguish:

- Device offline.
- Wi-Fi connectivity.
- Cellular connectivity.
- DNS failure.
- TLS failure.
- Backend unavailable.
- Request timeout.
- Request aborted.
- Server-side error.

The existing helper:

```text
src/network.js
```

provides basic network status and API reachability functionality.

Additional telemetry should be added without treating `navigator.onLine` as proof that the backend is reachable.

Avoid collecting precise location or unnecessary network identifiers.

## 14. Application Lifecycle Monitoring

Recommended lifecycle events:

```text
app.started
app.foregrounded
app.backgrounded
app.resumed
app.terminated
app.session.started
app.session.ended
```

Lifecycle instrumentation should support:

- Startup diagnosis.
- Session reliability.
- Background and resume issues.
- Native plugin lifecycle failures.
- Unexpected application termination.

Not every lifecycle event can be reliably observed on every platform. Termination events in particular should not be treated as guaranteed.

## 15. Critical Workflow Monitoring

Monitor the operational outcome of important workflows without recording private content.

| Workflow | Observable events |
|—|—|
| Authentication | Request outcome, duration, error category |
| Admissions | Eligibility request outcome |
| Applications | Submission outcome and processing status |
| Documents | Upload result and processing duration |
| Counselling | Booking request outcome |
| Notifications | Registration and delivery status |
| Careers | Search request outcome |
| Recruitment | Application request outcome |
| Support | Ticket creation outcome |

The mobile client should not report a successful business operation until the backend confirms success.

## 16. Privacy and Data Protection

Observability must follow data minimization principles.

### Data classification

| Data | Telemetry policy |
|—|—|
| Application version | Allowed |
| Platform type | Allowed |
| Error category | Allowed |
| Request duration | Allowed |
| HTTP status | Allowed |
| Request correlation ID | Allowed |
| Anonymous diagnostic identifier | Conditional |
| User account ID | Avoid by default |
| Student profile | Prohibited |
| Identity documents | Prohibited |
| Medical records | Prohibited |
| Authentication credentials | Prohibited |
| Payment credentials | Prohibited |

### Privacy requirements

- Document the purpose of telemetry collection.
- Disclose relevant third-party providers.
- Review consent requirements.
- Define retention periods.
- Restrict access to diagnostic information.
- Provide appropriate deletion processes.
- Avoid collecting unnecessary device identifiers.
- Review cross-border data transfers where applicable.

This architecture does not establish legal or regulatory compliance.

## 17. Telemetry Sampling

Sampling may be used to control telemetry volume.

Recommended principles:

- Capture critical errors at high priority.
- Preserve important crash reports.
- Sample routine performance events.
- Avoid sampling away security-critical backend audit events.
- Apply consistent sampling rules.
- Keep sampling configuration environment-specific.

Sampling percentages should be selected after observing real traffic and storage costs.

## 18. Telemetry Transport

Telemetry transport should use:

- HTTPS.
- Bounded payload sizes.
- Request timeouts.
- Controlled batching.
- Retry limits.
- Secure endpoint authentication where required.
- Payload validation.
- Redaction before transmission.

Telemetry failures must not block normal application operations.

Do not automatically retry unlimited telemetry requests.

## 19. Offline Telemetry

When the device is offline:

- Avoid blocking the user interface.
- Retain only a limited number of approved diagnostic events if necessary.
- Exclude credentials and sensitive data.
- Apply size and age limits.
- Delete expired telemetry.
- Upload only after connectivity is restored.
- Avoid creating a persistent sensitive-data queue.

Offline telemetry buffering is not currently implemented.

## 20. Monitoring Dashboards

Recommended dashboards:

### 20.1 Application Health

- Active application versions.
- Startup duration.
- Crash-free sessions.
- JavaScript error rate.
- Native crash rate.
- Release health.

### 20.2 API Health

- Request volume.
- API latency.
- Error rate.
- Timeout rate.
- Backend availability.
- Endpoint performance.

### 20.3 Workflow Health

- Application submission failures.
- Document upload failures.
- Authentication failures.
- Counselling request failures.
- Notification registration failures.

### 20.4 Platform Health

- Android error rate.
- iOS error rate.
- OS version distribution.
- Device compatibility issues.
- Native plugin errors.

Dashboards should display aggregated operational metrics, not private student information.

## 21. Alerting Strategy

Recommended alerts:

| Alert | Trigger |
|—|—|
| API availability | Backend availability below agreed threshold |
| API error spike | Error rate exceeds baseline |
| Startup regression | Startup duration increases materially |
| Crash spike | Crash rate exceeds release threshold |
| Upload failures | Document upload failure rate increases |
| Authentication failures | Unexpected failure spike |
| Push registration failures | Registration failure rate increases |
| Telemetry ingestion failure | Monitoring pipeline unavailable |

Alert thresholds must be based on measured baselines and service-level objectives.

Alerts should include:

- Severity.
- Affected service.
- Time window.
- Relevant release.
- Correlation identifiers where safe.
- Runbook reference.
- Responsible team.

## 22. Environment Configuration

Recommended configuration:

| Environment | Logging | Error Tracking | Performance |
|—|—|—|—|
| Development | Debug | Enabled | Detailed |
| Test | Info | Enabled | Standard |
| Staging | Info | Enabled | Standard |
| Production | Warn/Error | Enabled after approval | Sampled |

Production diagnostics must never expose internal credentials or confidential records.

Configuration should be controlled through the approved application configuration system.

Do not bundle provider secrets or private API credentials into the mobile application.

## 23. Release Health Monitoring

Each release should be identifiable by:

- Application version.
- Build number.
- Platform.
- Environment.
- Release identifier.
- Source revision where available.

Recommended release checks:

1. Compare crash rates against the previous release.
2. Monitor startup performance.
3. Monitor API failures.
4. Monitor critical workflow failures.
5. Review native platform issues.
6. Check telemetry ingestion.
7. Review user-impacting incidents.
8. Decide whether rollout should continue.

A mobile release cannot be rolled back in the same manner as a backend deployment. Use phased rollout, feature flags and corrective releases.

## 24. Incident Response

Recommended incident workflow:

```text
Alert Triggered
      |
      ▼
Incident Classification
      |
      ▼
Impact Assessment
      |
      ▼
Identify Affected Release / Service
      |
      ▼
Investigate Correlated Events
      |
      ▼
Mitigation
      |
      ▼
Recovery Verification
      |
      ▼
Incident Report
      |
      ▼
Preventive Actions
```

Incident records should include:

- Incident ID.
- Severity.
- Start and resolution time.
- Affected services.
- Affected release.
- User impact.
- Root cause.
- Mitigation.
- Corrective actions.
- Follow-up owner.

Do not include unnecessary personal or confidential information in incident reports.

## 25. Testing Requirements

### Unit tests

- Log-level filtering.
- Event schema validation.
- Sensitive-data redaction.
- Error normalization.
- Sampling behavior.
- Configuration handling.
- Payload size limits.

### Integration tests

- API correlation IDs.
- Telemetry transport.
- Network failure handling.
- Retry limits.
- Offline buffering.
- Backend ingestion.
- Release metadata.

### Native tests

- Android crash reporting.
- iOS crash reporting.
- Native plugin failures.
- Application lifecycle.
- Permission failures.
- Release symbolication.

### Privacy tests

- Token redaction.
- Request-body exclusion.
- Document URL exclusion.
- Personal data filtering.
- Analytics consent behavior.
- Retention and deletion.

## 26. Recommended Project Structure

```text
mobile/
├── src/
│   ├── observability/
│   │   ├── index.js
│   │   ├── logger.js
│   │   ├── error-reporter.js
│   │   ├── performance.js
│   │   ├── network-monitor.js
│   │   ├── telemetry-client.js
│   │   ├── redaction.js
│   │   ├── event-schema.js
│   │   └── constants.js
│   │
│   └── api-client.js
│
├── tests/
│   └── observability/
│       ├── logger.test.mjs
│       ├── redaction.test.mjs
│       ├── telemetry-client.test.mjs
│       └── performance.test.mjs
│
└── docs/
    └── observability/
        ├── dashboard-specification.md
        ├── alerting-policy.md
        └── incident-runbook.md
```

This is a proposed structure. The observability modules and tests must be implemented before the corresponding capabilities are considered available.

## 27. Provider Selection

Possible provider categories:

| Capability | Integration option |
|—|—|
| Crash reporting | Sentry or Firebase Crashlytics |
| Performance monitoring | Firebase Performance or Sentry |
| Analytics | Privacy-reviewed analytics provider |
| Backend logs | Centralized backend logging platform |
| Metrics | Prometheus-compatible monitoring |
| Dashboards | Grafana or provider dashboards |
| Error aggregation | Sentry or equivalent |

Provider selection must consider:

- Android and iOS support.
- Capacitor 7 compatibility.
- Data residency.
- Privacy terms.
- Retention controls.
- SDK permissions.
- Network overhead.
- Cost.
- Export and deletion capabilities.
- Security review.

No provider should be treated as approved solely because it appears in this document.

## 28. Reliability Objectives

Initial objectives for evaluation:

| Indicator | Proposed objective |
|—|—:|
| Crash-free sessions | ≥ 99.5% |
| API availability | ≥ 99.9% |
| Critical workflow success | ≥ 99% |
| Telemetry ingestion availability | ≥ 99% |
| Critical alert acknowledgement | Within agreed incident SLA |

These are proposed targets, not measured results or contractual SLAs.

Each objective should have a defined measurement window, data source, exclusions and accountable owner.

## 29. Implementation Roadmap

### Phase 1 — Observability Foundation

- Define telemetry schema.
- Implement structured logger.
- Implement sensitive-data redaction.
- Normalize application errors.
- Add request correlation support.

### Phase 2 — API and Performance Monitoring

- Instrument centralized API client.
- Capture request duration.
- Capture safe error metadata.
- Measure startup and screen performance.
- Monitor network connectivity.

### Phase 3 — Error and Crash Reporting

- Select provider.
- Complete privacy and security review.
- Integrate Android reporting.
- Integrate iOS reporting.
- Configure source maps and symbolication.

### Phase 4 — Monitoring Operations

- Build operational dashboards.
- Configure alert thresholds.
- Define incident runbooks.
- Establish release health checks.
- Review telemetry retention.

### Phase 5 — Production Optimization

- Tune event sampling.
- Review storage and ingestion costs.
- Validate privacy controls.
- Measure reliability objectives.
- Conduct incident simulations.

## 30. Implementation Checklist

### Foundation

- [ ] Telemetry schema approved.
- [ ] Structured logger implemented.
- [ ] Log levels configured.
- [ ] Error normalization implemented.
- [ ] Sensitive-data redaction tested.
- [ ] Environment configuration verified.

### API and Performance

- [ ] API correlation IDs implemented.
- [ ] Request duration instrumentation implemented.
- [ ] Timeout metrics implemented.
- [ ] Startup metrics implemented.
- [ ] Network diagnostics implemented.

### Crash Reporting

- [ ] Provider selected.
- [ ] Privacy review completed.
- [ ] Android integration completed.
- [ ] iOS integration completed.
- [ ] Source maps configured.
- [ ] Native symbols configured.

### Operations

- [ ] Dashboards configured.
- [ ] Alert thresholds approved.
- [ ] Incident runbooks prepared.
- [ ] Retention policy approved.
- [ ] Release health monitoring enabled.

### Security and Privacy

- [ ] Credentials excluded from telemetry.
- [ ] Private document data excluded.
- [ ] User identifiers minimized.
- [ ] Provider access restricted.
- [ ] Data deletion process reviewed.
- [ ] Consent requirements reviewed.

## 31. Current Implementation Status

| Capability | Status |
|—|—|
| Observability architecture | Defined |
| Centralized API client | Source module defined |
| Basic network helper | Source module defined |
| Structured logging | Pending |
| Sensitive-data redaction | Pending |
| Error reporting | Pending |
| Crash reporting | Not configured |
| Performance monitoring | Pending |
| Request correlation | Pending |
| Telemetry transport | Pending |
| Dashboards | Pending |
| Alerting | Pending |
| Incident runbooks | Pending |
| Provider selection | Pending |
| Production monitoring | Not verified |

## 32. Governance

All observability changes must:

1. Follow the approved telemetry schema.
2. Exclude credentials and sensitive records.
3. Use approved data collection purposes.
4. Preserve application responsiveness.
5. Use secure telemetry transport.
6. Apply retention and access controls.
7. Include privacy and security testing.
8. Support release-level diagnosis.
9. Maintain operational documentation.
10. Receive engineering approval before production deployment.

—

**Document Owner:** MedOrbits Global Engineering  
**Document:** Mobile Observability Architecture  
**Version:** 3.2.2  
**Status:** Architecture specification  
**Security Classification:** Internal
