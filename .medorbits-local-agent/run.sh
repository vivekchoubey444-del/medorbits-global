#!/usr/bin/env bash

# =============================================================================
# MEDORBITS GLOBAL
# Component : Local Agent Runtime Launcher
# File      : .medorbits-local-agent/run.sh
# Version   : 3.0.0
# Project   : 4.2.0
# Policy    : MO-AGENT-RUNTIME-003
#
# SUPPORTED RUNTIME
#   Bash       >= 3.2
#   Node.js    >= 22.13.0 (configurable)
#
# COMMANDS
#   ./run.sh start
#   ./run.sh stop
#   ./run.sh restart
#   ./run.sh status
#   ./run.sh check
#   ./run.sh logs
#   ./run.sh help
#
# ENVIRONMENT
#   MEDORBITS_PROJECT_ROOT
#   MEDORBITS_AGENT_ENTRY
#   MEDORBITS_NODE_BIN
#   MEDORBITS_AGENT_ENV
#   MEDORBITS_NODE_MIN_VERSION
#   MEDORBITS_START_TIMEOUT
#   MEDORBITS_STOP_TIMEOUT
#
# OWNERSHIP POLICY
#   - index.js exclusively owns agent.pid creation and removal.
#   - index.js exclusively owns agent.lock acquisition and release.
#   - run.sh never deletes, replaces or rewrites the PID file.
#   - run.sh never deletes, replaces or rewrites the lock file.
#   - run.sh never sends SIGKILL automatically.
#   - Signals are sent only after process identity verification.
#   - Startup failures never trigger unverified process termination.
#
# SECURITY POLICY
#   - Private runtime directory and log permissions.
#   - Reject symlinked runtime directories and runtime files.
#   - Validate executable, entry point and timeout configuration.
#   - Validate complete Node.js semantic version components.
#   - Avoid evaluating untrusted environment files.
#   - Environment files are trusted shell code and must be protected.
#   - No automatic stale PID or lock recovery.
#
# COMPATIBILITY
#   POSIX utilities + Bash 3.2-compatible shell features.
#
# =============================================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

readonly VERSION="3.0.0"
readonly PROJECT_VERSION="4.2.0"
readonly SCRIPT_NAME="MedOrbits Local Agent"
readonly DEFAULT_NODE_MIN_VERSION="22.13.0"

readonly MAX_TIMEOUT=86400
readonly LOG_TAIL_LINES=100
readonly ERROR_TAIL_LINES=50

# =============================================================================
# 1. SCRIPT DIRECTORY RESOLUTION
# =============================================================================

SCRIPT_SOURCE="${BASH_SOURCE[0]}"

if [[ -z "$SCRIPT_SOURCE" ]]; then
    printf '[ERROR] Unable to determine launcher path.\n' >&2
    exit 1
fi

SCRIPT_DIR="$(
    cd -P "$(dirname "$SCRIPT_SOURCE")" 2>/dev/null &&
        pwd -P
)" || {
    printf '[ERROR] Unable to resolve launcher directory.\n' >&2
    exit 1
}

# =============================================================================
# 2. TERMINAL COLORS
# =============================================================================

if [[ -t 1 ]]; then
    RED='\033[0;31m'
    GREEN='\033[0;32m'
    YELLOW='\033[0;33m'
    BLUE='\033[0;34m'
    CYAN='\033[0;36m'
    RESET='\033[0m'
else
    RED=''
    GREEN=''
    YELLOW=''
    BLUE=''
    CYAN=''
    RESET=''
fi

# =============================================================================
# 3. LOGGING
# =============================================================================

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

debug() {
    if [[ "${MEDORBITS_AGENT_DEBUG:-0}" == "1" ]]; then
        printf '%b[DEBUG]%b %s\n' "$CYAN" "$RESET" "$*"
    fi
}

die() {
    error "$*"
    exit 1
}

write_log() {
    [[ -d "$LOG_DIR" && -f "$LOG_FILE" ]] || return 1

    printf '[%s] %s\n' "$(timestamp)" "$*" >> "$LOG_FILE"
}

