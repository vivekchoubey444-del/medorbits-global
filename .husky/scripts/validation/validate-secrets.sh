
#!/bin/sh
#
# MedOrbits -- Staged Secret and Credential Scanner
# File: .husky/scripts/validation/validate-secrets.sh
#
# Purpose:
#   Detect exposed credentials and sensitive files before Git commits.
#
# Default scanning target:
#   Git index (staged content), not the working-tree copy.
#
# Requirements:
#   - POSIX sh
#   - Git
#   - Python 3.9+
#
# Usage:
#   validate-secrets.sh
#   validate-secrets.sh --staged
#   validate-secrets.sh --help
#
# Exit codes:
#   0  No findings
#   1  Secret or sensitive-file finding
#   2  Invalid invocation
#   3  Git repository unavailable
#   4  Required dependency unavailable
#
# Security:
#   - Scans Git index blob contents.
#   - Detects unresolved merge stages.
#   - Rejects staged symbolic links.
#   - Does not print matched secret values.
#   - Does not modify files or Git index.
#   - Does not execute repository content.
#
# Important:
#   This is a baseline scanner, not a replacement for Gitleaks,
#   TruffleHog, GitHub Secret Scanning, or historical scanning.
#

set -u

SCRIPT_NAME="validate-secrets.sh"

fail() {
    code="$1"
    shift
    printf '[MedOrbits][ERROR] %s: %s\n' "$SCRIPT_NAME" "$*" >&2
    exit "$code"
}

usage() {
    cat <<'USAGE'
MedOrbits secret scanner

Usage:
  validate-secrets.sh [options]

Options:
  --staged    Scan staged Git index content (default).
  --help      Display help.

The scanner examines staged Git blobs, not unstaged working-tree
changes. Secret values are never printed.
USAGE
}

while [ "$#" -gt 0 ]; do
    case "$1" in
        --staged)
            ;;
        --help|-h)
            usage
            exit 0
            ;;
        *)
            fail 2 "Unknown argument: $1"
            ;;
    esac
    shift
done

command -v git >/dev/null 2>&1 ||
    fail 4 "Git is required."

command -v python3 >/dev/null 2>&1 ||
    fail 4 "Python 3 is required."

REPO_ROOT=$(git rev-parse --show-toplevel 2>/dev/null) ||
    fail 3 "Run this validator inside a Git repository."

[ -d "$REPO_ROOT" ] ||
    fail 3 "Repository root is unavailable."

export MEDORBITS_SECRET_REPO_ROOT="$REPO_ROOT"

python3 - <<'PY'
from __future__ import annotations

import os
import re
import subprocess
import sys
from pathlib import Path


EXIT_FINDINGS = 1
EXIT_INVOCATION = 2
EXIT_REPOSITORY = 3

MAX_BLOB_BYTES = 2 * 1024 * 1024
MAX_STAGED_FILES = 50_000

ROOT = Path(".")
FINDINGS: list[tuple[str, str, int | None]] = []
WARNINGS: list[str] = []

# Exact filename exemptions for common public examples.
# These files are still scanned for actual credential patterns.
SAFE_ENV_FILENAMES = {
    ".env.example",
    ".env.sample",
    ".env.template",
    ".env.defaults",
}

# Sensitive names are blocked independently of content.
BLOCKED_FILENAMES = {
    ".env",
    ".env.local",
    ".env.production",
    ".env.development",
    ".env.staging",
    ".npmrc",
    ".pypirc",
    "credentials.json",
    "service-account.json",
    "service_account.json",
    "id_rsa",
    "id_dsa",
    "id_ecdsa",
    "id_ed25519",
    "private.key",
    "server.key",
}

BLOCKED_EXTENSIONS = {
    ".pem",
    ".p12",
    ".pfx",
    ".key",
    ".keystore",
    ".jks",
    ".kdb",
    ".ppk",
}

BLOCKED_SUFFIXES = (
    ".dump",
    ".sql.gz",
    ".sqlite",
    ".sqlite3",
)

