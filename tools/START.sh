
#!/usr/bin/env bash
# ==============================================================================
# MedOrbits -- START.sh
# File: tools/START.sh
# Version: 2.0.0
#
# Purpose:
#   Inspect the repository, validate available source files, and optionally
#   install dependencies, run project checks, inspect database connectivity,
#   or start the application.
#
# Requirements:
#   Bash 4+
#   Python 3.10+
#   Node.js 22+ (optional for Python/shell/JSON checks)
#   npm (optional)
#
# Default behavior:
#   Read-only validation only.
#   Does not install dependencies.
#   Does not execute project test scripts or optional repository scripts.
#   Does not connect to a database.
#   Does not start the server.
#   Does not create persistent logs or lock files.
#
# Usage:
#   bash tools/START.sh
#   bash tools/START.sh --check-only
#   bash tools/START.sh --install --no-server
#   bash tools/START.sh --run-checks --no-server
#   bash tools/START.sh --start-server
#   bash tools/START.sh --help
#
# Safety:
#   - No automatic lockfile generation.
#   - No database migrations.
#   - No Git history modification.
#   - No cache deletion.
#   - No secret printing.
#   - No server startup after recorded validation failures.
#   - No automatic execution of optional scripts.
# ==============================================================================

set -uo pipefail
IFS=$'\n\t'
umask 077

readonly VERSION="2.0.0"
readonly SCRIPT_NAME="START.sh"
readonly MIN_PYTHON_MAJOR=3
readonly MIN_PYTHON_MINOR=10
readonly MIN_NODE_MAJOR=22
readonly MAX_SCAN_FILES=20000
readonly MAX_SOURCE_BYTES=10485760

SCRIPT_DIR="$(
    cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &&
    pwd -P
)" || {
    printf '[ERROR] Cannot determine script directory.\n' >&2
    exit 2
}

ROOT_DIR="$(
    cd -- "${SCRIPT_DIR}/.." &&
    pwd -P
)" || {
    printf '[ERROR] Cannot determine repository root.\n' >&2
    exit 2
}

readonly LOG_DIR="${ROOT_DIR}/logs"
readonly STATE_DIR="${ROOT_DIR}/.local-agent"
readonly LOG_FILE="${LOG_DIR}/start.log"
readonly LOCK_DIR="${STATE_DIR}/start.lock"

CHECK_ONLY=0
INSTALL=0
NO_SERVER=1
START_SERVER=0
RUN_CHECKS=0
RUN_OPTIONAL_CHECKS=0
CHECK_DATABASE=0
ENABLE_LOGGING=0
VERBOSE=0

FAILED=0
WARNINGS=0
SKIPS=0
PASSED=0

LOCK_ACQUIRED=0
LOGGING_ENABLED=0
INTERRUPTED=0

declare -a TEMP_FILES=()

# ------------------------------------------------------------------------------
# Help
# ------------------------------------------------------------------------------

usage() {
    cat <<'HELP'
MedOrbits START.sh v2.0.0

Usage:
  bash tools/START.sh [options]

Validation:
  --check-only            Run static checks only.
  --verbose               Print additional diagnostics.
  --max-files NUMBER      Maximum source files scanned (default: 20000).

Optional operations:
  --install               Install from existing lockfiles.
  --run-checks            Run configured npm lint/test and Python tests.
  --run-optional-checks   Run optional repository check scripts.
  --check-db              Check PostgreSQL connectivity using DATABASE_URL.
  --start-server          Start the application after successful validation.
  --no-server             Disable server startup.
  --log                   Enable persistent logging.

Other:
  --help, -h              Display help.
  --version               Display version.

Default behavior:
  Read-only validation. No installation, test execution, database
  connection, persistent logging, or server startup.

Important:
  --install may execute package lifecycle scripts through npm.
  --run-checks executes commands defined in package.json and pytest tests.
  --run-optional-checks executes repository scripts.
  --check-db contacts the configured database.
  --start-server runs the configured npm start command.

  These operations require explicit opt-in. Review scripts and configuration
  before enabling them.

Installation:
  npm ci is used only when package-lock.json exists.
  Python requirements are installed only inside an active virtualenv.
  No lockfiles are intentionally generated.
HELP
}

