
#!/bin/sh
#
# ==============================================================================
# MEDORBITS -- SENSITIVE FILE POLICY ENFORCER
# ==============================================================================
#
# File:
#   .husky/scripts/security/sensitive-files.sh
#
# Purpose:
#   Prevent sensitive, private, temporary and inappropriate generated files
#   from being committed to the MedOrbits repository.
#
# Requirements:
#   - POSIX sh
#   - Python 3.9+
#   - Git 2.30+
#
# Scope:
#   - Examines all stage-zero paths in the Git index.
#   - Detects sensitive filenames and directory locations.
#   - Detects database dumps, local databases and backup artifacts.
#   - Detects private credentials, environment files and key stores.
#   - Detects common local runtime and generated artifacts.
#   - Allows explicitly named environment example templates.
#
# Configuration:
#   MEDORBITS_SENSITIVE_VERBOSE=0|1
#   MEDORBITS_SENSITIVE_SCOPE=index|changed
#   MEDORBITS_SENSITIVE_CHECK_UNTRACKED=0|1
#
# Security:
#   - Read-only.
#   - Does not print file contents or credential values.
#   - Does not delete or unstage files.
#   - Uses NUL-delimited Git output.
#   - Rejects unresolved Git index entries.
#   - Does not follow symlinks.
#
# Usage:
#   sh .husky/scripts/security/sensitive-files.sh
#
# ==============================================================================

set -eu

# ------------------------------------------------------------------------------
# Configuration
# ------------------------------------------------------------------------------

MEDORBITS_SENSITIVE_VERBOSE="${MEDORBITS_SENSITIVE_VERBOSE:-0}"
MEDORBITS_SENSITIVE_SCOPE="${MEDORBITS_SENSITIVE_SCOPE:-index}"
MEDORBITS_SENSITIVE_CHECK_UNTRACKED="${MEDORBITS_SENSITIVE_CHECK_UNTRACKED:-0}"

case "$MEDORBITS_SENSITIVE_VERBOSE" in
    0|1) ;;
    *)
        printf '%s\n' "[MedOrbits] ERROR: Invalid verbose setting." >&2
        exit 2
        ;;
esac

case "$MEDORBITS_SENSITIVE_CHECK_UNTRACKED" in
    0|1) ;;
    *)
        printf '%s\n' "[MedOrbits] ERROR: Invalid untracked-file setting." >&2
        exit 2
        ;;
esac

case "$MEDORBITS_SENSITIVE_SCOPE" in
    index|changed) ;;
    *)
        printf '%s\n' \
            "[MedOrbits] ERROR: Scope must be 'index' or 'changed'." >&2
        exit 2
        ;;
esac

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

if ! MEDORBITS_SENSITIVE_ROOT="$(git rev-parse --show-toplevel 2>/dev/null)"; then
    printf '%s\n' "[MedOrbits] ERROR: Not inside a Git repository." >&2
    exit 2
fi

if ! cd "$MEDORBITS_SENSITIVE_ROOT"; then
    printf '%s\n' "[MedOrbits] ERROR: Cannot enter repository root." >&2
    exit 2
fi

export MEDORBITS_SENSITIVE_ROOT
export MEDORBITS_SENSITIVE_VERBOSE
export MEDORBITS_SENSITIVE_SCOPE
export MEDORBITS_SENSITIVE_CHECK_UNTRACKED

# ------------------------------------------------------------------------------
# Execute validator
# ------------------------------------------------------------------------------

exec python3 - "$MEDORBITS_SENSITIVE_ROOT" <<'PY'
import os
import pathlib
import subprocess
import sys

from collections import Counter


ROOT = pathlib.Path(sys.argv[1]).resolve()

VERBOSE = os.environ.get("MEDORBITS_SENSITIVE_VERBOSE", "0") == "1"
SCOPE = os.environ.get("MEDORBITS_SENSITIVE_SCOPE", "index")
CHECK_UNTRACKED = (
    os.environ.get("MEDORBITS_SENSITIVE_CHECK_UNTRACKED", "0") == "1"
)

findings = []
checked = Counter()


# ==============================================================================
# Policy definitions
# ==============================================================================

# Exact filenames that should not be committed.
BLOCKED_NAMES = {
    ".env",
    ".env.local",
    ".env.production",
    ".env.development",
    ".env.staging",
    ".env.test.local",
    ".npmrc",
    ".pypirc",
    ".netrc",
    ".git-credentials",
    "credentials",
    "credentials.json",
    "service-account.json",
    "application_default_credentials.json",
    "id_rsa",
    "id_dsa",
    "id_ecdsa",
    "id_ed25519",
    "known_hosts.local",
    "kubeconfig",
    "terraform.tfstate",
    "terraform.tfstate.backup",
}

# Private-key and credential-container extensions.
BLOCKED_EXTENSIONS = {
    ".pem",
    ".key",
    ".p12",
    ".pfx",
    ".p7b",
    ".p7c",
    ".jks",
    ".keystore",
    ".ppk",
    ".asc",
}

