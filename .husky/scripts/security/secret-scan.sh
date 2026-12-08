
#!/bin/sh
#
# ==============================================================================
# MEDORBITS -- STAGED SECRET SCANNER
# ==============================================================================
#
# File:
#   .husky/scripts/security/secret-scan.sh
#
# Purpose:
#   Detect credentials and sensitive values in staged Git content.
#
# Requirements:
#   - POSIX sh
#   - Python 3.9+
#   - Git 2.30+
#
# Detection coverage:
#   - Private key material
#   - AWS access keys
#   - GitHub access tokens
#   - GitLab access tokens
#   - Slack tokens and webhooks
#   - Stripe secret and restricted keys
#   - Google API keys
#   - npm access tokens
#   - JWT credentials
#   - Database connection credentials
#   - Generic password, secret, token and API-key assignments
#   - Sensitive environment files
#
# Configuration:
#   MEDORBITS_SECRET_SCAN_VERBOSE=0|1
#   MEDORBITS_SECRET_SCAN_MAX_FILE_BYTES=5242880
#   MEDORBITS_SECRET_SCAN_MAX_FILES=10000
#
# Security:
#   - Scans staged Git blobs, not unstaged working-tree content.
#   - Does not execute staged source code.
#   - Does not print suspected secret values.
#   - Does not modify files or Git index.
#   - Uses NUL-delimited Git output for unusual filenames.
#   - Rejects unresolved Git index entries.
#
# Usage:
#   sh .husky/scripts/security/secret-scan.sh
#
# ==============================================================================
 
set -eu

# ------------------------------------------------------------------------------
# Configuration
# ------------------------------------------------------------------------------

MEDORBITS_SECRET_SCAN_VERBOSE="${MEDORBITS_SECRET_SCAN_VERBOSE:-0}"
MEDORBITS_SECRET_SCAN_MAX_FILE_BYTES="${MEDORBITS_SECRET_SCAN_MAX_FILE_BYTES:-5242880}"
MEDORBITS_SECRET_SCAN_MAX_FILES="${MEDORBITS_SECRET_SCAN_MAX_FILES:-10000}"

case "$MEDORBITS_SECRET_SCAN_VERBOSE" in
    0|1) ;;
    *)
        printf '%s\n' "[MedOrbits] ERROR: Invalid verbose setting." >&2
        exit 2
        ;;
esac

case "$MEDORBITS_SECRET_SCAN_MAX_FILE_BYTES" in
    ""|*[!0-9]*)
        printf '%s\n' "[MedOrbits] ERROR: Invalid maximum file size." >&2
        exit 2
        ;;
esac

case "$MEDORBITS_SECRET_SCAN_MAX_FILES" in
    ""|*[!0-9]*)
        printf '%s\n' "[MedOrbits] ERROR: Invalid maximum file count." >&2
        exit 2
        ;;
esac

if [ "$MEDORBITS_SECRET_SCAN_MAX_FILE_BYTES" -lt 1024 ]; then
    printf '%s\n' "[MedOrbits] ERROR: Maximum file size is too small." >&2
    exit 2
fi

if [ "$MEDORBITS_SECRET_SCAN_MAX_FILES" -lt 1 ]; then
    printf '%s\n' "[MedOrbits] ERROR: Maximum file count must be positive." >&2
    exit 2
fi

# ------------------------------------------------------------------------------
# Dependencies
# ------------------------------------------------------------------------------

if ! command -v git >/dev/null 2>&1; then
    printf '%s\n' "[MedOrbits] ERROR: Git is required." >&2
    exit 2
fi

if ! command -v python3 >/dev/null 2>&1; then
    printf '%s\n' "[MedOrbits] ERROR: Python 3 is required." >&2
    exit 2
fi

# ------------------------------------------------------------------------------
# Repository root
# ------------------------------------------------------------------------------

if ! MEDORBITS_SECRET_SCAN_ROOT="$(git rev-parse --show-toplevel 2>/dev/null)"; then
    printf '%s\n' "[MedOrbits] ERROR: Not inside a Git repository." >&2
    exit 2
