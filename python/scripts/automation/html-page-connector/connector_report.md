##MedOrbits Global — HTML Page Connector Report Specification

1. Document Control

**Field**	Value
**Project** MedOrbits Global
**Component**	html-page-connector
**File**	connector_report.md
**Document version**	3.0.0
**Previous version**	2.1.0
**Classification**	Internal
Status	Active specification
Primary report	connector_report.csv
Shared resource registry	shared_resources.json
Repair configuration	repair_plan.json
Orphan inventory	orphaned_resources.json
Dependency index	html_dependency_index.json
Time standard	UTC (ISO-8601)
Character encoding	UTF-8
Canonical report columns	19
Default execution mode	Read-only
Report generation	Atomic replacement
Evidence policy	Evidence-backed reporting
Security policy	Fail closed
Compatibility policy	Backward-compatible column contract

1.1 Authority and interpretation

This document defines the reporting contract for the MedOrbits HTML Page Connector.

The connector runner must implement the requirements defined here alongside the applicable repository README policies, shared resource registry, dependency index and repair governance configuration.

Where policies conflict, the most restrictive applicable security requirement takes precedence.

This specification does not authorize repository modifications, resource deletion, publication or deployment.

2. Purpose and Scope

This document establishes the reporting interface for HTML page, link, resource and dependency validation performed by MedOrbits Global’s HTML Page Connector.

It governs:

* HTML page discovery.
* Local resource validation.
* External URL validation.
* Shared resource registry correlation.
* Dependency graph correlation.
* Missing-reference identification.
* Connector operational status.
* Validation evidence and error reporting.
* Repair proposal correlation.
* Orphan-resource governance.
* Scan completeness and execution provenance.
* Machine-readable report generation and verification.

The primary CSV report is the machine-readable, row-level output.

This Markdown document defines its schema, field meanings, permitted values, serialization rules, evidence requirements, security controls and operational requirements.

2.1 Specification versus execution evidence

This document is a reporting specification, not a live scan result.

The presence of this document does not establish:

* That a scan has executed.
* That repository discovery completed.
* That any resource exists.
* That any external URL is reachable.
* That any resource passed validation.
* That any dependency has been resolved.
* That any resource is eligible for deletion.

Only actual execution records and independently verifiable evidence may establish scan findings.

Illustrative examples must never be imported as production scan evidence.

3. Canonical CSV Schema

3.1 Required header

The following 19-column header is mandatory:

page_path,page_url,page_title,connector_type,resource_path,resource_url,link_text,link_rel,connector_status,http_status,validation_status,validation_errors,missing_links,checked_at_utc,response_time_ms,content_type,last_modified,source_readme,notes

3.2 Schema invariants

* All generated reports must contain exactly 19 canonical columns.
* Column spelling, capitalization and ordering must remain unchanged.
* Missing or unavailable values must use empty cells.
* Additional attributes must not be inserted into the canonical CSV.
* New reporting attributes require a reviewed specification and configuration update.
* Compatible runners must not silently rename, remove or reinterpret existing columns.
* Every data row must contain exactly 19 fields.
* CSV headers must be validated before report publication.
* Invalid or malformed rows must be rejected or explicitly recorded as report-generation errors.

3.3 Version compatibility

The canonical CSV column contract is maintained independently of internal connector implementation versions.

A compatible runner must preserve existing column meanings and serialization rules.

Any incompatible change requires:

* A new documented schema version.
* Explicit migration requirements.
* Updated reporting configuration.
* Compatibility review.
* Regression validation.
* Updated documentation.

4. Column Definitions

