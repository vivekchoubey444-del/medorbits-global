
#!/bin/sh
#
# MedOrbits -- Commit Message Validator
# File: .husky/scripts/validation/validate-commit.sh
#
# Purpose:
#   Validate Git commit messages against:
#     .husky/config/commit-rules.json
#
# Compatible with:
#   - POSIX sh
#   - Python 3.9+
#   - Husky 9
#
# Git hook usage:
#   .husky/scripts/validation/validate-commit.sh "$1"
#
# Manual usage:
#   .husky/scripts/validation/validate-commit.sh .git/COMMIT_EDITMSG
#   .husky/scripts/validation/validate-commit.sh --message-file /path/to/message
#   .husky/scripts/validation/validate-commit.sh --help
#
# Exit codes:
#   0  Validation passed
#   1  Commit message validation failed
#   2  Invalid invocation or environment
#   3  Missing or invalid configuration
#   4  Required dependency unavailable
#
# Security:
#   - Does not modify the commit message.
#   - Does not print environment variables or secrets.
#   - Rejects symlinked configuration paths.
#   - Uses Python for structured JSON and message parsing.
#   - Does not execute configuration values.
#
# Note:
#   Local hooks are quality gates, not security boundaries.
#   Enforce commit policy in CI where required.
#

set -u

SCRIPT_NAME="validate-commit.sh"

fail() {
    code="$1"
    shift
    printf '[MedOrbits][ERROR] %s: %s\n' "$SCRIPT_NAME" "$*" >&2
    exit "$code"
}

info() {
    printf '[MedOrbits] %s\n' "$*"
}

usage() {
    cat <<'USAGE'
MedOrbits commit message validator

Usage:
  validate-commit.sh <commit-message-file>
  validate-commit.sh --message-file <file>
  validate-commit.sh --help

The validator reads .husky/config/commit-rules.json from the
Git repository root and validates the supplied commit message.

It does not modify the message file.
USAGE
}

case "${1-}" in
    --help|-h)
        usage
        exit 0
        ;;
    --message-file)
        [ "$#" -eq 2 ] || fail 2 "Expected a file path after --message-file."
        MESSAGE_FILE=$2
        ;;
    "")
        fail 2 "Missing commit message file. Run with --help for usage."
        ;;
    *)
        [ "$#" -eq 1 ] || fail 2 "Unexpected arguments. Run with --help."
        MESSAGE_FILE=$1
        ;;
esac

command -v git >/dev/null 2>&1 ||
    fail 2 "Git is required."

command -v python3 >/dev/null 2>&1 ||
    fail 4 "Python 3 is required."

REPO_ROOT=$(git rev-parse --show-toplevel 2>/dev/null) ||
    fail 2 "This command must run inside a Git repository."

[ -d "$REPO_ROOT" ] ||
    fail 2 "Git repository root is unavailable."

CONFIG_FILE="$REPO_ROOT/.husky/config/commit-rules.json"

[ -f "$MESSAGE_FILE" ] ||
    fail 1 "Commit message file does not exist or is not a regular file."

[ ! -L "$MESSAGE_FILE" ] ||
    fail 1 "Commit message file must not be a symbolic link."

[ -f "$CONFIG_FILE" ] ||
    fail 3 "Commit rules configuration is missing: .husky/config/commit-rules.json"

[ ! -L "$CONFIG_FILE" ] ||
    fail 3 "Commit rules configuration must not be a symbolic link."

export MEDORBITS_COMMIT_REPO_ROOT="$REPO_ROOT"
export MEDORBITS_COMMIT_CONFIG="$CONFIG_FILE"
export MEDORBITS_COMMIT_MESSAGE_FILE="$MESSAGE_FILE"

python3 - <<'PY'
from __future__ import annotations

import json
import os
import re
import stat
import sys
from pathlib import Path
from typing import Any


EXIT_VALIDATION = 1
EXIT_INVOCATION = 2
EXIT_CONFIG = 3

ERRORS: list[str] = []
WARNINGS: list[str] = []


def error(message: str) -> None:
    ERRORS.append(message)


def warning(message: str) -> None:
    WARNINGS.append(message)