# Backup, editor and temporary-file extensions.
BACKUP_EXTENSIONS = {
    ".bak",
    ".backup",
    ".old",
    ".orig",
    ".rej",
    ".swp",
    ".swo",
    ".tmp",
    ".temp",
    ".save",
}

# Common local database extensions.
DATABASE_EXTENSIONS = {
    ".sqlite",
    ".sqlite3",
    ".db",
    ".mdb",
}

# Generated runtime and diagnostic extensions.
RUNTIME_EXTENSIONS = {
    ".log",
    ".trace",
    ".pid",
    ".prof",
    ".core",
}

# Directories that must not contain tracked sensitive material.
BLOCKED_DIRECTORIES = {
    "credentials",
    "private",
    "private-keys",
    "private_keys",
    "secrets",
    "secret",
    "runtime",
    "sessions",
    ".ssh",
}

# Exact local configuration locations.
BLOCKED_PATHS = {
    ".aws/credentials",
    ".docker/config.json",
    ".kube/config",
    ".config/gcloud/application_default_credentials.json",
    ".terraform/terraform.tfstate",
}

# Generated directories commonly inappropriate for source control.
GENERATED_DIRECTORIES = {
    "coverage",
    ".coverage",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".tox",
    ".venv",
    "venv",
    "__pycache__",
    ".next",
    ".nuxt",
    ".turbo",
    ".cache",
    "node_modules",
    "dist",
    "build",
    "tmp",
    "temp",
    ".tmp",
    ".temp",
}

# Explicitly permitted examples and templates.
#
# These are filename exemptions only. Their contents must still be checked
# by secret-scan.sh.
ALLOWED_EXACT_NAMES = {
    ".env.example",
    ".env.sample",
    ".env.template",
}

ALLOWED_SUFFIXES = (
    ".example",
    ".sample",
    ".template",
)

# Files whose names often indicate database dumps.
DATABASE_DUMP_NAMES = {
    "dump.sql",
    "database.sql",
    "db.sql",
    "backup.sql",
    "production.sql",
    "production-dump.sql",
    "database-dump.sql",
    "db-dump.sql",
    "data-dump.sql",
    "backup.sql.gz",
    "database.sql.gz",
    "dump.sql.gz",
}


# ==============================================================================
# Output helpers
# ==============================================================================

def log(message):
    print("[MedOrbits] " + message)


def debug(message):
    if VERBOSE:
        log("DEBUG: " + message)


def add_finding(path, rule, severity="ERROR"):
    findings.append({
        "path": path,
        "rule": rule,
        "severity": severity,
    })


def fail(message, code=2):
    print("[MedOrbits] ERROR: " + message, file=sys.stderr)
    raise SystemExit(code)


# ==============================================================================
# Git helpers
# ==============================================================================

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
        fail("Git failed while inspecting repository paths.")

    return result.stdout


def normalize_path(raw_path):
    path = os.fsdecode(raw_path)

    if not path or path.startswith("/"):
        fail("Invalid repository path encountered.")

    parts = pathlib.PurePosixPath(path).parts

    if ".." in parts:
        fail("Repository path escapes repository.")

    return path


def read_index():
    """
    Git index record:

        mode SP object-id SP stage TAB path NUL
    """

    output = run_git(["ls-files", "--stage", "-z"])
    entries = {}

    for record in output.split(b"\0"):
        if not record:
            continue

        metadata, separator, raw_path = record.partition(b"\t")

        if not separator:
            fail("Malformed Git index record.")

        fields = metadata.split()

        if len(fields) != 3:
            fail("Invalid Git index metadata.")

        mode, object_id, stage = fields

        path = normalize_path(raw_path)

        if stage != b"0":
            fail(
                "Unresolved Git merge conflict: " + repr(path),
                1,
            )

        if mode not in {
            b"100644",
            b"100755",
            b"120000",
            b"160000",
        }:
            fail("Unsupported Git index mode.")

        entries[path] = {
            "mode": mode.decode("ascii"),
            "object": object_id.decode("ascii"),
        }

    return entries


def changed_paths():
    output = run_git([
        "diff",
        "--cached",
        "--name-only",
        "--diff-filter=ACMRT",
        "-z",
    ])

    return {
        os.fsdecode(path)
        for path in output.split(b"\0")
        if path
    }


def untracked_paths():
    output = run_git([
        "ls-files",
        "--others",
        "--exclude-standard",
        "-z",
    ])

    return [
        os.fsdecode(path)
        for path in output.split(b"\0")
        if path
    ]


# ==============================================================================
# Classification helpers
# ==============================================================================

def is_example_file(name):
    lowered = name.lower()

    if lowered in ALLOWED_EXACT_NAMES:
        return True

    return lowered.endswith(ALLOWED_SUFFIXES)