#	Column	Type	Meaning
1	page_path	string	Repository-relative path of the HTML page being checked.
2	page_url	string	Resolved page URL, when reliably available.
3	page_title	string	Parsed HTML document title.
4	connector_type	enum	Stable identifier describing the reference type.
5	resource_path	string	Repository-relative path of a local resource. Empty for external-only resources.
6	resource_url	string	Original or normalized resource URL, with sensitive values redacted.
7	link_text	string	Visible anchor text or concise accessible label.
8	link_rel	string	HTML rel attribute value, when present.
9	connector_status	enum	Operational reachability or connector state.
10	http_status	integer/string	HTTP response status when safely requested; otherwise empty.
11	validation_status	enum	Final validation result for the reference or page-level check.
12	validation_errors	array/string	Stable error identifiers and concise messages.
13	missing_links	array/string	Missing or unresolved references associated with the row.
14	checked_at_utc	timestamp	Check timestamp in ISO-8601 UTC format.
15	response_time_ms	integer	Measured request duration in milliseconds.
16	content_type	string	Server-provided Content-Type or locally inferred MIME type.
17	last_modified	timestamp/string	Server-provided Last-Modified value or local modification time.
18	source_readme	string	Repository-relative README policy file governing the check.
19	notes	string	Additional context, limitations, redirects, evidence qualifications or manual-review explanation.

4.1 Field-specific requirements

* Repository paths must be relative to the approved repository root.
* Path separators must use /.
* URLs must not expose credentials, authorization data or secrets.
* HTTP status must remain empty when no HTTP request was performed.
* Response time must remain empty when it was not measured.
* Unknown modification timestamps must remain empty.
* Locally inferred MIME types must not be represented as server-confirmed values.
* Multiple validation errors must use stable error identifiers.
* All connector-generated timestamps must use UTC.
* A page-level validation result must not be represented as an independently verified resource result.
* A missing resource must retain its originating page and reference identity.
* Evidence that cannot be established must be marked unverified or qualified in notes.

5. Controlled Status Values

5.1 connector_status

Only the following values are permitted:

Value	Meaning
healthy	Resource was checked and is reachable.
degraded	Resource responds but has a warning, redirect or non-critical issue.
unavailable	Resource could not be reached or returned an unacceptable result.
blocked	Request was blocked by a security or policy control.
unverified	No conclusive check has been performed.
disabled	Resource or connector is intentionally disabled.

5.2 validation_status

Only the following values are permitted:

Value	Meaning
valid	Required validation checks passed with sufficient evidence.
warning	A non-fatal issue, limitation or incomplete evidence exists.
invalid	A required validation check failed.
pending	Validation has not yet been completed.
skipped	Validation was intentionally not performed, with the reason documented.

5.3 connector_type

Use stable lowercase identifiers.

Recommended values:

* navigation
* stylesheet
* script
* module_import
* image
* font
* media
* document
* iframe
* form_action
* api_endpoint
* json_data
* manifest
* service_worker
* source_map
* template_include
* css_asset
* anchor_fragment
* external_link
* other

New identifiers require a reviewed schema/configuration update.

5.4 Status consistency

The runner must enforce consistent combinations.

Examples:

* A blocked request must not be reported as a successful validation.
* An unverified resource must not be reported as fully validated.
* A skipped validation must include its reason.
* An unavailable resource must not receive a fabricated HTTP status.
* A disabled resource must not be treated as a failed network request merely because it was not requested.

6. Row Identity and CSV Serialization

6.1 Row representation

* One row represents one discovered page-to-resource reference or one explicitly recorded page-level validation result.
* A page with multiple independent references should normally produce multiple rows.
* Page-level results must remain distinguishable from resource-level checks.
* Missing resources must retain their originating page and reference identity.
* Repeated references must not be silently merged if meaningful evidence would be lost.
* Each row must be traceable to the applicable scan execution.
* Resource identity must be preserved across companion reports.

6.2 Canonical CSV serialization

Property	Required value
Encoding	UTF-8
BOM	Optional; UTF-8 BOM is permitted for spreadsheet compatibility.
Delimiter	Comma
Quote character	Double quote
Embedded quote	Escaped by doubling.
Line ending	LF
Header	Mandatory
Column count	Exactly 19
Null representation	Empty cell
Timestamp	ISO-8601 UTC
Path separator	/
List serialization	JSON array string inside CSV cell
Numeric response time	Non-negative integer
HTTP status	Valid integer or empty cell

6.3 Quoting requirements