# ------------------------------------------------------------------------------
# Argument parsing
# ------------------------------------------------------------------------------

MAX_FILES="$MAX_SCAN_FILES"

while (($#)); do
    case "$1" in
        --check-only)
            CHECK_ONLY=1
            ;;

        --install)
            INSTALL=1
            ;;

        --run-checks)
            RUN_CHECKS=1
            ;;

        --run-optional-checks)
            RUN_OPTIONAL_CHECKS=1
            ;;

        --check-db)
            CHECK_DATABASE=1
            ;;

        --start-server)
            START_SERVER=1
            NO_SERVER=0
            ;;

        --no-server)
            NO_SERVER=1
            START_SERVER=0
            ;;

        --log)
            ENABLE_LOGGING=1
            ;;

        --verbose)
            VERBOSE=1
            ;;

        --max-files)
            shift
            if (($# == 0)) || [[ ! "$1" =~ ^[1-9][0-9]*$ ]]; then
                printf '[ERROR] --max-files requires a positive integer.\n' >&2
                exit 2
            fi
            MAX_FILES="$1"
            ;;

        --help|-h)
            usage
            exit 0
            ;;

        --version)
            printf '%s %s\n' "$SCRIPT_NAME" "$VERSION"
            exit 0
            ;;

        *)
            printf '[ERROR] Unknown option: %s\n' "$1" >&2
            printf 'Use --help for usage.\n' >&2
            exit 2
            ;;
    esac

    shift
done

if (( CHECK_ONLY )); then
    INSTALL=0
    RUN_CHECKS=0
    RUN_OPTIONAL_CHECKS=0
    CHECK_DATABASE=0
    START_SERVER=0
    NO_SERVER=1
fi

# ------------------------------------------------------------------------------
# Logging
# ------------------------------------------------------------------------------

log() {
    local level="$1"
    shift

    local timestamp
    local line

    timestamp="$(date -Is 2>/dev/null || date)"
    line="[$timestamp] [$level] $*"

    printf '%s\n' "$line"

    if (( LOGGING_ENABLED )); then
        printf '%s\n' "$line" >> "$LOG_FILE" 2>/dev/null || true
    fi
}

info() {
    log INFO "$@"
}

warn() {
    WARNINGS=$((WARNINGS + 1))
    log WARN "$@"
}

error() {
    FAILED=$((FAILED + 1))
    log ERROR "$@"
}

skip() {
    SKIPS=$((SKIPS + 1))
    log SKIP "$@"
}

pass() {
    PASSED=$((PASSED + 1))
    log PASS "$@"
}

command_exists() {
    command -v "$1" >/dev/null 2>&1
}

has_file() {
    [[ -f "${ROOT_DIR}/$1" && ! -L "${ROOT_DIR}/$1" ]]
}

has_directory() {
    [[ -d "${ROOT_DIR}/$1" && ! -L "${ROOT_DIR}/$1" ]]
}

# ------------------------------------------------------------------------------
# Path safety
# ------------------------------------------------------------------------------

check_runtime_parent() {
    local path="$1"
    local parent

    parent="$(dirname -- "$path")"

    if [[ -L "$parent" ]]; then
        return 1
    fi

    if [[ -e "$parent" && ! -d "$parent" ]]; then
        return 1
    fi

    return 0
}

# ------------------------------------------------------------------------------
# Locking and cleanup
# ------------------------------------------------------------------------------

