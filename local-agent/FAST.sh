#!/usr/bin/env bash
#
# ==============================================================================
# MEDORBITS LOCAL AGENT -- FAST VERIFICATION LAUNCHER
# File: local-agent/FAST.sh
# Version: 3.0.0
#
# PURPOSE
#   Execute independent repository verification checks concurrently.
#
# CHECKS
#   1. Python syntax compilation
#   2. JavaScript syntax validation
#   3. JSON validation
#   4. Shell syntax validation
#
# REQUIREMENTS
#   Bash 4+
#   Python 3.12+
#   Node.js 22+
#   GNU-compatible timeout
#   Standard Unix utilities
#
# USAGE
#   bash local-agent/FAST.sh
#   JOBS=2 bash local-agent/FAST.sh
#   PYTHON=python JOBS=4 bash local-agent/FAST.sh
#   CHECK_TIMEOUT=60 bash local-agent/FAST.sh
#   CHECK_SCRIPT_DIR=./scripts bash local-agent/FAST.sh
#
# ENVIRONMENT
#   PYTHON            Python executable (default: python3)
#   JOBS              Maximum concurrent checks (default: 4)
#   CHECK_TIMEOUT     Per-check timeout (default: 180 seconds)
#   CHECK_SCRIPT_DIR  Verification scripts directory
#
# EXIT CODES
#   0    All checks passed
#   1    One or more checks failed or timed out
#   2    Invalid configuration or startup failure
#   130  Interrupted
#   143  Terminated
#
# SAFETY
#   - Does not install packages.
#   - Does not execute discovered repository scripts.
#   - Executes only the explicitly configured verification scripts.
#   - Does not modify application source files.
#   - Python bytecode is redirected to temporary storage.
#   - Reports are written under .local-agent/reports/.
#   - Check execution is bounded by JOBS and CHECK_TIMEOUT.
#
# NOTE
#   Verification scripts are trusted repository code and are executed.
#   Review them before running this launcher.
# ==============================================================================

set -Eeuo pipefail
IFS=$'\n\t'

# ==============================================================================
# 01. CONFIGURATION
# ==============================================================================

VERSION="3.0.0"

SCRIPT_DIR="$(
    cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &&
    pwd -P
)"

ROOT="$SCRIPT_DIR"

PYTHON_BIN="${PYTHON:-python3}"
JOBS="${JOBS:-4}"
CHECK_TIMEOUT="${CHECK_TIMEOUT:-180}"

CHECK_SCRIPT_DIR="${CHECK_SCRIPT_DIR:-$ROOT/scripts}"

MAX_JOBS=16
MAX_TIMEOUT=3600

CHECK_NAMES=(
    python-compile
    javascript-syntax
    json-validation
    shell-syntax
)

# ==============================================================================
# 02. LOGGING
# ==============================================================================

info() {
    printf '[INFO] %s\n' "$*"
}

warn() {
    printf '[WARN] %s\n' "$*" >&2
}

error() {
    printf '[ERROR] %s\n' "$*" >&2
}

# ==============================================================================
# 03. VALIDATE CONFIGURATION
# ==============================================================================

