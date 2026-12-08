
#!/bin/sh
#
# ==============================================================================
# MEDORBITS -- DEPENDENCY SECURITY AUDITOR
# ==============================================================================
#
# File:
#   .husky/scripts/security/dependency-audit.sh
#
# Purpose:
#   Audit Node.js and Python dependencies for known vulnerabilities.
#
# Requirements:
#   - POSIX sh
#   - Python 3.9+
#   - Git
#   - npm (when package-lock.json exists)
#   - pip-audit (when Python requirements files exist)
#
# Supported dependency sources:
#   Node.js:
#     package-lock.json
#     npm-shrinkwrap.json
#
#   Python:
#     requirements.txt
#     requirements/*.txt
#     requirements-*.txt
#
# Configuration:
#   MEDORBITS_AUDIT_LEVEL=low|moderate|high|critical
#   MEDORBITS_AUDIT_NODE=1|0
#   MEDORBITS_AUDIT_PYTHON=1|0
#   MEDORBITS_AUDIT_REPORT_DIR=<absolute-path>
#   MEDORBITS_AUDIT_VERBOSE=1|0
#
# Security:
#   - Never runs npm audit fix.
#   - Never modifies dependency manifests or lockfiles.
#   - Does not execute package installation scripts.
#   - Does not print registry credentials.
#   - Does not silently ignore unsupported lockfiles.
#   - Optional reports are written with restrictive permissions.
#
# Usage:
#   sh .husky/scripts/security/dependency-audit.sh
#
# ==============================================================================

set -eu

# ------------------------------------------------------------------------------
# Configuration
# ------------------------------------------------------------------------------

MEDORBITS_AUDIT_LEVEL="${MEDORBITS_AUDIT_LEVEL:-high}"
MEDORBITS_AUDIT_NODE="${MEDORBITS_AUDIT_NODE:-1}"
MEDORBITS_AUDIT_PYTHON="${MEDORBITS_AUDIT_PYTHON:-1}"
MEDORBITS_AUDIT_VERBOSE="${MEDORBITS_AUDIT_VERBOSE:-0}"
MEDORBITS_AUDIT_REPORT_DIR="${MEDORBITS_AUDIT_REPORT_DIR:-}"

case "$MEDORBITS_AUDIT_LEVEL" in
    low|moderate|high|critical) ;;
    *)
        printf '%s\n' "[MedOrbits] ERROR: Invalid audit severity level." >&2
        exit 2
        ;;
esac

for variable_name in \
    MEDORBITS_AUDIT_NODE \
    MEDORBITS_AUDIT_PYTHON \
    MEDORBITS_AUDIT_VERBOSE
do
    eval "variable_value=\${$variable_name}"

    case "$variable_value" in
        0|1) ;;
        *)
            printf '%s\n' \
                "[MedOrbits] ERROR: Invalid configuration: $variable_name" >&2
            exit 2
            ;;
    esac
done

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

if ! MEDORBITS_AUDIT_ROOT="$(git rev-parse --show-toplevel 2>/dev/null)"; then
    printf '%s\n' "[MedOrbits] ERROR: Not inside a Git repository." >&2
    exit 2
fi

if ! cd "$MEDORBITS_AUDIT_ROOT"; then
    printf '%s\n' "[MedOrbits] ERROR: Cannot enter repository root." >&2
    exit 2
fi

# ------------------------------------------------------------------------------
# Report directory validation
# ------------------------------------------------------------------------------