cleanup() {
    local status=$?

    if (( LOCK_ACQUIRED )); then
        if [[ -f "${LOCK_DIR}/pid" && ! -L "${LOCK_DIR}/pid" ]]; then
            rm -f -- "${LOCK_DIR}/pid" 2>/dev/null || true
        fi

        rmdir -- "$LOCK_DIR" 2>/dev/null || true
        LOCK_ACQUIRED=0
    fi

    return "$status"
}

handle_signal() {
    local signal="$1"

    INTERRUPTED=1
    log WARN "Received ${signal}; stopping."
    exit 130
}

trap cleanup EXIT
trap 'handle_signal INT' INT
trap 'handle_signal TERM' TERM

initialize_runtime() {
    if (( CHECK_ONLY )); then
        info "Check-only mode: persistent runtime files disabled."
        return 0
    fi

    if (( ENABLE_LOGGING == 0 && START_SERVER == 0 )); then
        info "Persistent logging and locking are disabled."
        return 0
    fi

    if [[ -L "$LOG_DIR" || -L "$STATE_DIR" ]]; then
        printf '[ERROR] Runtime directories cannot be symlinks.\n' >&2
        return 1
    fi

    if (( ENABLE_LOGGING )); then
        if ! check_runtime_parent "$LOG_DIR"; then
            printf '[ERROR] Unsafe log directory path.\n' >&2
            return 1
        fi

        mkdir -p -- "$LOG_DIR" || return 1

        if [[ -L "$LOG_DIR" || ! -d "$LOG_DIR" ]]; then
            printf '[ERROR] Log directory is unsafe.\n' >&2
            return 1
        fi

        if [[ -e "$LOG_FILE" && ( ! -f "$LOG_FILE" || -L "$LOG_FILE" ) ]]; then
            printf '[ERROR] Log destination is not a regular file.\n' >&2
            return 1
        fi

        touch -- "$LOG_FILE" || return 1
        chmod 600 -- "$LOG_FILE" 2>/dev/null || true
        LOGGING_ENABLED=1
    fi

    if (( START_SERVER )); then
        if ! check_runtime_parent "$STATE_DIR"; then
            printf '[ERROR] Unsafe state directory path.\n' >&2
            return 1
        fi

        mkdir -p -- "$STATE_DIR" || return 1

        if [[ -L "$STATE_DIR" || ! -d "$STATE_DIR" ]]; then
            printf '[ERROR] State directory is unsafe.\n' >&2
            return 1
        fi

        if ! mkdir -- "$LOCK_DIR" 2>/dev/null; then
            printf '[ERROR] Another START.sh process may be running.\n' >&2
            printf 'Inspect this path before removing a stale lock:\n%s\n' "$LOCK_DIR" >&2
            return 1
        fi

        LOCK_ACQUIRED=1

        if ! printf '%s\n' "$$" > "${LOCK_DIR}/pid"; then
            printf '[ERROR] Could not write lock PID.\n' >&2
            return 1
        fi
    fi

    return 0
}

# ------------------------------------------------------------------------------
# Command execution
# ------------------------------------------------------------------------------

run_step() {
    local label="$1"
    shift

    info "START: $label"

    if (( LOGGING_ENABLED )); then
        if "$@" >> "$LOG_FILE" 2>&1; then
            pass "$label"
            return 0
        else
            local status=$?
            error "$label failed (exit ${status})."
            return "$status"
        fi
    fi

    if "$@"; then
        pass "$label"
        return 0
    else
        local status=$?
        error "$label failed (exit ${status})."
        return "$status"
    fi
}

# ------------------------------------------------------------------------------
# Runtime checks
# ------------------------------------------------------------------------------

check_python_version() {
    command_exists python3 || {
        printf 'Python 3 is required but not installed.\n' >&2
        return 1
    }

    python3 - <<'PY'
import sys

minimum = (3, 10)
current = sys.version_info[:2]

print(f"Python: {sys.version.split()[0]}")

if current < minimum:
    print(
        f"Python {minimum[0]}.{minimum[1]} or newer is required.",
        file=sys.stderr,
    )
    raise SystemExit(1)
PY
}