validate_configuration() {
    local bash_major
    local node_major

    if ((BASH_VERSINFO[0] < 4)); then
        error "Bash 4 or newer is required."
        return 2
    fi

    if [[ ! "$JOBS" =~ ^[1-9][0-9]*$ ]]; then
        error "JOBS must be a positive integer."
        return 2
    fi

    if ((JOBS > MAX_JOBS)); then
        error "JOBS cannot exceed $MAX_JOBS."
        return 2
    fi

    if [[ ! "$CHECK_TIMEOUT" =~ ^[1-9][0-9]*$ ]]; then
        error "CHECK_TIMEOUT must be a positive integer."
        return 2
    fi

    if ((CHECK_TIMEOUT > MAX_TIMEOUT)); then
        error "CHECK_TIMEOUT cannot exceed $MAX_TIMEOUT seconds."
        return 2
    fi

    if ! command -v "$PYTHON_BIN" >/dev/null 2>&1; then
        error "Python executable not found: $PYTHON_BIN"
        return 2
    fi

    if ! command -v node >/dev/null 2>&1; then
        error "Node.js is unavailable."
        return 2
    fi

    if ! command -v timeout >/dev/null 2>&1; then
        error "GNU-compatible timeout is required."
        return 2
    fi

    local required_commands=(
        mktemp
        mkdir
        rm
        date
        tee
        cat
        env
        grep
    )

    local command_name

    for command_name in "${required_commands[@]}"; do
        if ! command -v "$command_name" >/dev/null 2>&1; then
            error "Required command unavailable: $command_name"
            return 2
        fi
    done

    if ! "$PYTHON_BIN" -c \
        'import sys; raise SystemExit(0 if sys.version_info >= (3, 12) else 1)'
    then
        error "Python 3.12 or newer is required."
        return 2
    fi

    node_major="$(
        node -p 'process.versions.node.split(".")[0]' 2>/dev/null
    )" || {
        error "Unable to determine Node.js version."
        return 2
    }

    if [[ ! "$node_major" =~ ^[0-9]+$ ]] || ((node_major < 22)); then
        error "Node.js 22 or newer is required."
        return 2
    fi

    if [[ ! -d "$ROOT" ]]; then
        error "Repository directory does not exist: $ROOT"
        return 2
    fi

    if [[ ! -d "$CHECK_SCRIPT_DIR" ]]; then
        error "Verification scripts directory not found: $CHECK_SCRIPT_DIR"
        return 2
    fi

    local required_scripts=(
        check-javascript.js
        validate-json.js
        check-shell.sh
    )

    for command_name in "${required_scripts[@]}"; do
        if [[ ! -f "$CHECK_SCRIPT_DIR/$command_name" ]]; then
            error "Required verification script missing: $CHECK_SCRIPT_DIR/$command_name"
            return 2
        fi

        if [[ -L "$CHECK_SCRIPT_DIR/$command_name" ]]; then
            error "Symbolic-link verification scripts are not permitted: $command_name"
            return 2
        fi
    done

    bash_major="${BASH_VERSINFO[0]}"

    info "Bash version: $bash_major"
    info "Python executable: $PYTHON_BIN"
    info "Node.js major version: $node_major"

    return 0
}

# ==============================================================================
# 04. REPORT AND TEMPORARY DIRECTORIES
# ==============================================================================

REPORT_DIR="$ROOT/.local-agent/reports"

TMP=""

STAMP=""
REPORT=""

initialize_directories() {
    if [[ -L "$ROOT/.local-agent" ]]; then
        error ".local-agent must not be a symbolic link."
        return 2
    fi

    if [[ -L "$REPORT_DIR" ]]; then
        error "Report directory must not be a symbolic link."
        return 2
    fi

    if ! mkdir -p -- "$REPORT_DIR"; then
        error "Cannot create report directory: $REPORT_DIR"
        return 2
    fi

    if [[ ! -d "$REPORT_DIR" ]]; then
        error "Report path is not a directory."
        return 2
    fi

    TMP="$(
        mktemp -d "${TMPDIR:-/tmp}/medorbits-fast-check.XXXXXX"
    )" || {
        error "Cannot create temporary directory."
        return 2
    }

    STAMP="$(date -u +%Y%m%dT%H%M%SZ)"

    REPORT="$REPORT_DIR/fast-check-${STAMP}-$$.log"

    if [[ -e "$REPORT" || -L "$REPORT" ]]; then
        error "Report destination already exists."
        return 2
    fi

    mkdir -p -- "$TMP/pycache"

    return 0
}

# ==============================================================================
# 05. PROCESS STATE
# ==============================================================================

declare -a PIDS=()
declare -a ACTIVE_NAMES=()

declare -A CHECK_EXIT_CODES=()
declare -A CHECK_STATUSES=()

INTERRUPTED=false
FINALIZED=false