def report() -> int:
    for item in WARNINGS:
        print(f"[MedOrbits][WARN] {item}", file=sys.stderr)

    if ERRORS:
        for item in ERRORS:
            print(f"[MedOrbits][ERROR] {item}", file=sys.stderr)
        print(
            f"[MedOrbits] Commit rejected: {len(ERRORS)} validation error(s).",
            file=sys.stderr,
        )
        return EXIT_VALIDATION

    print("[MedOrbits] Commit message validation passed.")
    return 0


def is_within(path: Path, root: Path) -> bool:
    try:
        path.relative_to(root)
        return True
    except ValueError:
        return False


def reject_symlink_components(path: Path, stop_at: Path | None = None) -> None:
    """Reject existing symlink components in a path."""
    current = Path(path.anchor)

    for part in path.parts[1:]:
        current = current / part

        if current.is_symlink():
            raise ValueError(f"Symbolic link detected in path: {current}")

        if stop_at is not None and current == stop_at:
            break


def load_config(config_path: Path, repo_root: Path) -> dict[str, Any]:
    try:
        resolved_root = repo_root.resolve(strict=True)
        resolved_config = config_path.resolve(strict=True)

        if not is_within(resolved_config, resolved_root):
            raise ValueError("Configuration file resolves outside the repository.")

        reject_symlink_components(config_path.absolute(), resolved_root)

        if not resolved_config.is_file():
            raise ValueError("Configuration path is not a regular file.")

        if resolved_config.stat().st_size > 1_000_000:
            raise ValueError("Configuration file exceeds the 1 MB size limit.")

        with resolved_config.open("r", encoding="utf-8") as handle:
            data = json.load(handle)

        if not isinstance(data, dict):
            raise ValueError("The root JSON value must be an object.")

        return data

    except (OSError, UnicodeError, json.JSONDecodeError, ValueError) as exc:
        print(f"[MedOrbits][CONFIG ERROR] {exc}", file=sys.stderr)
        raise SystemExit(EXIT_CONFIG) from exc


def get_path(data: dict[str, Any], *paths: str, default: Any = None) -> Any:
    """Return the first available nested configuration value."""
    for path in paths:
        current: Any = data

        for component in path.split("."):
            if not isinstance(current, dict) or component not in current:
                current = None
                break
            current = current[component]

        if current is not None:
            return current

    return default


def as_bool(value: Any, default: bool = False) -> bool:
    if isinstance(value, bool):
        return value
    if isinstance(value, str):
        normalized = value.strip().lower()
        if normalized in {"true", "yes", "1", "on"}:
            return True
        if normalized in {"false", "no", "0", "off"}:
            return False
    if isinstance(value, int) and value in (0, 1):
        return bool(value)
    return default


def as_int(value: Any, default: int, minimum: int = 0) -> int:
    if isinstance(value, bool):
        return default
    try:
        result = int(value)
    except (TypeError, ValueError, OverflowError):
        return default
    return result if result >= minimum else default


def normalize_types(value: Any) -> set[str]:
    """Accept either a list of types or an object keyed by type."""
    if isinstance(value, dict):
        items = value.keys()
    elif isinstance(value, list):
        items = value
    else:
        return set()

    result: set[str] = set()

    for item in items:
        if isinstance(item, str):
            candidate = item
        elif isinstance(item, dict):
            candidate = item.get("type") or item.get("name")
        else:
            candidate = None

        if isinstance(candidate, str):
            candidate = candidate.strip().lower()
            if re.fullmatch(r"[a-z][a-z0-9-]*", candidate):
                result.add(candidate)

    return result


def normalize_scopes(value: Any) -> set[str]:
    if not isinstance(value, list):
        return set()

    result: set[str] = set()
    for item in value:
        if isinstance(item, str):
            scope = item.strip()
        elif isinstance(item, dict):
            scope = item.get("name") or item.get("scope")
            if isinstance(scope, str):
                scope = scope.strip()
        else:
            continue

        if isinstance(scope, str) and scope:
            result.add(scope)

    return result


def compile_pattern(value: Any, fallback: str, label: str) -> re.Pattern[str]:
    if not isinstance(value, str) or not value:
        value = fallback

    try:
        return re.compile(value)
    except re.error as exc:
        print(
            f"[MedOrbits][CONFIG ERROR] Invalid {label} regular expression: {exc}",
            file=sys.stderr,
        )
        raise SystemExit(EXIT_CONFIG) from exc