check_node_version() {
    command_exists node || {
        printf 'Node.js is unavailable.\n' >&2
        return 1
    }

    node - <<'NODE'
const version = process.versions.node;
const major = Number(version.split(".")[0]);

console.log(`Node.js: ${version}`);

if (!Number.isInteger(major) || major < 22) {
    console.error("Node.js 22 or newer is required.");
    process.exit(1);
}
NODE
}

inspect_runtime() {
    info "Inspecting runtime environment."

    if ! run_step "Python version requirement" check_python_version; then
        return 1
    fi

    if command_exists node; then
        if ! run_step "Node.js version requirement" check_node_version; then
            return 1
        fi
    else
        warn "Node.js unavailable; JavaScript checks and server startup are unavailable."
    fi

    if command_exists npm; then
        info "npm: $(npm --version 2>/dev/null || printf unknown)"
    else
        warn "npm unavailable."
    fi

    if command_exists git; then
        info "Git: $(git --version 2>/dev/null || printf unknown)"
    fi

    if command_exists shellcheck; then
        info "ShellCheck is available."
    fi

    if command_exists jq; then
        info "jq is available."
    fi

    return 0
}

# ------------------------------------------------------------------------------
# Git inspection
# ------------------------------------------------------------------------------

inspect_git() {
    command_exists git || {
        skip "Git inspection unavailable."
        return 0
    }

    if ! git -C "$ROOT_DIR" rev-parse --is-inside-work-tree \
        >/dev/null 2>&1; then
        warn "Repository root is not a Git working tree."
        return 0
    fi

    info "Git repository detected."

    local branch
    local status
    local conflicts

    branch="$(
        git -C "$ROOT_DIR" branch --show-current 2>/dev/null || true
    )"

    info "Branch: ${branch:-detached HEAD}"

    status="$(
        git -C "$ROOT_DIR" status --porcelain 2>/dev/null || true
    )"

    if [[ -n "$status" ]]; then
        warn "Git working tree contains changes."

        if (( VERBOSE )); then
            printf '%s\n' "$status"
        fi
    else
        pass "Git working tree is clean."
    fi

    conflicts="$(
        git -C "$ROOT_DIR" diff --name-only \
            --diff-filter=U 2>/dev/null || true
    )"

    if [[ -n "$conflicts" ]]; then
        error "Unresolved Git conflicts detected."
    fi
}

# ------------------------------------------------------------------------------
# Repository structure
# ------------------------------------------------------------------------------

inspect_structure() {
    info "Inspecting repository structure."

    local path

    local -a expected=(
        "package.json"
        "README.md"
        "tools"
        "assets"
        "pages"
        "tests"
    )

    for path in "${expected[@]}"; do
        if [[ -e "${ROOT_DIR}/${path}" && ! -L "${ROOT_DIR}/${path}" ]]; then
            pass "Found: $path"
        else
            warn "Recommended path missing or unsafe: $path"
        fi
    done

    if (( VERBOSE )); then
        find "$ROOT_DIR" \
            -maxdepth 2 \
            -type f \
            ! -path '*/.git/*' \
            ! -path '*/node_modules/*' \
            ! -path '*/.venv/*' \
            ! -path '*/venv/*' \
            -print 2>/dev/null |
            sort |
            sed -n '1,200p'
    fi
}

# ------------------------------------------------------------------------------
# Package manifest
# ------------------------------------------------------------------------------