# Each rule identifies a pattern, not the matched value.
PATTERNS: list[tuple[str, re.Pattern[bytes]]] = [
    (
        "PRIVATE_KEY",
        re.compile(
            rb"-----BEGIN "
            rb"(?:RSA |EC |DSA |OPENSSH |PGP )?"
            rb"PRIVATE KEY-----"
        ),
    ),
    (
        "AWS_ACCESS_KEY",
        re.compile(rb"\b(?:AKIA|ASIA)[A-Z0-9]{16}\b"),
    ),
    (
        "GITHUB_TOKEN",
        re.compile(
            rb"\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|"
            rb"github_pat_[A-Za-z0-9_]{20,})\b"
        ),
    ),
    (
        "SLACK_TOKEN",
        re.compile(
            rb"\bxox[baprs]-[A-Za-z0-9-]{10,}\b"
        ),
    ),
    (
        "GOOGLE_API_KEY",
        re.compile(rb"\bAIza[0-9A-Za-z_-]{30,}\b"),
    ),
    (
        "STRIPE_SECRET_KEY",
        re.compile(rb"\bsk_(?:live|test)_[A-Za-z0-9]{16,}\b"),
    ),
    (
        "NPM_ACCESS_TOKEN",
        re.compile(rb"\bnpm_[A-Za-z0-9]{30,}\b"),
    ),
    (
        "SENDGRID_API_KEY",
        re.compile(
            rb"\bSG\.[A-Za-z0-9_-]{16,}\."
            rb"[A-Za-z0-9_-]{16,}\b"
        ),
    ),
    (
        "DATABASE_CREDENTIAL_URL",
        re.compile(
            rb"\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis)"
            rb"://[^/\s:@]+:[^@\s/]{4,}@",
            re.IGNORECASE,
        ),
    ),
    (
        "GENERIC_CREDENTIAL_URL",
        re.compile(
            rb"\bhttps?://[^/\s:@]+:[^@\s/]{8,}@",
            re.IGNORECASE,
        ),
    ),
    (
        "JWT_TOKEN",
        re.compile(
            rb"\beyJ[A-Za-z0-9_-]{10,}\."
            rb"eyJ[A-Za-z0-9_-]{10,}\."
            rb"[A-Za-z0-9_-]{10,}\b"
        ),
    ),
    (
        "GENERIC_SECRET_ASSIGNMENT",
        re.compile(
            rb"""(?ix)
            \b
            (?:api[_-]?key|access[_-]?token|refresh[_-]?token|
               client[_-]?secret|app[_-]?secret|secret[_-]?key|
               private[_-]?key|password|passwd|auth[_-]?token|
               bearer[_-]?token|database[_-]?url)
            \b
            \s*[:=]\s*
            ["']?
            ([A-Za-z0-9_./+=:@-]{16,})
            """
        ),
    ),
]

PLACEHOLDER_VALUES = {
    b"your_api_key",
    b"your_api_key_here",
    b"your_secret",
    b"your_secret_here",
    b"your_token",
    b"your_token_here",
    b"replace_me",
    b"replace-this",
    b"changeme",
    b"change_me",
    b"example",
    b"example_key",
    b"example_secret",
    b"placeholder",
    b"redacted",
    b"none",
    b"null",
    b"undefined",
    b"xxxxxxxxxxxxxxxx",
    b"0000000000000000",
}


def git_bytes(*args: str, input_data: bytes | None = None) -> bytes:
    try:
        result = subprocess.run(
            ["git", *args],
            cwd=ROOT,
            input=input_data,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            check=False,
            timeout=90,
        )
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise RuntimeError(f"Git operation failed: {exc}") from exc

    if result.returncode != 0:
        # Git diagnostics are deliberately not echoed because paths or
        # repository metadata can contain sensitive information.
        raise RuntimeError(f"Git command failed: git {' '.join(args)}")

    return result.stdout


