#!/usr/bin/env python3
# MedOrbits Global | Automated GitHub Repository Configuration Manager
# =====================================================================
#
# File: tools/setup_github_files.py
# Version: 3.0.0
# Python: >= 3.10
# Dependencies: Python standard library only
#
# GENERATES
# -——

.github/
    SECURITY.md
    CONTRIBUTING.md
    CODE_OF_CONDUCT.md
    SUPPORT.md
    README.md
    CODEOWNERS
    dependabot.yml
    PULL_REQUEST_TEMPLATE.md
    ISSUE_TEMPLATE/
        config.yml
        bug_report.yml
        feature_request.yml
        documentation.yml
        accessibility_issue.yml
        integration_request.yml
        performance_issue.yml
        admission_data_correction.yml
        question.yml
    workflows/
        repository-validation.yml
        codeql.yml
        dependency-review.yml

SAFETY
——
- Existing files are preserved by default.
- —force backs up existing files before replacement.
- —backup backs up existing files without replacement.
- —force —backup backs up and replaces existing files.
- Symlinked targets and parent directories are rejected.
- File writes use temporary files and atomic publication.
- Generated files are UTF-8 with LF line endings.
- File permissions are configurable.
- No existing files are intentionally deleted.
- No dependencies are installed by this script.
- No GitHub changes are pushed unless explicitly requested.
- Git commits are restricted to generated configuration paths.
- Git pushes never use force.
- Protected branches require explicit authorization.

USAGE
——
python tools/setup_github_files.py
python tools/setup_github_files.py —dry-run
python tools/setup_github_files.py —check
python tools/setup_github_files.py —backup
python tools/setup_github_files.py —force
python tools/setup_github_files.py —force —backup
python tools/setup_github_files.py —root /path/to/MedOrbits

Permission configuration:
python tools/setup_github_files.py —mode 0644

Git automation:
python tools/setup_github_files.py —commit
python tools/setup_github_files.py —commit —message “chore: configure GitHub repository”
python tools/setup_github_files.py —commit —push
python tools/setup_github_files.py —commit —push —branch main —allow-protected-branch

Combined operation:
python tools/setup_github_files.py —force —commit —push

EXIT CODES
-———
0 = Success
1 = File operation, validation, or Git operation failed
2 = Invalid arguments or repository configuration error
“””

from __future__ import annotations

import argparse
import os
import re
import secrets
import stat
import subprocess
import sys
import tempfile

from datetime import datetime, timezone
from pathlib import Path, PurePosixPath


VERSION = “3.0.0”

SCRIPT_PATH = Path(__file__).absolute()
DEFAULT_ROOT = SCRIPT_PATH.parent.parent

MAX_BACKUP_BYTES = 50 * 1024 * 1024
CHUNK_SIZE = 1024 * 1024

DEFAULT_FILE_MODE = 0o644
DEFAULT_DIRECTORY_MODE = 0o755

PROTECTED_BRANCHES = {“main”, “master”}

GIT_TIMEOUT = 120


# ============================================================================
# GITHUB CONFIGURATION FILES
# ============================================================================

