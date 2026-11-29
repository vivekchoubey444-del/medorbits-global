
#!/usr/bin/env bash
# ==============================================================================
# MedOrbits -- Repository Test Runner
# File: /TEST.sh
# Version: 1.1.0
#
# Requirements:
#   Bash 4+
#   Python 3.10+
#   Node.js 20+ (optional unless requested)
#   npm (optional unless requested)
#
# Usage:
#   bash TEST.sh
#   bash TEST.sh --check
#   bash TEST.sh --dry-run
#   bash TEST.sh --python
#   bash TEST.sh --json
#   bash TEST.sh --javascript
#   bash TEST.sh --npm
#   bash TEST.sh --existing
#   bash TEST.sh --all
#
# Safety:
#   - Never installs dependencies.
#   - Never commits, pushes, or deploys.
#   - Never deletes or overwrites an existing report.
#   - Does not execute discovered application source files.
#   - Executes only explicitly allowlisted validation scripts with --existing.
# ==============================================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

readonly SCRIPT_DIR="$(
    cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P
)"
readonly REPO_ROOT="$SCRIPT_DIR"

readonly MAX_FILES=100000
readonly MAX_FILE_BYTES=20971520

MODE=default
REPORT_DIR="${TEST_REPORT_DIR:-storage/test-reports}"

RUN_PYTHON=0
RUN_JSON=0
RUN_JS=0
RUN_NPM=0
RUN_EXISTING=0
DRY_RUN=0

PASS_COUNT=0
FAIL_COUNT=0
SKIP_COUNT=0

RESULT_STATUS=()
RESULT_CHECK=()
RESULT_DETAIL=()

log() {
    printf '[MedOrbits Test] %s\n' "$*"
}

warn() {
    printf '[WARN] %s\n' "$*" >&2
}

die() {
    printf '[ERROR] %s\n' "$*" >&2
    exit 2
}

usage() {
    cat <<'USAGE'
MedOrbits Repository Test Runner

Usage:
  bash TEST.sh [options]

Options:
  --check        Check repository and installed tools.
  --dry-run      Preview selected checks without executing them.
  --python       Validate Python syntax.
  --json         Validate JSON files.
  --javascript   Validate JavaScript syntax.
  --npm          Run the configured npm test script.
  --existing     Run explicitly allowlisted validation scripts.
  --all          Run all available checks.
  --help         Display this help.

Environment:
  TEST_REPORT_DIR
      Repository-relative directory for test reports.
      Default: storage/test-reports

No dependencies are installed automatically.
USAGE
}

record() {
    local status="$1"
    local check="$2"
    local detail="$3"

    RESULT_STATUS+=("$status")
    RESULT_CHECK+=("$check")
    RESULT_DETAIL+=("$detail")

    case "$status" in
        PASS)
            ((PASS_COUNT += 1))
            log "PASS: $check -- $detail"
            ;;
        FAIL)
            ((FAIL_COUNT += 1))
            warn "FAIL: $check -- $detail"
            ;;
        SKIP)
            ((SKIP_COUNT += 1))
            log "SKIP: $check -- $detail"
            ;;
        *)
            die "Invalid result status: $status"
            ;;
    esac
}

require_command() {
    command -v "$1" >/dev/null 2>&1
}

# ------------------------------------------------------------------------------
# 1. Repository validation
# ------------------------------------------------------------------------------

check_repo() {
    if ! require_command git; then
        record SKIP "git" "Git is not installed."
        return
    fi

    if git -C "$REPO_ROOT" rev-parse --is-inside-work-tree \
        >/dev/null 2>&1; then
        record PASS "repository" "Git working tree detected."

        if git -C "$REPO_ROOT" diff --check; then
            record PASS "git-diff" "No whitespace errors in tracked changes."
        else
            record FAIL "git-diff" "Git diff --check detected errors."
        fi

        if [[ -n "$(git -C "$REPO_ROOT" ls-files -u)" ]]; then
            record FAIL "git-conflicts" "Unresolved index conflicts exist."
        else
            record PASS "git-conflicts" "No unresolved index conflicts."
        fi
    else
        record FAIL "repository" "Not inside a Git repository."
    fi
}