validate_package_json() {
    [[ -f "${ROOT_DIR}/package.json" && ! -L "${ROOT_DIR}/package.json" ]] || {
        skip "No safe root package.json."
        return 0
    }

    command_exists node || {
        skip "package.json validation requires Node.js."
        return 0
    }

    node - "${ROOT_DIR}/package.json" <<'NODE'
const fs = require("node:fs");

try {
    const filename = process.argv[2];
    const pkg = JSON.parse(fs.readFileSync(filename, "utf8"));

    if (!pkg || typeof pkg !== "object" || Array.isArray(pkg)) {
        throw new Error("package.json must contain a JSON object.");
    }

    if (typeof pkg.name !== "string" || !pkg.name.trim()) {
        console.error("WARNING: package.json has no valid name.");
    }

    if (pkg.engines && typeof pkg.engines !== "object") {
        throw new Error("package.json engines must be an object.");
    }

    if (pkg.scripts && typeof pkg.scripts !== "object") {
        throw new Error("package.json scripts must be an object.");
    }

    console.log("package.json syntax and basic structure are valid.");
} catch (error) {
    console.error(`Invalid package.json: ${error.message}`);
    process.exit(1);
}
NODE
}

# ------------------------------------------------------------------------------
# Python source validation
# ------------------------------------------------------------------------------

validate_python_files() {
    python3 - "$ROOT_DIR" "$MAX_FILES" "$MAX_SOURCE_BYTES" <<'PY'
import ast
import os
import pathlib
import sys
import tokenize

root = pathlib.Path(sys.argv[1]).resolve()
limit = int(sys.argv[2])
max_bytes = int(sys.argv[3])

excluded = {
    ".git",
    ".venv",
    "venv",
    "node_modules",
    "__pycache__",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".tox",
    "dist",
    "build",
    "coverage",
    ".next",
    ".nuxt",
    ".turbo",
    ".cache",
}

files = []
errors = []
scan_errors = []

for base, dirs, names in os.walk(root, followlinks=False):
    base_path = pathlib.Path(base)

    dirs[:] = sorted(
        name for name in dirs
        if name not in excluded
        and not (base_path / name).is_symlink()
    )

    for name in sorted(names):
        if not name.endswith(".py"):
            continue

        path = base_path / name

        if path.is_symlink():
            continue

        files.append(path)

        if len(files) > limit:
            print(
                f"ERROR: Python scan limit exceeded ({limit}).",
                file=sys.stderr,
            )
            raise SystemExit(2)

if len(files) == 0:
    print("No Python source files found.")
    raise SystemExit(0)

for path in files:
    try:
        if path.stat().st_size > max_bytes:
            raise ValueError(f"File exceeds {max_bytes} byte limit.")

        with tokenize.open(path) as handle:
            source = handle.read()

        ast.parse(source, filename=str(path))

    except (OSError, UnicodeError, SyntaxError, LookupError, ValueError) as exc:
        errors.append((path, exc))

if errors:
    for path, exc in errors:
        print(f"PYTHON ERROR: {path}: {exc}", file=sys.stderr)

    raise SystemExit(1)

print(f"Python syntax validation passed: {len(files)} file(s).")
PY
}

# ------------------------------------------------------------------------------
# Shell source validation
# ------------------------------------------------------------------------------

validate_shell_files() {
    command_exists bash || {
        skip "Shell validation requires Bash."
        return 0
    }

    local file
    local found=0
    local failed=0
    local count=0

    while IFS= read -r -d '' file; do
        count=$((count + 1))

        if (( count > MAX_FILES )); then
            error "Shell scan limit exceeded (${MAX_FILES})."
            return 1
        fi

        found=1

        if [[ -L "$file" ]]; then
            warn "Skipping symbolic link: $file"
            continue
        fi

        if [[ ! -f "$file" ]]; then
            continue
        fi

        if (( VERBOSE )); then
            info "Checking shell syntax: ${file#"$ROOT_DIR"/}"
        fi

        if ! bash -n "$file"; then
            error "Shell syntax failure: ${file#"$ROOT_DIR"/}"
            failed=1
        fi

    done < <(
        find "$ROOT_DIR" \
            \( -type d \( \
                -name .git -o \
                -name node_modules -o \
                -name .venv -o \
                -name venv -o \
                -name dist -o \
                -name build -o \
                -name coverage \
            \) -prune \) -o \
            \( -type f \( \
                -name '*.sh' -o \
                -name '*.bash' \
            \) -print0 \)
    )

    if (( found == 0 )); then
        skip "No shell files found."
    elif (( failed == 0 )); then
        pass "Shell syntax validation."
    fi

    return "$failed"
}