FILES: dict[str, str] = {

    “.github/SECURITY.md”: r”””# MedOrbits Security Policy

## Supported Versions

Security fixes should prioritize releases that maintainers actively support.

The maintainers must publish an explicit version-support policy before
claiming that particular versions receive security updates.

## Reporting a Vulnerability

**Do not disclose exploitable vulnerability details, credentials, API keys,
access tokens, private records, or sensitive production information in
public GitHub issues or discussions.**

Use the repository’s verified private vulnerability-reporting channel.

GitHub private vulnerability reporting may be used only if it is enabled
and available for this repository.

If no private reporting channel is available, contact a verified maintainer
through an established private communication channel without publishing
sensitive technical details.

A private report should include, where appropriate:

- Affected component.
- Affected version or commit.
- Potential impact.
- Safe reproduction instructions.
- Relevant logs with secrets removed.
- Suggested remediation, if known.

Never include real passwords, private keys, or unrelated personal data.

## Coordinated Disclosure

Coordinate remediation and disclosure with the maintainers.

Do not assume a report has been received, accepted, or resolved until
confirmation is available.

## Maintainer Checklist

- [ ] Enable and verify private vulnerability reporting.
- [ ] Define supported versions.
- [ ] Define the vulnerability triage process.
- [ ] Establish a realistic response policy.
- [ ] Review repository permissions.
- [ ] Restrict access to sensitive security evidence.
- [ ] Document security incident escalation procedures.
“””,

    “.github/CONTRIBUTING.md”: r”””# Contributing to MedOrbits Global

Thank you for contributing to MedOrbits Global.

## Before You Contribute

1. Review the repository README.
2. Review applicable security and development policies.
3. Search existing issues and pull requests.
4. Confirm the relevant module and ownership.
5. Avoid including secrets or personal information.

## Development Requirements

Follow the runtime versions declared in the root package configuration.

For Node.js and TypeScript changes:

- Follow the repository’s module conventions.
- Preserve strict TypeScript checks.
- Avoid introducing unnecessary dependencies.
- Validate package and lockfile consistency.
- Add tests for meaningful behavior changes.

For Python changes:

- Preserve supported Python compatibility.
- Prefer the Python standard library when practical.
- Validate syntax and error handling.
- Avoid exposing sensitive configuration.

## Pull Requests

A pull request should include:

- A clear description.
- The reason for the change.
- Relevant issue references.
- A summary of affected modules.
- Test and validation results.
- Configuration or migration notes when applicable.

Keep changes focused and reviewable.

## Security

Never commit:

- `.env` files containing real secrets.
- API credentials.
- Private keys.
- Database passwords.
- Session tokens.
- Personal or confidential records.

Report vulnerabilities through the private reporting channel.

## Review

All changes are subject to review.

Passing automated checks does not guarantee acceptance or production readiness.
“””,

    “.github/CODE_OF_CONDUCT.md”: r”””# MedOrbits Global Code of Conduct

## Our Commitment

MedOrbits Global aims to maintain a professional, respectful, inclusive,
and constructive technical community.

## Expected Behavior

Participants are expected to:

- Communicate respectfully.
- Provide constructive technical feedback.
- Respect differing professional perspectives.
- Avoid harassment and discrimination.
- Protect confidential and personal information.
- Respect intellectual property.
- Keep discussions relevant and professional.

## Unacceptable Behavior

Unacceptable behavior includes:

- Harassment or intimidation.
- Discriminatory language.
- Personal attacks.
- Deliberate publication of private information.
- Threats or abusive communication.
- Repeated disruptive conduct.

## Enforcement

Maintainers may remove inappropriate content, restrict participation,
or take other reasonable action in response to violations.

## Reporting

Report conduct concerns privately to a verified repository maintainer.

Do not publish sensitive personal information in public issues.

## Scope

This policy applies to repository issues, pull requests, discussions,
reviews, and other project-related community interactions.
“””,

    “.github/SUPPORT.md”: r”””# MedOrbits Support

## Technical Support

Before requesting assistance:

1. Review the repository documentation.
2. Search existing issues.
3. Check the relevant package README.
4. Confirm the applicable runtime version.
5. Collect sanitized diagnostic information.

## Bug Reports

Use the Bug Report issue form for reproducible software defects.

Include:

- Expected behavior.
- Actual behavior.
- Reproduction steps.
- Relevant runtime versions.
- Sanitized error messages.

## Feature Requests

Use the Feature Request issue form.

Describe the problem, proposed capability, expected benefit,
and relevant implementation constraints.

## Security Issues

Do not use public issues for sensitive vulnerability reports.

Follow `.github/SECURITY.md`.

## Admission and Education Data

For corrections to admission or educational information, provide:

- The affected record or dataset.
- The academic year.
- The relevant institution or authority.
- An authoritative source.
- The proposed correction.

Do not submit personal student records or confidential documents.

## Support Limitations

Public repository support does not establish a service-level agreement,
guaranteed response time, or production support commitment.
“””,

    “.github/README.md”: r”””# GitHub Repository Configuration

This directory contains the governance, automation, contribution,
security, issue-management, and repository-validation configuration
for MedOrbits Global.

## Structure

```text
.github/
├── README.md
├── SECURITY.md
├── CONTRIBUTING.md
├── CODE_OF_CONDUCT.md
├── SUPPORT.md
├── CODEOWNERS
├── dependabot.yml
├── PULL_REQUEST_TEMPLATE.md
├── ISSUE_TEMPLATE/
│   ├── config.yml
│   ├── bug_report.yml
│   ├── feature_request.yml
│   ├── documentation.yml
│   ├── accessibility_issue.yml
│   ├── integration_request.yml
│   ├── performance_issue.yml
│   ├── admission_data_correction.yml
│   └── question.yml
└── workflows/
    ├── repository-validation.yml
    ├── codeql.yml
    └── dependency-review.yml
```

## Automation

Workflows validate repository syntax, inspect code, and review dependency
changes.

Workflow permissions follow the principle of least privilege.

## Maintainer Responsibilities

Maintainers must review:

- Repository permissions.
- CODEOWNERS assignments.
- Private vulnerability reporting.
- Workflow permissions.
- Dependency update policies.
- Branch protection and rulesets.

## Important

Generated configuration is a starting point. Review all files before
enabling production enforcement or merging them into protected branches.
“””,

    “.github/CODEOWNERS”: r”””# MedOrbits Global CODEOWNERS
#
# IMPORTANT:
# Replace the examples below with verified GitHub usernames or teams.
# Do not activate placeholder ownership assignments.
#
# Example:
# * @YOUR_GITHUB_USERNAME
# /tools/ @YOUR_GITHUB_USERNAME
# /.github/ @YOUR_GITHUB_USERNAME
#
# Team ownership example:
# /api/ @YOUR_ORGANIZATION/backend-team
#
# CODEOWNERS entries must reference actual GitHub accounts or teams.
“””,

    “.github/dependabot.yml”: r”””# MedOrbits Global Dependabot Configuration
# Review directory entries against actual package manifests.

version: 2

updates:
  - package-ecosystem: github-actions
    directory: /
    schedule:
      interval: weekly
    open-pull-requests-limit: 5
    labels:
      - dependencies
      - github-actions

  - package-ecosystem: npm
    directory: /
    schedule:
      interval: weekly
    open-pull-requests-limit: 5
    labels:
      - dependencies
      - javascript

  - package-ecosystem: npm
    directory: /tools
    schedule:
      interval: weekly
    open-pull-requests-limit: 5
    labels:
      - dependencies
      - tools

  - package-ecosystem: npm
    directory: /data
    schedule:
      interval: weekly
    open-pull-requests-limit: 5
    labels:
      - dependencies
      - data
“””,

    “.github/PULL_REQUEST_TEMPLATE.md”: r”””# MedOrbits Global Pull Request

## Summary

Describe the change.

## Motivation

Explain the problem or requirement addressed.

## Scope

- [ ] Frontend
- [ ] Backend
- [ ] API
- [ ] Database
- [ ] Education data
- [ ] Environment configuration
- [ ] GitHub automation
- [ ] Documentation
- [ ] Security
- [ ] Accessibility
- [ ] Other

## Implementation

Describe the important implementation details.

## Validation

- [ ] Tests completed.
- [ ] Relevant validation commands passed.
- [ ] No secrets or credentials committed.
- [ ] Documentation updated.
- [ ] Backward compatibility reviewed.
- [ ] Security implications reviewed.

## Database or Configuration Changes

Describe any required migrations or configuration changes.

## Related Issues

Closes #

## Reviewer Notes

Include any information reviewers should consider.
“””,

    “.github/ISSUE_TEMPLATE/config.yml”: r”””blank_issues_enabled: false
contact_links:
  - name: Security vulnerability reporting
    url: https://docs.github.com/en/code-security/security-advisories/working-with-repository-security-advisories/about-repository-security-advisories
    about: Read the security reporting instructions before disclosing sensitive information.
“””,

    “.github/ISSUE_TEMPLATE/bug_report.yml”: r”””name: Bug Report
description: Report a reproducible software defect.
title: “[BUG]: “
labels:
  - bug
body:
  - type: markdown
    attributes:
      value: |
        Do not include passwords, API keys, personal records, or private credentials.

  - type: textarea
    id: summary
    attributes:
      label: Bug Summary
      description: Explain the defect.
    validations:
      required: true

  - type: textarea
    id: reproduction
    attributes:
      label: Reproduction Steps
      description: Provide clear reproduction steps.
    validations:
      required: true

  - type: textarea
    id: expected
    attributes:
      label: Expected Behavior
    validations:
      required: true

  - type: textarea
    id: actual
    attributes:
      label: Actual Behavior
    validations:
      required: true

  - type: input
    id: runtime
    attributes:
      label: Runtime Version
      placeholder: Node.js / Python / Browser version

  - type: textarea
    id: logs
    attributes:
      label: Sanitized Logs
      description: Remove all secrets and personal information.
“””,

    “.github/ISSUE_TEMPLATE/feature_request.yml”: r”””name: Feature Request
description: Propose a new feature or improvement.
title: “[FEATURE]: “
labels:
  - enhancement
body:
  - type: textarea
    id: problem
    attributes:
      label: Problem Statement
      description: What problem should this feature solve?
    validations:
      required: true

  - type: textarea
    id: proposal
    attributes:
      label: Proposed Solution
    validations:
      required: true

  - type: textarea
    id: alternatives
    attributes:
      label: Alternatives Considered

  - type: textarea
    id: impact
    attributes:
      label: Expected Impact
“””,

    “.github/ISSUE_TEMPLATE/documentation.yml”: r”””name: Documentation Improvement
description: Report missing, incorrect, or unclear documentation.
title: “[DOCS]: “
labels:
  - documentation
body:
  - type: input
    id: location
    attributes:
      label: Documentation Location
      description: File path or documentation section.
    validations:
      required: true

  - type: textarea
    id: problem
    attributes:
      label: Documentation Problem
    validations:
      required: true

  - type: textarea
    id: suggestion
    attributes:
      label: Suggested Improvement
“””,

    “.github/ISSUE_TEMPLATE/accessibility_issue.yml”: r”””name: Accessibility Issue
description: Report an accessibility barrier.
title: “[ACCESSIBILITY]: “
labels:
  - accessibility
body:
  - type: textarea
    id: location
    attributes:
      label: Affected Page or Component
    validations:
      required: true

  - type: textarea
    id: barrier
    attributes:
      label: Accessibility Barrier
    validations:
      required: true

  - type: input
    id: standard
    attributes:
      label: Relevant Standard
      placeholder: WCAG 2.2 AA, if known

  - type: textarea
    id: environment
    attributes:
      label: Browser, Device, and Assistive Technology
“””,

    “.github/ISSUE_TEMPLATE/integration_request.yml”: r”””name: Integration Request
description: Request an API, platform, or service integration.
title: “[INTEGRATION]: “
labels:
  - integration
body:
  - type: input
    id: service
    attributes:
      label: Service or Platform
    validations:
      required: true

  - type: textarea
    id: objective
    attributes:
      label: Integration Objective
    validations:
      required: true

  - type: textarea
    id: api
    attributes:
      label: API or Technical Documentation

  - type: textarea
    id: security
    attributes:
      label: Security and Authentication Requirements
      description: Never provide actual credentials or tokens.
“””,

    “.github/ISSUE_TEMPLATE/performance_issue.yml”: r”””name: Performance Issue
description: Report a performance or scalability problem.
title: “[PERFORMANCE]: “
labels:
  - performance
body:
  - type: textarea
    id: component
    attributes:
      label: Affected Component
    validations:
      required: true

  - type: textarea
    id: symptoms
    attributes:
      label: Performance Symptoms
    validations:
      required: true

  - type: textarea
    id: measurements
    attributes:
      label: Measurements
      description: Include reproducible timings or resource measurements.

  - type: textarea
    id: environment
    attributes:
      label: Runtime and Deployment Environment
“””,

    “.github/ISSUE_TEMPLATE/admission_data_correction.yml”: r”””name: Admission Data Correction
description: Submit an evidence-based correction to education or admission data.
title: “[DATA CORRECTION]: “
labels:
  - data-quality
  - education
body:
  - type: input
    id: dataset
    attributes:
      label: Dataset or File Path
    validations:
      required: true

  - type: input
    id: academic_year
    attributes:
      label: Academic Year
      placeholder: “2026-2027”
    validations:
      required: true

  - type: input
    id: institution
    attributes:
      label: Institution or Authority

  - type: textarea
    id: current
    attributes:
      label: Existing Data
    validations:
      required: true

  - type: textarea
    id: proposed
    attributes:
      label: Proposed Correction
    validations:
      required: true

  - type: textarea
    id: sources
    attributes:
      label: Official Sources
      description: Provide official URLs or document references.
    validations:
      required: true

  - type: markdown
    attributes:
      value: |
        Do not upload personal student records, identity documents,
        medical records, or confidential admission documents.
“””,

    “.github/ISSUE_TEMPLATE/question.yml”: r”””name: Question
description: Ask a technical or project-related question.
title: “[QUESTION]: “
labels:
  - question
body:
  - type: textarea
    id: question
    attributes:
      label: Question
    validations:
      required: true

  - type: textarea
    id: context
    attributes:
      label: Relevant Context

  - type: textarea
    id: attempted
    attributes:
      label: What Have You Tried?
“””,

    “.github/workflows/repository-validation.yml”: r”””name: MedOrbits Repository Validation

on:
  push:
    branches:
      - main
      - master
  pull_request:
  workflow_dispatch:

permissions:
  contents: read

concurrency:
  group: repository-validation-${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true

jobs:
  validate:
    name: Validate Repository Files
    runs-on: ubuntu-latest
    timeout-minutes: 20

    steps:
      - name: Checkout Repository
        uses: actions/checkout@v4
        with:
          persist-credentials: false

      - name: Set Up Python
        uses: actions/setup-python@v5
        with:
          python-version: “3.12”
          cache: false

      - name: Set Up Node.js
        uses: actions/setup-node@v4
        with:
          node-version: “22”
          check-latest: true

      - name: Install YAML Validator
        run: python -m pip install —disable-pip-version-check “PyYAML>=6.0,<7”

      - name: Validate Repository Files
        shell: bash
        run: |
          python - <<‘PY’
          import ast
          import json
          import os
          import subprocess
          import sys
          import tomllib
          from pathlib import Path

          import yaml
          from yaml.constructor import ConstructorError
          from yaml.nodes import MappingNode

          MAX_FILES = 20000
          MAX_BYTES = 10 * 1024 * 1024

          IGNORED = {
              “.git”, “node_modules”, “.venv”, “venv”,
              “__pycache__”, “.pytest_cache”, “.mypy_cache”,
              “.ruff_cache”, “.tox”, “dist”, “build”,
              “.next”, “.nuxt”, “.turbo”, “.cache”,
              “coverage”, “.repair-backups”,
              “.medorbits-backups”, “repository-reports”,
          }

          EXTENSIONS = {
              “.json”, “.yaml”, “.yml”, “.toml”,
              “.py”, “.js”, “.mjs”, “.cjs”,
              “.sh”, “.bash”,
          }

          root = Path(“.”).resolve()
          errors = []
          files = []

          counts = {
              “json”: 0,
              “yaml”: 0,
              “toml”: 0,
              “python”: 0,
              “javascript”: 0,
              “shell”: 0,
          }

          def scan_error(error):
              errors.append(f”Repository scan error: {error}”)

          for current, directories, filenames in os.walk(
              root,
              topdown=True,
              followlinks=False,
              onerror=scan_error,
          ):
              current_path = Path(current)

              directories[:] = sorted(
                  name for name in directories
                  if name not in IGNORED
                  and not (current_path / name).is_symlink()
              )

              for filename in sorted(filenames):
                  path = current_path / filename

                  if path.is_symlink() or not path.is_file():
                      continue

                  if path.suffix.lower() not in EXTENSIONS:
                      continue

                  files.append(path)

                  if len(files) > MAX_FILES:
                      errors.append(
                          f”Repository exceeds {MAX_FILES} scanned files.”
                      )
                      break

              if errors:
                  break

          if errors:
              for error in errors:
                  print(f”ERROR: {error}”, file=sys.stderr)
              sys.exit(2)

          class UniqueKeyLoader(yaml.SafeLoader):
              pass

          def construct_unique_mapping(loader, node, deep=False):
              if not isinstance(node, MappingNode):
                  raise ConstructorError(
                      None, None, “expected a mapping”, node.start_mark
                  )

              loader.flatten_mapping(node)
              result = {}

              for key_node, value_node in node.value:
                  key = loader.construct_object(key_node, deep=deep)

                  try:
                      duplicate = key in result
                  except TypeError as exc:
                      raise ConstructorError(
                          “while constructing a mapping”,
                          node.start_mark,
                          “unhashable mapping key”,
                          key_node.start_mark,
                      ) from exc

                  if duplicate:
                      raise ConstructorError(
                          “while constructing a mapping”,
                          node.start_mark,
                          f”duplicate key {key!r}”,
                          key_node.start_mark,
                      )

                  result[key] = loader.construct_object(
                      value_node, deep=deep
                  )

              return result

          UniqueKeyLoader.add_constructor(
              yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG,
              construct_unique_mapping,
          )

          def relative(path):
              return path.relative_to(root).as_posix()

          def check_file(path):
              if path.is_symlink():
                  raise ValueError(“symbolic links are not accepted”)

              info = path.stat()

              if not path.is_file():
                  raise ValueError(“not a regular file”)

              if info.st_size > MAX_BYTES:
                  raise ValueError(“file exceeds the validation size limit”)

          def reject_duplicate_json_keys(pairs):
              result = {}

              for key, value in pairs:
                  if key in result:
                      raise ValueError(
                          f”duplicate JSON object key: {key!r}”
                      )
                  result[key] = value

              return result

          def reject_json_constant(value):
              raise ValueError(f”non-standard JSON constant: {value}”)

          def validate_command(command, path):
              check_file(path)

              result = subprocess.run(
                  [*command, str(path)],
                  capture_output=True,
                  text=True,
                  check=False,
                  timeout=30,
              )

              if result.returncode != 0:
                  detail = (
                      result.stderr.strip()
                      or result.stdout.strip()
                      or f”exit code {result.returncode}”
                  )
                  raise ValueError(detail)

          for path in files:
              suffix = path.suffix.lower()
              name = relative(path)

              try:
                  if suffix == “.json”:
                      check_file(path)
                      with path.open(“r”, encoding=“utf-8-sig”) as handle:
                          json.load(
                              handle,
                              object_pairs_hook=reject_duplicate_json_keys,
                              parse_constant=reject_json_constant,
                          )
                      counts[“json”] += 1

                  elif suffix in {“.yaml”, “.yml”}:
                      check_file(path)
                      with path.open(“r”, encoding=“utf-8-sig”) as handle:
                          for _ in yaml.load_all(
                              handle, Loader=UniqueKeyLoader
                          ):
                              pass
                      counts[“yaml”] += 1

                  elif suffix == “.toml”:
                      check_file(path)
                      with path.open(“rb”) as handle:
                          tomllib.load(handle)
                      counts[“toml”] += 1

                  elif suffix == “.py”:
                      check_file(path)
                      source = path.read_text(encoding=“utf-8-sig”)
                      ast.parse(source, filename=name)
                      counts[“python”] += 1

                  elif suffix in {“.js”, “.mjs”, “.cjs”}:
                      validate_command([“node”, “—check”], path)
                      counts[“javascript”] += 1

                  elif suffix in {“.sh”, “.bash”}:
                      validate_command([“bash”, “-n”], path)
                      counts[“shell”] += 1

              except (
                  OSError,
                  UnicodeError,
                  ValueError,
                  SyntaxError,
                  yaml.YAMLError,
                  tomllib.TOMLDecodeError,
                  subprocess.SubprocessError,
              ) as exc:
                  errors.append(f”{name}: {exc}”)

          print(“MedOrbits Repository Validation”)
          print(“=“ * 36)

          for category, count in counts.items():
              print(f”{category.title():14} {count}”)

          print(f”{‘Total files’:14} {sum(counts.values())}”)

          if errors:
              print(“\nValidation failures:”)

              for error in errors:
                  print(f”ERROR: {error}”)

              sys.exit(1)

          print(“\nAll repository syntax checks passed.”)
          PY

      - name: Validate Git Diff
        if: github.event_name == ‘pull_request’
        run: git diff —check “${{ github.event.pull_request.base.sha }}”...HEAD

      - name: Validation Summary
        if: always()
        env:
          JOB_STATUS: ${{ job.status }}
        run: echo “Repository validation job status: $JOB_STATUS”
“””,

    “.github/workflows/codeql.yml”: r”””name: MedOrbits CodeQL Security Analysis

on:
  push:
    branches:
      - main
      - master
  pull_request:
  schedule:
    - cron: “23 3 * * 1”
  workflow_dispatch:

permissions:
  contents: read
  security-events: write

concurrency:
  group: codeql-${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true

jobs:
  analyze:
    name: Analyze ${{ matrix.language }}
    runs-on: ubuntu-latest
    timeout-minutes: 30

    strategy:
      fail-fast: false
      matrix:
        include:
          - language: javascript-typescript
            build-mode: none
          - language: python
            build-mode: none

    steps:
      - name: Checkout Repository
        uses: actions/checkout@v4
        with:
          persist-credentials: false

      - name: Initialize CodeQL
        uses: github/codeql-action/init@v3
        with:
          languages: ${{ matrix.language }}
          build-mode: ${{ matrix.build-mode }}

      - name: Perform CodeQL Analysis
        uses: github/codeql-action/analyze@v3
        with:
          category: “/language:${{ matrix.language }}”
“””,

    “.github/workflows/dependency-review.yml”: r”””name: MedOrbits Dependency Review

on:
  pull_request:
    branches:
      - main
      - master
  workflow_dispatch:

permissions:
  contents: read

jobs:
  dependency-review:
    name: Review Dependency Changes
    runs-on: ubuntu-latest
    if: github.event_name == ‘pull_request’
    permissions:
      contents: read

    steps:
      - name: Checkout Repository
        uses: actions/checkout@v4
        with:
          persist-credentials: false

      - name: Dependency Review
        uses: actions/dependency-review-action@v4
        with:
          fail-on-severity: high
“””
}


# ============================================================================
# ARGUMENTS
# ============================================================================

def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=“Automated MedOrbits GitHub configuration setup.”,
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        “—root”,
        type=Path,
        default=DEFAULT_ROOT,
        help=“Repository root directory.”,
    )

    parser.add_argument(
        “—force”,
        action=“store_true”,
        help=“Back up and replace existing regular files.”,
    )

    parser.add_argument(
        “—backup”,
        action=“store_true”,
        help=“Back up existing files without replacing them.”,
    )

    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Show planned operations without writing files or backups.”,
    )

    parser.add_argument(
        “—check”,
        action=“store_true”,
        help=“Check expected files and target-path safety.”,
    )

    parser.add_argument(
        “—mode”,
        default=“0644”,
        help=“Permission mode for generated files, in octal.”,
    )

    parser.add_argument(
        “—commit”,
        action=“store_true”,
        help=“Commit generated configuration files.”,
    )

    parser.add_argument(
        “—push”,
        action=“store_true”,
        help=“Push the generated commit to the configured Git remote.”,
    )

    parser.add_argument(
        “—message”,
        default=“chore: configure MedOrbits GitHub repository”,
        help=“Git commit message.”,
    )

    parser.add_argument(
        “—remote”,
        default=“origin”,
        help=“Git remote used for pushing.”,
    )

    parser.add_argument(
        “—branch”,
        default=None,
        help=“Explicit destination branch. Defaults to current branch.”,
    )

    parser.add_argument(
        “—allow-protected-branch”,
        action=“store_true”,
        help=“Allow committing/pushing to main or master.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”%(prog)s {VERSION}”,
    )

    args = parser.parse_args()

    if args.check and (
        args.force or args.backup or args.dry_run
        or args.commit or args.push
    ):
        parser.error(
            “—check cannot be combined with write, backup, “
            “dry-run, commit, or push options”
        )

    if args.push and not args.commit:
        parser.error(“—push requires —commit”)

    if args.dry_run and (args.commit or args.push):
        parser.error(
            “—dry-run cannot be combined with —commit or —push”
        )

    if not re.fullmatch(r”0?[0-7]{3,4}”, args.mode):
        parser.error(“—mode must be a valid octal permission such as 0644”)

    try:
        mode = int(args.mode, 8)
    except ValueError:
        parser.error(“Invalid file permission mode”)

    if mode & 0o7000:
        parser.error(“Special permission bits are not allowed”)

    if mode & 0o022:
        parser.error(“Generated files cannot be group/world writable”)

    args.file_mode = mode

    if not args.message.strip():
        parser.error(“—message cannot be empty”)

    if not re.fullmatch(r”[A-Za-z0-9._-]+”, args.remote):
        parser.error(“Invalid Git remote name”)

    if args.branch and not re.fullmatch(
        r”[A-Za-z0-9._/-]+”, args.branch
    ):
        parser.error(“Invalid Git branch name”)

    return args