# ==============================================================================
# 06. PROCESS CLEANUP
# ==============================================================================

cleanup() {
    local pid

    for pid in "${PIDS[@]}"; do
        [[ -n "$pid" ]] || continue
        kill -TERM "$pid" 2>/dev/null || true
    done

    for pid in "${PIDS[@]}"; do
        [[ -n "$pid" ]] || continue
        wait "$pid" 2>/dev/null || true
    done

    PIDS=()
    ACTIVE_NAMES=()

    if [[ -n "$TMP" && -d "$TMP" && ! -L "$TMP" ]]; then
        rm -rf -- "$TMP"
    fi
}

handle_interrupt() {
    INTERRUPTED=true
    error "Verification interrupted."
    exit 130
}

handle_termination() {
    INTERRUPTED=true
    error "Verification terminated."
    exit 143
}

trap cleanup EXIT
trap handle_interrupt INT
trap handle_termination TERM

# ==============================================================================
# 07. INDIVIDUAL CHECK RUNNER
# ==============================================================================

run_check() {
    local name="$1"
    shift

    local exit_code=0

    local stdout_file="$TMP/$name.out"
    local stderr_file="$TMP/$name.err"
    local status_file="$TMP/$name.status"
    local exit_file="$TMP/$name.exit"

    if timeout \
        --signal=TERM \
        --kill-after=5 \
        "${CHECK_TIMEOUT}s" \
        "$@" \
        >"$stdout_file" \
        2>"$stderr_file"
    then
        exit_code=0
    else
        exit_code=$?
    fi

    printf '%s\n' "$exit_code" >"$exit_file"

    if ((exit_code == 0)); then
        printf 'PASS\n' >"$status_file"
        return 0
    fi

    if ((exit_code == 124 || exit_code == 137)); then
        printf 'TIMEOUT\n' >"$status_file"
    else
        printf 'FAIL\n' >"$status_file"
    fi

    return 1
}

# ==============================================================================
# 08. CONCURRENT EXECUTION
# ==============================================================================

launch_check() {
    local name="$1"
    shift

    run_check "$name" "$@" &

    PIDS+=("$!")
    ACTIVE_NAMES+=("$name")
}

wait_for_batch() {
    local index
    local pid
    local name
    local exit_code

    for ((index = 0; index < ${#PIDS[@]}; index += 1)); do
        pid="${PIDS[index]}"
        name="${ACTIVE_NAMES[index]}"

        exit_code=0

        wait "$pid" || exit_code=$?

        if [[ -f "$TMP/$name.status" ]]; then
            CHECK_STATUSES["$name"]="$(<"$TMP/$name.status")"
        else
            CHECK_STATUSES["$name"]="FAIL"
        fi

        if [[ -f "$TMP/$name.exit" ]]; then
            CHECK_EXIT_CODES["$name"]="$(<"$TMP/$name.exit")"
        else
            CHECK_EXIT_CODES["$name"]="$exit_code"
        fi

        case "${CHECK_STATUSES[$name]}" in
            PASS)
                info "$name: PASS"
                ;;
            TIMEOUT)
                warn "$name: TIMEOUT"
                ;;
            *)
                error "$name: FAIL (exit ${CHECK_EXIT_CODES[$name]})"
                ;;
        esac
    done

    PIDS=()
    ACTIVE_NAMES=()
}

