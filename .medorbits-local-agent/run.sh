#!/usr/bin/env bash

# =============================================================================
# MEDORBITS GLOBAL
# Component : Local Agent Runtime Launcher
# File      : .medorbits-local-agent/run.sh
# Version   : 1.0.0
# Runtime   : Bash 3.2+
# Node.js   : >= 20.0.0
#
# Commands:
#   ./run.sh start
#   ./run.sh stop
#   ./run.sh restart
#   ./run.sh status
#   ./run.sh check
#   ./run.sh logs
#
# Environment:
#   MEDORBITS_PROJECT_ROOT
#   MEDORBITS_AGENT_ENTRY
#   MEDORBITS_NODE_BIN
#   MEDORBITS_AGENT_ENV
#   MEDORBITS_START_TIMEOUT
#   MEDORBITS_STOP_TIMEOUT
# =============================================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

readonly VERSION="1.0.0"
readonly SCRIPT_NAME="MedOrbits Local Agent"

# -----------------------------------------------------------------------------
# DIRECTORY RESOLUTION
# -----------------------------------------------------------------------------

SCRIPT_DIR="$(cd -P "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="${MEDORBITS_PROJECT_ROOT:-$(cd "$SCRIPT_DIR/.." && pwd -P)}"

RUNTIME_DIR="$SCRIPT_DIR/runtime"
LOG_DIR="$RUNTIME_DIR/logs"
PID_FILE="$RUNTIME_DIR/agent.pid"
LOCK_FILE="$RUNTIME_DIR/agent.lock"
LOG_FILE="$LOG_DIR/agent.log"
ERROR_LOG="$LOG_DIR/error.log"

ENV_FILE="${MEDORBITS_AGENT_ENV:-$SCRIPT_DIR/.env}"

NODE_BIN="${MEDORBITS_NODE_BIN:-node}"
AGENT_ENTRY="${MEDORBITS_AGENT_ENTRY:-$SCRIPT_DIR/index.js}"

START_TIMEOUT="${MEDORBITS_START_TIMEOUT:-10}"
STOP_TIMEOUT="${MEDORBITS_STOP_TIMEOUT:-20}"

# -----------------------------------------------------------------------------
# TERMINAL COLORS
# -----------------------------------------------------------------------------

if [[ -t 1 ]]; then
    RED='\033[0;31m'
    GREEN='\033[0;32m'
    YELLOW='\033[0;33m'
    BLUE='\033[0;34m'
    RESET='\033[0m'
else
    RED=''
    GREEN=''
    YELLOW=''
    BLUE=''
    RESET=''
fi

# -----------------------------------------------------------------------------
# LOGGING
# -----------------------------------------------------------------------------

timestamp() {
    date '+%Y-%m-%d %H:%M:%S'
}

info() {
    printf '%b[INFO]%b %s\n' "$BLUE" "$RESET" "$*"
}

success() {
    printf '%b[ OK ]%b %s\n' "$GREEN" "$RESET" "$*"
}

warning() {
    printf '%b[WARN]%b %s\n' "$YELLOW" "$RESET" "$*"
}

error() {
    printf '%b[ERROR]%b %s\n' "$RED" "$RESET" "$*" >&2
}

die() {
    error "$*"
    exit 1
}

write_log() {
    local message="$*"
    printf '[%s] %s\n' "$(timestamp)" "$message" >> "$LOG_FILE"
}

write_error() {
    local message="$*"
    printf '[%s] %s\n' "$(timestamp)" "$message" >> "$ERROR_LOG"
}

# -----------------------------------------------------------------------------
# RUNTIME INITIALIZATION
# -----------------------------------------------------------------------------

initialize_runtime() {
    mkdir -p "$RUNTIME_DIR" "$LOG_DIR" ||
        die "Unable to create runtime directories."

    chmod 700 "$RUNTIME_DIR" "$LOG_DIR" 2>/dev/null || true

    touch "$LOG_FILE" "$ERROR_LOG" ||
        die "Unable to initialize log files."

    chmod 600 "$LOG_FILE" "$ERROR_LOG" 2>/dev/null || true
}

# -----------------------------------------------------------------------------
# ENVIRONMENT CONFIGURATION
# -----------------------------------------------------------------------------