# ============================================================================
# REPOSITORY VALIDATION
# ============================================================================

def validate_root(root_input: Path) -> Path:
    root_input = root_input.expanduser().absolute()

    try:
        info = root_input.lstat()
    except OSError as exc:
        raise ValueError(
            f”Cannot inspect repository root: {exc}”
        ) from exc

    if stat.S_ISLNK(info.st_mode):
        raise ValueError(“Repository root cannot be a symbolic link.”)

    if not stat.S_ISDIR(info.st_mode):
        raise ValueError(“Repository root must be a directory.”)

    try:
        root = root_input.resolve(strict=True)
    except (OSError, RuntimeError) as exc:
        raise ValueError(
            f”Cannot resolve repository root: {exc}”
        ) from exc

    return root


def is_repository_root(root: Path) -> bool:
    for name in (“.git”, “.github”):
        entry = root / name

        try:
            info = entry.lstat()
        except FileNotFoundError:
            continue
        except OSError:
            return False

        if stat.S_ISLNK(info.st_mode):
            return False

        if name == “.github” and not stat.S_ISDIR(info.st_mode):
            return False

        if name == “.git” and not (
            stat.S_ISDIR(info.st_mode)
            or stat.S_ISREG(info.st_mode)
        ):
            return False

        return True

    return False


