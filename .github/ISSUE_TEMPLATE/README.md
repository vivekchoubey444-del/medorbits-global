
# MedOrbits - GitHub Issue Templates

**Directory:** `.github/ISSUE_TEMPLATE/`  
**Purpose:** Standardize bug reports, feature proposals, support requests, technical investigations, and data corrections across MedOrbits.

—

## 1. Overview

MedOrbits uses GitHub Issue Forms to collect structured, actionable information from users, contributors, developers, and maintainers.

The issue templates help:

- Improve the quality of submitted reports.
- Reduce incomplete or duplicate issues.
- Organize requests by application component.
- Simplify technical investigation and reproduction.
- Track product improvements and feature requests.
- Maintain educational and admission information accuracy.
- Identify deployment, security, and integration problems.
- Improve communication between contributors and maintainers.

All templates use GitHub’s YAML-based Issue Forms.

## 2. Directory Structure

```text
.github/
└── ISSUE_TEMPLATE/
    ├── README.md
    ├── config.yml
    ├── bug_report.yml
    ├── feature_request.yml
    ├── support_request.yml
    ├── question.yml
    ├── documentation.yml
    ├── data_correction.yml
    ├── accessibility_issue.yml
    ├── performance_report.yml
    ├── deployment_issue.yml
    └── integration_issue.yml
```

This is the intended template structure. Keep the documentation synchronized with the files actually present in the repository.

## 3. Available Issue Templates

| Template | Primary purpose | Recommended label |
|—|—|—|
| `bug_report.yml` | Report software defects | `bug` |
| `feature_request.yml` | Propose new functionality | `enhancement` |
| `support_request.yml` | Request general product support | `support` |
| `question.yml` | Ask a product or technical question | `question` |
| `documentation.yml` | Report documentation problems | `documentation` |
| `data_correction.yml` | Request factual data corrections | `data-quality` |
| `accessibility_issue.yml` | Report accessibility barriers | `accessibility` |
| `performance_report.yml` | Report performance problems | `performance` |
| `deployment_issue.yml` | Report infrastructure or deployment failures | `deployment` |
| `integration_issue.yml` | Report third-party integration problems | `integration` |

The labels above are recommendations. Each template must reference labels that already exist in the GitHub repository.

## 4. Choosing the Correct Template

Use the following guidance before opening an issue.

### Bug Report

Use `bug_report.yml` when existing functionality does not work as expected.

Examples:
- Login failure.
- Broken navigation.
- API errors.
- Form submission failures.
- Incorrect application behavior.
- Database-related errors.

### Feature Request

Use `feature_request.yml` when suggesting new functionality or a meaningful improvement.

Examples:
- College comparison system.
- Advanced admission search.
- Student dashboard.
- AI-powered admission assistance.
- Scholarship discovery.
- Career and recruitment functionality.

### Support Request

Use `support_request.yml` for general assistance with MedOrbits.

Examples:
- Website navigation.
- Account-related guidance.
- Finding educational resources.
- Understanding available website functionality.

Do not submit private account information or confidential documents through public issues.

### Question

Use `question.yml` for general questions about MedOrbits, its functionality, documentation, or development.

For recurring community questions, GitHub Discussions may be a better destination if enabled.

### Documentation Issue

Use `documentation.yml` for problems involving written explanations, technical instructions, guides, or repository documentation.

Examples:
- Missing setup instructions.
- Incorrect installation commands.
- Broken documentation links.
- Ambiguous technical explanations.
- Incomplete API documentation.

### Data Correction

Use `data_correction.yml` when an existing factual record needs correction.

Examples:
- Incorrect college information.
- Outdated admission dates.
- Incorrect fee information.
- Incorrect eligibility requirements.
- Outdated counselling information.
- Incorrect course or university details.

Provide authoritative supporting sources wherever possible.

### Accessibility Issue

Use `accessibility_issue.yml` for barriers affecting users with disabilities or assistive technologies.

Examples:
- Keyboard navigation problems.
- Screen reader incompatibility.
- Insufficient color contrast.
- Missing image descriptions.
- Inaccessible forms.
- Incorrect focus management.

### Performance Report

Use `performance_report.yml` for slow or inefficient application behavior.

Examples:
- Slow page loading.
- High API response time.
- Large image payloads.
- Excessive JavaScript execution.
- Layout instability.
- Memory or CPU issues.

### Deployment Issue

Use `deployment_issue.yml` for hosting, infrastructure, build, and release problems.

Examples:
- Render deployment failures.
- Cloudflare configuration problems.
- GitHub Actions failures.
- Database connection errors.
- Environment variable problems.
- SSL or DNS issues.