load_environment() {
    if [[ -f "$ENV_FILE" ]]; then
        info "Loading local environment configuration."

        # Shell environment files must be trusted.
        # Do not source untrusted configuration files.
        set -a
        # shellcheck disable=SC1090
        source "$ENV_FILE"
        set +a

        success "Environment configuration loaded."
    else
        warning "No local environment file found."
        warning "Using inherited environment variables."
    fi
}

# -----------------------------------------------------------------------------
# DEPENDENCY VALIDATION
# -----------------------------------------------------------------------------

check_dependencies() {
    command -v "$NODE_BIN" >/dev/null 2>&1 ||
        die "Node.js executable not found: $NODE_BIN"

    command -v nohup >/dev/null 2>&1 ||
        die "Required utility not found: nohup"

    command -v kill >/dev/null 2>&1 ||
        die "Required utility not found: kill"

    local node_version
    local node_major

    node_version="$("$NODE_BIN" --version 2>/dev/null)" ||
        die "Unable to determine Node.js version."

    node_version="${node_version#v}"
    node_major="${node_version%%.*}"

    [[ "$node_major" =~ ^[0-9]+$ ]] ||
        die "Invalid Node.js version: $node_version"

    (( node_major >= 20 )) ||
        die "Node.js >= 20 required. Detected: $node_version"

    success "Node.js version: $node_version"
}

# -----------------------------------------------------------------------------
# ENTRY POINT VALIDATION
# -----------------------------------------------------------------------------

check_entrypoint() {
    [[ -f "$AGENT_ENTRY" ]] ||
        die "Agent entry point not found: $AGENT_ENTRY"

    [[ -r "$AGENT_ENTRY" ]] ||
        die "Agent entry point is not readable."

    [[ -d "$PROJECT_ROOT" ]] ||
        die "Project root does not exist."

    success "Agent entry point validated."
}

# -----------------------------------------------------------------------------
# PROCESS MANAGEMENT
# -----------------------------------------------------------------------------

is_process_running() {
    local pid="$1"

    [[ "$pid" =~ ^[0-9]+$ ]] || return 1
    kill -0 "$pid" 2>/dev/null
}

get_pid() {
    [[ -f "$PID_FILE" ]] || return 1

    local pid
    pid="$(cat "$PID_FILE" 2>/dev/null)" || return 1

    [[ "$pid" =~ ^[0-9]+$ ]] || return 1

    printf '%s\n' "$pid"
}

cleanup_stale_pid() {
    local pid

    pid="$(get_pid 2>/dev/null)" || {
        rm -f "$PID_FILE"
        return 0
    }

    if ! is_process_running "$pid"; then
        warning "Removing stale PID file."
        rm -f "$PID_FILE"
    fi
}

check_running() {
    local pid

    pid="$(get_pid 2>/dev/null)" || return 1
    is_process_running "$pid"
}

# -----------------------------------------------------------------------------
# HEALTH CHECK
# -----------------------------------------------------------------------------

health_check() {
    info "Checking MedOrbits Local Agent configuration."

    check_dependencies
    check_entrypoint

    success "Runtime configuration is valid."
}

# -----------------------------------------------------------------------------
# START AGENT
# -----------------------------------------------------------------------------

start_agent() {
    initialize_runtime
    load_environment
    health_check

    cleanup_stale_pid

    if check_running; then
        warning "Local Agent is already running (PID: $(get_pid))."
        return 0
    fi

    info "Starting MedOrbits Local Agent..."

    cd "$PROJECT_ROOT" ||
        die "Unable to enter project root."

    write_log "Starting MedOrbits Local Agent."
    write_log "Project root: $PROJECT_ROOT"
    write_log "Entry point: $AGENT_ENTRY"

    nohup "$NODE_BIN" "$AGENT_ENTRY" \
        >> "$LOG_FILE" 2>> "$ERROR_LOG" &

    local pid=$!

    printf '%s\n' "$pid" > "$PID_FILE"

    local elapsed=0

    while (( elapsed < START_TIMEOUT )); do
        if ! is_process_running "$pid"; then
            rm -f "$PID_FILE"
            write_error "Agent exited during startup."
            die "Agent failed to start. Check $ERROR_LOG"
        fi

        sleep 1
        (( elapsed += 1 ))
    done

    if is_process_running "$pid"; then
        success "MedOrbits Local Agent started."
        info "PID: $pid"
        info "Logs: $LOG_FILE"
    else
        rm -f "$PID_FILE"
        die "Agent terminated during startup."
    fi
}

