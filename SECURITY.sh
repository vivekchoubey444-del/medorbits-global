
#!/usr/bin/env bash
# ==============================================================================
# MEDORBITS -- ENTERPRISE REPOSITORY SECURITY AUDIT
# File: /SECURITY.sh
# Version: 2.1.0
# Runtime: Bash 4+ | Python 3.10+
#
# Usage:
#   bash SECURITY.sh
#   bash SECURITY.sh --strict
#   bash SECURITY.sh --secrets-only
#   bash SECURITY.sh --audit
#   bash SECURITY.sh --static
#   bash SECURITY.sh --json-report /tmp/medorbits-security.json
#   bash SECURITY.sh --strict --audit --static
#
# Safety:
#   - Read-only source and configuration inspection by default.
#   - Never prints matched secret values or source lines.
#   - Does not install dependencies or execute project scripts.
#   - Does not modify source files, Git history, or dependencies.
#   - Optional audits invoke only explicitly requested, installed tools.
#   - Dependency audits may access external package registries.
#   - JSON reports contain redacted finding locations and tool statuses.
# ==============================================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

readonly ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
readonly SCRIPT_VERSION="2.1.0"

STRICT=0
SECRETS_ONLY=0
RUN_AUDIT=0
RUN_STATIC=0
REPORT_PATH=""

log() {
    printf '[SECURITY] %s\n' "$*"
}

die() {
    printf '[SECURITY] ERROR: %s\n' "$*" >&2
    exit 2
}

usage() {
    cat <<'HELP'
MedOrbits Security Audit 2.1.0

Usage:
  bash SECURITY.sh [options]

Options:
  --strict                 Treat warnings as blocking findings.
  --secrets-only           Run Git conflict and secret checks only.
  --audit                  Run available dependency audits.
  --static                 Run available static security analyzers.
  --json-report PATH       Write a redacted JSON report.
  --help, -h               Show this help.

Optional tools (must already be installed):
  npm audit                Requires npm and package-lock.json.
  pip-audit                Requires pip-audit and requirements.txt.
  Bandit                   Requires bandit.
  Ruff                     Requires ruff.

Safety:
  No installations, automatic fixes, deployments, migrations,
  database operations, or project-script execution.

  --audit may access external package registries.
  --static runs installed analysis tools without fixing files.

Exit codes:
  0  No blocking findings.
  1  Security findings, warnings in strict mode, or audit failure.
  2  Invalid arguments or missing required runtime.
HELP
}

while (($#)); do
    case "$1" in
        --strict)
            STRICT=1
            ;;
        --secrets-only)
            SECRETS_ONLY=1
            ;;
        --audit)
            RUN_AUDIT=1
            ;;
        --static)
            RUN_STATIC=1
            ;;
        --json-report)
            shift
            (($#)) || die "--json-report requires a path."
            [[ -n "$1" ]] || die "Report path cannot be empty."
            REPORT_PATH="$1"
            ;;
        --help|-h)
            usage
            exit 0
            ;;
        *)
            die "Unknown option: $1. Use --help."
            ;;
    esac
    shift
done

command -v python3 >/dev/null 2>&1 ||
    die "Python 3 is required."

python_version="$(python3 -c 'import sys; print(sys.version_info >= (3, 10))')" ||
    die "Unable to determine Python version."

[[ "$python_version" == "True" ]] ||
    die "Python 3.10 or newer is required."

cd -- "$ROOT" || die "Cannot enter repository root."

log "MedOrbits Security Audit v${SCRIPT_VERSION}"
log "Repository: $ROOT"