# ------------------------------------------------------------------------------
# 2. Installed tool checks
# ------------------------------------------------------------------------------

check_tools() {
    local tool

    for tool in python3 node npm; do
        if require_command "$tool"; then
            record PASS "tool:$tool" "$(command -v "$tool")"
        else
            record SKIP "tool:$tool" "Not installed."
        fi
    done
}

# ------------------------------------------------------------------------------
# 3. Python syntax validation
# ------------------------------------------------------------------------------

python_checks() {
    if ! require_command python3; then
        record SKIP "python" "Python 3 unavailable."
        return
    fi

    local output
    local status=0

    output="$(
        python3 - "$REPO_ROOT" "$MAX_FILES" "$MAX_FILE_BYTES" <<'PY'
import ast
import os
import sys

root = os.path.realpath(sys.argv[1])
max_files = int(sys.argv[2])
max_bytes = int(sys.argv[3])

excluded = {
    ".git", ".venv", "venv", "env", "node_modules",
    "__pycache__", "dist", "build", "coverage",
    "vendor", ".next", ".nuxt", ".cache",
    ".turbo", ".output", "storage", "uploads",
}

checked = 0
errors = []
scan_errors = []
truncated = False

def onerror(error):
    scan_errors.append(str(error))

for directory, dirs, names in os.walk(
    root, followlinks=False, onerror=onerror
):
    base = os.path.realpath(directory)

    dirs[:] = [
        name for name in dirs
        if name not in excluded
        and not os.path.islink(os.path.join(directory, name))
    ]

    for name in sorted(names):
        path = os.path.join(directory, name)

        if not name.endswith(".py") or os.path.islink(path):
            continue

        if checked >= max_files:
            truncated = True
            break

        checked += 1

        try:
            if os.path.getsize(path) > max_bytes:
                raise ValueError("file exceeds scan size limit")

            with open(path, "rb") as stream:
                source = stream.read(max_bytes + 1)

            ast.parse(
                source,
                filename=os.path.relpath(path, root),
            )

        except (OSError, SyntaxError, UnicodeError, ValueError) as exc:
            errors.append(f"{os.path.relpath(path, root)}: {exc}")

    if truncated:
        break

print(f"Python files checked: {checked}")

for error in errors[:100]:
    print("ERROR:", error)

for error in scan_errors[:100]:
    print("SCAN ERROR:", error)

if truncated:
    print("SCAN INCOMPLETE: maximum file count reached")

if len(errors) > 100:
    print(f"... {len(errors) - 100} more errors")

if len(scan_errors) > 100:
    print(f"... {len(scan_errors) - 100} more scan errors")

sys.exit(1 if errors or scan_errors or truncated else 0)
PY
    )" || status=$?

    if ((status == 0)); then
        record PASS "python-syntax" "$output"
    else
        record FAIL "python-syntax" "$output"
    fi
}

# ------------------------------------------------------------------------------
# 4. Strict JSON validation
# ------------------------------------------------------------------------------

json_checks() {
    if ! require_command python3; then
        record SKIP "json" "Python 3 unavailable."
        return
    fi

    local output
    local status=0

    output="$(
        python3 - "$REPO_ROOT" "$MAX_FILES" "$MAX_FILE_BYTES" <<'PY'
import json
import os
import sys

root = os.path.realpath(sys.argv[1])
max_files = int(sys.argv[2])
max_bytes = int(sys.argv[3])

excluded = {
    ".git", ".venv", "venv", "env", "node_modules",
    "__pycache__", "dist", "build", "coverage",
    "vendor", ".next", ".nuxt", ".cache",
    ".turbo", ".output", "storage", "uploads",
}

checked = 0
errors = []
scan_errors = []
truncated = False

def reject_constant(value):
    raise ValueError(f"Non-standard JSON constant: {value}")

def onerror(error):
    scan_errors.append(str(error))

for directory, dirs, names in os.walk(
    root, followlinks=False, onerror=onerror
):
    dirs[:] = [
        name for name in dirs
        if name not in excluded
        and not os.path.islink(os.path.join(directory, name))
    ]

    for name in sorted(names):
        path = os.path.join(directory, name)

        if not name.endswith(".json") or os.path.islink(path):
            continue

        if checked >= max_files:
            truncated = True
            break

        checked += 1

        try:
            if os.path.getsize(path) > max_bytes:
                raise ValueError("file exceeds scan size limit")

            with open(path, "r", encoding="utf-8-sig") as stream:
                json.load(stream, parse_constant=reject_constant)

        except (OSError, UnicodeError, ValueError) as exc:
            errors.append(f"{os.path.relpath(path, root)}: {exc}")

    if truncated:
        break

print(f"JSON files checked: {checked}")

for error in errors[:100]:
    print("ERROR:", error)

for error in scan_errors[:100]:
    print("SCAN ERROR:", error)

if truncated:
    print("SCAN INCOMPLETE: maximum file count reached")

if len(errors) > 100:
    print(f"... {len(errors) - 100} more errors")

sys.exit(1 if errors or scan_errors or truncated else 0)
PY
    )" || status=$?

    if ((status == 0)); then
        record PASS "json-validation" "$output"
    else
        record FAIL "json-validation" "$output"
    fi
}

