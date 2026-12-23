<!—
===============================================================================
MEDORBITS
ENGINEERING CHANGE MANAGEMENT
PULL REQUEST & TECHNICAL REVIEW STANDARD
===============================================================================

DOCUMENT CONTROL
-——————————————————————————
Document ID           : MO-GOV-PR-001
Document Version      : 5.0.0
Document Status       : PROPOSED TEMPLATE - REPOSITORY APPROVAL REQUIRED
Document Classification: INTERNAL | ENGINEERING GOVERNANCE
Policy Owner          : MedOrbits Engineering
Applies To            : Contributors, Maintainers and Authorized Reviewers
Review Domains        : Engineering | Security | Quality | Privacy | Governance
Repository            : https://github.com/vivekchoubey444-del/MedOrbits
Website               : https://medorbits.in
Effective Date        : Upon formal adoption
Review Cycle          : Annual and following material governance changes
Last Updated          : 2026-12-22

IMPORTANT
-——————————————————————————
This template is a review and documentation standard. It does not independently
enforce branch protection, approvals, CI requirements, deployment permissions,
production change authorization, or repository access controls.

A checklist entry is not evidence that an action was completed. Evidence must
be supplied where applicable.

===============================================================================
END OF DOCUMENT CONTROL
===============================================================================
—>

# MEDORBITS

## Pull Request & Engineering Change Review

**ENGINEERING GOVERNANCE | QUALITY ASSURANCE | SECURITY | RELEASE CONTROL**