# -----------------------------------------------------------------------------
# STOP AGENT
# -----------------------------------------------------------------------------

stop_agent() {
    initialize_runtime

    local pid

    pid="$(get_pid 2>/dev/null)" || {
        warning "No active agent PID found."
        return 0
    }

    if ! is_process_running "$pid"; then
        warning "Agent is not running."
        rm -f "$PID_FILE"
        return 0
    fi

    info "Stopping MedOrbits Local Agent (PID: $pid)."

    kill -TERM "$pid" 2>/dev/null || {
        die "Unable to send termination signal."
    }

    local elapsed=0

    while (( elapsed < STOP_TIMEOUT )); do
        if ! is_process_running "$pid"; then
            rm -f "$PID_FILE"
            write_log "Agent stopped gracefully."
            success "Agent stopped."
            return 0
        fi

        sleep 1
        (( elapsed += 1 ))
    done

    warning "Graceful shutdown timed out."

    if is_process_running "$pid"; then
        warning "Sending SIGKILL."
        kill -KILL "$pid" 2>/dev/null || true
    fi

    rm -f "$PID_FILE"
    write_log "Agent forcefully stopped."

    success "Agent stopped."
}

# -----------------------------------------------------------------------------
# RESTART AGENT
# -----------------------------------------------------------------------------

restart_agent() {
    info "Restarting MedOrbits Local Agent."

    stop_agent
    start_agent
}

# -----------------------------------------------------------------------------
# STATUS
# -----------------------------------------------------------------------------

status_agent() {
    local pid

    pid="$(get_pid 2>/dev/null)" || {
        warning "MedOrbits Local Agent: STOPPED"
        return 1
    }

    if is_process_running "$pid"; then
        success "MedOrbits Local Agent: RUNNING"
        info "PID: $pid"
        info "Log: $LOG_FILE"
        return 0
    fi

    warning "MedOrbits Local Agent: STOPPED"
    warning "Stale PID file detected."
    return 1
}

# -----------------------------------------------------------------------------
# LOG VIEWER
# -----------------------------------------------------------------------------

show_logs() {
    initialize_runtime

    info "Showing MedOrbits Local Agent logs."

    if [[ ! -s "$LOG_FILE" ]]; then
        warning "No runtime logs available."
        return 0
    fi

    if command -v tail >/dev/null 2>&1; then
        tail -n 100 "$LOG_FILE"
    else
        cat "$LOG_FILE"
    fi
}

# -----------------------------------------------------------------------------
# USAGE
# -----------------------------------------------------------------------------

show_usage() {
    cat <<EOF

$SCRIPT_NAME v$VERSION

Usage:
  $0 <command>

Commands:
  start       Start the local agent
  stop        Stop the local agent
  restart     Restart the local agent
  status      Display process status
  check       Validate runtime configuration
  logs        Display recent agent logs
  help        Display this help message

Configuration:
  MEDORBITS_PROJECT_ROOT
  MEDORBITS_AGENT_ENTRY
  MEDORBITS_NODE_BIN
  MEDORBITS_AGENT_ENV
  MEDORBITS_START_TIMEOUT
  MEDORBITS_STOP_TIMEOUT

EOF
}

# -----------------------------------------------------------------------------
# ERROR HANDLING
# -----------------------------------------------------------------------------

handle_error() {
    local exit_code=$?
    local line="${1:-unknown}"

    write_error "Unexpected error at line $line (exit: $exit_code)."

    return "$exit_code"
}

trap 'handle_error "$LINENO"' ERR

# -----------------------------------------------------------------------------
# MAIN
# -----------------------------------------------------------------------------

main() {
    local command="${1:-help}"

    case "$command" in
        start)
            start_agent
            ;;
        stop)
            stop_agent
            ;;
        restart)
            restart_agent
            ;;
        status)
            status_agent
            ;;
        check)
            initialize_runtime
            load_environment
            health_check
            ;;
        logs)
            show_logs
            ;;
        help|-h|--help)
            show_usage
            ;;
        *)
            error "Unknown command: $command"
            show_usage
            exit 2
            ;;
    esac
}

main "$@"