# ------------------------------------------------------------------------------
# 5. JavaScript syntax validation
#
# Node.js --check parses files without executing application code.
# File extensions and package.json module type determine parsing context.
# ------------------------------------------------------------------------------

javascript_checks() {
    if ! require_command node; then
        record SKIP "javascript" "Node.js unavailable."
        return
    fi

    local output
    local status=0

    output="$(
        node - "$REPO_ROOT" "$MAX_FILES" "$MAX_FILE_BYTES" <<'JS'
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(process.argv[2]);
const maxFiles = Number(process.argv[3]);
const maxBytes = Number(process.argv[4]);

const excluded = new Set([
  ".git", ".venv", "venv", "env", "node_modules",
  "__pycache__", "dist", "build", "coverage",
  "vendor", ".next", ".nuxt", ".cache",
  ".turbo", ".output", "storage", "uploads"
]);

const extensions = new Set([".js", ".mjs", ".cjs"]);

let checked = 0;
let visited = 0;
let truncated = false;

const errors = [];

function relative(file) {
  return path.relative(root, file);
}

function walk(directory) {
  let entries;

  try {
    entries = fs.readdirSync(directory, { withFileTypes: true });
  } catch (error) {
    errors.push(`${relative(directory)}: ${error.message}`);
    return;
  }

  entries.sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    if (truncated) return;
    if (entry.isSymbolicLink()) continue;

    if (entry.isDirectory() && excluded.has(entry.name)) continue;

    const full = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      walk(full);
      continue;
    }

    if (!entry.isFile() || !extensions.has(path.extname(entry.name))) {
      continue;
    }

    visited++;

    if (visited > maxFiles) {
      truncated = true;
      return;
    }

    try {
      const stat = fs.statSync(full);

      if (stat.size > maxBytes) {
        errors.push(`${relative(full)}: exceeds scan size limit`);
        continue;
      }

      // Syntax-only validation; no application code is executed.
      const result = spawnSync(
        process.execPath,
        ["--check", full],
        {
          cwd: root,
          encoding: "utf8",
          timeout: 15000,
          maxBuffer: 1024 * 1024,
          windowsHide: true
        }
      );

      checked++;

      if (result.error) {
        errors.push(`${relative(full)}: ${result.error.message}`);
      } else if (result.status !== 0) {
        errors.push(
          `${relative(full)}: ${result.stderr || result.stdout || "Syntax error"}`
        );
      }
    } catch (error) {
      errors.push(`${relative(full)}: ${error.message}`);
    }
  }
}

walk(root);

console.log(`JavaScript files checked: ${checked}`);

for (const error of errors.slice(0, 100)) {
  console.log("ERROR:", error);
}

if (errors.length > 100) {
  console.log(`... ${errors.length - 100} additional errors`);
}

if (truncated) {
  console.log("SCAN INCOMPLETE: maximum file count reached");
}

process.exitCode = errors.length || truncated ? 1 : 0;
JS
    )" || status=$?

    if ((status == 0)); then
        record PASS "javascript-syntax" "$output"
    else
        record FAIL "javascript-syntax" "$output"
    fi
}

# ------------------------------------------------------------------------------
# 6. npm test
# ------------------------------------------------------------------------------