def add_finding(
    path: str,
    rule: str,
    line: int | None = None,
) -> None:
    item = (path, rule, line)

    if item not in FINDINGS:
        FINDINGS.append(item)


def safe_display_path(path: bytes) -> str:
    decoded = path.decode("utf-8", errors="backslashreplace")
    return decoded.replace("\n", "\\n").replace("\r", "\\r").replace(
        "\t", "\\t"
    )


def parse_index() -> list[tuple[str, str, str]]:
    """
    Parse git ls-files --stage -z.

    Returns:
        (mode, object_id, repository-relative path)

    Rejects unmerged entries instead of silently ignoring them.
    """
    raw = git_bytes("ls-files", "--stage", "-z")
    entries: list[tuple[str, str, str]] = []

    for record in raw.split(b"\0"):
        if not record:
            continue

        metadata, separator, path = record.partition(b"\t")

        if not separator:
            raise RuntimeError("Git index contains an invalid entry.")

        fields = metadata.split()

        if len(fields) != 3:
            raise RuntimeError("Git index entry has an invalid format.")

        mode, object_id, stage = fields

        if stage != b"0":
            add_finding(
                safe_display_path(path),
                "UNMERGED_INDEX_ENTRY",
            )
            continue

        if not re.fullmatch(rb"[0-9a-fA-F]{40}|[0-9a-fA-F]{64}", object_id):
            raise RuntimeError("Git index contains an invalid object ID.")

        entries.append(
            (
                mode.decode("ascii"),
                object_id.decode("ascii"),
                safe_display_path(path).replace("\\n", "\n"),
            )
        )

        # The path conversion above is display-safe but must not be used
        # for Git object lookup. The original bytes are retained below.
        entries[-1] = (
            mode.decode("ascii"),
            object_id.decode("ascii"),
            path.decode("utf-8", errors="surrogateescape"),
        )

    if len(entries) > MAX_STAGED_FILES:
        raise RuntimeError(
            f"Staged file count exceeds the {MAX_STAGED_FILES} limit."
        )

    return entries


def path_bytes(path: str) -> bytes:
    return os.fsencode(path)


def check_sensitive_filename(path: str) -> None:
    normalized = path.replace("\\", "/")
    name = normalized.rsplit("/", 1)[-1]
    lower_name = name.lower()

    if lower_name in SAFE_ENV_FILENAMES:
        return

    if lower_name in BLOCKED_FILENAMES:
        add_finding(path, "SENSITIVE_FILENAME")

    if lower_name.startswith(".env."):
        # Permit only explicitly named public examples.
        add_finding(path, "ENVIRONMENT_FILE")

    suffix = Path(lower_name).suffix

    if suffix in BLOCKED_EXTENSIONS:
        add_finding(path, "PRIVATE_KEY_OR_CERTIFICATE_FILE")

    if lower_name.endswith(BLOCKED_SUFFIXES):
        add_finding(path, "DATABASE_DUMP_OR_BACKUP")


def is_probable_binary(data: bytes) -> bool:
    if b"\x00" in data:
        return True

    sample = data[:8192]

    if not sample:
        return False

    control_bytes = sum(
        1
        for byte in sample
        if byte < 32 and byte not in (9, 10, 12, 13)
    )

    return control_bytes / len(sample) > 0.10


def is_placeholder(value: bytes) -> bool:
    normalized = value.strip().strip(b"'\"").lower()

    if normalized in PLACEHOLDER_VALUES:
        return True

    if normalized.startswith(
        (
            b"your_",
            b"replace_",
            b"example_",
            b"placeholder_",
            b"<your",
            b"${",
            b"process.env.",
            b"os.environ",
        )
    ):
        return True

    if re.fullmatch(rb"[x*_-]{16,}", normalized):
        return True

    return False