# ------------------------------------------------------------------------------
# JSON validation
# ------------------------------------------------------------------------------

validate_json_files() {
    local file
    local found=0
    local failed=0
    local count=0

    while IFS= read -r -d '' file; do
        count=$((count + 1))

        if (( count > MAX_FILES )); then
            error "JSON scan limit exceeded (${MAX_FILES})."
            return 1
        fi

        found=1

        if [[ -L "$file" || ! -f "$file" ]]; then
            warn "Skipping unsafe JSON path: $file"
            continue
        fi

        if (( VERBOSE )); then
            info "Checking JSON: ${file#"$ROOT_DIR"/}"
        fi

        if command_exists jq; then
            if ! jq empty "$file" >/dev/null 2>&1; then
                error "Invalid JSON: ${file#"$ROOT_DIR"/}"
                failed=1
            fi
        else
            if ! python3 - "$file" "$MAX_SOURCE_BYTES" <<'PY'
import json
import os
import sys

filename = sys.argv[1]
maximum = int(sys.argv[2])

def reject_constant(value):
    raise ValueError(f"Non-standard JSON constant: {value}")

def unique_object(pairs):
    result = {}

    for key, value in pairs:
        if key in result:
            raise ValueError(f"Duplicate key: {key!r}")
        result[key] = value

    return result

try:
    if os.path.getsize(filename) > maximum:
        raise ValueError(f"JSON exceeds {maximum} byte limit.")

    with open(filename, "r", encoding="utf-8") as handle:
        json.load(
            handle,
            object_pairs_hook=unique_object,
            parse_constant=reject_constant,
        )

except (OSError, UnicodeError, ValueError, json.JSONDecodeError) as exc:
    print(f"JSON ERROR: {exc}", file=sys.stderr)
    raise SystemExit(1)
PY
            then
                error "Invalid JSON: ${file#"$ROOT_DIR"/}"
                failed=1
            fi
        fi

    done < <(
        find "$ROOT_DIR" \
            \( -type d \( \
                -name .git -o \
                -name node_modules -o \
                -name .venv -o \
                -name venv -o \
                -name dist -o \
                -name build -o \
                -name coverage \
            \) -prune \) -o \
            \( -type f -name '*.json' -print0 \)
    )

    if (( found == 0 )); then
        skip "No JSON files found."
    elif (( failed == 0 )); then
        pass "JSON validation."
    fi

    return "$failed"
}

# ------------------------------------------------------------------------------
# Explicit dependency installation
# ------------------------------------------------------------------------------

install_dependencies() {
    (( INSTALL )) || {
        skip "Dependency installation disabled; use --install to enable."
        return 0
    }

    if has_file "package-lock.json"; then
        command_exists npm || {
            error "npm is required for npm dependency installation."
            return 1
        }

        info "Installing Node.js dependencies using npm ci."
        warn "npm ci can execute package lifecycle scripts."

        if (
            cd "$ROOT_DIR" &&
            npm ci --no-audit
        ); then
            pass "npm dependencies installed from package-lock.json."
        else
            error "npm ci failed."
            return 1
        fi

    elif has_file "package.json"; then
        warn "package.json exists without package-lock.json; npm installation skipped."
    fi

    if has_file "requirements.txt"; then
        if [[ -z "${VIRTUAL_ENV:-}" ]]; then
            warn "Python dependencies not installed; activate a virtual environment first."
        else
            info "Installing Python requirements into the active virtual environment."

            if python3 -m pip install -r "${ROOT_DIR}/requirements.txt"; then
                pass "Python requirements installed."
            else
                error "Python requirements installation failed."
                return 1
            fi
        fi
    fi

    return 0
}