def validate_relative_path(relative: str) -> Path:
    if not isinstance(relative, str) or not relative:
        raise ValueError(“Target path must be a non-empty string.”)

    if “\x00” in relative:
        raise ValueError(“NUL byte is not allowed in target paths.”)

    if “\\” in relative:
        raise ValueError(“Backslashes are not allowed in target paths.”)

    pure = PurePosixPath(relative)

    if pure.is_absolute():
        raise ValueError(f”Absolute target path forbidden: {relative}”)

    if not pure.parts or any(
        part in {“”, “.”, “..”} for part in pure.parts
    ):
        raise ValueError(f”Unsafe target path: {relative}”)

    return Path(*pure.parts)


def inspect_components(root: Path, target: Path) -> None:
    try:
        relative = target.relative_to(root)
    except ValueError as exc:
        raise ValueError(
            “Target escapes the repository root.”
        ) from exc

    root_info = root.lstat()

    if stat.S_ISLNK(root_info.st_mode):
        raise ValueError(“Repository root cannot be a symlink.”)

    if not stat.S_ISDIR(root_info.st_mode):
        raise ValueError(“Repository root is not a directory.”)

    current = root

    for component in relative.parts:
        current = current / component

        try:
            info = current.lstat()
        except FileNotFoundError:
            continue
        except OSError as exc:
            raise ValueError(
                f”Cannot inspect path component {current}: {exc}”
            ) from exc

        if stat.S_ISLNK(info.st_mode):
            raise ValueError(
                f”Symbolic link in target path: {current}”
            )