### Integration Issue

Use `integration_issue.yml` for external service and API problems.

Examples:
- Payment gateway failures.
- OAuth authentication problems.
- AI provider integration.
- Email or SMS delivery failures.
- Webhook processing errors.
- External data synchronization.

## 5. Issue Submission Workflow

Recommended submission lifecycle:

1. Select the appropriate issue template.
2. Check existing issues for duplicates.
3. Complete all required fields.
4. Include reproducible steps where applicable.
5. Provide relevant sanitized logs and evidence.
6. Remove credentials and personal information.
7. Submit the issue.
8. Wait for maintainer review and classification.

### Recommended Issue Lifecycle

```text
New Issue
    |
    v
Initial Review
    |
    v
Needs Triage
    |
    v
Classification
    |
    +———————+
    |                    |
    v                    v
Reproduction         Information Needed
    |                    |
    v                    |
Technical Review <——+
    |
    v
Accepted / Prioritized
    |
    v
Assigned
    |
    v
Implementation
    |
    v
Testing and Review
    |
    v
Resolved
    |
    v
Closed
```

This is a recommended workflow, not an automatically enforced GitHub state machine.

## 6. Recommended GitHub Labels

Create and maintain a consistent label system.

### General Labels

| Label | Suggested color | Description |
|—|—|—|
| `bug` | `#D73A4A` | Confirmed or suspected software defect |
| `enhancement` | `#A2EEEF` | Proposed improvement |
| `question` | `#D876E3` | General question |
| `documentation` | `#0075CA` | Documentation changes |
| `support` | `#0E8A16` | User support request |
| `needs-triage` | `#FBCA04` | Awaiting maintainer review |
| `duplicate` | `#CFD3D7` | Duplicate issue |
| `invalid` | `#E4E669` | Invalid or unrelated submission |
| `wontfix` | `#FFFFFF` | Request not planned for implementation |

### Technical Labels

| Label | Description |
|—|—|
| `frontend` | Frontend application |
| `backend` | Backend services |
| `api` | API development |
| `database` | Database operations |
| `security` | Security-related work |
| `accessibility` | Accessibility improvements |
| `performance` | Performance optimization |
| `integration` | External integrations |
| `deployment` | Deployment operations |
| `infrastructure` | Infrastructure |
| `ci-cd` | Continuous integration and delivery |
| `dependencies` | Dependency management |
| `i18n` | Internationalization |
| `design` | UI and UX |
| `data-quality` | Data accuracy and validation |
| `webhooks` | Webhook processing |
| `payments` | Payment functionality |
| `authentication` | Authentication and identity |

### Priority Labels

| Label | Suggested meaning |
|—|—|
| `priority:critical` | Immediate attention required |
| `priority:high` | Significant user or business impact |
| `priority:medium` | Normal development priority |
| `priority:low` | Minor improvement |

Suggested label colors are optional. Maintain a consistent palette across the repository.

## 7. Admission and Educational Data Standards

MedOrbits provides educational and admission-related information. Such information requires additional verification.

When reviewing data-related submissions:

- Prefer official government and regulatory sources.
- Prefer official counselling authority notifications.
- Check the applicable academic session.
- Record the publication or notification date.
- Distinguish current information from historical information.
- Verify eligibility requirements before updating content.
- Do not publish unverified admission guarantees.
- Do not treat a third-party claim as an official admission policy.

Recommended metadata for verified educational records:

```json
{
  “source_url”: “https://official-source.gov.in/“,
  “source_title”: “Official Admission Notification”,
  “academic_session”: “2026-2027”,
  “last_verified”: “2026-11-30”,
  “verification_status”: “verified”,
  “effective_from”: “2026-01-01”
}
```

Replace example values with information from the actual authoritative source.

## 8. Security and Privacy Guidelines

GitHub issues are generally public.

Never submit:

- Passwords or login credentials.
- API keys or access tokens.
- Private SSH keys.
- Database connection strings containing credentials.
- Session cookies.
- Payment card information.
- Bank account details.
- Private applicant documents.
- Medical records or other sensitive personal information.
- Confidential institutional information.

### Security Vulnerabilities

Do not report exploitable security vulnerabilities through public issues.

Use the private vulnerability reporting process described in:

`../SECURITY.md`

Ensure GitHub private vulnerability reporting is enabled and tested before relying on it.

### Logs and Screenshots

Before submitting logs or screenshots:

1. Remove personal information.
2. Remove authentication headers.
3. Remove tokens and secret values.
4. Remove private URLs and identifiers.
5. Retain only the technical details needed to reproduce the issue.

## 9. GitHub Issue Form Configuration

The `config.yml` file controls issue creation options and contact links.