fi

if ! cd "$MEDORBITS_SECRET_SCAN_ROOT"; then
    printf '%s\n' "[MedOrbits] ERROR: Cannot enter repository root." >&2
    exit 2
fi

export MEDORBITS_SECRET_SCAN_ROOT
export MEDORBITS_SECRET_SCAN_VERBOSE
export MEDORBITS_SECRET_SCAN_MAX_FILE_BYTES
export MEDORBITS_SECRET_SCAN_MAX_FILES

# ------------------------------------------------------------------------------
# Execute scanner
# ------------------------------------------------------------------------------

exec python3 - "$MEDORBITS_SECRET_SCAN_ROOT" <<'PY'
import os
import pathlib
import re
import subprocess
import sys


ROOT = pathlib.Path(sys.argv[1]).resolve()

VERBOSE = os.environ.get("MEDORBITS_SECRET_SCAN_VERBOSE", "0") == "1"
MAX_FILE_BYTES = int(
    os.environ.get("MEDORBITS_SECRET_SCAN_MAX_FILE_BYTES", "5242880")
)
MAX_FILES = int(
    os.environ.get("MEDORBITS_SECRET_SCAN_MAX_FILES", "10000")
)

findings = []
scanned_files = 0
skipped_binary_files = 0
skipped_oversized_files = 0


# ==============================================================================
# Detection patterns
# ==============================================================================

PATTERNS = [
    (
        "PRIVATE_KEY",
        re.compile(
            r"-----BEGIN "
            r"(?:RSA |DSA |EC |OPENSSH |PGP )?"
            r"PRIVATE KEY-----",
            re.IGNORECASE,
        ),
    ),
    (
        "AWS_ACCESS_KEY",
        re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
    ),
    (
        "AWS_SECRET_KEY_ASSIGNMENT",
        re.compile(
            r"""(?i)\baws_secret_access_key\s*[:=]\s*"""
            r"""['"]?([A-Za-z0-9/+=]{35,})"""
        ),
    ),
    (
        "GITHUB_TOKEN",
        re.compile(
            r"\b(?:gh[pousr]_[A-Za-z0-9]{30,255}|"
            r"github_pat_[A-Za-z0-9_]{30,255})\b"
        ),
    ),
    (
        "GITLAB_TOKEN",
        re.compile(r"\bglpat-[A-Za-z0-9_-]{20,}\b"),
    ),
    (
        "SLACK_TOKEN",
        re.compile(
            r"\bxox[baprs]-[A-Za-z0-9-]{10,}\b"
        ),
    ),
    (
        "SLACK_WEBHOOK",
        re.compile(
            r"https://hooks\.slack\.com/services/"
            r"[A-Za-z0-9/_-]{20,}"
        ),
    ),
    (
        "STRIPE_SECRET_KEY",
        re.compile(r"\bsk_(?:live|test)_[A-Za-z0-9]{16,}\b"),
    ),
    (
        "STRIPE_RESTRICTED_KEY",
        re.compile(r"\brk_(?:live|test)_[A-Za-z0-9]{16,}\b"),
    ),
    (
        "GOOGLE_API_KEY",
        re.compile(r"\bAIza[0-9A-Za-z_-]{35}\b"),
    ),
    (
        "NPM_ACCESS_TOKEN",
        re.compile(r"\bnpm_[A-Za-z0-9]{30,}\b"),
    ),
    (
        "JWT_TOKEN",
        re.compile(
            r"\beyJ[A-Za-z0-9_-]{10,}\."
            r"[A-Za-z0-9_-]{10,}\."
            r"[A-Za-z0-9_-]{10,}\b"
        ),
    ),
    (
        "DATABASE_URL_CREDENTIALS",
        re.compile(
            r"""(?i)\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|"""
            r"""redis|amqp)://[^/\s:@]+:[^/\s@]+@"""
        ),
    ),
    (
        "URL_BASIC_AUTH",
        re.compile(
            r"""(?i)\bhttps?://[^/\s:@]+:[^/\s@]{4,}@"""
        ),
    ),
    (
        "GENERIC_SECRET_ASSIGNMENT",
        re.compile(
            r"""(?ix)
            \b
            (?:
                password
                | passwd
                | pwd
                | secret
                | client_secret
                | clientsecret
                | access_token
                | refresh_token
                | auth_token
                | api_key
                | apikey
                | private_key
                | signing_key
                | encryption_key
                | database_password
                | db_password
                | session_secret
                | jwt_secret
            )
            \b
            \s*[:=]\s*
            (?:
                ["']([^"'\r\n]{8,})["']
                |
                ([A-Za-z0-9_./+=:@-]{12,})
            )
            """
        ),
    ),
]