def validate_target(root: Path, relative: str) -> Path:
    target = root / validate_relative_path(relative)

    inspect_components(root, target)

    try:
        info = target.lstat()
    except FileNotFoundError:
        return target

    if not stat.S_ISREG(info.st_mode):
        raise ValueError(
            f”Target is not a regular file: {relative}”
        )

    return target


# ============================================================================
# SAFE DIRECTORY AND FILE OPERATIONS
# ============================================================================

def secure_mkdirs(
    root: Path,
    directory: Path,
) -> None:
    inspect_components(root, directory)

    try:
        relative = directory.relative_to(root)
    except ValueError as exc:
        raise ValueError(
            “Directory escapes repository root.”
        ) from exc

    current = root

    for component in relative.parts:
        current = current / component

        try:
            current.mkdir(mode=DEFAULT_DIRECTORY_MODE)
        except FileExistsError:
            pass

        info = current.lstat()

        if stat.S_ISLNK(info.st_mode) or not stat.S_ISDIR(info.st_mode):
            raise ValueError(
                f”Unsafe directory component: {current}”
            )


def open_regular_file_no_follow(path: Path):
    flags = os.O_RDONLY | getattr(os, “O_NOFOLLOW”, 0)
    descriptor = os.open(path, flags)

    try:
        info = os.fstat(descriptor)

        if not stat.S_ISREG(info.st_mode):
            raise ValueError(f”Not a regular file: {path}”)

        if info.st_size > MAX_BACKUP_BYTES:
            raise ValueError(
                f”File exceeds backup size limit: {path}”
            )

        return os.fdopen(descriptor, “rb”)

    except Exception:
        os.close(descriptor)
        raise


