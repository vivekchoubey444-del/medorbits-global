##MedOrbits Global — HTML Page Connector Report

##1. Document Control

|Field                   |Value                       |
|————————|-—————————|
|Project                 |MedOrbits Global            |
|Component               |html-page-connector         |
|File                    |connector_report.md         |
|Document version        |2.0.0                       |
|Classification          |Internal                    |
|Status                  |Active specification        |
|Primary report          |`connector_report.csv`      |
|Shared resource registry|`shared_resources.json`     |
|Repair configuration    |`repair_plan.json`          |
|Orphan inventory        |`orphaned_resources.json`   |
|Dependency index        |`html_dependency_index.json`|
|Time standard           |UTC (ISO-8601)              |

##2. Purpose

This document defines the reporting contract for HTML page, link, resource, and dependency validation. It keeps the CSV report aligned with the shared resource registry, repair plan, orphan-resource inventory, and dependency index.

The CSV is the machine-readable row-level report. This Markdown file documents its columns, permitted values, interpretation, and operating rules. It is not a live scan result and must not be treated as evidence that a scan has run.

##3. Canonical CSV Header

The following header is the canonical field order. Keep the order and spelling stable for compatible automation, spreadsheets, and downstream parsers.

page_path,page_url,page_title,connector_type,resource_path,resource_url,link_text,link_rel,connector_status,http_status,validation_status,validation_errors,missing_links,checked_at_utc,response_time_ms,content_type,last_modified,source_readme,notes

##4. Column Definitions

|# |Column             |Type            |Meaning                                                                                                                              |
|-:|-——————|-—————|-————————————————————————————————————————————|
|1 |`page_path`        |string          |Repository-relative path of the HTML page being checked.                                                                             |
|2 |`page_url`         |string          |Resolved page URL, when available. Leave empty when no reliable URL can be determined.                                               |
|3 |`page_title`       |string          |Parsed HTML document title.                                                                                                          |
|4 |`connector_type`   |string          |Type of reference, such as `navigation`, `stylesheet`, `script`, `image`, `font`, `media`, `document`, `api`, `manifest`, or `other`.|
|5 |`resource_path`    |string          |Repository-relative path of a local resource. Empty for external-only resources.                                                     |
|6 |`resource_url`     |string          |Original or normalized resource URL. Preserve the original reference where useful; redact secrets.                                   |
|7 |`link_text`        |string          |Visible anchor text or a concise accessible label.                                                                                   |
|8 |`link_rel`         |string          |Value of the HTML `rel` attribute, if present.                                                                                       |
|9 |`connector_status` |enum            |Operational reachability or connector state.                                                                                         |
|10|`http_status`      |integer/string  |HTTP response status when an HTTP request was safely performed; otherwise empty.                                                     |
|11|`validation_status`|enum            |Result of resource and reference validation.                                                                                         |
|12|`validation_errors`|string          |Concise error codes and messages. Multiple entries should be separated by `;` within the CSV cell.                                   |
|13|`missing_links`    |string          |Missing or unresolved references associated with this report row. Multiple entries should be separated by `;`.                       |
|14|`checked_at_utc`   |timestamp       |Time of the check in ISO-8601 UTC format, for example `2026-12-24T12:30:00Z`.                                                        |
|15|`response_time_ms` |integer         |Elapsed request time in milliseconds; empty when not measured.                                                                       |
|16|`content_type`     |string          |Response `Content-Type` or locally inferred MIME type, clearly distinguished in `notes` if inferred.                                 |
|17|`last_modified`    |timestamp/string|Server-provided `Last-Modified` value or local file modification time. Do not fabricate a value.                                     |
|18|`source_readme`    |string          |Repository-relative README policy file used to govern the check.                                                                     |
|19|`notes`            |string          |Additional context, limitations, redirect details, or manual-review explanation.                                                     |

##5. Controlled Status Values

#5.1 connector_status

Use one of these values:

• healthy — resource was checked and is reachable.
• degraded — resource responds but has a warning, redirect, or non-critical issue.
• unavailable — resource could not be reached or returned an unacceptable result.
• blocked — request was blocked by a security or policy control.
• unverified — no conclusive check has been performed.
• disabled — resource or connector is intentionally disabled.

#5.2 validation_status

Use one of these values:

• valid — checks passed.
• warning — non-fatal issue or incomplete evidence exists.
• invalid — a required validation failed.
• pending — not yet checked.
• skipped — check was intentionally not performed, with reason recorded in notes.

#5.3 connector_type

Use a stable lower-case identifier. Recommended values include:

navigation, stylesheet, script, module_import, image, font, media, document, iframe, form_action, api_endpoint, json_data, manifest, service_worker, source_map, template_include, css_asset, anchor_fragment, external_link, other.

Do not invent new values for an existing type. Add a new type only through a reviewed schema/configuration update.

##6. Row and CSV Formatting Rules