def classify_path(path):
    """
    Return a policy violation description, or None if the path is allowed.
    """

    normalized = path.replace("\\", "/").strip("/")
    lowered = normalized.lower()

    parts = pathlib.PurePosixPath(lowered).parts

    if not parts:
        return None

    name = parts[-1]
    suffix = pathlib.PurePosixPath(name).suffix

    # Explicitly permitted example files are not blocked by filename rules.
    # They are still scanned for actual credentials by secret-scan.sh.
    example = is_example_file(name)

    if not example and (
        name in BLOCKED_NAMES
        or (name.startswith(".env.") and name not in ALLOWED_EXACT_NAMES)
    ):
        return "SENSITIVE_CONFIGURATION_FILE"

    if lowered in BLOCKED_PATHS:
        return "SENSITIVE_CREDENTIAL_LOCATION"

    if not example and suffix in BLOCKED_EXTENSIONS:
        return "PRIVATE_KEY_OR_KEYSTORE_FILE"

    if suffix in BACKUP_EXTENSIONS:
        return "BACKUP_OR_TEMPORARY_FILE"

    if suffix in DATABASE_EXTENSIONS:
        return "LOCAL_DATABASE_FILE"

    if suffix in RUNTIME_EXTENSIONS:
        return "RUNTIME_OR_DIAGNOSTIC_FILE"

    if name in DATABASE_DUMP_NAMES:
        return "DATABASE_DUMP_FILE"

    if name.endswith(".sql.gz"):
        if any(token in name for token in ("dump", "backup", "database", "production")):
            return "DATABASE_DUMP_FILE"

    if name.endswith("~"):
        return "EDITOR_BACKUP_FILE"

    if any(part in BLOCKED_DIRECTORIES for part in parts[:-1]):
        return "SENSITIVE_DIRECTORY"

    if any(part in GENERATED_DIRECTORIES for part in parts[:-1]):
        return "GENERATED_OR_LOCAL_ARTIFACT_DIRECTORY"

    if name in {".ds_store", "thumbs.db", "desktop.ini"}:
        return "OPERATING_SYSTEM_METADATA_FILE"

    if name in {
        "npm-debug.log",
        "yarn-debug.log",
        "pnpm-debug.log",
        "debug.log",
    }:
        return "PACKAGE_MANAGER_DEBUG_LOG"

    return None


# ==============================================================================
# Untracked filesystem checks
# ==============================================================================

def validate_untracked_path(path):
    if not path or path.startswith("/"):
        return

    parts = pathlib.PurePosixPath(path).parts

    if ".." in parts:
        return

    absolute = ROOT / path

    try:
        metadata = os.lstat(absolute)
    except OSError:
        return

    if os.path.islink(absolute):
        # Do not follow untracked symlinks.
        debug("Untracked symlink not followed: " + repr(path))
        return

    if not os.path.isfile(absolute):
        return

    checked["untracked_files"] += 1

    rule = classify_path(path)

    if rule:
        add_finding(path, rule, "WARNING")


# ==============================================================================
# Main
# ==============================================================================

def main():
    log("Sensitive-file policy validation started.")
    log("Inspection scope: " + SCOPE)

    entries = read_index()

    if SCOPE == "changed":
        selected = changed_paths()
        paths = sorted(path for path in selected if path in entries)
    else:
        paths = sorted(entries)

    for path in paths:
        entry = entries[path]

        # Git submodules do not represent ordinary files in this repository.
        if entry["mode"] == "160000":
            checked["submodules_skipped"] += 1
            continue

        checked["tracked_files"] += 1

        rule = classify_path(path)

        if rule:
            add_finding(path, rule)

    if CHECK_UNTRACKED:
        log("Checking untracked files.")

        for path in untracked_paths():
            validate_untracked_path(path)

    print()
    log("Sensitive-file validation summary:")
    log("Tracked files inspected: " + str(checked["tracked_files"]))
    log("Untracked files inspected: " + str(checked["untracked_files"]))
    log("Submodules skipped: " + str(checked["submodules_skipped"]))

    errors = [
        finding for finding in findings
        if finding["severity"] == "ERROR"
    ]

    warnings = [
        finding for finding in findings
        if finding["severity"] == "WARNING"
    ]

    log("Policy violations: " + str(len(errors)))
    log("Untracked-file warnings: " + str(len(warnings)))

    if findings:
        print()
        log("Sensitive or prohibited files detected:")

        for finding in sorted(
            findings,
            key=lambda item: (item["path"], item["rule"]),
        ):
            print(
                "[MedOrbits] "
                + finding["severity"]
                + ": "
                + repr(finding["path"])
                + " -- "
                + finding["rule"]
            )

    if errors:
        print()
        log("Commit blocked. Remove prohibited files from the Git index.")
        log("Do not delete local files unless you have verified they are disposable.")
        return 1

    log("Sensitive-file policy validation passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
PY