def backup_file(source: Path, root: Path) -> Path:
    relative = source.relative_to(root)

    timestamp = datetime.now(timezone.utc).strftime(
        “%Y%m%dT%H%M%S%fZ”
    )

    backup_root = (
        root
        / “.repair-backups”
        / f”{timestamp}-{secrets.token_hex(4)}”
    )

    destination = backup_root / relative

    secure_mkdirs(root, destination.parent)
    inspect_components(root, source)

    with open_regular_file_no_follow(source) as src:
        flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL
        flags |= getattr(os, “O_NOFOLLOW”, 0)

        descriptor = os.open(destination, flags, 0o600)

        try:
            with os.fdopen(descriptor, “wb”) as dst:
                total = 0

                while True:
                    chunk = src.read(CHUNK_SIZE)

                    if not chunk:
                        break

                    total += len(chunk)

                    if total > MAX_BACKUP_BYTES:
                        raise ValueError(
                            “Source exceeded the backup size limit.”
                        )

                    dst.write(chunk)

                dst.flush()
                os.fsync(dst.fileno())

        except Exception:
            destination.unlink(missing_ok=True)
            raise

    return destination


def atomic_write(
    root: Path,
    target: Path,
    content: str,
    mode: int,
    overwrite: bool,
    expected_identity: tuple[int, int] | None = None,
) -> None:
    inspect_components(root, target)
    secure_mkdirs(root, target.parent)

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=f”.{target.name}.setup-“,
        suffix=“.tmp”,
        dir=target.parent,
    )

    temporary = Path(temporary_name)

    try:
        os.fchmod(descriptor, mode)

        with os.fdopen(
            descriptor,
            “w”,
            encoding=“utf-8”,
            newline=“\n”,
        ) as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())

        inspect_components(root, target)

        if overwrite:
            info = target.lstat()

            if not stat.S_ISREG(info.st_mode):
                raise ValueError(
                    f”Refusing to replace unsafe target: {target}”
                )

            if expected_identity is not None:
                actual = (info.st_dev, info.st_ino)

                if actual != expected_identity:
                    raise ValueError(
                        f”Target changed during setup: {target}”
                    )

            os.replace(temporary, target)

        else:
            # Exclusive publication: do not overwrite a newly created file.
            os.link(temporary, target)
            temporary.unlink()

        try:
            directory_fd = os.open(
                target.parent,
                os.O_RDONLY | getattr(os, “O_DIRECTORY”, 0),
            )
            try:
                os.fsync(directory_fd)
            finally:
                os.close(directory_fd)
        except OSError:
            pass

    finally:
        try:
            temporary.unlink(missing_ok=True)
        except OSError:
            pass