write_error() {
    [[ -d "$LOG_DIR" && -f "$ERROR_LOG" ]] || return 1

    printf '[%s] %s\n' "$(timestamp)" "$*" >> "$ERROR_LOG"
}

# =============================================================================
# 4. ENVIRONMENT CONFIGURATION
# =============================================================================

INITIAL_ENV_FILE="${MEDORBITS_AGENT_ENV:-$SCRIPT_DIR/.env}"

if [[ "$INITIAL_ENV_FILE" != /* ]]; then
    INITIAL_ENV_FILE="$SCRIPT_DIR/$INITIAL_ENV_FILE"
fi

if [[ -e "$INITIAL_ENV_FILE" || -L "$INITIAL_ENV_FILE" ]]; then

    [[ ! -L "$INITIAL_ENV_FILE" ]] ||
        die "Environment file must not be a symbolic link."

    [[ -f "$INITIAL_ENV_FILE" ]] ||
        die "Environment configuration is not a regular file."

    [[ -r "$INITIAL_ENV_FILE" ]] ||
        die "Environment configuration is not readable."

    info "Loading trusted local environment configuration."

    # IMPORTANT:
    # This is executable Bash code, not a passive dotenv parser.
    # Only source files controlled by the trusted project owner.
    #
    # Never place untrusted or downloaded content in this file.

    set -a

    # shellcheck disable=SC1090
    source "$INITIAL_ENV_FILE"

    set +a

    success "Environment configuration loaded."

else
    warning "No local environment file found."
    warning "Using inherited environment variables."
fi

# =============================================================================
# 5. PROJECT CONFIGURATION
# =============================================================================

PROJECT_ROOT_RAW="${MEDORBITS_PROJECT_ROOT:-$SCRIPT_DIR/..}"

PROJECT_ROOT="$(
    cd -P "$PROJECT_ROOT_RAW" 2>/dev/null &&
        pwd -P
)" || die "Unable to resolve project root: $PROJECT_ROOT_RAW"

RUNTIME_DIR="$SCRIPT_DIR/runtime"
LOG_DIR="$RUNTIME_DIR/logs"

PID_FILE="$RUNTIME_DIR/agent.pid"
LOCK_FILE="$RUNTIME_DIR/agent.lock"

LOG_FILE="$LOG_DIR/agent.log"
ERROR_LOG="$LOG_DIR/error.log"

ENV_FILE="$INITIAL_ENV_FILE"

NODE_BIN="${MEDORBITS_NODE_BIN:-node}"

AGENT_ENTRY_RAW="${MEDORBITS_AGENT_ENTRY:-$SCRIPT_DIR/index.js}"

NODE_MIN_VERSION="${MEDORBITS_NODE_MIN_VERSION:-$DEFAULT_NODE_MIN_VERSION}"

START_TIMEOUT="${MEDORBITS_START_TIMEOUT:-15}"
STOP_TIMEOUT="${MEDORBITS_STOP_TIMEOUT:-20}"

# =============================================================================
# 6. ENTRY POINT RESOLUTION
# =============================================================================

resolve_entrypoint() {
    local entry="$1"
    local entry_directory
    local entry_name

    if [[ "$entry" != /* ]]; then
        entry="$PROJECT_ROOT/$entry"
    fi

    entry_directory="$(dirname "$entry")"
    entry_name="$(basename "$entry")"

    [[ -d "$entry_directory" ]] ||
        die "Agent entry point directory does not exist."

    entry_directory="$(
        cd -P "$entry_directory" 2>/dev/null &&
            pwd -P
    )" || die "Unable to resolve agent entry point directory."

    AGENT_ENTRY="$entry_directory/$entry_name"

    [[ ! -L "$AGENT_ENTRY" ]] ||
        die "Agent entry point must not be a symbolic link."

    [[ -f "$AGENT_ENTRY" ]] ||
        die "Agent entry point not found: $AGENT_ENTRY"

    [[ -r "$AGENT_ENTRY" ]] ||
        die "Agent entry point is not readable."
}

resolve_entrypoint "$AGENT_ENTRY_RAW"

# =============================================================================
# 7. INPUT VALIDATION
# =============================================================================

is_positive_integer() {
    [[ "$1" =~ ^[1-9][0-9]*$ ]]
}

validate_timeout() {
    local name="$1"
    local value="$2"

    is_positive_integer "$value" ||
        die "$name must be a positive integer."

    (( ${#value} <= 5 )) ||
        die "$name exceeds the supported maximum."

    (( 10#$value <= MAX_TIMEOUT )) ||
        die "$name cannot exceed $MAX_TIMEOUT seconds."
}

validate_timeouts() {
    validate_timeout "MEDORBITS_START_TIMEOUT" "$START_TIMEOUT"
    validate_timeout "MEDORBITS_STOP_TIMEOUT" "$STOP_TIMEOUT"
}

validate_version_string() {
    local version="$1"

    [[ "$version" =~ ^[0-9]{1,9}\.[0-9]{1,9}\.[0-9]{1,9}$ ]]
}

# =============================================================================
# 8. FILESYSTEM SAFETY
# =============================================================================

validate_runtime_paths() {
    [[ ! -L "$RUNTIME_DIR" ]] ||
        die "Runtime directory must not be a symbolic link."

    [[ ! -L "$LOG_DIR" ]] ||
        die "Log directory must not be a symbolic link."

    [[ ! -L "$PID_FILE" ]] ||
        die "PID file must not be a symbolic link."

    [[ ! -L "$LOCK_FILE" ]] ||
        die "Lock file must not be a symbolic link."

    [[ ! -L "$LOG_FILE" ]] ||
        die "Runtime log must not be a symbolic link."

    [[ ! -L "$ERROR_LOG" ]] ||
        die "Error log must not be a symbolic link."
}

initialize_runtime() {
    mkdir -p "$RUNTIME_DIR" "$LOG_DIR" ||
        die "Unable to create runtime directories."

    validate_runtime_paths

    chmod 700 "$RUNTIME_DIR" "$LOG_DIR" ||
        die "Unable to secure runtime directory permissions."

    touch "$LOG_FILE" "$ERROR_LOG" ||
        die "Unable to initialize runtime log files."

    validate_runtime_paths

    chmod 600 "$LOG_FILE" "$ERROR_LOG" ||
        die "Unable to secure runtime log permissions."

    [[ -f "$LOG_FILE" && -f "$ERROR_LOG" ]] ||
        die "Runtime log initialization failed."
}

# =============================================================================
# 9. NODE.JS VERSION COMPARISON
# =============================================================================

version_is_supported() {
    local detected="$1"
    local required="$2"

    local detected_major
    local detected_minor
    local detected_patch

    local required_major
    local required_minor
    local required_patch

    validate_version_string "$detected" || return 1
    validate_version_string "$required" || return 1

    detected_major="${detected%%.*}"
    detected_minor="${detected#*.}"
    detected_minor="${detected_minor%%.*}"
    detected_patch="${detected##*.}"

    required_major="${required%%.*}"
    required_minor="${required#*.}"
    required_minor="${required_minor%%.*}"
    required_patch="${required##*.}"

    detected_major=$((10#$detected_major))
    detected_minor=$((10#$detected_minor))
    detected_patch=$((10#$detected_patch))

    required_major=$((10#$required_major))
    required_minor=$((10#$required_minor))
    required_patch=$((10#$required_patch))

    if (( detected_major > required_major )); then
        return 0
    fi

    if (( detected_major < required_major )); then
        return 1
    fi

    if (( detected_minor > required_minor )); then
        return 0
    fi

    if (( detected_minor < required_minor )); then
        return 1
    fi

    (( detected_patch >= required_patch ))
}

# =============================================================================
# 10. DEPENDENCY VALIDATION
# =============================================================================

resolve_node_executable() {
    local resolved

    command -v "$NODE_BIN" >/dev/null 2>&1 ||
        die "Node.js executable not found: $NODE_BIN"

    resolved="$(command -v "$NODE_BIN")" ||
        die "Unable to resolve Node.js executable."

    [[ -f "$resolved" && -x "$resolved" ]] ||
        die "Resolved Node.js executable is not an executable file."

    NODE_EXECUTABLE="$resolved"
}

check_dependencies() {
    command -v nohup >/dev/null 2>&1 ||
        die "Required utility not found: nohup"

    command -v ps >/dev/null 2>&1 ||
        die "Required utility not found: ps"

    command -v tail >/dev/null 2>&1 ||
        die "Required utility not found: tail"

    command -v sleep >/dev/null 2>&1 ||
        die "Required utility not found: sleep"

    command -v date >/dev/null 2>&1 ||
        die "Required utility not found: date"

    resolve_node_executable

    local node_version

    node_version="$("$NODE_EXECUTABLE" --version 2>/dev/null)" ||
        die "Unable to determine Node.js version."

    [[ "$node_version" == v* ]] ||
        die "Node.js returned an invalid version string."

    node_version="${node_version#v}"

    validate_version_string "$node_version" ||
        die "Invalid Node.js version format: $node_version"

    version_is_supported "$node_version" "$NODE_MIN_VERSION" ||
        die "Node.js >= $NODE_MIN_VERSION required. Detected: $node_version"

    success "Node.js version: $node_version"

    debug "Node executable: $NODE_EXECUTABLE"
}

# =============================================================================
# 11. CONFIGURATION HEALTH CHECK
# =============================================================================

check_entrypoint() {
    [[ -d "$PROJECT_ROOT" ]] ||
        die "Project root does not exist."

    [[ -f "$AGENT_ENTRY" ]] ||
        die "Agent entry point does not exist."

    [[ -r "$AGENT_ENTRY" ]] ||
        die "Agent entry point is not readable."

    success "Agent entry point validated."

    debug "Project root: $PROJECT_ROOT"
    debug "Agent entry: $AGENT_ENTRY"
}

health_check() {
    info "Checking MedOrbits Local Agent configuration."

    validate_timeouts

    validate_version_string "$NODE_MIN_VERSION" ||
        die "MEDORBITS_NODE_MIN_VERSION must use MAJOR.MINOR.PATCH format."

    check_dependencies
    check_entrypoint

    success "Launcher configuration validated."
}

# =============================================================================
# 12. PROCESS IDENTIFICATION
# =============================================================================

is_valid_pid() {
    [[ "$1" =~ ^[1-9][0-9]*$ ]]
}

is_process_running() {
    local pid="$1"

    is_valid_pid "$pid" || return 1

    kill -0 "$pid" 2>/dev/null
}

get_process_command() {
    local pid="$1"

    ps -p "$pid" -o command= 2>/dev/null
}

process_matches_agent() {
    local pid="$1"
    local process_command

    is_process_running "$pid" || return 1

    process_command="$(get_process_command "$pid")" ||
        return 1

    [[ -n "$process_command" ]] || return 1

    # This is a practical command-line ownership check.
    # It is not cryptographic process identity verification.
    #
    # Never signal a process based solely on the PID file.

    case "$process_command" in
        *"$AGENT_ENTRY"*)
            return 0
            ;;
        *)
            return 1
            ;;
    esac
}

# =============================================================================
# 13. PID FILE VALIDATION
# =============================================================================

get_pid() {
    [[ ! -L "$PID_FILE" ]] || return 1
    [[ -f "$PID_FILE" ]] || return 1
    [[ -r "$PID_FILE" ]] || return 1

    local pid

    pid="$(cat "$PID_FILE" 2>/dev/null)" || return 1

    is_valid_pid "$pid" || return 1

    printf '%s\n' "$pid"
}

check_running() {
    local pid

    pid="$(get_pid 2>/dev/null)" || return 1

    process_matches_agent "$pid"
}

check_pid_file_state() {
    if [[ ! -e "$PID_FILE" && ! -L "$PID_FILE" ]]; then
        return 0
    fi

    local pid

    pid="$(get_pid 2>/dev/null)" || {
        warning "PID file exists but contains invalid data."
        warning "Manual inspection is required: $PID_FILE"
        return 1
    }

    if ! is_process_running "$pid"; then
        warning "Stale PID file detected."
        warning "PID: $pid"
        warning "Automatic cleanup is disabled."
        return 1
    fi

    if ! process_matches_agent "$pid"; then
        warning "PID file does not identify the configured agent."
        warning "Refusing to signal PID $pid."
        return 1
    fi

    return 0
}

# =============================================================================
# 14. LOCK FILE VALIDATION
# =============================================================================

check_lock_state() {
    if [[ -e "$LOCK_FILE" || -L "$LOCK_FILE" ]]; then
        warning "Agent lock file already exists."
        warning "Lock ownership is managed exclusively by index.js."
        warning "The launcher will not remove or replace it."

        return 1
    fi

    return 0
}

# =============================================================================
# 15. STARTUP HELPERS
# =============================================================================

wait_for_agent_registration() {
    local child_pid="$1"
    local elapsed=0
    local registered_pid

    while (( elapsed < START_TIMEOUT )); do

        if ! is_process_running "$child_pid"; then
            write_error "Agent exited before PID registration." || true
            return 1
        fi

        if [[ -e "$PID_FILE" || -L "$PID_FILE" ]]; then

            registered_pid="$(get_pid 2>/dev/null)" || {
                write_error "Agent created an invalid PID file." || true
                return 2
            }

            if [[ "$registered_pid" != "$child_pid" ]]; then
                write_error "PID ownership mismatch during startup." || true
                return 2
            fi

            if ! process_matches_agent "$registered_pid"; then
                write_error "Registered PID does not match agent entry point." || true
                return 2
            fi

            return 0
        fi

        sleep 1
        elapsed=$((elapsed + 1))
    done

    return 3
}

request_safe_startup_shutdown() {
    local pid="$1"

    if ! process_matches_agent "$pid"; then
        warning "Startup process identity could not be verified."
        warning "No signal was sent."
        return 1
    fi

    warning "Requesting graceful shutdown of the verified startup process."

    kill -TERM "$pid" 2>/dev/null || {
        warning "Unable to send SIGTERM to startup process."
        return 1
    }

    return 0
}

# =============================================================================
# 16. START AGENT
# =============================================================================

start_agent() {
    initialize_runtime
    health_check

    if check_running; then
        warning "MedOrbits Local Agent is already running."
        info "PID: $(get_pid)"
        return 0
    fi

    if [[ -e "$PID_FILE" || -L "$PID_FILE" ]]; then
        die "Existing PID file requires manual inspection."
    fi

    check_lock_state ||
        die "Existing lock requires agent ownership verification."

    info "Starting MedOrbits Local Agent."

    cd "$PROJECT_ROOT" ||
        die "Unable to enter project root."

    write_log "Launcher requested agent startup."
    write_log "Project root: $PROJECT_ROOT"
    write_log "Entry point: $AGENT_ENTRY"
    write_log "Node executable: $NODE_EXECUTABLE"

    nohup "$NODE_EXECUTABLE" "$AGENT_ENTRY" \
        >> "$LOG_FILE" 2>> "$ERROR_LOG" &

    local child_pid=$!

    is_valid_pid "$child_pid" ||
        die "Unable to obtain a valid startup process PID."

    debug "Launched process PID: $child_pid"

    local registration_status=0

    wait_for_agent_registration "$child_pid" ||
        registration_status=$?

    case "$registration_status" in
        0)
            success "MedOrbits Local Agent started."
            info "PID: $child_pid"
            info "Runtime log: $LOG_FILE"
            info "Error log: $ERROR_LOG"

            write_log "Launcher confirmed agent registration: $child_pid."

            return 0
            ;;

        1)
            write_error "Agent exited during startup." || true
            die "Agent failed during startup. Inspect the error log."
            ;;

        2)
            warning "Agent registration failed identity validation."

            request_safe_startup_shutdown "$child_pid" || true

            die "Startup ownership validation failed. Manual inspection is required."
            ;;

        3)
            warning "Agent did not register its PID before timeout."

            request_safe_startup_shutdown "$child_pid" || true

            write_error "Agent startup registration timed out." || true

            die "Startup timed out. Inspect runtime logs and lock ownership."
            ;;

        *)
            die "Unexpected startup registration result."
            ;;
    esac
}

# =============================================================================
# 17. STOP AGENT
# =============================================================================

stop_agent() {
    initialize_runtime

    local pid

    pid="$(get_pid 2>/dev/null)" || {
        if [[ -e "$PID_FILE" || -L "$PID_FILE" ]]; then
            die "Invalid PID file. Manual inspection is required."
        fi

        warning "No agent PID file found."

        if [[ -e "$LOCK_FILE" || -L "$LOCK_FILE" ]]; then
            warning "Lock file exists. Ownership verification is required."
        fi

        return 0
    }

    if ! is_process_running "$pid"; then
        warning "Agent process is not running."
        warning "PID and lock recovery remain the responsibility of index.js."
        return 1
    fi

    if ! process_matches_agent "$pid"; then
        die "PID $pid does not match the configured agent. Refusing to stop it."
    fi

    info "Requesting graceful shutdown of agent PID $pid."

    kill -TERM "$pid" 2>/dev/null ||
        die "Unable to send SIGTERM to agent."

    local elapsed=0

    while (( elapsed < STOP_TIMEOUT )); do

        if ! is_process_running "$pid"; then

            success "Agent process has stopped."

            if [[ -e "$PID_FILE" || -L "$PID_FILE" ]]; then
                warning "PID file still exists."
                warning "Verify index.js cleanup."
            fi

            if [[ -e "$LOCK_FILE" || -L "$LOCK_FILE" ]]; then
                warning "Lock file still exists."
                warning "Do not remove it without verifying ownership."
            fi

            write_log "Agent process stopped after SIGTERM."

            return 0
        fi

        sleep 1
        elapsed=$((elapsed + 1))
    done

    warning "Graceful shutdown timed out."
    warning "The launcher will not send SIGKILL."
    warning "Inspect the process and its logs before further action."

    write_error "Graceful shutdown timeout for PID $pid." || true

    return 1
}

# =============================================================================
# 18. RESTART AGENT
# =============================================================================

restart_agent() {
    info "Restarting MedOrbits Local Agent."

    stop_agent ||
        die "Unable to stop the existing agent safely."

    # The agent must remove its own PID and lock files.
    # If either remains, startup will refuse to overwrite it.

    start_agent
}

# =============================================================================
# 19. STATUS
# =============================================================================

status_agent() {
    initialize_runtime

    local pid

    pid="$(get_pid 2>/dev/null)" || {

        if [[ -e "$PID_FILE" || -L "$PID_FILE" ]]; then
            warning "MedOrbits Local Agent: INVALID PID FILE"
            return 1
        fi

        if [[ -e "$LOCK_FILE" || -L "$LOCK_FILE" ]]; then
            warning "MedOrbits Local Agent: LOCK FILE PRESENT"
            warning "Manual ownership verification is required."
            return 1
        fi

        warning "MedOrbits Local Agent: STOPPED"
        return 1
    }

    if ! is_process_running "$pid"; then
        warning "MedOrbits Local Agent: STOPPED"
        warning "Stale PID file detected."
        return 1
    fi

    if ! process_matches_agent "$pid"; then
        warning "PID exists but does not match the configured agent."
        return 1
    fi

    success "MedOrbits Local Agent: RUNNING"

    info "PID: $pid"
    info "Runtime log: $LOG_FILE"
    info "Error log: $ERROR_LOG"

    if [[ -e "$LOCK_FILE" ]]; then
        info "Agent lock file: present"
    else
        warning "Agent lock file: absent"
    fi

    return 0
}

# =============================================================================
# 20. LOG VIEWER
# =============================================================================

show_logs() {
    initialize_runtime

    info "MedOrbits Local Agent runtime logs."

    if [[ ! -s "$LOG_FILE" ]]; then
        warning "No runtime log entries available."
    else
        printf '\n'
        info "Recent runtime log entries:"
        tail -n "$LOG_TAIL_LINES" "$LOG_FILE"
    fi

    if [[ -s "$ERROR_LOG" ]]; then
        printf '\n'
        info "Recent error log entries:"
        tail -n "$ERROR_TAIL_LINES" "$ERROR_LOG"
    else
        printf '\n'
        success "No error log entries available."
    fi
}

# =============================================================================
# 21. CONFIGURATION DIAGNOSTICS
# =============================================================================

show_configuration() {
    printf '\n'
    info "Launcher configuration"

    printf '  Version:       %s\n' "$VERSION"
    printf '  Project:       %s\n' "$PROJECT_VERSION"
    printf '  Bash:          %s\n' "$BASH_VERSION"
    printf '  Project root:  %s\n' "$PROJECT_ROOT"
    printf '  Entry point:   %s\n' "$AGENT_ENTRY"
    printf '  Node command:  %s\n' "$NODE_BIN"
    printf '  Node minimum:  %s\n' "$NODE_MIN_VERSION"
    printf '  Start timeout: %s seconds\n' "$START_TIMEOUT"
    printf '  Stop timeout:  %s seconds\n' "$STOP_TIMEOUT"
    printf '  Runtime:       %s\n' "$RUNTIME_DIR"
    printf '  PID file:      %s\n' "$PID_FILE"
    printf '  Lock file:     %s\n' "$LOCK_FILE"

    printf '\n'
}

# =============================================================================
# 22. HELP
# =============================================================================

show_usage() {
    cat <<EOF

$SCRIPT_NAME v$VERSION
MedOrbits Global Project $PROJECT_VERSION

Usage:
  $0 <command>

Commands:
  start       Start the local agent
  stop        Request graceful shutdown
  restart     Safely restart the local agent
  status      Display process and runtime status
  check       Validate launcher configuration
  logs        Display recent runtime and error logs
  help        Display this help message

Environment variables:
  MEDORBITS_PROJECT_ROOT
  MEDORBITS_AGENT_ENTRY
  MEDORBITS_NODE_BIN
  MEDORBITS_AGENT_ENV
  MEDORBITS_NODE_MIN_VERSION
  MEDORBITS_START_TIMEOUT
  MEDORBITS_STOP_TIMEOUT
  MEDORBITS_AGENT_DEBUG

Default Node.js requirement:
  >= $DEFAULT_NODE_MIN_VERSION

Default startup timeout:
  $START_TIMEOUT seconds

Default shutdown timeout:
  $STOP_TIMEOUT seconds

Runtime ownership:
  PID file:  $PID_FILE
  Lock file: $LOCK_FILE

Security:
  - PID and lock files are owned by index.js.
  - No automatic stale PID or lock deletion.
  - No automatic SIGKILL.
  - Process identity is checked before signaling.
  - Environment configuration is trusted executable Bash code.

Examples:
  $0 check
  $0 start
  $0 status
  $0 logs
  $0 stop
  $0 restart

EOF
}

# =============================================================================
# 23. ERROR HANDLING
# =============================================================================

handle_error() {
    local exit_code="$?"
    local line="${1:-unknown}"

    if [[ -d "${LOG_DIR:-}" && -f "${ERROR_LOG:-}" ]]; then
        write_error "Launcher error at line $line (exit: $exit_code)." || true
    fi

    return "$exit_code"
}

trap 'handle_error "$LINENO"' ERR

# =============================================================================
# 24. MAIN
# =============================================================================

main() {
    if (( $# > 1 )); then
        error "Only one command may be specified."
        show_usage
        return 2
    fi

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
            health_check
            show_configuration
            success "All launcher configuration checks passed."
            ;;

        logs)
            show_logs
            ;;

        help|-h|--help)
            show_usage
            ;;

        --version|-v)
            printf '%s %s\n' "$SCRIPT_NAME" "$VERSION"
            ;;

        *)
            error "Unknown command: $command"
            show_usage
            return 2
            ;;
    esac
}

main "$@"