npm_checks() {
    if ! require_command npm || ! require_command node; then
        record SKIP "npm-test" "Node.js or npm unavailable."
        return
    fi

    if [[ ! -f "$REPO_ROOT/package.json" || -L "$REPO_ROOT/package.json" ]]; then
        record SKIP "npm-test" "package.json is missing or invalid."
        return
    fi

    local has_test
    local status=0

    if ! has_test="$(
        node - "$REPO_ROOT/package.json" <<'JS'
const fs = require("node:fs");

const manifest = JSON.parse(
  fs.readFileSync(process.argv[2], "utf8")
);

process.stdout.write(
  manifest.scripts && manifest.scripts.test ? "yes" : "no"
);
JS
    )"; then
        record FAIL "npm-test" "Could not parse package.json."
        return
    fi

    if [[ "$has_test" != "yes" ]]; then
        record SKIP "npm-test" "No npm test script is configured."
        return
    fi

    (
        cd "$REPO_ROOT"
        npm test -- --run
    ) || status=$?

    if ((status == 0)); then
        record PASS "npm-test" "npm test completed successfully."
    else
        record FAIL "npm-test" "npm test exited with status $status."
    fi
}

# ------------------------------------------------------------------------------
# 7. Explicitly allowlisted existing validation scripts
# ------------------------------------------------------------------------------

existing_checks() {
    local scripts=(
        "scripts/validate-json.cjs"
        "scripts/validate-html.mjs"
        "scripts/validate-document-manifests.mjs"
    )

    local script
    local status

    for script in "${scripts[@]}"; do
        local full="$REPO_ROOT/$script"

        if [[ ! -f "$full" ]]; then
            record SKIP "existing:$script" "Script not found."
            continue
        fi

        if [[ -L "$full" ]]; then
            record SKIP "existing:$script" "Refusing to execute a symlink."
            continue
        fi

        if ! require_command node; then
            record SKIP "existing:$script" "Node.js unavailable."
            continue
        fi

        status=0

        (
            cd "$REPO_ROOT"
            node "$full"
        ) || status=$?

        if ((status == 0)); then
            record PASS "existing:$script" "Completed successfully."
        else
            record FAIL "existing:$script" "Exited with status $status."
        fi
    done
}

# ------------------------------------------------------------------------------
# 8. Safe report path validation
# ------------------------------------------------------------------------------

safe_report_path() {
    python3 - "$REPO_ROOT" "$REPORT_DIR" <<'PY'
import os
import sys

root = os.path.realpath(sys.argv[1])
value = sys.argv[2]

if not value:
    raise SystemExit("Report directory cannot be empty")

if os.path.isabs(value):
    candidate = os.path.abspath(value)
else:
    candidate = os.path.abspath(os.path.join(root, value))

try:
    if os.path.commonpath((root, candidate)) != root:
        raise ValueError("Report directory is outside repository")
except ValueError as exc:
    raise SystemExit(str(exc))

current = root

for part in os.path.relpath(candidate, root).split(os.sep):
    if part in ("", "."):
        continue

    current = os.path.join(current, part)

    if os.path.islink(current):
        raise SystemExit("Symlink in report directory path: " + current)

print(candidate)
PY
}