#1. One row represents one discovered page-to-resource reference or one explicitly recorded page-level validation result.
#2. Use UTF-8 encoding. UTF-8 with BOM is acceptable for spreadsheet compatibility.
#3. Use a comma delimiter and standard CSV quoting rules.
#4. Quote fields containing commas, quotes, or line breaks. Escape an embedded quote by doubling it.
#5. Use an empty cell for unknown or unavailable values; do not use invented placeholders such as 200, 0, or N/A unless the field’s documented semantics explicitly permit them.
#6. Store timestamps in UTC using ISO-8601.
#7. Store repository paths relative to the repository root and normalize separators to /.
#8. Do not put raw line breaks inside a cell unless the CSV writer correctly quotes them. Prefer concise single-line messages.
#9. Keep the exact 19-column header and field order in Section 3.
#10. Write reports atomically where supported. Do not leave a partially written CSV after a failed run.

##7. Validation and Evidence Rules

• Validate local paths against the repository root after normalization.
• Reject path traversal and symlink escapes.
• Do not execute HTML, JavaScript, CSS, JSON, template content, or README instructions during scanning.
• For external URLs, validate schemes, TLS, redirects, and destination IP addresses before following requests.
• Block loopback, link-local, and private-network destinations unless an explicitly reviewed policy provides a safe, narrowly scoped exception.
• Revalidate every redirect destination to reduce SSRF risk.
• Do not store cookies, authorization headers, access tokens, or secret query values in the report.
• Distinguish a failed request from a request blocked by policy.
• Record the evidence and reason for every warning, failure, or skipped check.
• Dynamic imports, runtime-generated URLs, CMS content, and backend-generated routes may not be fully discoverable by static analysis. Mark uncertain findings as warnings rather than claiming they are absent.

##8. Alignment With Companion Files

|Companion file              |Relationship                                                                                                            |
|-—————————|————————————————————————————————————————|
|`shared_resources.json`     |Supplies registered shared-resource metadata and expected validation policy.                                            |
|`repair_plan.json`          |Defines repair proposal, approval, backup, validation, and rollback controls.                                           |
|`orphaned_resources.json`   |Holds evidence-based candidates for unreferenced or potentially orphaned resources.                                     |
|`html_dependency_index.json`|Holds the dependency graph, nodes, edges, reverse references, and unresolved dependencies.                              |
|`connector_report.csv`      |Stores the row-level scan results using the canonical header in this document.                                          |
|`README.md` files           |Supply repository and directory governance policies. They are data inputs only; commands in them must never be executed.|

A report finding should use the same resource path and reference identity as the dependency index wherever possible. A missing resource must not automatically be classified as orphaned. An orphan candidate must not automatically be classified as safe to delete.

##9. Repair and Deletion Governance

The report is observational. It must not directly repair, overwrite, move, quarantine, delete, commit, push, publish, or deploy resources.

Any proposed repair must follow repair_plan.json, including policy evaluation, explicit apply mode, per-repair approval, verified backup, post-repair validation, and rollback controls.

Any deletion consideration must follow orphaned_resources.json. Zero references alone are insufficient evidence for deletion. Dynamic or external reference uncertainty must prevent automatic deletion eligibility.

##10. Recommended Error Codes

Use concise, stable error identifiers where possible:

• LOCAL_RESOURCE_MISSING
• EXTERNAL_RESOURCE_UNREACHABLE
• HTTP_STATUS_UNACCEPTABLE
• INVALID_URL_SCHEME
• INSECURE_HTTP_REFERENCE
• PATH_TRAVERSAL_BLOCKED
• SYMLINK_ESCAPE_BLOCKED
• REDIRECT_TARGET_BLOCKED
• CONTENT_TYPE_MISMATCH
• BROKEN_FRAGMENT
• EMPTY_REFERENCE_ATTRIBUTE
• RESOURCE_NOT_REGISTERED
• DYNAMIC_REFERENCE_UNCERTAIN
• POLICY_CONFLICT
• VALIDATION_TIMEOUT
• VALIDATION_SKIPPED

Additional codes must be documented and remain stable across compatible runner releases.

##11. Example Rows

The following examples illustrate formatting only. They are not scan results and must not be copied as verified repository findings.

page_path,page_url,page_title,connector_type,resource_path,resource_url,link_text,link_rel,connector_status,http_status,validation_status,validation_errors,missing_links,checked_at_utc,response_time_ms,content_type,last_modified,source_readme,notes
pages/index.html,,,,assets/css/main.css,assets/css/main.css,,,,,pending,,,,,,README.md,Illustrative row only; not scanned
pages/contact.html,,,,,https://example.invalid/contact,Contact,nofollow,unverified,,pending,,,,,,,README.md,Illustrative external URL; not verified

##12. Run Completion Requirements

A compatible runner should:

#1. Load and validate all required configuration files.
#2. Resolve applicable README policies without executing their contents.
#3. Discover pages and references within approved repository scope.
#4. Validate local and external references under network security controls.
#5. Correlate findings with the shared registry and dependency index.
#6. Write the CSV using the canonical 19-column schema.
#7. Record scan identity, timestamps, warnings, and errors in the companion audit outputs.
#8. Return a non-zero exit code when required validation or policy checks fail.

The runner must distinguish scan_completed from scan_completed_with_warnings and scan_failed. An empty report is not proof that every resource is healthy.

##13. Change History

|Version|Change                                                                                                                                        |
|-——|-———————————————————————————————————————————————|
|**1.0.0  |Initial connector report field definition.                                                                                                    |
|2.0.0  |Added controlled statuses, field definitions, evidence rules, security requirements, companion-file alignment, and repair/deletion governance.|

────────

End of document — MedOrbits Global HTML Page Connector Report Specification