#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# File: /APPLY.sh
# Version: 4.0.0
# Project Version: 4.2.0
# Policy: MO-GLOBAL-APPLY-002
#
# PURPOSE
#   - Recursively discover supported repository scripts.
#   - Deterministic, NUL-safe alphabetical processing.
#   - Automatic local interpreter discovery.
#   - Automatic permission detection.
#   - Optional permission repair for selected scripts.
#   - Dry-run by default.
#   - Explicit execution authorization.
#   - Per-script execution timeout.
#   - Failure isolation and configurable stop policy.
#   - Structured execution logging.
#   - Atomic JSON report generation.
#   - Signal-aware interruption handling.
#   - Execution manifest and summary reporting.
#   - Repository-root execution context.
#
# SUPPORTED
#   Bash, Shell, Python, Node.js, TypeScript, PowerShell,
#   Ruby, Perl and PHP.
#
# EXECUTION POLICY
#   - Dry-run is the default.
#   - Execution requires --execute.
#   - Non-interactive execution requires --yes.
#   - Scripts require a compatible extension and shebang.
#   - Symlinks are never executed.
#   - No automatic dependency installation.
#   - No automatic interpreter downloads.
#   - No implicit privilege escalation.
#   - No automatic repository cleanup.
#   - No unrestricted permission changes.
#   - No automatic deletion of project files.
#
# USAGE
#   bash APPLY.sh
#   bash APPLY.sh --dry-run
#   bash APPLY.sh --execute
#   bash APPLY.sh --execute --yes
#   bash APPLY.sh --execute --yes --include-non-executable
#   bash APPLY.sh --execute --yes --repair-permissions
#   bash APPLY.sh --execute --timeout 600
#   bash APPLY.sh --execute --max-scripts 100
#   bash APPLY.sh --execute --yes --stop-on-failure
#
# ENVIRONMENT
#   APPLY_TIMEOUT_SECONDS=300
#   APPLY_MAX_SCRIPTS=0
#   APPLY_LOG_DIR=.medorbits-local-agent/logs
#   APPLY_INCLUDE_NON_EXECUTABLE=false
#   APPLY_CONTINUE_ON_FAILURE=true
#   APPLY_REPAIR_PERMISSIONS=false
#   APPLY_EXCLUDE_DIRS=
#
# REQUIREMENTS
#   Bash >=4
#   Node.js >=22.19.0
#   GNU find
#   GNU sort
#   GNU timeout
#
# =============================================================================

set -Eeuo pipefail

# =============================================================================
# 01. CONSTANTS AND GLOBAL STATE
# =============================================================================

readonly VERSION="4.0.0"
readonly PROJECT_VERSION="4.2.0"
readonly APP_NAME="MEDORBITS GLOBAL APPLY"

readonly ROOT="$(
    cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &&
    pwd -P
)"

readonly START_TIME="$(date -u +"%Y-%m-%dT%H:%M:%SZ")"

EXECUTE=false
CONFIRMED=false

INCLUDE_NON_EXECUTABLE="${APPLY_INCLUDE_NON_EXECUTABLE:-false}"
CONTINUE_ON_FAILURE="${APPLY_CONTINUE_ON_FAILURE:-true}"
REPAIR_PERMISSIONS="${APPLY_REPAIR_PERMISSIONS:-false}"

TIMEOUT_SECONDS="${APPLY_TIMEOUT_SECONDS:-300}"
MAX_SCRIPTS="${APPLY_MAX_SCRIPTS:-0}"

LOG_DIR="${APPLY_LOG_DIR:-.medorbits-local-agent/logs}"
EXCLUDE_DIRS="${APPLY_EXCLUDE_DIRS:-}"

LOG_DIR_PATH=""
REPORT=""
LOG_FILE=""
MANIFEST_FILE=""

RECORDS_FILE=""
DISCOVERY_FILE=""

TOTAL=0
SUCCESS=0
FAILED=0
SKIPPED=0
MISSING=0
PLANNED=0
INTERRUPTED=0
PERMISSIONS_REPAIRED=0

FINISHED=false
EXIT_CODE=0
CURRENT_SCRIPT=""