# ==============================================================================
# Helpers
# ==============================================================================

def log(message):
    print("[MedOrbits] " + message)


def debug(message):
    if VERBOSE:
        log("DEBUG: " + message)


def fail(message, code=2):
    print("[MedOrbits] ERROR: " + message, file=sys.stderr)
    raise SystemExit(code)


def run_git(arguments):
    try:
        result = subprocess.run(
            ["git", *arguments],
            cwd=ROOT,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            check=False,
        )
    except OSError:
        fail("Unable to execute Git.")

    if result.returncode != 0:
        fail("Git failed while inspecting staged content.")

    return result.stdout


def validate_relative_path(raw_path):
    path = os.fsdecode(raw_path)

    if not path or path.startswith("/"):
        fail("Invalid staged repository path.")

    parts = pathlib.PurePosixPath(path).parts

    if ".." in parts:
        fail("Staged path escapes the repository.")

    return path


def get_staged_entries():
    """
    Parse Git index records:

        mode SP object-id SP stage TAB path NUL
    """

    output = run_git(["ls-files", "--stage", "-z"])
    entries = {}

    for record in output.split(b"\0"):
        if not record:
            continue

        metadata, separator, raw_path = record.partition(b"\t")

        if not separator:
            fail("Unable to parse Git index metadata.")

        fields = metadata.split()

        if len(fields) != 3:
            fail("Invalid Git index entry.")

        mode, object_id, stage = fields

        path = validate_relative_path(raw_path)

        if stage != b"0":
            fail(
                "Unresolved merge conflict detected in Git index: "
                + repr(path),
                1,
            )

        if mode not in {b"100644", b"100755", b"120000", b"160000"}:
            fail("Unsupported Git index mode.")

        entries[path] = {
            "mode": mode.decode("ascii"),
            "object": object_id.decode("ascii"),
        }

    return entries


def get_changed_paths():
    output = run_git([
        "diff",
        "--cached",
        "--name-only",
        "--diff-filter=ACMRT",
        "-z",
    ])

    return [
        os.fsdecode(path)
        for path in output.split(b"\0")
        if path
    ]


def get_blob(object_id):
    try:
        result = subprocess.run(
            ["git", "cat-file", "blob", object_id],
            cwd=ROOT,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            check=False,
        )
    except OSError:
        fail("Unable to read staged Git object.")

    if result.returncode != 0:
        fail("Unable to read a staged Git blob.")

    return result.stdout


def is_example_or_template(path):
    """
    Do not automatically exempt example files from scanning.
    They are exempt only from filename-based environment-file detection.
    """

    name = pathlib.PurePosixPath(path).name.lower()

    return (
        name.endswith(".example")
        or name.endswith(".sample")
        or name.endswith(".template")
    )


def is_sensitive_environment_file(path):
    name = pathlib.PurePosixPath(path).name.lower()

    if name == ".env":
        return True

    if name.startswith(".env.") and not is_example_or_template(path):
        return True

    return False