# ============================================================================
# FILE GENERATION
# ============================================================================

def write_file(
    root: Path,
    relative: str,
    content: str,
    args: argparse.Namespace,
    created: list[str],
    updated: list[str],
    backed_up: list[str],
    preserved: list[str],
    errors: list[str],
) -> None:
    try:
        target = validate_target(root, relative)

        try:
            original_stat = target.lstat()
            exists = True
        except FileNotFoundError:
            original_stat = None
            exists = False

        if exists and original_stat is not None:
            if args.backup and not args.force:
                if args.dry_run:
                    print(f”DRY-RUN: Would back up {relative}”)
                    return

                backup = backup_file(target, root)
                backed_up.append(relative)
                print(
                    f”BACKUP: {backup.relative_to(root).as_posix()}”
                )
                return

            if not args.force:
                preserved.append(relative)
                print(f”PRESERVED: {relative}”)
                return

        if args.dry_run:
            action = “update” if exists else “create”
            print(f”DRY-RUN: Would {action} {relative}”)
            return

        if exists:
            assert original_stat is not None

            backup = backup_file(target, root)
            print(
                f”BACKUP: {backup.relative_to(root).as_posix()}”
            )

            atomic_write(
                root=root,
                target=target,
                content=content,
                mode=args.file_mode,
                overwrite=True,
                expected_identity=(
                    original_stat.st_dev,
                    original_stat.st_ino,
                ),
            )

            updated.append(relative)

        else:
            atomic_write(
                root=root,
                target=target,
                content=content,
                mode=args.file_mode,
                overwrite=False,
            )

            created.append(relative)

    except FileExistsError:
        preserved.append(relative)
        print(f”NOTICE: Concurrent target creation; preserved {relative}”)

    except (OSError, ValueError, RuntimeError) as exc:
        errors.append(f”{relative}: {exc}”)


# ============================================================================
# CHECK MODE
# ============================================================================

def check_configuration(root: Path) -> int:
    print(“MedOrbits GitHub Configuration Check”)
    print(“=“ * 39)
    print(f”Repository: {root}”)

    errors = []
    missing = []

    try:
        inspect_components(root, root / “.github”)
    except (OSError, ValueError) as exc:
        print(f”ERROR: .github: {exc}”, file=sys.stderr)
        return 1

    for relative in FILES:
        try:
            target = validate_target(root, relative)

            try:
                target.lstat()
                exists = True
            except FileNotFoundError:
                exists = False

            if exists:
                print(f”EXISTS:  {relative}”)
            else:
                print(f”MISSING: {relative}”)
                missing.append(relative)

        except (OSError, ValueError, RuntimeError) as exc:
            errors.append(f”{relative}: {exc}”)

    if errors:
        for error in errors:
            print(f”ERROR: {error}”, file=sys.stderr)
        return 1

    if missing:
        print(f”\nMissing files: {len(missing)}”)
        return 1

    print(“\nAll expected files exist and passed path-safety checks.”)
    return 0


# ============================================================================
# GIT AUTOMATION
# ============================================================================

def git(
    root: Path,
    arguments: list[str],
    check: bool = True,
) -> subprocess.CompletedProcess[str]:
    result = subprocess.run(
        [“git”, *arguments],
        cwd=root,
        capture_output=True,
        text=True,
        check=False,
        timeout=GIT_TIMEOUT,
    )

    if check and result.returncode != 0:
        detail = result.stderr.strip() or result.stdout.strip()
        raise RuntimeError(
            f”Git command failed ({‘ ‘.join(arguments)}): {detail}”
        )

    return result


def validate_git_repository(root: Path) -> None:
    result = git(root, [“rev-parse”, “—show-toplevel”], check=False)

    if result.returncode != 0:
        raise RuntimeError(
            “Git operations require an initialized Git repository.”
        )

    actual_root = Path(result.stdout.strip()).resolve()

    if actual_root != root.resolve():
        raise RuntimeError(
            “Selected directory is not the Git repository root.”
        )


def get_current_branch(root: Path) -> str:
    result = git(
        root,
        [“symbolic-ref”, “—quiet”, “—short”, “HEAD”],
        check=False,
    )

    if result.returncode != 0:
        raise RuntimeError(
            “Detached HEAD detected. Checkout a branch before committing.”
        )

    branch = result.stdout.strip()

    if not branch:
        raise RuntimeError(“Unable to determine current Git branch.”)

    return branch