declare -a SCRIPTS=()
declare -a EXCLUDED_DIRECTORIES=()

# =============================================================================
# 02. ARGUMENT PARSING
# =============================================================================

usage() {
    cat <<'USAGE'
MedOrbits Global APPLY v4.0.0

Usage:
  bash APPLY.sh [options]

Options:

  --dry-run
      Discover and report without executing scripts.

  --execute
      Execute eligible scripts.

  --yes
      Confirm execution without interactive input.
      Requires --execute.

  --include-non-executable
      Allow supported scripts without executable permission bits.

  --repair-permissions
      Add executable permission to eligible scripts before execution.
      Requires --execute and explicit confirmation.

  --timeout SECONDS
      Maximum execution time per script.
      Default: 300 seconds.

  --max-scripts NUMBER
      Maximum scripts processed.
      0 means unlimited.

  --stop-on-failure
      Stop after the first failed script.

  --continue-on-failure
      Continue after individual failures.

  --exclude-dir DIRECTORY
      Exclude a repository-relative directory.
      Can be supplied multiple times.

  --help
      Display this help.

Examples:

  bash APPLY.sh

  bash APPLY.sh --dry-run

  bash APPLY.sh --execute

  bash APPLY.sh --execute --yes

  bash APPLY.sh --execute --yes --include-non-executable

  bash APPLY.sh --execute --yes --repair-permissions

  bash APPLY.sh --execute --timeout 600

  bash APPLY.sh --execute --max-scripts 100

  bash APPLY.sh --execute --yes --stop-on-failure

Environment:

  APPLY_TIMEOUT_SECONDS=300
  APPLY_MAX_SCRIPTS=0
  APPLY_LOG_DIR=.medorbits-local-agent/logs
  APPLY_INCLUDE_NON_EXECUTABLE=false
  APPLY_CONTINUE_ON_FAILURE=true
  APPLY_REPAIR_PERMISSIONS=false
  APPLY_EXCLUDE_DIRS=directory1,directory2

USAGE
}

while (($#)); do
    case "$1" in
        --dry-run)
            EXECUTE=false
            ;;

        --execute)
            EXECUTE=true
            ;;

        --yes)
            CONFIRMED=true
            ;;

        --include-non-executable)
            INCLUDE_NON_EXECUTABLE=true
            ;;

        --repair-permissions)
            REPAIR_PERMISSIONS=true
            INCLUDE_NON_EXECUTABLE=true
            ;;

        --timeout)
            (($# >= 2)) || {
                printf 'ERROR: --timeout requires a value.\n' >&2
                exit 2
            }
            TIMEOUT_SECONDS="$2"
            shift
            ;;

        --max-scripts)
            (($# >= 2)) || {
                printf 'ERROR: --max-scripts requires a value.\n' >&2
                exit 2
            }
            MAX_SCRIPTS="$2"
            shift
            ;;

        --exclude-dir)
            (($# >= 2)) || {
                printf 'ERROR: --exclude-dir requires a value.\n' >&2
                exit 2
            }
            EXCLUDED_DIRECTORIES+=("$2")
            shift
            ;;

        --stop-on-failure)
            CONTINUE_ON_FAILURE=false
            ;;

        --continue-on-failure)
            CONTINUE_ON_FAILURE=true
            ;;

        --help|-h)
            usage
            exit 0
            ;;

        *)
            printf 'ERROR: Unknown option: %s\n' "$1" >&2
            usage
            exit 2
            ;;
    esac

    shift
done

# =============================================================================
# 03. CONFIGURATION VALIDATION
# =============================================================================

validate_boolean() {
    local name="$1"
    local value="$2"

    case "$value" in
        true|false)
            return 0
            ;;
        *)
            printf 'ERROR: %s must be true or false.\n' "$name" >&2
            return 1
            ;;
    esac
}

[[ "$TIMEOUT_SECONDS" =~ ^[1-9][0-9]*$ ]] || {
    printf 'ERROR: Timeout must be a positive integer.\n' >&2
    exit 2
}

[[ "$MAX_SCRIPTS" =~ ^[0-9]+$ ]] || {
    printf 'ERROR: Maximum scripts must be non-negative.\n' >&2
    exit 2
}