def read_message(path: Path, max_bytes: int) -> str:
    try:
        if path.is_symlink():
            raise ValueError("Commit message file must not be a symbolic link.")

        metadata = path.stat()

        if not stat.S_ISREG(metadata.st_mode):
            raise ValueError("Commit message path is not a regular file.")

        if metadata.st_size > max_bytes:
            raise ValueError(
                f"Commit message exceeds the configured {max_bytes}-byte limit."
            )

        raw = path.read_bytes()

        if len(raw) > max_bytes:
            raise ValueError(
                f"Commit message exceeds the configured {max_bytes}-byte limit."
            )

        try:
            return raw.decode("utf-8")
        except UnicodeDecodeError as exc:
            raise ValueError("Commit message must be valid UTF-8.") from exc

    except (OSError, ValueError) as exc:
        error(str(exc))
        return ""


def meaningful_lines(message: str) -> list[str]:
    """Ignore Git comment lines when examining the body and footers."""
    return [
        line
        for line in message.splitlines()
        if not line.lstrip().startswith("#")
    ]


def extract_header(
    message: str,
    types: set[str],
    allow_unknown_types: bool,
) -> tuple[str, str | None, bool, str] | None:
    lines = meaningful_lines(message)

    if not lines:
        error("Commit message is empty.")
        return None

    header = lines[0].strip()

    if not header:
        error("Commit subject must not be empty.")
        return None

    # Conventional Commits:
    # type(scope)!: subject
    # type!: subject
    # type(scope): subject
    # type: subject
    match = re.fullmatch(
        r"(?P<type>[a-z][a-z0-9-]*)"
        r"(?:\((?P<scope>[^()\r\n]+)\))?"
        r"(?P<breaking>!)?: "
        r"(?P<subject>\S.*)",
        header,
    )

    if not match:
        error(
            "Commit subject must follow Conventional Commits: "
            "type(scope): subject"
        )
        return None

    commit_type = match.group("type")
    scope = match.group("scope")
    breaking = bool(match.group("breaking"))
    subject = match.group("subject")

    if types and commit_type not in types and not allow_unknown_types:
        error(
            f"Commit type '{commit_type}' is not allowed. "
            f"Allowed types: {', '.join(sorted(types))}."
        )

    return commit_type, scope, breaking, subject


