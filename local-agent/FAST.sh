#!/usr/bin/env bash
#
# ==============================================================================
# MEDORBITS LOCAL AGENT -- FAST VERIFICATION LAUNCHER
# File: /local-agent/FAST.sh
# Version: 2.0.0
#
# Purpose:
#   Run independent repository verification checks concurrently.
#
# Checks:
#   1. Python syntax compilation
#   2. JavaScript syntax validation
#   3. JSON validation
#   4. Shell syntax validation
#
# Requirements:
#   Bash 4+
#   Python 3.12+
#   Node.js 22+
#   GNU-compatible timeout
#   Standard Unix utilities
#
# Usage:
#   bash local-agent/FAST.sh
#   JOBS=2 bash local-agent/FAST.sh
#   PYTHON=python JOBS=4 bash local-agent/FAST.sh
#   CHECK_TIMEOUT=60 bash local-agent/FAST.sh
#
# Environment:
#   PYTHON          Python executable (default: python3)
#   JOBS            Maximum concurrent checks (default: 4)
#   CHECK_TIMEOUT   Per-check timeout in seconds (default: 180)
#
# Exit codes:
#   0  All checks passed
#   1  One or more checks failed or timed out
#   2  Invalid configuration or startup failure
#   130 Interrupted
#   143 Terminated
#
# Safety:
#   - Does not install packages.
#   - Does not execute discovered repository scripts.
#   - Does not modify application source files.
#   - Python bytecode is redirected to a temporary directory.
#   - Verification logs are written under .local-agent/reports/.
#   - Check execution is bounded by JOBS and CHECK_TIMEOUT.
#
# Note:
#   The report directory and report files are intentionally created.
# ==============================================================================

set -Eeuo pipefail
IFS=$'\n\t'

# ==============================================================================
# 1. CONFIGURATION
# ==============================================================================

VERSION="2.0.0"

SCRIPT_DIR="$(
    cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &&
    pwd -P
)"

ROOT="$SCRIPT_DIR"

PYTHON_BIN="${PYTHON:-python3}"
JOBS="${JOBS:-4}"
CHECK_TIMEOUT="${CHECK_TIMEOUT:-180}"

MAX_JOBS=16
MAX_TIMEOUT=3600

CHECK_NAMES=(
    python-compile
    javascript-syntax
    json-validation
    shell-syntax
)

# ==============================================================================
# 2. LOGGING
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
# 3. VALIDATE CONFIGURATION
# ==============================================================================

validate_configuration() {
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

    if ! command -v bash >/dev/null 2>&1; then
        error "Bash is unavailable."
        return 2
    fi

    if ! command -v timeout >/dev/null 2>&1; then
        error "The timeout command is required."
        return 2
    fi

    if ! command -v mktemp >/dev/null 2>&1; then
        error "The mktemp command is required."
        return 2
    fi

    if ! command -v grep >/dev/null 2>&1; then
        error "The grep command is required."
        return 2
    fi

    if ! command -v tee >/dev/null 2>&1; then
        error "The tee command is required."
        return 2
    fi

    if ! command -v date >/dev/null 2>&1; then
        error "The date command is required."
        return 2
    fi

    if ! "$PYTHON_BIN" -c \
        'import sys; raise SystemExit(0 if sys.version_info >= (3, 12) else 1)'
    then
        error "Python 3.12 or newer is required."
        return 2
    fi

    if ! node -e \
        'process.exit(Number(process.versions.node.split(".")[0]) >= 22 ? 0 : 1)'
    then
        error "Node.js 22 or newer is required."
        return 2
    fi

    return 0
}

# ==============================================================================
# 4. REPORT AND TEMPORARY DIRECTORIES
# ==============================================================================

REPORT_DIR="$ROOT/.local-agent/reports"

mkdir -p -- "$REPORT_DIR" || {
    error "Cannot create report directory: $REPORT_DIR"
    exit 2
}

TMP="$(
    mktemp -d "${TMPDIR:-/tmp}/medorbits-fast-check.XXXXXX"
)" || {
    error "Cannot create temporary directory."
    exit 2
}

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"

REPORT="$REPORT_DIR/fast-check-${STAMP}-$$.log"

# ==============================================================================
# 5. PROCESS STATE
# ==============================================================================

declare -a PIDS=()
declare -a ACTIVE_NAMES=()

declare -A CHECK_EXIT_CODES=()
declare -A CHECK_STATUSES=()

INTERRUPTED=false
FINALIZED=false

# ==============================================================================
# 6. CLEANUP
# ==============================================================================

cleanup() {
    local pid

    for pid in "${PIDS[@]:-}"; do
        if [[ -n "$pid" ]]; then
            kill -TERM "$pid" 2>/dev/null || true
        fi
    done

    for pid in "${PIDS[@]:-}"; do
        if [[ -n "$pid" ]]; then
            wait "$pid" 2>/dev/null || true
        fi
    done

    if [[ -n "${TMP:-}" && -d "$TMP" ]]; then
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
# 7. CHECK RUNNER
# ==============================================================================

run_check() {
    local name="$1"
    shift

    local exit_code=0
    local timeout_status=0

    local stdout_file="$TMP/$name.out"
    local stderr_file="$TMP/$name.err"
    local status_file="$TMP/$name.status"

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

    if ((exit_code == 0)); then
        printf 'PASS\n' >"$status_file"
        return 0
    fi

    if ((exit_code == 124 || exit_code == 137)); then
        timeout_status=1
        printf 'TIMEOUT\n' >"$status_file"
    else
        printf 'FAIL\n' >"$status_file"
    fi

    printf '%s\n' "$exit_code" >"$TMP/$name.exit"

    return "$timeout_status"
}

# ==============================================================================
# 8. CONCURRENT EXECUTION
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
# 9. VERIFICATION CHECKS
# ==============================================================================

run_verification() {
    info "Starting MedOrbits fast verification."
    info "Repository: $ROOT"
    info "Version: $VERSION"
    info "Concurrent jobs: $JOBS"
    info "Timeout per check: ${CHECK_TIMEOUT}s"
    info "Python: $PYTHON_BIN"

    # --------------------------------------------------------------------------
    # Python syntax compilation
    # --------------------------------------------------------------------------

    launch_bounded \
        python-compile \
        env \
        PYTHONPYCACHEPREFIX="$TMP/pycache" \
        "$PYTHON_BIN" \
        -m compileall \
        -q \
        -x '(^|/)(node_modules|\.git|\.venv|venv|\.local-agent|dist|build|coverage)/' \
        "$ROOT"

    # --------------------------------------------------------------------------
    # JavaScript syntax verification
    # --------------------------------------------------------------------------

    launch_bounded \
        javascript-syntax \
        node \
        "$ROOT/scripts/check-javascript.js" \
        --root "$ROOT"

    # --------------------------------------------------------------------------
    # JSON validation
    # --------------------------------------------------------------------------

    launch_bounded \
        json-validation \
        node \
        "$ROOT/scripts/validate-json.js" \
        --root "$ROOT"

    # --------------------------------------------------------------------------
    # Shell syntax verification
    # --------------------------------------------------------------------------

    launch_bounded \
        shell-syntax \
        bash \
        "$ROOT/scripts/check-shell.sh" \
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

    validate_configuration || return 2

    info "Configuration validated."

    run_verification

    write_report || report_status=$?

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