(( TIMEOUT_SECONDS <= 86400 )) || {
    printf 'ERROR: Timeout cannot exceed 86400 seconds.\n' >&2
    exit 2
}

(( MAX_SCRIPTS <= 100000 )) || {
    printf 'ERROR: Maximum scripts cannot exceed 100000.\n' >&2
    exit 2
}

validate_boolean "APPLY_INCLUDE_NON_EXECUTABLE" \
    "$INCLUDE_NON_EXECUTABLE" || exit 2

validate_boolean "APPLY_CONTINUE_ON_FAILURE" \
    "$CONTINUE_ON_FAILURE" || exit 2

validate_boolean "APPLY_REPAIR_PERMISSIONS" \
    "$REPAIR_PERMISSIONS" || exit 2

[[ "$CONFIRMED" != true || "$EXECUTE" == true ]] || {
    printf 'ERROR: --yes requires --execute.\n' >&2
    exit 2
}

[[ "$REPAIR_PERMISSIONS" != true || "$EXECUTE" == true ]] || {
    printf 'ERROR: Permission repair requires --execute.\n' >&2
    exit 2
}

# =============================================================================
# 04. EXCLUSION CONFIGURATION
# =============================================================================

if [[ -n "$EXCLUDE_DIRS" ]]; then
    IFS=',' read -r -a ENV_EXCLUSIONS <<< "$EXCLUDE_DIRS"

    for directory in "${ENV_EXCLUSIONS[@]}"; do
        [[ -n "$directory" ]] &&
            EXCLUDED_DIRECTORIES+=("$directory")
    done
fi