def commit_generated_files(
    root: Path,
    paths: list[str],
    message: str,
) -> bool:
    if not paths:
        print(“GIT: No generated files were changed.”)
        return False

    validate_git_repository(root)

    # Protect pre-existing staged changes to managed paths.
    staged = git(
        root,
        [“diff”, “—cached”, “—quiet”, “—“, *paths],
        check=False,
    )

    if staged.returncode == 1:
        raise RuntimeError(
            “Generated paths already contain staged changes. “
            “Review or commit them separately before running this operation.”
        )

    if staged.returncode not in (0, 1):
        raise RuntimeError(“Unable to inspect the Git staging area.”)

    git(root, [“add”, “—“, *paths])

    # —only restricts the commit to these generated paths.
    git(
        root,
        [
            “commit”,
            “—only”,
            “-m”,
            message,
            “—“,
            *paths,
        ],
    )

    print(“GIT: Generated configuration commit created.”)
    return True


def push_generated_commit(
    root: Path,
    remote: str,
    branch: str,
    allow_protected: bool,
) -> None:
    validate_git_repository(root)

    if branch in PROTECTED_BRANCHES and not allow_protected:
        raise RuntimeError(
            f”Push to protected branch ‘{branch}’ requires “
            “—allow-protected-branch.”
        )

    remote_check = git(
        root,
        [“remote”, “get-url”, remote],
        check=False,
    )

    if remote_check.returncode != 0:
        raise RuntimeError(
            f”Git remote ‘{remote}’ does not exist.”
        )

    print(f”GIT: Pushing HEAD to {remote}/{branch}”)

    # Normal push only. No —force or —force-with-lease.
    git(
        root,
        [
            “push”,
            remote,
            f”HEAD:refs/heads/{branch}”,
        ],
    )

    print(“GIT: Push completed successfully.”)


# ============================================================================
# MAIN
# ============================================================================

def main() -> int:
    args = parse_args()

    try:
        root = validate_root(args.root)
    except ValueError as exc:
        print(f”ERROR: {exc}”, file=sys.stderr)
        return 2

    if not is_repository_root(root):
        print(
            “ERROR: Repository root not recognized. “
            “Expected a .git entry or a real .github directory.”,
            file=sys.stderr,
        )
        return 2

    if args.check:
        return check_configuration(root)

    if args.commit or args.push:
        try:
            validate_git_repository(root)
        except RuntimeError as exc:
            print(f”ERROR: {exc}”, file=sys.stderr)
            return 2

        current_branch = get_current_branch(root)
        target_branch = args.branch or current_branch

        if target_branch in PROTECTED_BRANCHES and not (
            args.allow_protected_branch
        ):
            print(
                f”ERROR: Branch ‘{target_branch}’ is protected by this “
                “setup tool. Add —allow-protected-branch only after “
                “reviewing the changes.”,
                file=sys.stderr,
            )
            return 2

        if args.push and target_branch != current_branch:
            print(
                “ERROR: Push destination must match the current branch. “
                “Checkout the intended branch before running the script.”,
                file=sys.stderr,
            )
            return 2

    created: list[str] = []
    updated: list[str] = []
    backed_up: list[str] = []
    preserved: list[str] = []
    errors: list[str] = []

    for relative, content in FILES.items():
        write_file(
            root=root,
            relative=relative,
            content=content,
            args=args,
            created=created,
            updated=updated,
            backed_up=backed_up,
            preserved=preserved,
            errors=errors,
        )

    print(“\nMedOrbits GitHub Configuration Setup”)
    print(“=“ * 42)
    print(f”Version:       {VERSION}”)
    print(f”Repository:    {root}”)
    print(f”Generated:     {len(created)}”)
    print(f”Updated:       {len(updated)}”)
    print(f”Backed up:     {len(backed_up)}”)
    print(f”Preserved:     {len(preserved)}”)
    print(f”Errors:        {len(errors)}”)
    print(f”File mode:     {args.file_mode:04o}”)

    for path in created:
        print(f”CREATED:   {path}”)

    for path in updated:
        print(f”UPDATED:   {path}”)

    for path in backed_up:
        print(f”BACKED UP: {path}”)

    for path in preserved:
        print(f”PRESERVED: {path}”)

    for error in errors:
        print(f”ERROR: {error}”, file=sys.stderr)

    if args.dry_run:
        print(“\nDRY-RUN: No files, backups, commits, or pushes were made.”)

    if errors:
        print(“\nRESULT: FAILED”)
        return 1

    if args.dry_run:
        return 0

    generated_paths = created + updated

    if args.commit:
        try:
            committed = commit_generated_files(
                root,
                generated_paths,
                args.message,
            )

            if args.push and committed:
                push_generated_commit(
                    root,
                    args.remote,
                    args.branch or get_current_branch(root),
                    args.allow_protected_branch,
                )

        except (RuntimeError, OSError, subprocess.SubprocessError) as exc:
            print(f”GIT ERROR: {exc}”, file=sys.stderr)
            return 1

    print(“\nRESULT: SUCCESS”)
    print(“\nReview generated configuration before relying on it.”)

    print(“\nSuggested manual checks:”)
    print(“  git status —short”)
    print(“  git diff — .github”)
    print(“  git diff —check”)
    print(“  python tools/setup_github_files.py —check”)

    print(
        “\nSECURITY NOTICE: Verify private vulnerability reporting “
        “and replace all CODEOWNERS placeholders.”
    )

    print(
        “\nWORKFLOW NOTICE: Review workflow permissions, action versions, “
        “branch filters, and repository-specific package paths.”
    )

    print(
        “\nDEPENDABOT NOTICE: Confirm that root, /tools, and /data “
        “contain the package manifests expected by Dependabot.”
    )

    print(
        “\nGIT NOTICE: No commit or push was performed unless the “
        “corresponding explicit options were supplied.”
    )

    return 0


if __name__ == “__main__”:
    raise SystemExit(main())