* Fields containing commas must be quoted.
* Fields containing double quotes must be quoted and embedded quotes doubled.
* Fields containing line breaks must be quoted correctly.
* Newlines inside diagnostic messages should be normalized to concise single-line text whenever possible.
* CSV escaping must follow the standard CSV quoting rules.
* CSV output must be parseable by a standards-compliant CSV parser.
* Array-valued fields must be serialized as JSON arrays before CSV quoting.

Example:

“pages/index.html”,””,”Home”,”stylesheet”,”assets/css/main.css”,”assets/css/main.css”,””,””,”healthy”,””,”valid”,”[]”,”[]”,”2026-12-25T10:30:00Z”,12,”text/css”,””,”README.md”,”Local resource verified.”

This example is illustrative and is not actual scan evidence.

6.4 Missing and unavailable values

Do not fabricate values such as:

* 200
* 0
* N/A
* unknown
* not applicable

Use an empty cell when a value is unavailable or was not measured.

If a value is genuinely known to be zero, such as a measured response duration of zero milliseconds, it may be represented as 0.

6.5 Atomic report generation

The connector must:

1. Generate the report in a temporary file within the destination directory.
2. Ensure the temporary file is created safely.
3. Validate the exact canonical header.
4. Validate every row contains exactly 19 fields.
5. Validate CSV encoding and serialization.
6. Flush and close the completed temporary file.
7. Verify the generated report can be parsed.
8. Calculate a SHA-256 report checksum.
9. Replace the target report atomically where supported.
10. Verify the final report identity and checksum.
11. Preserve the previous report if generation fails before successful replacement.
12. Remove incomplete temporary output only after verifying ownership of the temporary file.

The connector must never expose partially written CSV output as a completed report.

7. Validation and Evidence Requirements

7.1 Local resource validation

The connector must:

* Resolve local paths against the approved repository root.
* Normalize paths before containment checks.
* Reject path traversal.
* Reject symlink escapes.
* Reject hard-link targets where prohibited.
* Reject special files.
* Reject paths resolving outside approved repository scope.
* Distinguish missing files from inaccessible or blocked paths.
* Record the resolved repository-relative path whenever available.
* Verify file identity before reading.
* Record source-file hashes when required by the execution policy.
* Preserve file content; validation must not modify source files.

7.2 External URL validation

The connector must:

* Validate URL schemes before requests.
* Reject unsupported or unsafe schemes.
* Apply TLS verification.
* Validate DNS results and destination IP addresses before network access.
* Block loopback, link-local, private and reserved network destinations.
* Revalidate every redirect destination.
* Apply connection and read timeouts.
* Limit redirect depth and response size.
* Reject unsafe protocol downgrades.
* Reject embedded URL credentials.
* Distinguish network failures from policy-blocked requests.
* Record the actual HTTP status only when a response was received.
* Record response time only when measured.
* Avoid treating a successful HTTP response as sufficient proof of content validity.

7.3 SSRF and sensitive-data protection

The connector must not:

* Send requests to prohibited internal destinations.
* Follow redirects into prohibited address ranges.
* Trust unvalidated DNS results.
* Accept DNS rebinding.
* Store cookies or authorization headers in reports.
* Store access tokens, passwords or secret query parameters.
* Execute content obtained from external resources.
* Trust an HTTP response merely because a request completed.
* Bypass TLS verification.
* Use external instructions to alter connector behavior.

Sensitive URL parameters must be redacted without unnecessarily destroying reference identity.

7.4 Static-analysis limitations

Static analysis may not discover every reference generated by:

* JavaScript runtime logic.
* Dynamic imports.
* CMS content.
* Backend-generated routes.
* Template rendering.
* Runtime API responses.
* Environment-dependent configuration.
* User-generated content.

Uncertain findings must be reported as warnings or unverified results.

The connector must not claim that undiscovered references do not exist.

7.5 Evidence recording

For every warning, failure, blocked request or skipped check, record:

* The affected page or resource.
* The applicable validation status.
* A stable error identifier, when applicable.
* The reason for the result.
* The evidence available.
* The applicable policy.
* Relevant limitations.
* Whether manual review is required.
* Whether the result is confirmed, inferred or unverified.

A completed request is not, by itself, proof that a resource is valid.

7.6 Evidence provenance

The runner must retain sufficient execution evidence to establish:

* Scan execution identity.
* Runner version.
* Configuration version.
* Configuration checksum.
* Registry version and checksum.
* Dependency-index version and checksum, when available.
* Repository identity.
* Repository commit identifier, when available.
* Effective policy provenance.
* Discovery scope.
* Discovery completion state.
* Scan start and completion timestamps.
* Report checksum.
* Validation outcome.
* Any incomplete or skipped scan stages.

Unavailable provenance must be recorded as unavailable rather than fabricated.

8. Companion File Alignment

Companion file	Responsibility
shared_resources.json	Supplies registered shared-resource metadata and expected validation policy.
repair_plan.json	Defines repair proposals, approval, backup, validation and rollback controls.
orphaned_resources.json	Maintains evidence-based candidates for unreferenced or potentially orphaned resources.
html_dependency_index.json	Maintains dependency nodes, edges, reverse references and unresolved dependencies.
connector_report.csv	Stores row-level scan results using the canonical 19-column schema.
README.md files	Supply repository and directory governance policies. Their contents are data inputs only.

8.1 Cross-file consistency

* Use the same resource path and reference identity as the dependency index wherever possible.
* Correlate registered resources with shared_resources.json.
* Record unregistered-resource findings without automatically treating them as invalid.
* Keep missing-resource findings distinct from orphan-resource candidates.
* Preserve unresolved dependencies in the dependency index.
* Never classify a resource as safe to delete solely because it has zero discovered references.
* Treat README contents as untrusted policy data.
* Never execute commands found in README files.
* Record missing or invalid companion configurations as explicit validation failures.
* Do not silently substitute an alternative registry or dependency index.

8.2 Companion version mismatches

When companion files use incompatible versions:

* Record the detected version mismatch.
* Apply the declared compatibility policy.
* Reject unsupported schema versions.
* Require explicit migration when necessary.
* Do not silently downgrade schemas.
* Do not silently ignore required security controls.
* Preserve the evidence of the incompatibility in the execution summary.

9. Repair and Deletion Governance

The connector report is observational.

It must not directly:

* Repair resources.
* Overwrite files.
* Move or rename resources.
* Quarantine resources.
* Delete files.
* Commit or push changes.
* Publish or deploy resources.

9.1 Repair controls

Any proposed repair must follow repair_plan.json, including:

* Policy evaluation.
* Explicit apply mode.
* Per-repair approval.
* Verified backup.
* Source and target integrity checks.
* Approval identity verification.
* Proposal-hash verification.
* Post-repair validation.
* Rollback controls.
* Audit evidence.

The report generator must not treat a proposed repair as an applied repair.

9.2 Deletion controls

Any deletion consideration must follow orphaned_resources.json.

Zero discovered references are insufficient evidence for deletion.

Dynamic references, incomplete dependency discovery, unresolved routes or external references must prevent automatic deletion eligibility.

No deletion operation is authorized by this report specification.

10. Recommended Error Codes

Use stable identifiers wherever possible.