def validate_message(config: dict[str, Any], message: str) -> None:
    conventional = get_path(
        config,
        "conventionalCommits",
        "commitMessage",
        default={},
    )
    if not isinstance(conventional, dict):
        conventional = {}

    standard = get_path(config, "standard", default={})
    if not isinstance(standard, dict):
        standard = {}

    scope_policy = get_path(config, "scopePolicy", default={})
    if not isinstance(scope_policy, dict):
        scope_policy = {}

    subject_policy = get_path(config, "subjectPolicy", default={})
    if not isinstance(subject_policy, dict):
        subject_policy = {}

    body_policy = get_path(config, "bodyPolicy", default={})
    if not isinstance(body_policy, dict):
        body_policy = {}

    footer_policy = get_path(config, "footerPolicy", default={})
    if not isinstance(footer_policy, dict):
        footer_policy = {}

    message_policy = get_path(config, "messagePolicy", default={})
    if not isinstance(message_policy, dict):
        message_policy = {}

    types_value = get_path(
        config,
        "types",
        "commitTypes",
        "conventionalCommits.types",
        "standard.types",
        default=[],
    )
    allowed_types = normalize_types(types_value)

    if not allowed_types:
        allowed_types = {
            "feat", "fix", "docs", "style", "refactor", "perf",
            "test", "build", "ci", "chore", "revert", "security",
        }
        warning("No valid commit type list found; using the standard MedOrbits type set.")

    allow_unknown_types = as_bool(
        get_path(
            config,
            "allowUnknownTypes",
            "standard.allowUnknownTypes",
            default=False,
        )
    )

    max_bytes = as_int(
        get_path(
            config,
            "message.maxBytes",
            "messagePolicy.maxBytes",
            "maxMessageLength",
            default=10_000,
        ),
        10_000,
        1,
    )

    if len(message.encode("utf-8")) > max_bytes:
        error(f"Commit message exceeds {max_bytes} bytes.")

    if "\x00" in message:
        error("Commit message contains a NUL byte.")

    lines = message.splitlines()
    non_comment_lines = meaningful_lines(message)

    # Reject trailing whitespace on authored lines.
    for number, line in enumerate(lines, start=1):
        if line.lstrip().startswith("#"):
            continue
        if line.rstrip(" \t") != line:
            error(f"Trailing whitespace detected on line {number}.")

    if not non_comment_lines:
        error("Commit message contains no commit text.")
        return

    # Support opt-in merge commit exceptions.
    allow_merge = as_bool(
        get_path(
            config,
            "allowMergeCommits",
            "messagePolicy.allowMergeCommits",
            default=True,
        ),
        True,
    )

    first_line = non_comment_lines[0].strip()

    if allow_merge and re.match(r"^Merge (?:branch|pull request|remote-tracking branch)\b", first_line):
        return

    parsed = extract_header(message, allowed_types, allow_unknown_types)
    if parsed is None:
        return

    commit_type, scope, breaking_marker, subject = parsed

    # Subject length policy.
    min_subject = as_int(
        get_path(
            config,
            "subject.minLength",
            "subjectPolicy.minLength",
            "subject.min",
            default=10,
        ),
        10,
        0,
    )
    max_subject = as_int(
        get_path(
            config,
            "subject.maxLength",
            "subjectPolicy.maxLength",
            "subject.max",
            default=100,
        ),
        100,
        1,
    )

    subject_length = len(subject)

    if subject_length < min_subject:
        error(
            f"Subject is too short ({subject_length} characters; minimum {min_subject})."
        )

    if subject_length > max_subject:
        error(
            f"Subject is too long ({subject_length} characters; maximum {max_subject})."
        )

    # Scope policy.
    require_scope = as_bool(
        get_path(
            config,
            "standard.requireScope",
            "scopePolicy.requireScope",
            "scopePolicy.required",
            default=False,
        )
    )

    reject_invalid_scopes = as_bool(
        get_path(
            config,
            "scopePolicy.rejectInvalidScopes",
            default=True,
        ),
        True,
    )

    if require_scope and not scope:
        error("A scope is required, for example: feat(api): add endpoint.")

    if scope:
        scope_regex = compile_pattern(
            get_path(
                config,
                "scopePolicy.pattern",
                "scopePolicy.regex",
                default=None,
            ),
            r"^[a-z0-9]+(?:-[a-z0-9]+)*$",
            "scope",
        )

        if reject_invalid_scopes and not scope_regex.fullmatch(scope):
            error(
                f"Invalid scope '{scope}'. Use lowercase letters, numbers, "
                "and hyphen-separated words."
            )

        allowed_scopes = normalize_scopes(
            get_path(
                config,
                "scopePolicy.allowedScopes",
                "scopePolicy.scopes",
                default=[],
            )
        )

        enforce_scope_list = as_bool(
            get_path(config, "scopePolicy.enforceAllowedScopes", default=False)
        )

        if enforce_scope_list and allowed_scopes and scope not in allowed_scopes:
            error(
                f"Scope '{scope}' is not in the configured allowed scope list."
            )

    # Subject capitalization and punctuation.
    require_lowercase = as_bool(
        get_path(
            config,
            "subject.requireLowercaseStart",
            "subjectPolicy.requireLowercaseStart",
            "standard.lowercaseSubject",
            default=True,
        ),
        True,
    )

    if require_lowercase and subject and subject[0].isalpha() and not subject[0].islower():
        error("Subject must begin with a lowercase letter.")

    reject_period = as_bool(
        get_path(
            config,
            "subject.rejectTrailingPeriod",
            "subjectPolicy.rejectTrailingPeriod",
            "standard.rejectTrailingPeriod",
            default=True,
        ),
        True,
    )

    if reject_period and subject.endswith("."):
        error("Subject must not end with a period.")

    # Body separation: if a body exists, it must follow a blank line.
    body_lines = non_comment_lines[1:]
    has_body_text = any(line.strip() for line in body_lines)

    if has_body_text and len(non_comment_lines) > 1 and non_comment_lines[1].strip():
        error("A blank line is required between the subject and body.")

    require_body = as_bool(
        get_path(
            config,
            "body.requireBody",
            "bodyPolicy.requireBody",
            default=False,
        )
    )

    if require_body and not has_body_text:
        error("A commit body is required by the configured policy.")

    # Body line length, if configured.
    max_body_line = get_path(
        config,
        "body.maxLineLength",
        "bodyPolicy.maxLineLength",
        default=None,
    )

    if max_body_line is not None:
        max_body_line = as_int(max_body_line, 0, 1)
        if max_body_line:
            for number, line in enumerate(non_comment_lines[2:], start=3):
                if len(line) > max_body_line:
                    error(
                        f"Body line {number} exceeds the configured "
                        f"{max_body_line}-character limit."
                    )

    # Breaking change marker and footer.
    has_breaking_footer = any(
        re.match(r"^BREAKING CHANGE:\s*\S", line)
        for line in non_comment_lines
    )

    if breaking_marker or has_breaking_footer:
        breaking_allowed = as_bool(
            get_path(
                config,
                "breakingChanges.enabled",
                "breakingChanges.allow",
                "standard.allowBreakingChanges",
                default=True,
            ),
            True,
        )
        if not breaking_allowed:
            error("Breaking changes are disabled by the commit rules.")

        if breaking_marker and not has_breaking_footer:
            require_description = as_bool(
                get_path(
                    config,
                    "breakingChanges.requireFooter",
                    "breakingChanges.requireDescription",
                    default=False,
                )
            )
            if require_description:
                error(
                    "A breaking-change marker (!) must be accompanied by "
                    "a BREAKING CHANGE: footer."
                )

    # Issue references.
    issue_policy = get_path(config, "issueReferences", default={})
    if not isinstance(issue_policy, dict):
        issue_policy = {}

    required_types = issue_policy.get("requireForTypes", [])
    if not isinstance(required_types, list):
        required_types = []

    required_types = {
        item.strip().lower()
        for item in required_types
        if isinstance(item, str)
    }

    allow_without_issue = as_bool(
        issue_policy.get("allowWithoutIssue", True),
        True,
    )

    if commit_type in required_types and not allow_without_issue:
        issue_pattern = compile_pattern(
            issue_policy.get("pattern"),
            r"(?:#\d+|(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+#\d+)",
            "issue reference",
        )

        if not issue_pattern.search(message):
            error(
                f"Commit type '{commit_type}' requires an issue or ticket reference."
            )

    # Footer policy: validate configured required footer tokens.
    required_footers = get_path(
        config,
        "footer.required",
        "footerPolicy.required",
        default=[],
    )

    if isinstance(required_footers, list):
        for footer in required_footers:
            if isinstance(footer, str) and footer.strip():
                token = footer.strip()
                if not any(line.startswith(token) for line in non_comment_lines):
                    error(f"Required commit footer is missing: {token}")

    # Reject common accidental placeholder subjects.
    reject_placeholders = as_bool(
        get_path(
            config,
            "subject.rejectPlaceholders",
            "subjectPolicy.rejectPlaceholders",
            default=True,
        ),
        True,
    )

    if reject_placeholders and re.search(
        r"\b(todo|fixme|temporary|placeholder|wip)\b",
        subject,
        flags=re.IGNORECASE,
    ):
        error("Subject contains a prohibited placeholder term.")


def main() -> int:
    repo_value = os.environ.get("MEDORBITS_COMMIT_REPO_ROOT")
    config_value = os.environ.get("MEDORBITS_COMMIT_CONFIG")
    message_value = os.environ.get("MEDORBITS_COMMIT_MESSAGE_FILE")

    if not repo_value or not config_value or not message_value:
        print("[MedOrbits][ERROR] Required validator environment is missing.", file=sys.stderr)
        return EXIT_INVOCATION

    repo_root = Path(repo_value)
    config_path = Path(config_value)
    message_path = Path(message_value)

    if not repo_root.is_dir():
        print("[MedOrbits][ERROR] Repository root is unavailable.", file=sys.stderr)
        return EXIT_INVOCATION

    config = load_config(config_path, repo_root)

    max_bytes = as_int(
        get_path(
            config,
            "message.maxBytes",
            "messagePolicy.maxBytes",
            "maxMessageLength",
            default=10_000,
        ),
        10_000,
        1,
    )

    message = read_message(message_path, max_bytes)
    if ERRORS:
        return report()

    validate_message(config, message)
    return report()


if __name__ == "__main__":
    raise SystemExit(main())
PY