# ------------------------------------------------------------------------------
# Explicit project checks
# ------------------------------------------------------------------------------

package_has_script() {
    local script_name="$1"

    node - "$ROOT_DIR/package.json" "$script_name" <<'NODE'
const fs = require("node:fs");

try {
    const pkg = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
    const scripts = pkg.scripts || {};

    process.exit(
        typeof scripts[process.argv[3]] === "string" ? 0 : 1
    );
} catch {
    process.exit(1);
}
NODE
}

run_project_checks() {
    (( RUN_CHECKS )) || {
        skip "Project test execution disabled; use --run-checks to enable."
        return 0
    }

    if ! has_file "package.json"; then
        skip "No package.json; npm checks unavailable."
        return 0
    fi

    if ! command_exists node || ! command_exists npm; then
        skip "Node.js/npm unavailable; npm checks skipped."
        return 0
    fi

    if [[ ! -d "${ROOT_DIR}/node_modules" || -L "${ROOT_DIR}/node_modules" ]]; then
        skip "Safe node_modules directory is absent; npm checks skipped."
        return 0
    fi

    local script

    for script in lint test; do
        if package_has_script "$script"; then
            if ! run_step "npm run ${script}" \
                npm --prefix "$ROOT_DIR" run "$script"; then
                continue
            fi
        else
            skip "No npm ${script} script configured."
        fi
    done

    if has_directory "python/tests"; then
        if python3 -m pytest --version >/dev/null 2>&1; then
            run_step "Python test suite" \
                python3 -m pytest -q "${ROOT_DIR}/python/tests" || true
        else
            skip "pytest unavailable; Python tests not run."
        fi
    fi

    return 0
}

# ------------------------------------------------------------------------------
# Optional repository scripts
# ------------------------------------------------------------------------------

run_optional_checks() {
    (( RUN_OPTIONAL_CHECKS )) || {
        skip "Optional repository scripts disabled."
        return 0
    }

    local script
    local -a scripts=(
        "tools/VERIFY.sh"
        "tools/SCHEMA-CHECK.sh"
        "tools/SECURITY.sh"
    )

    for script in "${scripts[@]}"; do
        if ! has_file "$script"; then
            (( VERBOSE )) && info "Optional check not present: $script"
            continue
        fi

        warn "Executing optional repository script: $script"

        if [[ -x "${ROOT_DIR}/${script}" ]]; then
            run_step "$script" "${ROOT_DIR}/${script}" || true
        else
            run_step "$script via Bash" \
                bash "${ROOT_DIR}/${script}" || true
        fi
    done

    return 0
}

# ------------------------------------------------------------------------------
# Explicit database connectivity
# ------------------------------------------------------------------------------

check_database() {
    (( CHECK_DATABASE )) || {
        skip "Database connectivity check disabled."
        return 0
    }

    if [[ -z "${DATABASE_URL:-}" ]]; then
        warn "DATABASE_URL is not configured."
        return 0
    fi

    if ! command_exists psql; then
        warn "DATABASE_URL is configured but psql is unavailable."
        return 0
    fi

    info "Checking PostgreSQL connectivity."
    info "Database credentials and connection string will not be printed."

    if psql "$DATABASE_URL" \
        -X \
        -v ON_ERROR_STOP=1 \
        -q \
        -c 'SELECT 1;' \
        >/dev/null 2>&1; then

        pass "PostgreSQL connectivity."
    else
        warn "PostgreSQL connectivity check failed; verify credentials, network, and database availability."
    fi

    return 0
}

# ------------------------------------------------------------------------------
# Server startup
# ------------------------------------------------------------------------------