Error code	Meaning
LOCAL_RESOURCE_MISSING	Local resource does not exist at the resolved path.
EXTERNAL_RESOURCE_UNREACHABLE	External resource could not be reached.
HTTP_STATUS_UNACCEPTABLE	HTTP response did not satisfy the applicable policy.
INVALID_URL_SCHEME	URL uses a prohibited or unsupported scheme.
INSECURE_HTTP_REFERENCE	Reference uses insecure HTTP where policy requires HTTPS.
PATH_TRAVERSAL_BLOCKED	Path traversal attempt was detected.
SYMLINK_ESCAPE_BLOCKED	Symlink resolved outside approved scope.
HARDLINK_TARGET_BLOCKED	Prohibited hard-link target was detected.
REDIRECT_TARGET_BLOCKED	Redirect destination failed security validation.
CONTENT_TYPE_MISMATCH	Observed content type conflicts with expected resource type.
BROKEN_FRAGMENT	Referenced anchor fragment could not be resolved.
EMPTY_REFERENCE_ATTRIBUTE	Required reference attribute is empty.
RESOURCE_NOT_REGISTERED	Resource was not found in the shared resource registry.
DYNAMIC_REFERENCE_UNCERTAIN	Static analysis cannot conclusively resolve a dynamic reference.
POLICY_CONFLICT	Applicable policies conflict or cannot be safely reconciled.
VALIDATION_TIMEOUT	Validation exceeded its permitted time limit.
VALIDATION_SKIPPED	Validation was intentionally skipped.
DISCOVERY_INCOMPLETE	Required repository discovery did not complete.
DISCOVERY_SCOPE_UNAVAILABLE	Approved discovery scope could not be accessed.
REGISTRY_VERSION_UNSUPPORTED	Shared resource registry version is unsupported.
DEPENDENCY_INDEX_INVALID	Dependency index failed validation.
REPORT_HEADER_INVALID	Generated CSV header does not match the canonical contract.
REPORT_ROW_INVALID	One or more generated CSV rows are malformed.
REPORT_CHECKSUM_MISMATCH	Final report checksum verification failed.
REPORT_ATOMIC_REPLACE_FAILED	Atomic report replacement failed.
EVIDENCE_INSUFFICIENT	Available evidence is insufficient to establish the requested validation result.
CONFIGURATION_INTEGRITY_FAILURE	Configuration integrity verification failed.
AUDIT_CHAIN_FAILURE	Audit integrity verification failed.

Additional error codes must be documented, stable and introduced through a reviewed compatibility update.

11. Illustrative CSV Rows

The following rows demonstrate formatting only.

They are not scan results and must not be copied as verified repository findings.

page_path,page_url,page_title,connector_type,resource_path,resource_url,link_text,link_rel,connector_status,http_status,validation_status,validation_errors,missing_links,checked_at_utc,response_time_ms,content_type,last_modified,source_readme,notes
pages/index.html,,,,assets/css/main.css,assets/css/main.css,,,,,pending,[],[],,,,README.md,Illustrative row only; not scanned
pages/contact.html,,,,,https://example.invalid/contact,Contact,nofollow,unverified,,pending,[],[],,,,README.md,Illustrative external URL; not verified

11.1 Example handling requirements

* Example rows must not be inserted into actual scan reports.
* Example URLs must not be treated as validated destinations.
* Example timestamps must not be represented as execution evidence.
* Example status values must not be interpreted as repository findings.
* Actual report generation must use discovered data and recorded evidence.

12. Run Completion Requirements

A compatible connector runner must:

1. Load and validate all required configuration files.
2. Verify configuration integrity where required.
3. Resolve applicable README policies without executing their contents.
4. Establish and verify the approved repository scope.
5. Discover HTML pages and references within that scope.
6. Record discovery counts and excluded paths.
7. Validate local and external references under the defined security controls.
8. Correlate findings with the shared resource registry.
9. Correlate findings with the dependency index.
10. Record missing, ambiguous and unresolved dependencies.
11. Generate the CSV using the canonical 19-column schema.
12. Validate every report row.
13. Record scan identity, timestamps, warnings and errors in companion audit outputs.
14. Calculate and verify report integrity.
15. Verify successful output generation and final report identity.
16. Record any incomplete validation stage.
17. Return an appropriate process exit code.

12.1 Scan completion states

The runner must distinguish:

State	Meaning
scan_completed	Scan completed without reportable warnings or required validation failures.
scan_completed_with_warnings	Scan completed, but warnings, incomplete evidence or non-fatal issues remain.
scan_failed	Scan could not complete or a required validation or policy check failed.

12.2 Scan completion invariants

A scan must not be reported as completed when:

* Required discovery did not finish.
* Required configuration validation failed.
* Required security validation failed.
* The report header is invalid.
* Report rows are malformed.
* Report integrity verification failed.
* Required output generation failed.
* Required evidence could not be retained.
* A mandatory validation stage was silently skipped.