def scan_blob(path: str, object_id: str) -> None:
    path_encoded = path_bytes(path)

    # Retrieve the staged object by its index object ID. This ensures
    # unstaged working-tree edits cannot hide or alter scan results.
    try:
        result = subprocess.run(
            ["git", "cat-file", "blob", object_id],
            cwd=ROOT,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            check=False,
            timeout=90,
        )
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise RuntimeError(f"Unable to read staged Git object: {exc}") from exc

    if result.returncode != 0:
        raise RuntimeError("Unable to read a staged Git object.")

    data = result.stdout

    if len(data) > MAX_BLOB_BYTES:
        add_finding(path, "FILE_EXCEEDS_SECRET_SCAN_LIMIT")
        return

    if is_probable_binary(data):
        return

    # Scan bytes directly so matching remains deterministic and does not
    # depend on text encoding.
    lines = data.splitlines()

    for line_number, line in enumerate(lines, start=1):
        for rule_name, pattern in PATTERNS:
            for match in pattern.finditer(line):
                # Generic assignment patterns capture the assigned value.
                # Skip known placeholders to reduce false positives.
                if rule_name == "GENERIC_SECRET_ASSIGNMENT":
                    candidate = match.group(1)

                    if is_placeholder(candidate):
                        continue

                    if len(candidate) < 16:
                        continue

                add_finding(path, rule_name, line_number)


def validate_staged_entries(
    entries: list[tuple[str, str, str]],
) -> None:
    scanned = 0

    for mode, object_id, path in entries:
        check_sensitive_filename(path)

        if mode == "120000":
            add_finding(path, "STAGED_SYMBOLIC_LINK")
            continue

        if mode not in {"100644", "100755", "100664", "100775"}:
            # Git submodules are not regular files and are not scanned as blobs.
            if mode == "160000":
                continue

            add_finding(path, "UNEXPECTED_GIT_FILE_MODE")
            continue

        scan_blob(path, object_id)
        scanned += 1

    print(f"[MedOrbits] Scanned {scanned} staged file(s).")


def print_report() -> int:
    if FINDINGS:
        print(
            f"[MedOrbits][BLOCKED] {len(FINDINGS)} security finding(s):",
            file=sys.stderr,
        )

        for path, rule, line in FINDINGS:
            location = f":{line}" if line is not None else ""
            print(
                f"  - {path}{location} [{rule}]",
                file=sys.stderr,
            )

        print(
            "[MedOrbits] Commit rejected. Remove the exposed credential "
            "or sensitive file and stage the corrected content.",
            file=sys.stderr,
        )

        print(
            "[MedOrbits] If a real credential was exposed, revoke or rotate "
            "it. Removing it from the latest commit does not remove it "
            "from Git history.",
            file=sys.stderr,
        )

        return EXIT_FINDINGS

    for message in WARNINGS:
        print(f"[MedOrbits][WARN] {message}", file=sys.stderr)

    print("[MedOrbits][PASS] No configured secret patterns were detected.")
    return 0


def main() -> int:
    global ROOT

    root_value = os.environ.get("MEDORBITS_SECRET_REPO_ROOT")

    if not root_value:
        print(
            "[MedOrbits][ERROR] Repository root is unavailable.",
            file=sys.stderr,
        )
        return EXIT_INVOCATION

    try:
        ROOT = Path(root_value).resolve(strict=True)

        if not ROOT.is_dir():
            raise ValueError("Repository root is not a directory.")

        # Ensure the supplied root really is the current Git worktree.
        actual_root = git_bytes("rev-parse", "--show-toplevel")
        actual = Path(
            os.fsdecode(actual_root.rstrip(b"\n"))
        ).resolve(strict=True)

        if actual != ROOT:
            raise ValueError("Repository root does not match Git metadata.")

        print("[MedOrbits] Scanning staged Git index content.")

        entries = parse_index()
        validate_staged_entries(entries)

        return print_report()

    except (
        OSError,
        RuntimeError,
        ValueError,
    ) as exc:
        print(
            f"[MedOrbits][ERROR] Secret scan could not complete: {exc}",
            file=sys.stderr,
        )
        return EXIT_REPOSITORY


raise SystemExit(main())
PY