write_report() {
    local report_path
    local path_status=0

    report_path="$(safe_report_path)" || path_status=$?

    if ((path_status != 0)); then
        warn "Could not safely resolve report directory."
        record FAIL "report" "Unsafe report directory."
        return
    fi

    local output="$report_path/test-report.json"

    if [[ -e "$output" || -L "$output" ]]; then
        record SKIP "report" "Existing report will not be overwritten: $output"
        return
    fi

    local status=0

    python3 - "$output" \
        "$PASS_COUNT" "$FAIL_COUNT" "$SKIP_COUNT" \
        "${#RESULT_STATUS[@]}" \
        "${RESULT_STATUS[@]}" \
        "${RESULT_CHECK[@]}" \
        "${RESULT_DETAIL[@]}" <<'PY' || status=$?
import json
import os
import sys
import tempfile

from datetime import datetime, timezone
from pathlib import Path

destination = Path(sys.argv[1])
passed, failed, skipped, count = map(int, sys.argv[2:6])

statuses = sys.argv[6:6 + count]
checks = sys.argv[6 + count:6 + count * 2]
details = sys.argv[6 + count * 2:6 + count * 3]

if not (len(statuses) == len(checks) == len(details) == count):
    raise SystemExit("Invalid report data")

payload = {
    "project": "MedOrbits",
    "version": "1.1.0",
    "generated_at": datetime.now(timezone.utc).isoformat(),
    "summary": {
        "passed": passed,
        "failed": failed,
        "skipped": skipped,
    },
    "results": [
        {
            "status": status,
            "check": check,
            "detail": detail,
        }
        for status, check, detail in zip(statuses, checks, details)
    ],
}

destination.parent.mkdir(parents=True, exist_ok=True)

if destination.exists() or destination.is_symlink():
    raise SystemExit("Refusing to overwrite existing report")

fd, temporary = tempfile.mkstemp(
    prefix=".test-report-",
    suffix=".tmp",
    dir=str(destination.parent),
)

try:
    with os.fdopen(fd, "w", encoding="utf-8") as stream:
        json.dump(payload, stream, indent=2, ensure_ascii=False)
        stream.write("\n")
        stream.flush()
        os.fsync(stream.fileno())

    # Hard-link creation is exclusive: an existing report is never replaced.
    os.link(temporary, destination)
    print(f"Report created: {destination}")

finally:
    try:
        os.unlink(temporary)
    except FileNotFoundError:
        pass
PY

    if ((status == 0)); then
        record PASS "report" "Test report generated."
    else
        record FAIL "report" "Could not safely create test report."
    fi
}

# ------------------------------------------------------------------------------
# 9. Main
# ------------------------------------------------------------------------------

main() {
    while (($#)); do
        case "$1" in
            --help|-h)
                usage
                return 0
                ;;
            --check)
                MODE=check
                ;;
            --dry-run)
                DRY_RUN=1
                ;;
            --python)
                RUN_PYTHON=1
                ;;
            --json)
                RUN_JSON=1
                ;;
            --javascript)
                RUN_JS=1
                ;;
            --npm)
                RUN_NPM=1
                ;;
            --existing)
                RUN_EXISTING=1
                ;;
            --all)
                RUN_PYTHON=1
                RUN_JSON=1
                RUN_JS=1
                RUN_NPM=1
                RUN_EXISTING=1
                ;;
            *)
                die "Unknown argument: $1"
                ;;
        esac
        shift
    done

    log "Repository: $REPO_ROOT"

    check_repo
    check_tools

    if [[ "$MODE" == "check" ]]; then
        log "Environment checks completed."
        return 0
    fi

    if ((RUN_PYTHON == 0 && RUN_JSON == 0 && RUN_JS == 0 &&
         RUN_NPM == 0 && RUN_EXISTING == 0)); then
        RUN_PYTHON=1
        RUN_JSON=1
        RUN_JS=1
    fi

    if ((DRY_RUN)); then
        log "DRY RUN -- no tests will execute."
        ((RUN_PYTHON)) && log "Would run Python syntax checks."
        ((RUN_JSON)) && log "Would run JSON validation."
        ((RUN_JS)) && log "Would run JavaScript syntax checks."
        ((RUN_NPM)) && log "Would run npm test."
        ((RUN_EXISTING)) && log "Would run allowlisted validation scripts."
        log "No report will be created."
        return 0
    fi

    ((RUN_PYTHON)) && python_checks
    ((RUN_JSON)) && json_checks
    ((RUN_JS)) && javascript_checks
    ((RUN_NPM)) && npm_checks
    ((RUN_EXISTING)) && existing_checks

    printf '\n'
    log "Test Summary"
    log "PASS: $PASS_COUNT"
    log "FAIL: $FAIL_COUNT"
    log "SKIP: $SKIP_COUNT"

    write_report

    printf '\n'
    log "Final Summary"
    log "PASS: $PASS_COUNT"
    log "FAIL: $FAIL_COUNT"
    log "SKIP: $SKIP_COUNT"

    if ((FAIL_COUNT > 0)); then
        log "RESULT: FAILED"
        return 1
    fi

    log "RESULT: COMPLETED"
    return 0
}

main "$@"