validate_exclusion() {
    local value="$1"

    [[ -n "$value" ]] || return 1
    [[ "$value" != /* ]] || return 1

    case "/$value/" in
        *"/../"*|*"/./"*)
            return 1
            ;;
    esac

    [[ "$value" != "." ]]
}

for directory in "${EXCLUDED_DIRECTORIES[@]}"; do
    validate_exclusion "$directory" || {
        printf 'ERROR: Invalid exclusion directory: %s\n' "$directory" >&2
        exit 2
    }
done

# =============================================================================
# 05. LOG AND REPORT PATHS
# =============================================================================

[[ "$LOG_DIR" != /* ]] || {
    printf 'ERROR: APPLY_LOG_DIR must be repository-relative.\n' >&2
    exit 2
}

validate_exclusion "$LOG_DIR" || {
    printf 'ERROR: Invalid APPLY_LOG_DIR.\n' >&2
    exit 2
}

LOG_DIR_PATH="$ROOT/$LOG_DIR"
REPORT="$LOG_DIR_PATH/apply-report.json"
LOG_FILE="$LOG_DIR_PATH/apply.log"
MANIFEST_FILE="$LOG_DIR_PATH/apply-manifest.txt"

if [[ -L "$LOG_DIR_PATH" ]]; then
    printf 'ERROR: Log directory cannot be a symbolic link.\n' >&2
    exit 1
fi

mkdir -p -- "$LOG_DIR_PATH" || {
    printf 'ERROR: Cannot create log directory.\n' >&2
    exit 1
}

[[ -d "$LOG_DIR_PATH" ]] || {
    printf 'ERROR: Log path is not a directory.\n' >&2
    exit 1
}

# Protect the report directory against access by other local users.
umask 077

RECORDS_FILE="$(mktemp "${TMPDIR:-/tmp}/medorbits-apply-records.XXXXXX")"
DISCOVERY_FILE="$(mktemp "${TMPDIR:-/tmp}/medorbits-apply-discovery.XXXXXX")"

chmod 600 "$RECORDS_FILE" "$DISCOVERY_FILE"

: > "$LOG_FILE"
: > "$MANIFEST_FILE"

# =============================================================================
# 06. ENVIRONMENT EXPORTS
# =============================================================================

export REPO_ROOT="$ROOT"
export APPLY_ROOT="$ROOT"
export APPLY_VERSION="$VERSION"
export APPLY_PROJECT_VERSION="$PROJECT_VERSION"
export APPLY_START="$START_TIME"

export APPLY_TIMEOUT_SECONDS="$TIMEOUT_SECONDS"
export APPLY_MAX_SCRIPTS="$MAX_SCRIPTS"

export APPLY_INCLUDE_NON_EXECUTABLE="$INCLUDE_NON_EXECUTABLE"
export APPLY_CONTINUE_ON_FAILURE="$CONTINUE_ON_FAILURE"
export APPLY_REPAIR_PERMISSIONS="$REPAIR_PERMISSIONS"

export CI="${CI:-true}"

# =============================================================================
# 07. LOGGING
# =============================================================================

log() {
    printf '[%s] %s\n' \
        "$(date -u +"%Y-%m-%dT%H:%M:%SZ")" \
        "$*" |
        tee -a "$LOG_FILE"
}

log_error() {
    log "ERROR: $*"
}

# =============================================================================
# 08. RESULT RECORDING
# =============================================================================

record() {
    local file="$1"
    local status="$2"
    local message="${3:-}"

    printf '%s\0%s\0%s\0' \
        "$file" \
        "$status" \
        "$message" >> "$RECORDS_FILE"
}

# =============================================================================
# 09. CLEANUP
# =============================================================================

cleanup() {
    [[ -z "$RECORDS_FILE" ]] ||
        rm -f -- "$RECORDS_FILE"

    [[ -z "$DISCOVERY_FILE" ]] ||
        rm -f -- "$DISCOVERY_FILE"
}

# =============================================================================
# 10. ATOMIC JSON REPORT
# =============================================================================

generate_report() {
    local report_status="$1"

    export APPLY_TOTAL="$TOTAL"
    export APPLY_SUCCESS="$SUCCESS"
    export APPLY_FAILED="$FAILED"
    export APPLY_SKIPPED="$SKIPPED"
    export APPLY_MISSING="$MISSING"
    export APPLY_PLANNED="$PLANNED"
    export APPLY_INTERRUPTED="$INTERRUPTED"
    export APPLY_PERMISSIONS_REPAIRED="$PERMISSIONS_REPAIRED"

    export APPLY_MODE="$(
        [[ "$EXECUTE" == true ]] &&
            printf 'execute' ||
            printf 'dry-run'
    )"

    export APPLY_REPORT_STATUS="$report_status"
    export APPLY_RECORDS_FILE="$RECORDS_FILE"

    node - "$REPORT" <<'NODE'
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const reportPath = process.argv[2];
const recordsPath = process.env.APPLY_RECORDS_FILE;

if (!reportPath || !recordsPath) {
    throw new Error('Report configuration is incomplete.');
}

const fields = fs.readFileSync(recordsPath, 'utf8').split('\0');
const results = [];

for (let i = 0; i + 2 < fields.length; i += 3) {
    if (fields[i] === '') continue;

    results.push({
        file: fields[i],
        status: fields[i + 1],
        message: fields[i + 2]
    });
}

const report = {
    application: 'MEDORBITS GLOBAL APPLY',
    version: process.env.APPLY_VERSION,
    projectVersion: process.env.APPLY_PROJECT_VERSION,
    status: process.env.APPLY_REPORT_STATUS,
    mode: process.env.APPLY_MODE,
    repository: process.env.REPO_ROOT,

    startedAt: process.env.APPLY_START,
    completedAt: new Date().toISOString(),

    configuration: {
        timeoutSeconds: Number(process.env.APPLY_TIMEOUT_SECONDS),
        maximumScripts: Number(process.env.APPLY_MAX_SCRIPTS),
        includeNonExecutable:
            process.env.APPLY_INCLUDE_NON_EXECUTABLE === 'true',
        continueOnFailure:
            process.env.APPLY_CONTINUE_ON_FAILURE === 'true',
        repairPermissions:
            process.env.APPLY_REPAIR_PERMISSIONS === 'true'
    },

    summary: {
        total: Number(process.env.APPLY_TOTAL),
        successful: Number(process.env.APPLY_SUCCESS),
        failed: Number(process.env.APPLY_FAILED),
        skipped: Number(process.env.APPLY_SKIPPED),
        missingInterpreters: Number(process.env.APPLY_MISSING),
        planned: Number(process.env.APPLY_PLANNED),
        interrupted: Number(process.env.APPLY_INTERRUPTED),
        permissionsRepaired: Number(
            process.env.APPLY_PERMISSIONS_REPAIRED
        )
    },

    results
};

const temporaryPath = `${reportPath}.${process.pid}.tmp`;

try {
    fs.writeFileSync(
        temporaryPath,
        JSON.stringify(report, null, 2) + '\n',
        {
            encoding: 'utf8',
            mode: 0o600,
            flag: 'wx'
        }
    );

    fs.renameSync(temporaryPath, reportPath);
    fs.chmodSync(reportPath, 0o600);
} finally {
    try {
        fs.unlinkSync(temporaryPath);
    } catch {
        // Temporary report may already have been renamed.
    }
}
NODE
}

# =============================================================================
# 11. FINALIZATION
# =============================================================================

finish() {
    local requested_status="${1:-completed}"

    [[ "$FINISHED" != true ]] || return 0

    FINISHED=true

    local report_status="$requested_status"

    if [[ "$FAILED" -gt 0 || "$MISSING" -gt 0 ]]; then
        report_status="completed-with-errors"
    fi

    if [[ "$INTERRUPTED" -gt 0 ]]; then
        report_status="interrupted"
    fi

    if ! generate_report "$report_status"; then
        log_error "JSON report generation failed."
        EXIT_CODE=1
    fi

    log "============================================================"
    log "Execution completed."
    log "Mode: $([[ "$EXECUTE" == true ]] && echo EXECUTE || echo DRY-RUN)"
    log "Total: $TOTAL"
    log "Success: $SUCCESS"
    log "Failed: $FAILED"
    log "Skipped: $SKIPPED"
    log "Missing interpreters: $MISSING"
    log "Planned: $PLANNED"
    log "Interrupted: $INTERRUPTED"
    log "Permissions repaired: $PERMISSIONS_REPAIRED"
    log "Report: $REPORT"
    log "Manifest: $MANIFEST_FILE"
    log "Log: $LOG_FILE"
    log "============================================================"

    if [[ "$FAILED" -gt 0 || "$MISSING" -gt 0 ]]; then
        EXIT_CODE=1
    fi

    cleanup

    return "$EXIT_CODE"
}

# =============================================================================
# 12. SIGNAL HANDLING
# =============================================================================

handle_interrupt() {
    local signal="$1"

    INTERRUPTED=$((INTERRUPTED + 1))

    log_error "Received signal: $signal"

    if [[ -n "$CURRENT_SCRIPT" ]]; then
        record \
            "$CURRENT_SCRIPT" \
            "interrupted" \
            "Execution interrupted by $signal."
    fi

    finish "interrupted" || true

    case "$signal" in
        INT)
            exit 130
            ;;
        TERM)
            exit 143
            ;;
    esac
}

trap 'handle_interrupt INT' INT
trap 'handle_interrupt TERM' TERM

# =============================================================================
# 13. REQUIRED COMMAND VALIDATION
# =============================================================================

log "============================================================"
log "$APP_NAME v$VERSION"
log "Project version: $PROJECT_VERSION"
log "Repository: $ROOT"
log "============================================================"

for required_command in find sort node timeout mktemp chmod; do
    if ! command -v "$required_command" >/dev/null 2>&1; then
        log_error "Required command unavailable: $required_command"
        cleanup
        exit 1
    fi
done

if [[ "${BASH_VERSINFO[0]}" -lt 4 ]]; then
    log_error "Bash >=4 is required."
    cleanup
    exit 1
fi

NODE_VERSION="$(node -p 'process.versions.node')"

NODE_VERSION_OK="$(
    node -e '
      const [major, minor] = process.versions.node.split(".").map(Number);
      process.exit(
        major > 22 || (major === 22 && minor >= 19) ? 0 : 1
      );
    ' && printf true || printf false
)"

if [[ "$NODE_VERSION_OK" != true ]]; then
    log_error "Node.js >=22.19.0 is required. Found: $NODE_VERSION"
    cleanup
    exit 1
fi

log "Node.js: $NODE_VERSION"
log "Bash: ${BASH_VERSION}"

# =============================================================================
# 14. EXECUTION AUTHORIZATION
# =============================================================================

if [[ "$REPAIR_PERMISSIONS" == true && "$CONFIRMED" != true ]]; then
    log_error "Permission repair requires explicit --yes confirmation."
    cleanup
    exit 2
fi

if [[ "$EXECUTE" == true && "$CONFIRMED" != true ]]; then
    if [[ ! -t 0 ]]; then
        log_error "Non-interactive execution requires --yes."
        cleanup
        exit 2
    fi

    printf '\n'
    printf 'WARNING: Repository scripts will be executed.\n'
    printf 'They may modify files, databases or external services.\n'
    printf 'Repository: %s\n' "$ROOT"

    if [[ "$REPAIR_PERMISSIONS" == true ]]; then
        printf 'Permission repair is ENABLED.\n'
    fi

    printf '\n'

    read -r -p 'Continue? Type YES: ' answer

    if [[ "$answer" != "YES" ]]; then
        log "Execution cancelled."
        cleanup
        exit 2
    fi
fi

log "Mode: $([[ "$EXECUTE" == true ]] && echo EXECUTE || echo DRY-RUN)"

# =============================================================================
# 15. SCRIPT DISCOVERY
# =============================================================================

log "Discovering supported scripts..."

FIND_ARGS=("$ROOT")

for directory in \
    .git \
    node_modules \
    vendor \
    coverage \
    dist \
    build \
    .next \
    .nuxt \
    .turbo \
    .venv \
    venv \
    __pycache__ \
    .medorbits-local-agent \
    .cache \
    .pytest_cache \
    .mypy_cache
do
    FIND_ARGS+=(
        -type d
        -name "$directory"
        -prune
        -o
    )
done

# Explicit exclusions are also pruned.
for directory in "${EXCLUDED_DIRECTORIES[@]}"; do
    FIND_ARGS+=(
        -path "$ROOT/$directory"
        -type d
        -prune
        -o
    )
done

FIND_ARGS+=(
    -type f
    \( \
        -name '*.sh' -o \
        -name '*.bash' -o \
        -name '*.py' -o \
        -name '*.js' -o \
        -name '*.cjs' -o \
        -name '*.mjs' -o \
        -name '*.ts' -o \
        -name '*.tsx' -o \
        -name '*.ps1' -o \
        -name '*.rb' -o \
        -name '*.pl' -o \
        -name '*.php' \
    \)
    ! -path "$ROOT/APPLY.sh"
    -print0
)

if ! find "${FIND_ARGS[@]}" | sort -z > "$DISCOVERY_FILE"; then
    log_error "Script discovery failed."
    cleanup
    exit 1
fi

mapfile -d '' SCRIPTS < "$DISCOVERY_FILE"

log "Discovered ${#SCRIPTS[@]} candidate scripts."

# =============================================================================
# 16. SCRIPT VALIDATION
# =============================================================================

get_extension() {
    printf '%s' "${1##*.}"
}

is_supported_extension() {
    case "$1" in
        sh|bash|py|js|cjs|mjs|ts|tsx|ps1|rb|pl|php)
            return 0
            ;;
        *)
            return 1
            ;;
    esac
}

has_shebang() {
    local file="$1"
    local first_line=""

    IFS= read -r first_line < "$file" || true

    [[ "$first_line" == '#!'* ]]
}

# =============================================================================
# 17. SHEBANG AND INTERPRETER VALIDATION
# =============================================================================

resolve_interpreter() {
    local extension="$1"

    case "$extension" in
        sh|bash)
            command -v bash || true
            ;;

        py)
            command -v python3 || true
            ;;

        js|cjs|mjs)
            command -v node || true
            ;;

        ts|tsx)
            if [[ -x "$ROOT/node_modules/.bin/tsx" ]]; then
                printf '%s\n' "$ROOT/node_modules/.bin/tsx"
            else
                command -v tsx || true
            fi
            ;;

        ps1)
            command -v pwsh || true
            ;;

        rb)
            command -v ruby || true
            ;;

        pl)
            command -v perl || true
            ;;

        php)
            command -v php || true
            ;;

        *)
            return 1
            ;;
    esac
}

# =============================================================================
# 18. PERMISSION MANAGEMENT
# =============================================================================

ensure_script_permission() {
    local file="$1"
    local relative="$2"

    if [[ -x "$file" ]]; then
        return 0
    fi

    if [[ "$REPAIR_PERMISSIONS" != true ]]; then
        return 1
    fi

    if ! chmod u+x -- "$file"; then
        log_error "Unable to repair permission: $relative"
        return 1
    fi

    if [[ ! -x "$file" ]]; then
        log_error "Permission verification failed: $relative"
        return 1
    fi

    PERMISSIONS_REPAIRED=$((PERMISSIONS_REPAIRED + 1))

    log "PERMISSION REPAIRED: $relative"

    return 0
}

# =============================================================================
# 19. EXECUTION WRAPPER
# =============================================================================

run_with_timeout() {
    local interpreter="$1"
    local extension="$2"
    local file="$3"

    case "$extension" in
        sh|bash)
            timeout \
                --signal=TERM \
                --kill-after=10s \
                "${TIMEOUT_SECONDS}s" \
                "$interpreter" \
                --noprofile \
                --norc \
                "$file"
            ;;

        py|js|cjs|mjs|rb|pl|php|ts|tsx)
            timeout \
                --signal=TERM \
                --kill-after=10s \
                "${TIMEOUT_SECONDS}s" \
                "$interpreter" \
                "$file"
            ;;

        ps1)
            timeout \
                --signal=TERM \
                --kill-after=10s \
                "${TIMEOUT_SECONDS}s" \
                "$interpreter" \
                -NoLogo \
                -NoProfile \
                -NonInteractive \
                -File "$file"
            ;;

        *)
            return 126
            ;;
    esac
}

# =============================================================================
# 20. SCRIPT PROCESSOR
# =============================================================================

process_script() {
    local file="$1"
    local extension
    local relative
    local interpreter=""
    local result=0

    extension="$(get_extension "$file")"
    relative="${file#"$ROOT"/}"

    TOTAL=$((TOTAL + 1))
    CURRENT_SCRIPT="$relative"

    # -------------------------------------------------------------------------
    # 20.1. Reject symlinks.
    # -------------------------------------------------------------------------

    if [[ -L "$file" ]]; then
        SKIPPED=$((SKIPPED + 1))
        record "$relative" "skipped" "Symbolic links are not executed."
        CURRENT_SCRIPT=""
        return 0
    fi

    # -------------------------------------------------------------------------
    # 20.2. Validate file type.
    # -------------------------------------------------------------------------

    if [[ ! -f "$file" || ! -r "$file" ]]; then
        SKIPPED=$((SKIPPED + 1))
        record "$relative" "skipped" "File is not readable or regular."
        CURRENT_SCRIPT=""
        return 0
    fi

    # -------------------------------------------------------------------------
    # 20.3. Validate extension.
    # -------------------------------------------------------------------------

    if ! is_supported_extension "$extension"; then
        SKIPPED=$((SKIPPED + 1))
        record "$relative" "skipped" "Unsupported file extension."
        CURRENT_SCRIPT=""
        return 0
    fi

    # -------------------------------------------------------------------------
    # 20.4. Validate shebang.
    # -------------------------------------------------------------------------

    if ! has_shebang "$file"; then
        SKIPPED=$((SKIPPED + 1))
        record "$relative" "skipped" "Missing shebang."
        CURRENT_SCRIPT=""
        return 0
    fi

    # -------------------------------------------------------------------------
    # 20.5. Validate permissions.
    # -------------------------------------------------------------------------

    if [[ ! -x "$file" ]]; then
        if [[ "$INCLUDE_NON_EXECUTABLE" != true ]]; then
            SKIPPED=$((SKIPPED + 1))
            record "$relative" "skipped" "Executable permission missing."
            CURRENT_SCRIPT=""
            return 0
        fi

        if [[ "$REPAIR_PERMISSIONS" == true ]]; then
            ensure_script_permission "$file" "$relative" || {
                FAILED=$((FAILED + 1))
                record "$relative" "failed" "Permission repair failed."
                CURRENT_SCRIPT=""
                return 0
            }
        fi
    fi

    # -------------------------------------------------------------------------
    # 20.6. Resolve local interpreter.
    # -------------------------------------------------------------------------

    interpreter="$(resolve_interpreter "$extension")"

    if [[ -z "$interpreter" ]]; then
        MISSING=$((MISSING + 1))

        record "$relative" "missing-interpreter" \
            "Compatible local interpreter unavailable."

        log "MISSING INTERPRETER: $relative"

        CURRENT_SCRIPT=""
        return 0
    fi

    # -------------------------------------------------------------------------
    # 20.7. Record manifest.
    # -------------------------------------------------------------------------

    printf '%s\n' "$relative" >> "$MANIFEST_FILE"

    # -------------------------------------------------------------------------
    # 20.8. Dry-run.
    # -------------------------------------------------------------------------

    if [[ "$EXECUTE" != true ]]; then
        PLANNED=$((PLANNED + 1))

        log "PLANNED: $relative"

        record "$relative" "planned" \
            "Eligible for authorized execution."

        CURRENT_SCRIPT=""
        return 0
    fi

    # -------------------------------------------------------------------------
    # 20.9. Execute from repository root.
    # -------------------------------------------------------------------------

    log "EXECUTING: $relative"

    (
        cd "$ROOT" || exit 1

        export REPO_ROOT="$ROOT"
        export APPLY_ROOT="$ROOT"
        export APPLY_SCRIPT="$file"
        export APPLY_SCRIPT_RELATIVE="$relative"
        export APPLY_SCRIPT_DIRECTORY="$(dirname "$file")"
        export APPLY_VERSION="$VERSION"
        export APPLY_PROJECT_VERSION="$PROJECT_VERSION"

        run_with_timeout "$interpreter" "$extension" "$file"
    ) >> "$LOG_FILE" 2>&1 || result=$?

    # -------------------------------------------------------------------------
    # 20.10. Record outcome.
    # -------------------------------------------------------------------------

    if [[ "$result" -eq 0 ]]; then
        SUCCESS=$((SUCCESS + 1))

        log "SUCCESS: $relative"

        record "$relative" "success" "Execution completed."

    elif [[ "$result" -eq 124 || "$result" -eq 137 ]]; then
        FAILED=$((FAILED + 1))

        log "TIMEOUT: $relative"

        record "$relative" "failed" "Execution timed out or was terminated."

    else
        FAILED=$((FAILED + 1))

        log "FAILED: $relative (exit code $result)"

        record "$relative" "failed" "Exit code $result."
    fi

    CURRENT_SCRIPT=""

    # -------------------------------------------------------------------------
    # 20.11. Stop policy.
    # -------------------------------------------------------------------------

    if [[ "$FAILED" -gt 0 && "$CONTINUE_ON_FAILURE" != true ]]; then
        log_error "Stop-on-failure policy activated."
        return 1
    fi

    return 0
}

# =============================================================================
# 21. DETERMINISTIC PROCESSING
# =============================================================================

log "Processing scripts in alphabetical order..."

for file in "${SCRIPTS[@]}"; do

    if [[ ! -f "$file" || -L "$file" ]]; then
        continue
    fi

    relative="${file#"$ROOT"/}"

    # -------------------------------------------------------------------------
    # 21.1. Enforce processing limit.
    # -------------------------------------------------------------------------

    if [[ "$MAX_SCRIPTS" -gt 0 && "$TOTAL" -ge "$MAX_SCRIPTS" ]]; then
        SKIPPED=$((SKIPPED + 1))

        record "$relative" "skipped" \
            "Maximum script processing limit reached."

        continue
    fi

    # -------------------------------------------------------------------------
    # 21.2. Process individual script.
    # -------------------------------------------------------------------------

    if ! process_script "$file"; then
        break
    fi

done

# =============================================================================
# 22. FINAL REPORT
# =============================================================================

finish "completed"
FINAL_EXIT_CODE=$?

exit "$FINAL_EXIT_CODE"

# =============================================================================
# END OF MEDORBITS GLOBAL APPLY
# =============================================================================