| Document attribute | Details |
|—|—|
| Policy reference | `MO-GOV-PR-001` |
| Template version | `5.0.0` |
| Classification | Internal — Engineering Governance |
| Policy owner | MedOrbits Engineering |
| Applies to | Contributors, maintainers and authorized reviewers |
| Review domains | Engineering, Security, Quality, Privacy and Governance |
| Repository | [MedOrbits GitHub](https://github.com/vivekchoubey444-del/MedOrbits) |
| Official website | [medorbits.in](https://medorbits.in) |
| Effective date | Upon formal adoption |
| Review cycle | Annual and following material governance changes |
| Status | Proposed — repository approval required |

—

## SUBMISSION CONTROL NOTICE

Before requesting review, the author must:

1. Complete all sections applicable to the proposed change.
2. Replace placeholders with accurate implementation details.
3. Remove irrelevant instructional content where appropriate.
4. Report only tests and validations that were actually executed.
5. Disclose failed, skipped, unavailable and incomplete checks.
6. Identify known limitations, technical debt and outstanding risks.
7. Disclose breaking changes and migration requirements.
8. Avoid committing credentials, private keys or confidential personal information.
9. Provide sufficient evidence to support the requested review.
10. Identify affected services, components and dependencies.
11. Document any required configuration or environment changes.
12. Identify rollback or recovery requirements for material changes.
13. Request the appropriate reviewers for the change’s risk classification.
14. Ensure the implementation is ready for the applicable review process.

**Submission integrity:** A configured workflow, an expected result, a successful local command, or a checked checklist item does not establish that a separate CI or production validation has passed.

Incomplete submissions may be returned for clarification.

**Review authority:** The applicable repository protection rules, required approvals and authorized maintainer decisions remain authoritative.

—

# 01. CHANGE REQUEST IDENTIFICATION

## 1.1 Pull request information

| Field | Author entry |
|—|—|
| Pull request title | <!— Descriptive title —> |
| Pull request number | <!— GitHub PR number —> |
| Author | <!— GitHub username —> |
| Author team | <!— Team or department, if applicable —> |
| Source branch | <!— feature/fix branch —> |
| Target branch | <!— main / develop / release —> |
| Related milestone | <!— Milestone, if applicable —> |
| Target release | <!— Release version, if applicable —> |
| Submission date | <!— YYYY-MM-DD —> |
| Related commit SHA | <!— Commit SHA —> |
| Change request reference | <!— Reference, if applicable —> |

## 1.2 Executive change summary

**What does this change deliver?**

<!— Explain the implementation, problem addressed and intended outcome. —>

**Why is the change necessary?**

<!— Describe the requirement, defect, risk or business need. —>

**Expected result**

<!— State the observable outcome after successful integration. —>

**Affected users or systems**

<!— Identify affected users, services, modules, APIs or workflows. —>

## 1.3 Change classification

Select all applicable categories.

- [ ] New feature
- [ ] Bug fix
- [ ] Critical bug fix
- [ ] Security remediation
- [ ] Performance optimization
- [ ] Refactoring
- [ ] UI/UX improvement
- [ ] Accessibility improvement
- [ ] Documentation
- [ ] Dependency update
- [ ] Database/schema/migration change
- [ ] API/backend change
- [ ] Frontend change
- [ ] CI/CD or deployment change
- [ ] Infrastructure change
- [ ] Configuration change
- [ ] Repository governance change
- [ ] Test coverage improvement
- [ ] Breaking change
- [ ] Revert
- [ ] Emergency change
- [ ] Other

## 1.4 Change risk classification

Select the highest reasonably applicable risk level.

| Level | Classification | Description |
|—|—|—|
| L1 | Low | Isolated change with limited impact and straightforward rollback |
| L2 | Medium | Multiple components or workflows affected |
| L3 | High | Critical functionality, data, authentication, integrations or infrastructure affected |
| L4 | Critical | Potential major security compromise, data integrity failure or significant service disruption |

**Selected classification:** <!— L1 / L2 / L3 / L4 —>

**Risk justification:**

<!— Explain affected assets, scope, potential impact and mitigation. —>

**Risk assessment owner:**

**Required reviewer expertise:**

<!— Security, database, infrastructure, frontend, backend, privacy, etc. —>

—

# 02. REQUIREMENT TRACEABILITY

## 2.1 Related records

- Closes #
- Fixes #
- Resolves #
- Related issue:
- Related discussion:
- Related project task:
- Related incident:
- Related security advisory:
- Related change request:
- Related release:
- Related documentation:

## 2.2 Requirement coverage

| Requirement ID | Requirement or acceptance criterion | Implementation reference | Status |
|—|—|—|—|
| REQ-01 | <!— Requirement —> | <!— File/module —> | <!— Complete / Partial / Pending —> |
| REQ-02 | <!— Requirement —> | <!— File/module —> | <!— Complete / Partial / Pending —> |

## 2.3 Acceptance criteria

- [ ] Functional requirements addressed.
- [ ] Relevant non-functional requirements considered.
- [ ] Acceptance criteria are verifiable.
- [ ] Requirements are traceable to implementation.
- [ ] Known exclusions are documented.
- [ ] Outstanding requirements are identified.
- [ ] Relevant regression scenarios are considered.
- [ ] Dependencies and assumptions are documented.

**Traceability notes:**

<!— Explain incomplete requirements, dependencies or deviations. —>

## 2.4 Scope boundaries

**Included in this change:**

<!— Identify work covered by this PR. —>

**Excluded from this change:**

<!— Identify intentionally deferred work. —>

**Related follow-up work:**

<!— Link related issues or tasks. —>

—

# 03. IMPLEMENTATION AND ARCHITECTURE REVIEW

## 3.1 Files and components affected

| File / Directory / Module | Change type | Technical purpose | Impact |
|—|—|—|—|
| <!— Path —> | <!— Added / Modified / Removed —> | <!— Purpose —> | <!— Scope —> |
| <!— Path —> | <!— Added / Modified / Removed —> | <!— Purpose —> | <!— Scope —> |

## 3.2 Implementation summary

**Core implementation:**

<!— Explain what was implemented. —>

**Architecture and design decisions:**

<!— Explain material architectural decisions. —>

**New modules, services or components:**

<!— List additions or N/A. —>

**Removed or deprecated functionality:**

<!— List removals or N/A. —>

**Implementation assumptions:**

<!— Document material assumptions. —>

## 3.3 Technical impact

- [ ] No architectural changes.
- [ ] Existing architecture modified.
- [ ] New module or service introduced.
- [ ] Existing service modified.
- [ ] Shared component or utility modified.
- [ ] External dependency introduced.
- [ ] Existing dependency removed.
- [ ] Data flow modified.
- [ ] Authentication or authorization flow modified.
- [ ] Background processing or scheduled jobs modified.
- [ ] Event processing modified.
- [ ] Logging or monitoring modified.
- [ ] Infrastructure or deployment architecture modified.
- [ ] Other.

**Technical explanation:**

<!— Describe the relevant implementation impact. —>

## 3.4 API and interface compatibility

- [ ] No API or interface changes.
- [ ] Backward-compatible changes.
- [ ] New API endpoint or interface.
- [ ] Existing API behavior modified.
- [ ] Breaking API/interface change.
- [ ] Internal-only change.
- [ ] Event or message contract changed.

| Interface / Endpoint | Previous behavior | New behavior | Compatibility |
|—|—|—|—|
| <!— Endpoint —> | <!— Existing —> | <!— Proposed —> | <!— Compatible / Breaking —> |

**Contract changes:**

<!— Document request, response, event or interface changes. —>

**Compatibility considerations:**

<!— Document affected clients and services. —>

## 3.5 Code quality and maintainability

- [ ] Naming conventions followed.
- [ ] Existing project conventions followed.
- [ ] Functions and modules have clear responsibilities.
- [ ] Duplicate logic avoided or justified.
- [ ] Error handling is appropriate.
- [ ] Resource cleanup is handled.
- [ ] Unnecessary complexity avoided.
- [ ] Public interfaces are documented.
- [ ] No unrelated changes included.
- [ ] No temporary debugging code remains.
- [ ] No dead or unreachable code introduced without justification.

**Maintainability notes:**

<!— Describe relevant trade-offs or known limitations. —>

—

# 04. TESTING AND VALIDATION EVIDENCE

**Evidence requirement:** Only checks actually executed may be marked complete.

A test result must identify the environment, command or workflow, execution outcome and relevant evidence reference.

## 4.1 Validation checklist

### Automated testing

- [ ] Unit tests added or updated.
- [ ] Unit tests executed.
- [ ] Integration tests added or updated.
- [ ] Integration tests executed.
- [ ] End-to-end tests added or updated.
- [ ] End-to-end tests executed.
- [ ] Regression tests added or updated.
- [ ] Regression tests executed.
- [ ] Negative and failure-path tests considered.

### Code quality

- [ ] Linting completed.
- [ ] Formatting checked.
- [ ] Type checking completed, if configured.
- [ ] Build completed.
- [ ] Static analysis completed, if applicable.
- [ ] CodeQL analysis completed, if applicable.
- [ ] Repository-specific validation completed.

### Data and interface validation

- [ ] JSON/schema validation completed.
- [ ] API validation completed.
- [ ] Database validation completed.
- [ ] Migration validation completed, if applicable.
- [ ] Repository validation completed.
- [ ] Dependency validation completed.

### Security and operational validation

- [ ] Security scanning completed.
- [ ] Dependency audit completed.
- [ ] Secret scanning completed, if applicable.
- [ ] Manual testing completed.
- [ ] Deployment validation completed, if applicable.
- [ ] Health checks completed, if applicable.
- [ ] Monitoring implications reviewed.
- [ ] Not applicable — explanation provided.

## 4.2 Commands actually executed

Record exact commands. Remove examples that were not executed.

```bash
# Examples only - replace with commands actually executed.

npm ci
npm test
npm run lint
npm run build
```

**Additional commands:**

```bash
# Add exact commands and their purpose.
```

## 4.3 Validation results

| Validation | Result | Evidence / Reference |
|—|—|—|
| Unit tests | <!— Passed / Failed / Skipped / N/A —> | <!— Link or log —> |
| Integration tests | <!— Result —> | <!— Evidence —> |
| E2E tests | <!— Result —> | <!— Evidence —> |
| Regression tests | <!— Result —> | <!— Evidence —> |
| Lint | <!— Result —> | <!— Evidence —> |
| Formatting | <!— Result —> | <!— Evidence —> |
| Type checking | <!— Result —> | <!— Evidence —> |
| Build | <!— Result —> | <!— Evidence —> |
| Security scan | <!— Result —> | <!— Evidence —> |
| Dependency audit | <!— Result —> | <!— Evidence —> |
| Database validation | <!— Result —> | <!— Evidence —> |
| Repository validation | <!— Result —> | <!— Evidence —> |

**Test summary:**

**Passed checks:**

**Failed checks:**

**Skipped checks:**

**Warnings:**

**Evidence references:**

- CI workflow run:
- Test report:
- Build artifact or log:
- Security report:
- Additional evidence:

## 4.4 Test environment

| Environment attribute | Value |
|—|—|
| Operating system | <!— Version —> |
| Runtime | <!— Node/Python/etc. —> |
| Runtime version | <!— Exact version —> |
| Package manager | <!— npm/pnpm/yarn —> |
| Package manager version | <!— Exact version —> |
| Database | <!— Engine/version or N/A —> |
| Browser/device | <!— Version or N/A —> |
| Environment type | <!— Local / CI / Staging / Other —> |
| Test execution date | <!— YYYY-MM-DD —> |

## 4.5 Validation limitations

<!— Identify mocked services, unavailable dependencies, incomplete coverage,
environment restrictions and checks that remain outstanding. —>

## 4.6 CI verification

- [ ] Required CI workflows passed.
- [ ] Required CI workflows failed.
- [ ] Required CI workflows are still running.
- [ ] Required CI workflows were skipped.
- [ ] No CI workflow is configured for this change.
- [ ] Not applicable — explanation provided.

**Workflow run reference:**

**Commit SHA tested:**

**Required checks not completed:**

**CI limitations:**

—

# 05. SECURITY AND PRIVACY ASSESSMENT

**Applicability:** Required for changes involving authentication, authorization, personal information, documents, APIs, payments, integrations, infrastructure, dependencies or deployment.

## 5.1 Security review

- [ ] No credentials or private keys committed.
- [ ] Authentication controls reviewed.
- [ ] Authorization and role permissions reviewed.
- [ ] Input validation reviewed.
- [ ] Output encoding and handling reviewed.
- [ ] SQL injection and query safety considered.
- [ ] Cross-site scripting risks considered.
- [ ] CSRF protection considered.
- [ ] Sensitive information exposure considered.
- [ ] Logging does not expose credentials or personal information.
- [ ] File upload and document access controls reviewed.
- [ ] Rate limiting and abuse protection reviewed.
- [ ] Dependency and supply-chain implications reviewed.
- [ ] Privilege escalation risks considered.
- [ ] Security headers and transport security considered.
- [ ] Error handling does not disclose sensitive internals.
- [ ] No unauthorized external data transmission introduced.
- [ ] Applicable SECURITY.md requirements reviewed.
- [ ] Threat model considered for material changes.
- [ ] Not applicable — explanation provided.

## 5.2 Privacy review

- [ ] No new personal data collected.
- [ ] Data collection purpose documented, if changed.
- [ ] Data access limited to authorized roles.
- [ ] Data retention implications reviewed.
- [ ] Data deletion implications reviewed.
- [ ] Sensitive information excluded from test fixtures.
- [ ] Third-party data sharing reviewed.
- [ ] User consent and notice implications reviewed, if applicable.
- [ ] Data minimization considered.
- [ ] Not applicable — explanation provided.

## 5.3 Security impact declaration

**Security considerations:**

**New attack surface or permissions introduced:**

**Sensitive information involved:**

**Threats considered:**

**Mitigation or compensating controls:**

**Security review reference:**

**Outstanding security concerns:**

## 5.4 Security finding disposition

| Finding ID | Severity | Description | Disposition | Reference |
|—|—|—|—|—|
| <!— ID —> | <!— Severity —> | <!— Description —> | <!— Fixed / Accepted / Pending —> | <!— Reference —> |

<!— Do not expose exploitable details or sensitive vulnerability information
in public PR descriptions. Use approved private reporting channels where needed. —>

—

# 06. DATABASE, SCHEMA AND DATA INTEGRITY

Complete this section when database structures, migrations, queries, stored data, transactions or data-processing logic change.

## 6.1 Database change classification

- [ ] No database changes.
- [ ] New table or collection.
- [ ] Existing table or collection modified.
- [ ] Column or field added.
- [ ] Column or field removed.
- [ ] Column or field type changed.
- [ ] Index or constraint changed.
- [ ] Migration added or updated.
- [ ] Query or transaction logic changed.
- [ ] Data transformation or backfill added.
- [ ] Seed or fixture data changed.
- [ ] Database access or permissions changed.
- [ ] Backup or retention behavior changed.

## 6.2 Database validation

- [ ] Migration syntax reviewed.
- [ ] Migration tested in a suitable environment.
- [ ] Rollback strategy documented.
- [ ] Existing data compatibility reviewed.
- [ ] Data loss risks considered.
- [ ] Indexes and constraints reviewed.
- [ ] Transaction integrity reviewed.
- [ ] Backup and recovery implications considered.
- [ ] Referential integrity reviewed.
- [ ] Concurrent access implications considered.
- [ ] Query performance considered.
- [ ] Locking and downtime implications considered.
- [ ] Not applicable — explanation provided.

## 6.3 Migration record

| Attribute | Details |
|—|—|
| Database engine | <!— Engine —> |
| Database version | <!— Version —> |
| Migration files | <!— Paths —> |
| Execution order | <!— Order —> |
| Rollback procedure | <!— Procedure —> |
| Data compatibility | <!— Assessment —> |
| Downtime implications | <!— Assessment —> |
| Locking implications | <!— Assessment —> |

**Data integrity considerations:**

<!— Describe consistency, constraints, transactions and backfills. —>

## 6.4 Data protection

- [ ] No production data copied into development fixtures.
- [ ] No actual personal data included in test records.
- [ ] Data access permissions reviewed.
- [ ] Sensitive fields protected appropriately.
- [ ] Data migration minimizes exposure.
- [ ] Retention and deletion implications reviewed.
- [ ] Not applicable — explanation provided.

—

# 07. USER EXPERIENCE AND ACCESSIBILITY

Complete for frontend, navigation, forms, interface or user-facing changes.

## 7.1 User experience checklist

- [ ] Responsive layout reviewed.
- [ ] Mobile layout checked.
- [ ] Tablet layout checked.
- [ ] Desktop layout checked.
- [ ] Navigation and routing reviewed.
- [ ] Form validation reviewed.
- [ ] Loading states handled.
- [ ] Empty states handled.
- [ ] Success states handled.
- [ ] Error states handled.
- [ ] Existing functionality preserved where required.
- [ ] Browser compatibility considered.
- [ ] Horizontal overflow checked.
- [ ] Text readability and contrast reviewed.
- [ ] Interactive states reviewed.
- [ ] Destructive actions have appropriate confirmation.
- [ ] Not applicable — explanation provided.

## 7.2 Accessibility checklist

- [ ] Semantic HTML reviewed.
- [ ] Keyboard navigation considered.
- [ ] Visible focus indicators verified.
- [ ] Accessible labels and descriptions reviewed.
- [ ] Form errors are understandable.
- [ ] Images have appropriate alternative text.
- [ ] Color is not the only means of communicating status.
- [ ] Interactive elements have meaningful names.
- [ ] Reduced-motion preferences considered.
- [ ] Screen-reader behavior considered.
- [ ] Not applicable — explanation provided.

## 7.3 Visual evidence

**Before:**

<!— Attach a screenshot or reference. —>

**After:**

<!— Attach a screenshot or reference. —>

**Responsive evidence:**

**Accessibility evidence:**

**Privacy requirement:** Do not attach actual student records, applicant documents, credentials or customer personal information.

—

# 08. PERFORMANCE, RELIABILITY AND SCALABILITY

## 8.1 Performance review

- [ ] No material performance impact expected.
- [ ] Rendering performance considered.
- [ ] API response performance considered.
- [ ] Database query performance considered.
- [ ] Memory usage considered.
- [ ] CPU usage considered.
- [ ] Network and payload size considered.
- [ ] Caching behavior reviewed.
- [ ] Background processing reviewed.
- [ ] Concurrency implications considered.
- [ ] Resource cleanup reviewed.
- [ ] Load or benchmark testing completed.
- [ ] Not applicable — explanation provided.

## 8.2 Performance evidence

| Measurement | Before | After | Test method |
|—|—|—|—|
| API latency | <!— Value —> | <!— Value —> | <!— Method —> |
| Build time | <!— Value —> | <!— Value —> | <!— Method —> |
| Memory usage | <!— Value —> | <!— Value —> | <!— Method —> |
| Payload size | <!— Value —> | <!— Value —> | <!— Method —> |

**Potential bottlenecks:**

**Reliability considerations:**

**Scalability implications:**

## 8.3 Resilience and failure handling

- [ ] Timeout behavior reviewed.
- [ ] Retry behavior reviewed.
- [ ] Failure recovery reviewed.
- [ ] External service failure behavior reviewed.
- [ ] Graceful degradation considered.
- [ ] Resource exhaustion considered.
- [ ] Duplicate request handling considered.
- [ ] Idempotency considered where applicable.
- [ ] Not applicable — explanation provided.

—

# 09. CONFIGURATION, DEPENDENCIES AND DEPLOYMENT

## 9.1 Configuration impact

- [ ] No configuration changes.
- [ ] Environment variables added.
- [ ] Environment variables modified.
- [ ] Environment variables removed.
- [ ] Configuration schema modified.
- [ ] Runtime settings modified.
- [ ] Secret-management requirements changed.
- [ ] Feature flags introduced or modified.
- [ ] Deployment configuration modified.
- [ ] Not applicable — explanation provided.

## 9.2 Dependency impact

- [ ] No dependency changes.
- [ ] Production dependency added.
- [ ] Development dependency added.
- [ ] Dependency upgraded.
- [ ] Dependency removed.
- [ ] Lockfile updated.
- [ ] Dependency license reviewed, if applicable.
- [ ] Known vulnerability implications reviewed.
- [ ] Transitive dependency changes reviewed.
- [ ] Runtime compatibility reviewed.

**Dependency details:**

| Package | Previous version | New version | Purpose | Security impact |
|—|—|—|—|—|
| <!— Package —> | <!— Version —> | <!— Version —> | <!— Purpose —> | <!— Assessment —> |

## 9.3 Deployment impact

- [ ] No deployment changes.
- [ ] Docker configuration changed.
- [ ] Docker Compose configuration changed.
- [ ] Render or hosting configuration changed.
- [ ] GitHub Actions or CI configuration changed.
- [ ] Database deployment changed.
- [ ] External service integration changed.
- [ ] Deployment instructions updated.
- [ ] Rollback procedure reviewed.
- [ ] Production configuration impact assessed.
- [ ] Not applicable — explanation provided.

## 9.4 Environment variable register

Never include actual secret values.

| Variable | Purpose | Required | Secret |
|—|—|—|—|
| <!— NAME —> | <!— Purpose —> | <!— Yes/No —> | <!— Yes/No —> |

## 9.5 Release and deployment plan

**Deployment steps:**

**Required environment changes:**

**Potential downtime:**

**Operational impact:**

**Rollback procedure:**

**Post-deployment verification:**

**Responsible deployment role:**

—

# 10. DOCUMENTATION AND DEVELOPER EXPERIENCE

## 10.1 Documentation checklist

- [ ] README updated.
- [ ] API documentation updated.
- [ ] Architecture documentation updated.
- [ ] Environment variable documentation updated.
- [ ] Installation instructions updated.
- [ ] Deployment instructions updated.
- [ ] User-facing documentation updated.
- [ ] Security documentation updated.
- [ ] Operational documentation updated.
- [ ] Migration instructions updated.
- [ ] Comments and examples updated.
- [ ] Configuration documentation updated.
- [ ] No documentation changes required.

**Documentation files changed:**

**Additional developer instructions:**

## 10.2 Developer experience

- [ ] Local setup instructions remain valid.
- [ ] Development scripts remain usable.
- [ ] Test instructions remain accurate.
- [ ] Tooling requirements documented.
- [ ] New dependencies documented.
- [ ] Troubleshooting guidance updated where needed.

—

# 11. COMPATIBILITY AND BREAKING CHANGES

## 11.1 Compatibility classification

- [ ] No breaking changes.
- [ ] Breaking changes introduced.
- [ ] Deprecation introduced.
- [ ] Compatibility not yet fully determined.

**Description:**

**Affected versions, clients, services or integrations:**

**Migration instructions:**

**Deprecation timeline:**

**Backward compatibility strategy:**

## 11.2 Compatibility verification

- [ ] Existing API consumers considered.
- [ ] Existing database records considered.
- [ ] Existing frontend routes considered.
- [ ] Existing environment configurations considered.
- [ ] Existing integrations considered.
- [ ] Existing automated workflows considered.
- [ ] Not applicable — explanation provided.

—

# 12. RISK REGISTER AND FOLLOW-UP ACTIONS

## 12.1 Known risks

<!— Document technical, operational, security and data-integrity risks. —>

## 12.2 Outstanding technical debt

<!— Identify unresolved engineering limitations. —>

## 12.3 Follow-up action register

| Task | Priority | Responsible owner | Related issue | Target |
|—|—|—|—|—|
| <!— Task —> | <!— Priority —> | <!— Owner —> | <!— Issue —> | <!— Date —> |

## 12.4 Operational risk

- [ ] No known operational risk.
- [ ] Minor operational risk.
- [ ] Moderate operational risk.
- [ ] Significant operational risk.

**Risk mitigation plan:**

**Residual risk after mitigation:**

## 12.5 Risk acceptance

Where a risk remains unresolved, document the decision.

| Risk ID | Residual risk | Accepting authority | Decision | Review date |
|—|—|—|—|—|
| <!— ID —> | <!— Risk —> | <!— Authorized role —> | <!— Accepted / Rejected / Pending —> | <!— Date —> |

Risk acceptance must not be used to bypass mandatory security, legal or repository requirements.

—

# 13. AUTHOR DECLARATION

The author confirms that the following statements accurately represent the submitted change.

- [ ] I have reviewed my changes before requesting review.
- [ ] I have submitted changes relevant to the stated scope.
- [ ] I have not knowingly committed secrets or unauthorized personal information.
- [ ] I have tested the changes to the extent explicitly stated.
- [ ] I have not represented skipped or failed checks as successful.
- [ ] I have documented known limitations and material risks.
- [ ] I have considered relevant security and privacy implications.
- [ ] I have respected third-party licensing and intellectual property requirements.
- [ ] I have followed applicable CONTRIBUTING.md requirements.
- [ ] I have reviewed applicable SECURITY.md requirements.
- [ ] I have followed the applicable MedOrbits Code of Conduct.
- [ ] I understand that automated checks do not replace human review.
- [ ] I understand that approval does not independently authorize production deployment.
- [ ] I have disclosed relevant conflicts of interest, where applicable.
- [ ] I have identified any required migration or configuration changes.

**Author’s additional declaration:**

<!— Add relevant qualifications or disclosures. —>

**Author username:**

**Declaration date:**

—

# 14. REVIEWER TECHNICAL ASSESSMENT

For maintainers and authorized reviewers.

## 14.1 Engineering review

- [ ] Scope and implementation are appropriate.
- [ ] Code quality and maintainability reviewed.
- [ ] Architecture and design consistency reviewed.
- [ ] Error handling reviewed.
- [ ] Tests and validation evidence reviewed.
- [ ] Regression risks considered.
- [ ] Documentation is sufficient.
- [ ] Compatibility impact reviewed.
- [ ] No unrelated or unexplained changes identified.

## 14.2 Security and privacy review

- [ ] Security implications reviewed.
- [ ] Privacy implications reviewed.
- [ ] Authentication and authorization reviewed.
- [ ] Data exposure risks reviewed.
- [ ] Dependencies reviewed.
- [ ] Security findings dispositioned.
- [ ] No unresolved blocking security concern.
- [ ] Required security escalation completed, where applicable.

## 14.3 Data and infrastructure review

- [ ] Database integrity reviewed.
- [ ] Migration safety reviewed.
- [ ] Deployment impact reviewed.
- [ ] Rollback strategy reviewed.
- [ ] CI/CD impact reviewed.
- [ ] Operational risks considered.
- [ ] Configuration and secret-management implications reviewed.

## 14.4 Governance review

- [ ] Policy compliance reviewed.
- [ ] Required approvals obtained.
- [ ] Conflicts of interest disclosed and handled, where applicable.
- [ ] No unresolved blocking issues.
- [ ] Follow-up work documented.
- [ ] Merge conditions satisfied.
- [ ] Reviewer authority is appropriate for this change.

## 14.5 Reviewer observations

**Required changes:**

**Non-blocking recommendations:**

**Outstanding risks:**

**Reviewer reference:**

**Review date:**

—

# 15. APPROVAL AND MERGE AUTHORIZATION

## 15.1 Review outcome

- [ ] Approved.
- [ ] Changes requested.
- [ ] Rejected.
- [ ] Review pending.
- [ ] Deferred pending external dependency or validation.

## 15.2 Merge-readiness requirements

- [ ] Required approvals obtained.
- [ ] Required CI checks passed.
- [ ] Blocking review comments resolved.
- [ ] Applicable security requirements satisfied.
- [ ] Migrations and compatibility steps documented.
- [ ] Branch is up to date, where required.
- [ ] Merge strategy complies with repository rules.
- [ ] No unauthorized bypass of required protections.
- [ ] Deployment responsibility identified, if applicable.
- [ ] Required evidence is available.
- [ ] Outstanding risks have an authorized disposition.

## 15.3 Approval record

| Approval field | Record |
|—|—|
| Reviewer / Maintainer | <!— GitHub username —> |
| Review date | <!— YYYY-MM-DD —> |
| Approval reference | <!— Review reference —> |
| Merge authorization | <!— Approved / Pending / Rejected —> |
| Merge strategy | <!— Merge / Squash / Rebase —> |
| Merge commit | <!— Commit SHA —> |
| Merged by | <!— GitHub username —> |
| Merge date | <!— YYYY-MM-DD —> |

Approval indicates acceptance under the applicable repository review process.

It does not independently authorize production deployment, database migration, or production operations.

## 15.4 Merge restrictions

- A pull request must not be merged while mandatory checks are failing.
- Required review approvals must not be bypassed without an authorized exception under repository policy.
- Security-sensitive changes must receive the appropriate security review.
- Database changes must have an adequately documented migration and recovery plan.
- Unresolved critical risks must be escalated before merge.
- Merge authorization must follow actual repository permissions and branch protection rules.

—

# 16. POST-MERGE AND RELEASE VERIFICATION

Complete when post-merge or deployment verification is required.

- [ ] Merge completed.
- [ ] Required workflows completed.
- [ ] Deployment completed, if applicable.
- [ ] Health checks passed, if applicable.
- [ ] Database migration verified, if applicable.
- [ ] Smoke tests completed.
- [ ] Monitoring reviewed.
- [ ] Rollback readiness confirmed.
- [ ] Release notes updated, if required.
- [ ] No post-merge verification required.

## 16.1 Post-merge verification record

| Verification item | Result | Evidence |
|—|—|—|
| Merge status | <!— Result —> | <!— Reference —> |
| CI status | <!— Result —> | <!— Reference —> |
| Build status | <!— Result —> | <!— Reference —> |
| Deployment status | <!— Result —> | <!— Reference —> |
| Health check | <!— Result —> | <!— Reference —> |
| Database status | <!— Result —> | <!— Reference —> |
| Smoke test | <!— Result —> | <!— Reference —> |
| Monitoring | <!— Result —> | <!— Reference —> |

**Deployment or release reference:**

**Verification evidence:**

**Post-merge issues:**

**Outstanding actions:**

## 16.2 Incident and rollback record

Complete if post-merge verification identifies a material failure.

**Incident reference:**

**Observed impact:**

**Rollback decision:**

**Rollback execution reference:**

**Recovery verification:**

**Follow-up corrective action:**

—

# 17. FINAL SUBMISSION AND GOVERNANCE DECLARATION

By submitting this pull request, the author confirms that the information provided is accurate to the best of their knowledge and that material limitations, failures and risks have not knowingly been concealed.

The reviewer confirms that the review was conducted within their assigned authority and that any approval is based on the implementation and validation evidence available at the time of review.

The repository’s applicable protection rules, required approvals and CI checks remain authoritative.

## 17.1 Submission completion

- [ ] All applicable sections completed.
- [ ] Evidence and references supplied.
- [ ] Outstanding risks disclosed.
- [ ] Author declaration completed.
- [ ] Required review requested.
- [ ] Security and privacy review completed where applicable.
- [ ] Migration and rollback details supplied where applicable.
- [ ] Submission is ready for the applicable review process.

## 17.2 Final status

**Author submission status:**

<!— Ready for review / Incomplete / Withdrawn —>

**Reviewer status:**

<!— Pending / Approved / Changes requested / Rejected —>

**Merge status:**

<!— Not merged / Merged / Blocked —>

**Post-merge status:**

<!— Not required / Pending / Verified / Failed —>

—

## DOCUMENT GOVERNANCE

| Attribute | Details |
|—|—|
| Document ID | `MO-GOV-PR-001` |
| Document version | `5.0.0` |
| Policy owner | MedOrbits Engineering |
| Classification | Internal — Engineering Governance |
| Status | Proposed — Repository Approval Required |
| Effective date | Upon formal adoption |
| Review cycle | Annual and following material governance changes |
| Last updated | 2026-12-22 |

### Revision history

| Version | Date | Description |
|—|—|—|
| 4.0.0 | Previous version | Original pull request and technical review standard |
| 5.0.0 | 2026-12-22 | Retained the original 17-section structure; expanded evidence, security, privacy, database, deployment, risk, approval and post-merge controls; corrected Markdown and HTML comment syntax. |

### Approval register

| Approval role | Status | Reference |
|—|—|—|
| Engineering owner | Pending | <!— Reference —> |
| Authorized maintainer | Pending | <!— Reference —> |
| Repository governance | Pending | <!— Reference —> |

—

**MEDORBITS ENGINEERING**

*Education · Admissions · Careers · Recruitment · Technology*

Engineering Change Management  
Policy Reference: `MO-GOV-PR-001`  
Template Version: `5.0.0`  
Document Classification: Internal — Engineering Governance

**END OF CONTROLLED TEMPLATE**

—

*Copyright © 2026 MedOrbits. All rights reserved.*