launch_bounded() {
    local name="$1"
    shift

    launch_check "$name" "$@"

    if ((${#PIDS[@]} >= JOBS)); then
        wait_for_batch
    fi
}

# ==============================================================================
# 09. VERIFICATION CHECKS
# ==============================================================================

run_verification() {
    info "Starting MedOrbits fast verification."
    info "Repository: $ROOT"
    info "Version: $VERSION"
    info "Concurrent jobs: $JOBS"
    info "Timeout per check: ${CHECK_TIMEOUT}s"
    info "Verification scripts: $CHECK_SCRIPT_DIR"

    # --------------------------------------------------------------------------
    # Python syntax compilation
    # --------------------------------------------------------------------------

    launch_bounded \
        python-compile \
        env \
        PYTHONPYCACHEPREFIX="$TMP/pycache" \
        PYTHONDONTWRITEBYTECODE=1 \
        "$PYTHON_BIN" \
        -m compileall \
        -q \
        -x '(^|/)(node_modules|\.git|\.venv|venv|\.local-agent|dist|build|coverage)/' \
        "$ROOT"

    # --------------------------------------------------------------------------
    # JavaScript syntax validation
    # --------------------------------------------------------------------------

    launch_bounded \
        javascript-syntax \
        node \
        "$CHECK_SCRIPT_DIR/check-javascript.js" \
        --root "$ROOT"

    # --------------------------------------------------------------------------
    # JSON validation
    # --------------------------------------------------------------------------

    launch_bounded \
        json-validation \
        node \
        "$CHECK_SCRIPT_DIR/validate-json.js" \
        --root "$ROOT"

    # --------------------------------------------------------------------------
    # Shell syntax validation
    # --------------------------------------------------------------------------

    launch_bounded \
        shell-syntax \
        bash \
        "$CHECK_SCRIPT_DIR/check-shell.sh" \
        --root "$ROOT"

    if ((${#PIDS[@]} > 0)); then
        wait_for_batch
    fi
}

# ==============================================================================
# 10. REPORT GENERATION
# ==============================================================================

write_report() {
    local name
    local failed=0

    {
        printf '%s\n' \
            "============================================================"
        printf '%s\n' \
            "MedOrbits Local Agent -- Fast Verification Report"
        printf '%s\n' \
            "============================================================"

        printf 'Version: %s\n' "$VERSION"
        printf 'Timestamp: %s\n' "$STAMP"
        printf 'Repository: %s\n' "$ROOT"
        printf 'Python: %s\n' "$PYTHON_BIN"
        printf 'Concurrent jobs: %s\n' "$JOBS"
        printf 'Timeout: %ss\n' "$CHECK_TIMEOUT"

        printf '\n'

        for name in "${CHECK_NAMES[@]}"; do
            printf '%s\n' \
                "------------------------------------------------------------"
            printf 'CHECK: %s\n' "$name"
            printf '%s\n' \
                "------------------------------------------------------------"

            if [[ -n "${CHECK_STATUSES[$name]:-}" ]]; then
                printf 'STATUS: %s\n' "${CHECK_STATUSES[$name]}"
                printf 'EXIT CODE: %s\n' "${CHECK_EXIT_CODES[$name]}"
            else
                printf 'STATUS: FAIL (missing result)\n'
                failed=1
            fi

            if [[ -s "$TMP/$name.out" ]]; then
                printf '\nSTDOUT:\n'
                cat -- "$TMP/$name.out"
            fi

            if [[ -s "$TMP/$name.err" ]]; then
                printf '\nSTDERR:\n'
                cat -- "$TMP/$name.err"
            fi

            if [[ "${CHECK_STATUSES[$name]:-}" != "PASS" ]]; then
                failed=1
            fi

            printf '\n'
        done

        printf '%s\n' \
            "============================================================"

        if ((failed == 0)); then
            printf 'FINAL STATUS: PASS\n'
        else
            printf 'FINAL STATUS: FAIL\n'
        fi

        printf '%s\n' \
            "============================================================"

    } | tee "$REPORT"

    return "$failed"
}

# ==============================================================================
# 11. MAIN
# ==============================================================================

main() {
    local report_status=0

    if (($# > 0)); then
        error "This launcher does not accept positional arguments."
        return 2
    fi

    validate_configuration || return 2

    initialize_directories || return 2

    info "Configuration validated."
    info "Temporary workspace initialized."

    run_verification

    write_report || report_status=$?

    FINALIZED=true

    if ((report_status != 0)); then
        error "One or more verification checks failed."
        info "Report: $REPORT"
        return 1
    fi

    info "All fast verification checks passed."
    info "Report: $REPORT"

    return 0
}

main "$@"