if [[ -n "$REPORT_PATH" ]]; then
    case "$REPORT_PATH" in
        /*) ;;
        *) REPORT_PATH="$ROOT/$REPORT_PATH" ;;
    esac
fi

export MEDORBITS_SECURITY_ROOT="$ROOT"
export MEDORBITS_SECURITY_VERSION="$SCRIPT_VERSION"
export MEDORBITS_SECURITY_STRICT="$STRICT"
export MEDORBITS_SECURITY_SECRETS_ONLY="$SECRETS_ONLY"
export MEDORBITS_SECURITY_AUDIT="$RUN_AUDIT"
export MEDORBITS_SECURITY_STATIC="$RUN_STATIC"
export MEDORBITS_SECURITY_REPORT="$REPORT_PATH"

if python3 <<'PY'
import json
import os
import re
import shutil
import stat
import subprocess
import sys
import tempfile
from pathlib import Path

root = Path(os.environ["MEDORBITS_SECURITY_ROOT"]).resolve()
version = os.environ["MEDORBITS_SECURITY_VERSION"]
strict = os.environ["MEDORBITS_SECURITY_STRICT"] == "1"
secrets_only = os.environ["MEDORBITS_SECURITY_SECRETS_ONLY"] == "1"
run_audit = os.environ["MEDORBITS_SECURITY_AUDIT"] == "1"
run_static = os.environ["MEDORBITS_SECURITY_STATIC"] == "1"
report_path_raw = os.environ.get("MEDORBITS_SECURITY_REPORT", "")

EXCLUDED_DIRS = {
    ".git", "node_modules", ".venv", "venv", "env",
    "__pycache__", ".pytest_cache", ".mypy_cache", ".ruff_cache",
    ".tox", ".nox", "dist", "build", "coverage", "htmlcov",
    ".next", ".nuxt", ".cache", "vendor", "site-packages",
    "third_party", ".agent-backup", ".turbo", ".vite",
    "storage/uploads", "storage/private", "storage/logs",
}

BINARY_EXTENSIONS = {
    ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".pdf",
    ".zip", ".gz", ".7z", ".mp4", ".mov", ".mp3", ".woff",
    ".woff2", ".ttf", ".otf", ".lock", ".sqlite", ".db",
    ".exe", ".dll", ".so", ".dylib", ".class", ".pyc",
}

TEXT_EXTENSIONS = {
    ".py", ".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx",
    ".json", ".jsonl", ".yaml", ".yml", ".toml", ".ini", ".cfg",
    ".env", ".sh", ".bash", ".html", ".htm", ".css", ".scss",
    ".md", ".txt", ".xml", ".sql", ".conf", ".properties",
    ".pem", ".key", ".crt", ".cer", ".php", ".go", ".rs",
    ".java", ".kt", ".rb", ".ps1", ".tf", ".hcl",
}

SPECIAL_NAMES = {
    "Dockerfile", "Makefile", ".npmrc", ".pypirc",
    "Procfile", "Justfile", "Caddyfile",
}

SECRET_PATTERNS = [
    ("private-key", re.compile(
        r"-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----"
    )),
    ("AWS-access-key", re.compile(r"\bAKIA[0-9A-Z]{16}\b")),
    ("GitHub-token", re.compile(
        r"\b(?:gh[pousr]_[A-Za-z0-9_]{30,}|"
        r"github_pat_[A-Za-z0-9_]{30,})\b"
    )),
    ("credential-assignment", re.compile(
        r"""(?i)\b(?:password|passwd|client_secret|api_secret|"""
        r"""access_token|auth_token)\b\s*[:=]\s*["']?([^\s"'<>]{8,})"""
    )),
    ("API-key-assignment", re.compile(
        r"""(?i)\b(?:api_key|apikey|secret_key)\b"""
        r"""\s*[:=]\s*["']?([^\s"'<>]{8,})"""
    )),
    ("database-connection-string", re.compile(
        r"""(?i)\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?)://"""
        r"""[^/\s:@]+:[^/\s@]{6,}@"""
    )),
    ("high-entropy-token-assignment", re.compile(
        r"""(?i)\b(?:token|secret|private_key)\b"""
        r"""\s*[:=]\s*["']([A-Za-z0-9_./+=-]{24,})["']"""
    )),
]

RISKY_PATTERNS = [
    ("dynamic-evaluation", re.compile(r"\beval\s*\(")),
    ("Python-exec", re.compile(r"\bexec\s*\(")),
    ("shell-command-execution", re.compile(
        r"\bchild_process\s*\.\s*exec(?:Sync)?\s*\("
    )),
    ("Python-shell-true", re.compile(r"\bshell\s*=\s*True\b")),
    ("disabled-TLS-verification", re.compile(
        r"\bverify\s*=\s*False\b|"
        r"\brejectUnauthorized\s*:\s*false\b"
    )),
    ("unsafe-deserialization", re.compile(
        r"\bpickle\.loads?\s*\(|\byaml\.unsafe_load\s*\("
    )),
    ("SQL-string-interpolation-review", re.compile(
        r"""(?i)\b(?:execute|executemany)\s*\(\s*"""
        r"""(?:f["']|["'][^"']*%s)"""
    )),
]

PLACEHOLDER_VALUES = {
    "example", "sample", "placeholder", "your_api_key",
    "your_secret", "change_me", "changeme", "redacted",
    "dummy", "fake_key", "test_key",
}

findings = []
tool_results = {}
stats = {
    "files_inspected": 0,
    "secret_matches": 0,
    "risky_patterns": 0,
    "permission_findings": 0,
}

def relative(path):
    try:
        return path.relative_to(root).as_posix()
    except ValueError:
        return path.name

def add(level, category, path=None, line=None, detail=None):
    item = {"level": level, "category": category}
    if path is not None:
        item["file"] = relative(path)
    if line is not None:
        item["line"] = line
    if detail:
        item["detail"] = detail
    findings.append(item)

def is_inside(path):
    try:
        path.resolve().relative_to(root)
        return True
    except (OSError, ValueError, RuntimeError):
        return False

def run_command(args, timeout=180):
    """Run an installed audit tool without a shell; never expose its output."""
    try:
        result = subprocess.run(
            args,
            cwd=root,
            capture_output=True,
            text=True,
            check=False,
            timeout=timeout,
            shell=False,
        )
        return {
            "status": "passed" if result.returncode == 0 else "failed",
            "returncode": result.returncode,
        }
    except subprocess.TimeoutExpired:
        return {"status": "timeout"}
    except OSError:
        return {"status": "execution-error"}

def placeholder_line(line):
    """Ignore only obvious template values, not environment references."""
    lowered = line.lower()
    if "process.env" in lowered or "os.environ" in lowered:
        return False
    if "getenv(" in lowered:
        return False
    return any(value in lowered for value in PLACEHOLDER_VALUES)

def walk_repository():
    collected = []

    for directory, dirs, names in os.walk(root, followlinks=False):
        base = Path(directory)
        kept_dirs = []

        for name in dirs:
            candidate = base / name
            if name in EXCLUDED_DIRS:
                continue
            if candidate.is_symlink():
                continue
            kept_dirs.append(name)

        dirs[:] = kept_dirs

        for name in names:
            path = base / name
            if path.is_symlink() or not path.is_file():
                continue
            if not is_inside(path):
                continue
            collected.append(path)

    return collected

def scan_git():
    git = shutil.which("git")
    if not git:
        add("WARN", "git-checks-unavailable")
        return

    inside = run_command([git, "rev-parse", "--is-inside-work-tree"], 10)
    if inside["status"] != "passed":
        add("WARN", "git-checks-unavailable")
        return

    conflicts = subprocess.run(
        [git, "ls-files", "-u"],
        cwd=root,
        capture_output=True,
        text=True,
        check=False,
    )

    if conflicts.returncode != 0:
        add("WARN", "git-index-check-failed")
    elif conflicts.stdout.strip():
        add("FAIL", "unresolved-git-index-conflicts")
    else:
        add("PASS", "git-index-conflicts-clear")

    status = subprocess.run(
        [git, "status", "--porcelain", "--untracked-files=all"],
        cwd=root,
        capture_output=True,
        text=True,
        check=False,
    )

    if status.returncode != 0:
        add("WARN", "git-working-tree-check-failed")
    else:
        unmerged = [
            line for line in status.stdout.splitlines()
            if line[:2] in {"UU", "AA", "DD", "AU", "UA", "DU", "UD"}
        ]
        if unmerged:
            add("FAIL", "unmerged-git-working-tree-paths")
        else:
            add("PASS", "git-working-tree-conflicts-clear")

def scan_files(files):
    for path in files:
        suffix = path.suffix.lower()

        if suffix in BINARY_EXTENSIONS:
            continue
        if suffix not in TEXT_EXTENSIONS and path.name not in SPECIAL_NAMES:
            continue

        try:
            if path.stat().st_size > 2 * 1024 * 1024:
                add("WARN", "file-skipped-size-limit", path)
                continue
            content = path.read_text(encoding="utf-8")
        except (OSError, UnicodeError):
            add("WARN", "file-could-not-be-read", path)
            continue

        stats["files_inspected"] += 1

        if path.name in {
            ".env", ".env.local", ".env.production",
            ".env.development", ".env.production.local",
        }:
            git = shutil.which("git")
            if git:
                tracked = subprocess.run(
                    [git, "ls-files", "--error-unmatch", relative(path)],
                    cwd=root,
                    capture_output=True,
                    text=True,
                    check=False,
                )
                if tracked.returncode == 0:
                    add("FAIL", "environment-file-tracked-by-git", path)
                else:
                    add("WARN", "local-environment-file-present", path)
            else:
                add("WARN", "environment-file-present-outside-git", path)

        for line_number, line in enumerate(content.splitlines(), 1):
            for category, pattern in SECRET_PATTERNS:
                if not pattern.search(line):
                    continue
                if placeholder_line(line):
                    continue

                add(
                    "FAIL" if strict else "WARN",
                    "possible-secret:" + category,
                    path,
                    line_number,
                )
                stats["secret_matches"] += 1
                break

            if secrets_only:
                continue

            for category, pattern in RISKY_PATTERNS:
                if pattern.search(line):
                    add(
                        "WARN",
                        "review:" + category,
                        path,
                        line_number,
                    )
                    stats["risky_patterns"] += 1

def scan_permissions(files):
    if secrets_only:
        return

    for path in files:
        try:
            mode = path.stat().st_mode
            if stat.S_ISREG(mode) and mode & stat.S_IWOTH:
                add(
                    "FAIL" if strict else "WARN",
                    "world-writable-file",
                    path,
                )
                stats["permission_findings"] += 1
        except OSError:
            add("WARN", "file-permissions-unavailable", path)

def run_dependency_audits():
    npm = shutil.which("npm")
    pip_audit = shutil.which("pip-audit")

    if (root / "package-lock.json").is_file():
        if npm:
            result = run_command(
                [npm, "audit", "--omit=dev", "--json"],
                timeout=240,
            )
            tool_results["npm_audit"] = result
            if result["status"] != "passed":
                add("FAIL", "npm-dependency-audit-" + result["status"])
        else:
            tool_results["npm_audit"] = {"status": "not-installed"}
            add("WARN", "npm-audit-tool-unavailable")
    else:
        tool_results["npm_audit"] = {"status": "skipped-no-lockfile"}
        add("WARN", "npm-audit-skipped-no-package-lock")

    requirements = root / "requirements.txt"
    if requirements.is_file():
        if pip_audit:
            result = run_command(
                [pip_audit, "-r", str(requirements), "--format=json"],
                timeout=240,
            )
            tool_results["pip_audit"] = result
            if result["status"] != "passed":
                add("FAIL", "pip-audit-" + result["status"])
        else:
            tool_results["pip_audit"] = {"status": "not-installed"}
            add("WARN", "pip-audit-tool-unavailable")
    else:
        tool_results["pip_audit"] = {"status": "skipped-no-requirements"}
        add("WARN", "pip-audit-skipped-no-requirements")

def run_static_tools():
    bandit = shutil.which("bandit")
    ruff = shutil.which("ruff")

    if bandit:
        result = run_command(
            [
                bandit, "-q", "-r", ".",
                "-x",
                "node_modules,.git,.venv,venv,env,dist,build,coverage,"
                "storage,third_party",
            ],
            timeout=240,
        )
        tool_results["bandit"] = result
        if result["status"] != "passed":
            add("FAIL", "bandit-static-analysis-" + result["status"])
    else:
        tool_results["bandit"] = {"status": "not-installed"}
        add("WARN", "bandit-tool-unavailable")

    if ruff:
        result = run_command(
            [ruff, "check", ".", "--output-format=json"],
            timeout=240,
        )
        tool_results["ruff"] = result
        if result["status"] != "passed":
            add("WARN", "ruff-check-" + result["status"])
    else:
        tool_results["ruff"] = {"status": "not-installed"}
        add("WARN", "ruff-tool-unavailable")

def write_report(report):
    if not report_path_raw:
        return

    destination = Path(report_path_raw)
    if not destination.is_absolute():
        destination = root / destination

    parent = destination.parent
    if not parent.is_dir():
        raise RuntimeError("Report parent directory does not exist.")

    # Resolve the parent to prevent writing through a symlinked directory.
    parent = parent.resolve(strict=True)
    destination = parent / destination.name

    if destination.is_symlink():
        raise RuntimeError("Refusing to overwrite a symbolic-link report path.")
    if destination.exists() and not destination.is_file():
        raise RuntimeError("Report destination is not a regular file.")

    # Refuse to overwrite existing reports.
    if destination.exists():
        raise RuntimeError("Report already exists; choose a new report path.")

    payload = json.dumps(report, indent=2, ensure_ascii=False) + "\n"
    fd, temporary_name = tempfile.mkstemp(
        prefix=".medorbits-security-",
        suffix=".tmp",
        dir=parent,
    )

    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            handle.write(payload)
            handle.flush()
            os.fsync(handle.fileno())

        # Exclusive destination creation: do not overwrite an existing file.
        try:
            os.link(temporary_name, destination)
        except FileExistsError:
            raise RuntimeError("Report destination appeared during writing.")
        finally:
            try:
                os.unlink(temporary_name)
            except FileNotFoundError:
                pass
    except Exception:
        try:
            os.unlink(temporary_name)
        except FileNotFoundError:
            pass
        raise

def main():
    scan_git()

    files = walk_repository()
    scan_files(files)
    scan_permissions(files)

    if run_audit:
        run_dependency_audits()

    if run_static:
        run_static_tools()

    counts = {
        "PASS": sum(f["level"] == "PASS" for f in findings),
        "WARN": sum(f["level"] == "WARN" for f in findings),
        "FAIL": sum(f["level"] == "FAIL" for f in findings),
    }

    report = {
        "tool": "MedOrbits Security Audit",
        "version": version,
        "repository": str(root),
        "strict": strict,
        "secrets_only": secrets_only,
        "stats": stats,
        "counts": counts,
        "tools": tool_results,
        "findings": findings,
    }

    try:
        write_report(report)
    except (OSError, RuntimeError) as exc:
        print("[SECURITY] ERROR: Unable to write JSON report: " + str(exc))
        return 2

    print("[SECURITY] Files inspected: " + str(stats["files_inspected"]))
    print("[SECURITY] Possible secret matches: " + str(stats["secret_matches"]))
    print("[SECURITY] Risky patterns: " + str(stats["risky_patterns"]))
    print("[SECURITY] Permission findings: " + str(stats["permission_findings"]))
    print("[SECURITY] PASS: " + str(counts["PASS"]))
    print("[SECURITY] WARN: " + str(counts["WARN"]))
    print("[SECURITY] FAIL: " + str(counts["FAIL"]))

    if report_path_raw:
        print("[SECURITY] JSON report written: " + str(report_path_raw))

    for name, result in tool_results.items():
        print(
            "[SECURITY] TOOL " + name + ": "
            + result.get("status", "unknown")
        )

    blocking = counts["FAIL"] > 0 or (
        strict and counts["WARN"] > 0
    )

    if blocking:
        print("[SECURITY] RESULT: BLOCKED")
        return 1

    print("[SECURITY] RESULT: REVIEW REQUIRED" if counts["WARN"] else
          "[SECURITY] RESULT: PASS")
    return 0

if __name__ == "__main__":
    sys.exit(main())
PY
then
    :
else
    status=$?
    log "Security audit exited with status ${status}."
    exit "$status"
fi