Example:

```yaml
blank_issues_enabled: false

contact_links:
  - name: MedOrbits Website
    url: https://medorbits.in/
    about: Visit the official MedOrbits website.

  - name: Security Vulnerability Reporting
    url: https://github.com/vivekchoubey444-del/MedOrbits/security/advisories/new
    about: Privately report a security vulnerability.

  - name: Contribution Guidelines
    url: https://github.com/vivekchoubey444-del/MedOrbits/blob/main/.github/CONTRIBUTING.md
    about: Read the contribution guidelines.
```

Adjust repository URLs if the repository owner or default branch changes.

## 10. YAML Validation

All issue forms should be validated before merging.

Recommended checks:

- Valid YAML syntax.
- Unique field IDs within each form.
- Supported GitHub Issue Form field types.
- Correct `validations.required` configuration.
- Correct dropdown and checkbox options.
- Existing GitHub labels.
- Valid public contact links.
- No secrets or private data in example content.

### Local Validation

Install a YAML parser if one is not already available:

```bash
python -m pip install PyYAML
```

Validate all issue templates:

```bash
python - <<‘PY’
from pathlib import Path
import yaml

directory = Path(“.github/ISSUE_TEMPLATE”)

for file in sorted(directory.glob(“*.yml”)):
    if file.name == “config.yml”:
        pass

    try:
        with file.open(“r”, encoding=“utf-8”) as stream:
            data = yaml.safe_load(stream)

        if not isinstance(data, dict):
            raise ValueError(“Expected a YAML mapping at the top level”)

        if file.name != “config.yml”:
            if not isinstance(data.get(“name”), str):
                raise ValueError(“Missing or invalid template name”)

            if not isinstance(data.get(“body”), list):
                raise ValueError(“Missing or invalid template body”)

        print(f”PASS: {file}”)

    except Exception as error:
        print(f”FAIL: {file}: {error}”)
        raise SystemExit(1)

print(“Issue template YAML validation completed.”)
PY
```

This checks YAML parsing and basic structure. It does not fully validate GitHub’s Issue Forms schema or verify that labels and URLs work.

## 11. Template Maintenance

Maintainers should:

- Keep all templates consistent.
- Remove obsolete questions.
- Avoid unnecessarily long forms.
- Keep required fields limited to essential information.
- Update labels when repository conventions change.
- Verify external links periodically.
- Review privacy warnings.
- Keep documentation synchronized with actual templates.
- Test issue forms after significant modifications.

### Recommended Review Schedule

| Review area | Suggested frequency |
|—|—|
| YAML syntax | Every pull request |
| GitHub form compatibility | After template changes |
| Contact links | Quarterly |
| Labels | Quarterly |
| Security warnings | Quarterly |
| Educational data instructions | When admission policies change |
| Full template review | Every 6 months |

## 12. Contribution Guidelines

Contributors modifying issue forms should:

1. Follow the repository contribution guidelines.
2. Use descriptive field IDs.
3. Provide meaningful descriptions and placeholders.
4. Avoid collecting unnecessary personal information.
5. Validate YAML before submitting.
6. Check that referenced labels exist.
7. Test the form in GitHub before merging.
8. Update this README when templates are added, removed, or renamed.

See:

- `../CONTRIBUTING.md`
- `../CODE_OF_CONDUCT.md`
- `../SECURITY.md`
- `../SUPPORT.md`

## 13. Important Limitations

GitHub Issue Forms provide structured submissions, but they do not automatically:

- Verify submitted factual claims.
- Validate external API availability.
- Assign technical severity correctly.
- Guarantee implementation of feature requests.
- Provide private customer support.
- Enforce a complete development lifecycle.
- Automatically create all referenced labels.
- Protect confidential information included by users.

Additional GitHub Actions, repository settings, permissions, and maintainer procedures may be required.

## 14. Official References

- GitHub Issue Forms: https://docs.github.com/en/communities/using-templates-to-encourage-useful-issues-and-pull-requests/syntax-for-issue-forms
- Configuring issue templates: https://docs.github.com/en/communities/using-templates-to-encourage-useful-issues-and-pull-requests/configuring-issue-templates-for-your-repository
- Managing labels: https://docs.github.com/en/issues/using-labels-and-milestones-to-track-work/managing-labels
- GitHub Security Advisories: https://docs.github.com/en/code-security/security-advisories

—

## MedOrbits Repository

**Repository:** https://github.com/vivekchoubey444-del/MedOrbits

**Website:** https://medorbits.in/

**Directory:** `.github/ISSUE_TEMPLATE/`

Maintained as part of the MedOrbits repository governance and contribution framework.