A scan may complete with warnings when all required execution stages have completed and remaining findings are non-fatal.

12.3 Empty-report interpretation

An empty report is not proof that all resources are healthy.

The runner must distinguish between:

* No references discovered.
* No pages discovered.
* Discovery skipped.
* Scan scope unavailable.
* Scan completed with zero findings.
* Scan failed before producing results.

The scan summary and audit output must retain enough information to distinguish these outcomes.

12.4 Completion manifest

A compatible runner should generate an execution manifest containing:

* Execution identifier.
* Start and completion timestamps.
* Runner and configuration versions.
* Configuration checksum.
* Repository identity.
* Repository commit, when available.
* Discovery scope.
* Pages discovered.
* References discovered.
* References validated.
* References skipped.
* Warnings and failures.
* Security-blocked requests.
* Report path.
* Report checksum.
* Final scan completion state.
* Exit code.

The execution manifest must not be inferred from this specification. It must be generated from actual execution.

13. Security and Operational Constraints

* Default execution must be read-only.
* No automatic repair or deletion is permitted.
* No repository content may be executed during scanning.
* No secrets may be written into reports or logs.
* Resource and request limits must be enforced.
* Unknown configuration values must fail closed where they affect security.
* Conflicting policies must be resolved using the most restrictive applicable rule.
* Failed report generation must not replace a previously valid report.
* Audit outputs must distinguish attempted, completed, blocked, skipped and failed operations.
* The runner must not access .medorbits-local-agent/** as ordinary discovery content.
* Agent-managed storage must remain outside normal HTML and asset discovery.
* Report files must be protected against path traversal and unauthorized replacement.
* Temporary files must be created and managed safely.
* Report generation must preserve the previous valid report on failure.
* Security failures must not be converted into ordinary warnings merely to allow a successful scan state.

14. Operational Limits

The connector must respect limits configured by its governing configuration files.

At minimum, the runner must enforce:

* Maximum discovered files.
* Maximum file size.
* Maximum total scan duration.
* Maximum references per file.
* Maximum concurrent validation operations.
* Maximum network requests per run.
* Maximum external hosts per run.
* Maximum redirect depth.
* Maximum network response size.
* Maximum report size.
* Maximum audit record size.

When a limit prevents complete discovery or validation, the runner must record the limitation and must not claim a fully completed scan.

15. Change Management and Compatibility

15.1 Specification changes

Changes to this document must include:

* Updated document version.
* Change description.
* Compatibility impact.
* Review identity.
* Review timestamp.
* Corresponding schema/configuration updates where required.
* Regression validation evidence.

15.2 Versioning

* Major versions may introduce incompatible reporting semantics.
* Minor versions may add compatible governance or operational requirements.
* Patch versions may clarify existing requirements without changing the reporting contract.

The canonical CSV header remains stable unless an explicitly approved incompatible migration is introduced.

16. Change History

Version	Change
1.0.0	Initial connector report field definition.
2.0.0	Added controlled statuses, field definitions, evidence rules, security requirements, companion-file alignment and repair/deletion governance.
2.1.0	Standardized Markdown hierarchy, CSV serialization, row identity, atomic report generation, SSRF protections, evidence requirements and scan-completion states.
3.0.0	Strengthened report provenance, execution manifests, completion invariants, evidence classification, security controls, companion-version compatibility, CSV integrity verification and operational governance.

17. Final Specification Declaration

This document defines the MedOrbits Global HTML Page Connector reporting contract.

It does not constitute a live scan result, a repository integrity certificate or authorization to modify repository content.

A compatible runner must independently implement and enforce every applicable requirement.

Document status: Active specification
Classification: Internal
Version: 3.0.0
Primary output: connector_report.csv
Canonical columns: 19
Default operation: Read-only
Evidence requirement: Actual execution evidence only
Security policy: Fail closed

⸻

End of document — MedOrbits Global HTML Page Connector Report Specification