start_server() {
    (( START_SERVER )) || {
        info "Server startup disabled."
        return 0
    }

    if (( NO_SERVER )); then
        info "Server startup disabled by --no-server."
        return 0
    fi

    if (( FAILED > 0 )); then
        error "Server startup blocked because validation failures exist."
        return 1
    fi

    if ! has_file "package.json"; then
        skip "No package.json; server startup unavailable."
        return 0
    fi

    if ! command_exists npm || ! command_exists node; then
        skip "Node.js/npm unavailable; server not started."
        return 0
    fi

    if [[ ! -d "${ROOT_DIR}/node_modules" || -L "${ROOT_DIR}/node_modules" ]]; then
        skip "Safe node_modules directory is absent; server not started."
        return 0
    fi

    if ! package_has_script "start"; then
        skip "No npm start script configured."
        return 0
    fi

    info "Starting MedOrbits with npm start."
    info "Press Ctrl+C to stop the application."

    (
        cd "$ROOT_DIR" || exit 1
        npm start
    )

    local status=$?

    if (( status == 0 )); then
        pass "Application process exited normally."
    else
        error "Application process exited with status ${status}."
    fi

    return "$status"
}

# ------------------------------------------------------------------------------
# Summary
# ------------------------------------------------------------------------------

print_summary() {
    printf '\n%s\n' '============================================================'
    printf '%s\n' 'MedOrbits Startup Report'
    printf '%s\n' '============================================================'

    printf 'Version:          %s\n' "$VERSION"
    printf 'Repository:       %s\n' "$ROOT_DIR"
    printf 'Check-only:       %s\n' "$CHECK_ONLY"
    printf 'Install:          %s\n' "$INSTALL"
    printf 'Run checks:       %s\n' "$RUN_CHECKS"
    printf 'Optional checks:  %s\n' "$RUN_OPTIONAL_CHECKS"
    printf 'Database check:   %s\n' "$CHECK_DATABASE"
    printf 'Start server:     %s\n' "$START_SERVER"
    printf 'Passed:           %s\n' "$PASSED"
    printf 'Warnings:         %s\n' "$WARNINGS"
    printf 'Failures:         %s\n' "$FAILED"
    printf 'Skipped:          %s\n' "$SKIPS"

    printf '%s\n' '============================================================'

    if (( FAILED > 0 )); then
        printf '%s\n' 'Result: FAILED.'
    elif (( WARNINGS > 0 )); then
        printf '%s\n' 'Result: COMPLETED WITH WARNINGS.'
    else
        printf '%s\n' 'Result: COMPLETED.'
    fi

    if (( LOGGING_ENABLED )); then
        printf 'Log: %s\n' "$LOG_FILE"
    fi
}

# ------------------------------------------------------------------------------
# Main
# ------------------------------------------------------------------------------

main() {
    if ! initialize_runtime; then
        error "Runtime initialization failed."
        print_summary
        return 1
    fi

    info "MedOrbits START.sh v${VERSION}"
    info "Repository: ${ROOT_DIR}"

    if ! inspect_runtime; then
        error "Required runtime validation failed."
        print_summary
        return 1
    fi

    inspect_git
    inspect_structure

    if has_file "package.json"; then
        if ! run_step "Validate package.json" validate_package_json; then
            info "Package manifest validation failed."
        fi
    else
        skip "Root package.json not found."
    fi

    run_step "Compile Python source files" \
        validate_python_files || true

    run_step "Validate shell syntax" \
        validate_shell_files || true

    run_step "Validate JSON files" \
        validate_json_files || true

    install_dependencies || true
    run_optional_checks
    run_project_checks
    check_database

    if (( FAILED == 0 )); then
        info "Validation phase completed without recorded failures."
    else
        info "Validation completed with failures; server startup is blocked."
    fi

    print_summary

    if (( FAILED > 0 )); then
        return 1
    fi

    start_server
}

main "$@"