if [ -n "$MEDORBITS_AUDIT_REPORT_DIR" ]; then
    case "$MEDORBITS_AUDIT_REPORT_DIR" in
        /*) ;;
        *)
            printf '%s\n' \
                "[MedOrbits] ERROR: Audit report directory must be absolute." >&2
            exit 2
            ;;
    esac
fi

export MEDORBITS_AUDIT_ROOT
export MEDORBITS_AUDIT_LEVEL
export MEDORBITS_AUDIT_NODE
export MEDORBITS_AUDIT_PYTHON
export MEDORBITS_AUDIT_VERBOSE
export MEDORBITS_AUDIT_REPORT_DIR

# ------------------------------------------------------------------------------
# Execute audit engine
# ------------------------------------------------------------------------------

exec python3 - "$MEDORBITS_AUDIT_ROOT" <<'PY'
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
from datetime import datetime, timezone


ROOT = pathlib.Path(sys.argv[1]).resolve()

LEVEL = os.environ["MEDORBITS_AUDIT_LEVEL"]
AUDIT_NODE = os.environ["MEDORBITS_AUDIT_NODE"] == "1"
AUDIT_PYTHON = os.environ["MEDORBITS_AUDIT_PYTHON"] == "1"
VERBOSE = os.environ["MEDORBITS_AUDIT_VERBOSE"] == "1"
REPORT_DIR = os.environ.get("MEDORBITS_AUDIT_REPORT_DIR", "")

SEVERITY = {
    "low": 1,
    "moderate": 2,
    "high": 3,
    "critical": 4,
}


def log(message):
    print("[MedOrbits] " + message)


def debug(message):
    if VERBOSE:
        log("DEBUG: " + message)


def fail(message, code=2):
    print("[MedOrbits] ERROR: " + message, file=sys.stderr)
    raise SystemExit(code)


def executable(name):
    return shutil.which(name)


def run_command(command, timeout=900):
    """
    Execute an audit command without a shell.

    Environment variables are inherited by the package manager, but
    their values are never printed by this script.
    """

    debug("Running: " + pathlib.Path(command[0]).name)

    try:
        return subprocess.run(
            command,
            cwd=ROOT,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            check=False,
            timeout=timeout,
        )
    except subprocess.TimeoutExpired:
        return None
    except OSError:
        return None


def parse_json_output(result, tool_name):
    if result is None:
        fail(tool_name + " timed out or could not be started.", 1)

    if not result.stdout:
        fail(
            tool_name + " returned no machine-readable report. "
            "Check tool installation and registry connectivity.",
            1,
        )

    try:
        return json.loads(result.stdout.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        fail(
            tool_name + " did not return valid JSON. "
            "Check the tool output and network connectivity.",
            1,
        )


def write_report(filename, report):
    if not REPORT_DIR:
        return

    directory = pathlib.Path(REPORT_DIR)

    try:
        directory.mkdir(mode=0o700, parents=True, exist_ok=True)

        if directory.is_symlink():
            fail("Audit report directory must not be a symbolic link.")

        resolved_directory = directory.resolve()

        if not resolved_directory.is_dir():
            fail("Audit report path is not a directory.")

        target = resolved_directory / filename

        if target.is_symlink():
            fail("Refusing to overwrite a symbolic-link audit report.")

        data = json.dumps(
            report,
            indent=2,
            sort_keys=True,
        ) + "\n"

        descriptor = os.open(
            target,
            os.O_WRONLY | os.O_CREAT | os.O_TRUNC,
            0o600,
        )

        with os.fdopen(descriptor, "w", encoding="utf-8") as stream:
            stream.write(data)

        os.chmod(target, 0o600)

        log("Report written: " + str(target))

    except OSError:
        fail("Unable to write the audit report.", 1)


def npm_lockfile():
    for filename in ("package-lock.json", "npm-shrinkwrap.json"):
        candidate = ROOT / filename

        if candidate.is_file() and not candidate.is_symlink():
            return candidate

    return None


def detect_node_lockfiles():
    names = (
        "pnpm-lock.yaml",
        "yarn.lock",
        "bun.lock",
        "bun.lockb",
    )

    return [
        name
        for name in names
        if (ROOT / name).exists()
    ]


def audit_node():
    package_json = ROOT / "package.json"

    if not package_json.is_file():
        log("No root package.json; Node.js audit skipped.")
        return True, False

    if not AUDIT_NODE:
        log("Node.js dependency audit disabled by configuration.")
        return True, False

    lockfile = npm_lockfile()

    if lockfile is None:
        other_lockfiles = detect_node_lockfiles()

        if other_lockfiles:
            fail(
                "Unsupported Node.js lockfile detected: "
                + ", ".join(other_lockfiles)
                + ". Configure a dedicated audit workflow for "
                "the repository's package manager.",
                1,
            )

        fail(
            "package.json exists, but package-lock.json or "
            "npm-shrinkwrap.json is missing. "
            "Commit an npm lockfile before auditing.",
            1,
        )

    npm = executable("npm")

    if npm is None:
        fail("npm is required for the Node.js dependency audit.", 1)

    log("Auditing Node.js dependencies using npm.")

    result = run_command([
        npm,
        "audit",
        "--json",
    ])

    report = parse_json_output(result, "npm audit")

    if not isinstance(report, dict):
        fail("npm audit returned an unexpected report structure.", 1)

    if "error" in report:
        error = report.get("error")

        if isinstance(error, dict):
            code = error.get("code", "unknown")

            fail(
                "npm audit failed. Registry or lockfile error: "
                + str(code),
                1,
            )

        fail("npm audit returned an error.", 1)

    vulnerabilities = report.get("metadata", {}).get(
        "vulnerabilities",
        {},
    )

    if not isinstance(vulnerabilities, dict):
        fail("npm audit vulnerability metadata is invalid.", 1)

    counts = {}

    for severity in SEVERITY:
        value = vulnerabilities.get(severity, 0)

        if not isinstance(value, int) or value < 0:
            fail("npm audit returned invalid vulnerability counts.", 1)

        counts[severity] = value

    total = sum(counts.values())

    log("Node.js vulnerability summary:")

    for severity in ("critical", "high", "moderate", "low"):
        log(
            severity.capitalize()
            + ": "
            + str(counts[severity])
        )

    details = []

    raw_vulnerabilities = report.get("vulnerabilities", {})

    if isinstance(raw_vulnerabilities, dict):
        for package, item in raw_vulnerabilities.items():
            if not isinstance(item, dict):
                continue

            severity = str(item.get("severity", "unknown")).lower()

            details.append({
                "package": package,
                "severity": severity,
                "direct": bool(item.get("isDirect", False)),
                "range": item.get("range"),
                "fixAvailable": item.get("fixAvailable"),
                "via": [
                    entry.get("name", entry.get("title", "advisory"))
                    if isinstance(entry, dict)
                    else str(entry)
                    for entry in item.get("via", [])
                ],
            })

    audit_report = {
        "tool": "npm audit",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "lockfile": lockfile.name,
        "threshold": LEVEL,
        "summary": counts,
        "total": total,
        "vulnerabilities": details,
    }

    write_report("npm-audit-report.json", audit_report)

    threshold = SEVERITY[LEVEL]

    blocking = sum(
        count
        for severity, count in counts.items()
        if SEVERITY[severity] >= threshold
    )

    if blocking:
        log(
            "Node.js audit failed: "
            + str(blocking)
            + " vulnerabilities meet or exceed the "
            + LEVEL
            + " threshold."
        )
        return False, True

    log("Node.js audit passed the configured severity threshold.")
    return True, True


def python_requirement_files():
    candidates = []

    root_file = ROOT / "requirements.txt"

    if root_file.is_file() and not root_file.is_symlink():
        candidates.append(root_file)

    for pattern in ("requirements/*.txt", "requirements-*.txt"):
        for candidate in ROOT.glob(pattern):
            if candidate.is_file() and not candidate.is_symlink():
                candidates.append(candidate)

    unique = {
        candidate.resolve()
        for candidate in candidates
    }

    return sorted(
        unique,
        key=lambda path: str(path),
    )


def audit_python():
    if not AUDIT_PYTHON:
        log("Python dependency audit disabled by configuration.")
        return True, False

    files = python_requirement_files()

    if not files:
        log(
            "No supported Python requirements files found; "
            "Python dependency audit skipped."
        )
        return True, False

    pip_audit = executable("pip-audit")

    if pip_audit is None:
        fail(
            "pip-audit is required because Python requirements files "
            "are present. Install it in the audit environment.",
            1,
        )

    all_dependencies = []
    report_files = []

    for requirements_file in files:
        try:
            relative = requirements_file.relative_to(ROOT)
        except ValueError:
            fail("Python requirements file escapes the repository.")

        log("Auditing Python requirements: " + str(relative))

        result = run_command([
            pip_audit,
            "--format=json",
            "--requirement",
            str(relative),
        ])

        report = parse_json_output(result, "pip-audit")

        if isinstance(report, dict):
            dependencies = report.get("dependencies")
        elif isinstance(report, list):
            dependencies = report
        else:
            dependencies = None

        if not isinstance(dependencies, list):
            fail(
                "pip-audit returned an unexpected report structure.",
                1,
            )

        for dependency in dependencies:
            if not isinstance(dependency, dict):
                continue

            name = str(dependency.get("name", "unknown"))
            version = str(dependency.get("version", "unknown"))
            vulnerabilities = dependency.get("vulns", [])

            if not isinstance(vulnerabilities, list):
                fail("pip-audit returned invalid vulnerability data.", 1)

            for vulnerability in vulnerabilities:
                if not isinstance(vulnerability, dict):
                    continue

                all_dependencies.append({
                    "name": name,
                    "version": version,
                    "id": vulnerability.get("id", "unknown"),
                    "fix_versions": vulnerability.get(
                        "fix_versions",
                        [],
                    ),
                    "aliases": vulnerability.get("aliases", []),
                })

        report_files.append(str(relative))

    total = len(all_dependencies)

    python_report = {
        "tool": "pip-audit",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "requirements_files": report_files,
        "severity_threshold": LEVEL,
        "severity_limitation": (
            "pip-audit JSON findings do not consistently provide "
            "severity ratings. All reported vulnerabilities are "
            "therefore treated as blocking."
        ),
        "total_vulnerabilities": total,
        "vulnerabilities": all_dependencies,
    }

    write_report("python-audit-report.json", python_report)

    log("Python vulnerability findings: " + str(total))

    if total:
        log(
            "Python audit failed. pip-audit findings are blocking "
            "because this report does not provide a reliable "
            "severity value for threshold filtering."
        )
        return False, True

    log("Python dependency audit passed.")
    return True, True


def main():
    log("Dependency security audit started.")
    log("Configured Node.js severity threshold: " + LEVEL)

    node_ok, node_ran = audit_node()
    python_ok, python_ran = audit_python()

    print()
    log("Dependency audit summary:")

    if node_ran:
        log("Node.js: " + ("PASS" if node_ok else "FAIL"))

    if python_ran:
        log("Python: " + ("PASS" if python_ok else "FAIL"))

    if not node_ran and not python_ran:
        log("No supported dependency manifests require auditing.")
        return 0

    if not node_ok or not python_ok:
        log("Dependency security audit failed.")
        return 1

    log("All configured dependency audits passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
PY