def placeholder_value(value):
    normalized = value.strip().strip("\"'").lower()

    placeholders = {
        "",
        "none",
        "null",
        "nil",
        "false",
        "true",
        "undefined",
        "changeme",
        "change-me",
        "replace-me",
        "your-secret",
        "your-secret-here",
        "your-api-key",
        "your-api-key-here",
        "your-token",
        "your-token-here",
        "example",
        "example-secret",
        "example-token",
        "placeholder",
        "dummy",
        "dummy-secret",
        "test",
        "test-secret",
        "redacted",
        "masked",
        "xxxxxxxx",
        "********",
        "process.env",
        "os.getenv",
    }

    if normalized in placeholders:
        return True

    if normalized.startswith((
        "${",
        "$(",
        "process.env.",
        "os.getenv(",
        "getenv(",
        "your_",
        "replace_with_",
        "<your-",
        "<insert-",
    )):
        return True

    return False


def generic_assignment_is_placeholder(match):
    groups = match.groups()

    for value in groups:
        if value is not None:
            return placeholder_value(value)

    return False


def line_has_finding(line):
    matches = []

    for rule, pattern in PATTERNS:
        for match in pattern.finditer(line):
            if rule == "GENERIC_SECRET_ASSIGNMENT":
                if generic_assignment_is_placeholder(match):
                    continue

            matches.append(rule)

    return sorted(set(matches))


def scan_content(path, content):
    global scanned_files
    global skipped_binary_files
    global skipped_oversized_files

    if len(content) > MAX_FILE_BYTES:
        skipped_oversized_files += 1
        fail(
            "Staged file exceeds configured scan limit: "
            + repr(path)
            + ". Increase MEDORBITS_SECRET_SCAN_MAX_FILE_BYTES "
            "only after reviewing the file.",
            1,
        )

    if b"\0" in content:
        skipped_binary_files += 1
        debug("Skipped binary file: " + repr(path))
        return

    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        try:
            text = content.decode("utf-8")
        except UnicodeDecodeError:
            skipped_binary_files += 1
            debug("Skipped non-UTF-8 file: " + repr(path))
            return

    scanned_files += 1

    if is_sensitive_environment_file(path):
        findings.append({
            "path": path,
            "line": 1,
            "rule": "SENSITIVE_ENVIRONMENT_FILE",
        })

    for line_number, line in enumerate(text.splitlines(), start=1):
        rules = line_has_finding(line)

        for rule in rules:
            findings.append({
                "path": path,
                "line": line_number,
                "rule": rule,
            })


# ==============================================================================
# Main
# ==============================================================================

def main():
    log("Staged secret scan started.")

    entries = get_staged_entries()
    changed_paths = get_changed_paths()

    if not changed_paths:
        log("No staged changes to scan.")
        return 0

    if len(changed_paths) > MAX_FILES:
        fail(
            "Staged file count exceeds configured limit: "
            + str(MAX_FILES),
            1,
        )

    for path in changed_paths:
        entry = entries.get(path)

        if entry is None:
            continue

        # Symlinks and submodules are not scanned as ordinary file content.
        if entry["mode"] in {"120000", "160000"}:
            debug("Skipped non-regular Git object: " + repr(path))
            continue

        content = get_blob(entry["object"])
        scan_content(path, content)

    print()
    log("Secret scan summary:")
    log("Staged files examined: " + str(len(changed_paths)))
    log("Text files scanned: " + str(scanned_files))
    log("Binary files skipped: " + str(skipped_binary_files))
    log("Oversized files skipped: " + str(skipped_oversized_files))
    log("Findings: " + str(len(findings)))

    if findings:
        print()
        log("Potential secrets detected:")

        # Deduplicate identical path/line/rule results.
        unique_findings = {
            (
                finding["path"],
                finding["line"],
                finding["rule"],
            )
            for finding in findings
        }

        for path, line_number, rule in sorted(unique_findings):
            print(
                "[MedOrbits] "
                + repr(path)
                + ":"
                + str(line_number)
                + " -- "
                + rule
            )

        print()
        log("Commit blocked. Remove or securely externalize the detected value.")
        log("If a real credential was exposed, revoke and rotate it.")
        return 1

    log("No matching secrets detected in staged text files.")
    log(
        "Note: pattern scanning cannot guarantee detection of every "
        "credential format."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
PY
