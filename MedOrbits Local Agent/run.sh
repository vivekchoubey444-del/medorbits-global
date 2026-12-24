#!/usr/bin/env bash

# =============================================================================
# MEDORBITS GLOBAL
# Component : Local Agent Runtime Launcher
# File      : .medorbits-local-agent/run.sh
# Version   : 5.0.0
# Project   : 4.3.0
# Policy    : MO-AGENT-RUNTIME-005
#
# SUPPORTED
#   Bash       >= 3.2
#   Node.js    >= 22.19.0 (configurable)
#
# COMMANDS
#   ./run.sh start
#   ./run.sh stop
#   ./run.sh restart
#   ./run.sh status
#   ./run.sh check
#   ./run.sh logs
#   ./run.sh config
#   ./run.sh version
#   ./run.sh help
#
# OWNERSHIP
#   index.js exclusively creates/removes agent.pid and agent.lock.
#   Launcher never rewrites or deletes either file.
#   Launcher never sends SIGKILL.
#   Signals require process identity verification.
#   No automatic stale PID or lock recovery.
#
# SECURITY
#   - Trusted local .env only.
#   - No remote execution.
#   - No automatic privilege escalation.
#   - Reject symlinked runtime directories and files.
#   - Restrict runtime directory and log permissions.
#   - Fail closed on ambiguous process ownership.
#
# =============================================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

readonly VERSION="5.0.0"
readonly PROJECT_VERSION="4.3.0"
readonly SCRIPT_NAME="MedOrbits Local Agent"
readonly DEFAULT_NODE_MIN_VERSION="22.19.0"
readonly MAX_TIMEOUT=86400
readonly LOG_TAIL_LINES=100
readonly ERROR_TAIL_LINES=50

# =============================================================================
# 1. SCRIPT LOCATION
# =============================================================================

SCRIPT_SOURCE="${BASH_SOURCE[0]:-}"

[[ -n "$SCRIPT_SOURCE" ]] || {
    printf '[ERROR] Cannot determine launcher location.\n' >&2
    exit 1
}

SCRIPT_DIR="$(
    cd -P "$(dirname "$SCRIPT_SOURCE")" 2>/dev/null &&
    pwd -P
)" || {
    printf '[ERROR] Cannot resolve launcher directory.\n' >&2
    exit 1
}

[[ ! -L "$SCRIPT_DIR" ]] || {
    printf '[ERROR] Runtime directory cannot be a symbolic link.\n' >&2
    exit 1
}

# =============================================================================
# 2. TERMINAL OUTPUT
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

info() {
    printf '%b[INFO]%b %s\n' "$BLUE" "$RESET" "$*"
}

success() {
    printf '%b[ OK ]%b %s\n' "$GREEN" "$RESET" "$*"
}

warning() {
    printf '%b[WARN]%b %s\n' "$YELLOW" "$RESET" "$*" >&2
}

error() {
    printf '%b[ERROR]%b %s\n' "$RED" "$RESET" "$*" >&2
}

die() {
    error "$*"
    exit 1
}

debug() {
    if [[ "${MEDORBITS_AGENT_DEBUG:-0}" == "1" ]]; then
        printf '%b[DEBUG]%b %s\n' "$CYAN" "$RESET" "$*"
    fi
}

timestamp() {
    date -u '+%Y-%m-%dT%H:%M:%SZ'
}

# =============================================================================
# 3. LOAD TRUSTED ENVIRONMENT
# =============================================================================

ENV_FILE="${MEDORBITS_AGENT_ENV:-$SCRIPT_DIR/.env}"

if [[ "$ENV_FILE" != /* ]]; then
    ENV_FILE="$SCRIPT_DIR/$ENV_FILE"
fi

if [[ -e "$ENV_FILE" || -L "$ENV_FILE" ]]; then

    [[ ! -L "$ENV_FILE" ]] ||
        die "Environment file must not be a symbolic link."

    [[ -f "$ENV_FILE" && -r "$ENV_FILE" ]] ||
        die "Environment file must be a readable regular file."

    # .env is executable Bash code, not a passive dotenv document.
    # Only source a file controlled by the trusted project owner.

    info "Loading trusted local environment configuration."

    set -a
    # shellcheck disable=SC1090
    source "$ENV_FILE"
    set +a

    success "Environment configuration loaded."

else
    warning "No .env file found. Using inherited environment variables."
fi

# =============================================================================
# 4. PROJECT AND RUNTIME PATHS
# =============================================================================

PROJECT_ROOT_RAW="${MEDORBITS_PROJECT_ROOT:-$SCRIPT_DIR/..}"

PROJECT_ROOT="$(
    cd -P "$PROJECT_ROOT_RAW" 2>/dev/null &&
    pwd -P
)" || die "Unable to resolve project root."

RUNTIME_DIR="$SCRIPT_DIR/runtime"
LOG_DIR="$SCRIPT_DIR/logs"

PID_FILE="$RUNTIME_DIR/agent.pid"
LOCK_FILE="$RUNTIME_DIR/agent.lock"

LOG_FILE="$LOG_DIR/agent.log"
ERROR_LOG="$LOG_DIR/error.log"

NODE_BIN="${MEDORBITS_NODE_BIN:-node}"
NODE_MIN_VERSION="${MEDORBITS_NODE_MIN_VERSION:-$DEFAULT_NODE_MIN_VERSION}"

START_TIMEOUT="${MEDORBITS_START_TIMEOUT:-15}"
STOP_TIMEOUT="${MEDORBITS_STOP_TIMEOUT:-20}"

AGENT_ENTRY_RAW="${MEDORBITS_AGENT_ENTRY:-$PROJECT_ROOT/index.js}"

# =============================================================================
# 5. ENTRY POINT VALIDATION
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
        die "Agent entry directory does not exist."

    entry_directory="$(
        cd -P "$entry_directory" 2>/dev/null &&
        pwd -P
    )" || die "Unable to resolve agent entry directory."

    AGENT_ENTRY="$entry_directory/$entry_name"

    [[ ! -L "$AGENT_ENTRY" ]] ||
        die "Agent entry point cannot be a symbolic link."

    [[ -f "$AGENT_ENTRY" && -r "$AGENT_ENTRY" ]] ||
        die "Agent entry point is missing or unreadable: $AGENT_ENTRY"
}

resolve_entrypoint "$AGENT_ENTRY_RAW"

# =============================================================================
# 6. INPUT VALIDATION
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

validate_version_string() {
    [[ "$1" =~ ^[0-9]{1,9}\.[0-9]{1,9}\.[0-9]{1,9}$ ]]
}

validate_configuration() {
    validate_timeout "MEDORBITS_START_TIMEOUT" "$START_TIMEOUT"
    validate_timeout "MEDORBITS_STOP_TIMEOUT" "$STOP_TIMEOUT"

    validate_version_string "$NODE_MIN_VERSION" ||
        die "Node minimum version must use MAJOR.MINOR.PATCH."

    [[ -d "$PROJECT_ROOT" ]] ||
        die "Project root is unavailable."

    [[ -f "$AGENT_ENTRY" && -r "$AGENT_ENTRY" ]] ||
        die "Agent entry point is unavailable."
}

# =============================================================================
# 7. FILESYSTEM SECURITY
# =============================================================================

validate_runtime_paths() {
    [[ ! -L "$RUNTIME_DIR" ]] ||
        die "Runtime directory is a symbolic link."

    [[ ! -L "$LOG_DIR" ]] ||
        die "Log directory is a symbolic link."

    [[ ! -L "$PID_FILE" ]] ||
        die "PID file is a symbolic link."

    [[ ! -L "$LOCK_FILE" ]] ||
        die "Lock file is a symbolic link."

    [[ ! -L "$LOG_FILE" ]] ||
        die "Agent log is a symbolic link."

    [[ ! -L "$ERROR_LOG" ]] ||
        die "Error log is a symbolic link."
}

initialize_runtime() {
    [[ ! -L "$SCRIPT_DIR" ]] ||
        die "Runtime root cannot be a symbolic link."

    mkdir -p "$RUNTIME_DIR" "$LOG_DIR" ||
        die "Unable to create runtime directories."

    validate_runtime_paths

    chmod 700 "$RUNTIME_DIR" "$LOG_DIR" ||
        die "Unable to secure runtime directories."

    touch "$LOG_FILE" "$ERROR_LOG" ||
        die "Unable to initialize log files."

    validate_runtime_paths

    [[ -f "$LOG_FILE" && -f "$ERROR_LOG" ]] ||
        die "Log files are not regular files."

    chmod 600 "$LOG_FILE" "$ERROR_LOG" ||
        die "Unable to secure log file permissions."
}

# =============================================================================
# 8. LOGGING
# =============================================================================

write_log() {
    [[ -f "$LOG_FILE" && ! -L "$LOG_FILE" ]] || return 1
    printf '[%s] %s\n' "$(timestamp)" "$*" >> "$LOG_FILE"
}

write_error() {
    [[ -f "$ERROR_LOG" && ! -L "$ERROR_LOG" ]] || return 1
    printf '[%s] %s\n' "$(timestamp)" "$*" >> "$ERROR_LOG"
}

# =============================================================================
# 9. NODE.JS VALIDATION
# =============================================================================

version_is_supported() {
    local detected="$1"
    local required="$2"

    local detected_major detected_minor detected_patch
    local required_major required_minor required_patch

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

    if (( detected_major != required_major )); then
        (( detected_major > required_major ))
        return $?
    fi

    if (( detected_minor != required_minor )); then
        (( detected_minor > required_minor ))
        return $?
    fi

    (( detected_patch >= required_patch ))
}

resolve_node() {
    command -v "$NODE_BIN" >/dev/null 2>&1 ||
        die "Node.js executable not found: $NODE_BIN"

    NODE_EXECUTABLE="$(command -v "$NODE_BIN")" ||
        die "Unable to resolve Node.js executable."

    [[ -f "$NODE_EXECUTABLE" && -x "$NODE_EXECUTABLE" ]] ||
        die "Node.js executable is invalid."

    local detected_version

    detected_version="$("$NODE_EXECUTABLE" --version 2>/dev/null)" ||
        die "Unable to read Node.js version."

    [[ "$detected_version" == v* ]] ||
        die "Node.js returned an invalid version."

    detected_version="${detected_version#v}"

    validate_version_string "$detected_version" ||
        die "Unsupported Node.js version format: $detected_version"

    version_is_supported "$detected_version" "$NODE_MIN_VERSION" ||
        die "Node.js >= $NODE_MIN_VERSION required; found $detected_version."

    NODE_VERSION="$detected_version"

    success "Node.js $NODE_VERSION validated."
}

check_dependencies() {
    local utility

    for utility in nohup ps tail sleep date cat mkdir chmod touch; do
        command -v "$utility" >/dev/null 2>&1 ||
            die "Required utility unavailable: $utility"
    done

    resolve_node
}

# =============================================================================
# 10. PROCESS IDENTITY
# =============================================================================

is_valid_pid() {
    [[ "$1" =~ ^[1-9][0-9]*$ ]]
}

is_process_running() {
    is_valid_pid "$1" || return 1
    kill -0 "$1" 2>/dev/null
}

get_process_command() {
    ps -p "$1" -o command= 2>/dev/null
}

process_matches_agent() {
    local pid="$1"
    local process_command

    is_process_running "$pid" || return 1

    process_command="$(get_process_command "$pid")" ||
        return 1

    [[ -n "$process_command" ]] || return 1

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
# 11. PID AND LOCK INSPECTION
# =============================================================================

get_pid() {
    [[ ! -L "$PID_FILE" ]] || return 1
    [[ -f "$PID_FILE" && -r "$PID_FILE" ]] || return 1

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

check_existing_state() {
    if [[ -e "$PID_FILE" || -L "$PID_FILE" ]]; then
        local pid

        pid="$(get_pid 2>/dev/null)" || {
            warning "PID file is invalid. Manual inspection required."
            return 1
        }

        if ! is_process_running "$pid"; then
            warning "Stale PID file detected. Automatic recovery is disabled."
            return 1
        fi

        if ! process_matches_agent "$pid"; then
            warning "PID does not identify the configured agent."
            return 1
        fi

        return 2
    fi

    if [[ -e "$LOCK_FILE" || -L "$LOCK_FILE" ]]; then
        warning "Lock file exists. index.js owns lock verification."
        return 1
    fi

    return 0
}

# =============================================================================
# 12. STARTUP REGISTRATION
# =============================================================================

wait_for_registration() {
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
                write_error "Invalid PID registration." || true
                return 2
            }

            [[ "$registered_pid" == "$child_pid" ]] || {
                write_error "Startup PID ownership mismatch." || true
                return 2
            }

            process_matches_agent "$registered_pid" || {
                write_error "Registered process identity mismatch." || true
                return 2
            }

            return 0
        fi

        sleep 1
        elapsed=$((elapsed + 1))
    done

    return 3
}

request_safe_shutdown() {
    local pid="$1"

    process_matches_agent "$pid" || {
        warning "Process identity could not be verified. No signal sent."
        return 1
    }

    kill -TERM "$pid" 2>/dev/null || {
        warning "Unable to request graceful shutdown."
        return 1
    }

    return 0
}

# =============================================================================
# 13. START
# =============================================================================

start_agent() {
    initialize_runtime
    validate_configuration
    check_dependencies

    if check_running; then
        warning "Agent is already running."
        info "PID: $(get_pid)"
        return 0
    fi

    local state_result=0
    check_existing_state || state_result=$?

    case "$state_result" in
        0) ;;
        2)
            warning "Agent is already registered and running."
            return 0
            ;;
        *)
            die "Existing runtime state requires manual inspection."
            ;;
    esac

    info "Starting MedOrbits Local Agent."

    cd "$PROJECT_ROOT" ||
        die "Unable to enter project root."

    write_log "Launcher requested startup."
    write_log "Project root: $PROJECT_ROOT"
    write_log "Entry point: $AGENT_ENTRY"
    write_log "Node version: $NODE_VERSION"

    nohup "$NODE_EXECUTABLE" "$AGENT_ENTRY" \
        >> "$LOG_FILE" 2>> "$ERROR_LOG" &

    local child_pid=$!

    is_valid_pid "$child_pid" ||
        die "Unable to obtain startup PID."

    local registration_status=0

    wait_for_registration "$child_pid" ||
        registration_status=$?

    case "$registration_status" in
        0)
            success "Agent startup registration verified."
            info "PID: $child_pid"
            info "Runtime log: $LOG_FILE"
            info "Error log: $ERROR_LOG"
            write_log "Startup registration verified for PID $child_pid."
            ;;

        1)
            die "Agent exited during startup. Inspect error log."
            ;;

        2)
            request_safe_shutdown "$child_pid" || true
            die "Startup identity validation failed. Manual inspection required."
            ;;

        3)
            request_safe_shutdown "$child_pid" || true
            write_error "Startup registration timed out." || true
            die "Startup timed out. Inspect runtime state and logs."
            ;;

        *)
            die "Unexpected startup registration result."
            ;;
    esac
}

# =============================================================================
# 14. STOP
# =============================================================================

stop_agent() {
    initialize_runtime

    local pid

    pid="$(get_pid 2>/dev/null)" || {
        if [[ -e "$PID_FILE" || -L "$PID_FILE" ]]; then
            die "Invalid PID file. Manual inspection required."
        fi

        if [[ -e "$LOCK_FILE" || -L "$LOCK_FILE" ]]; then
            die "Lock remains without a valid PID. Manual inspection required."
        fi

        warning "Agent is not registered as running."
        return 0
    }

    is_process_running "$pid" ||
        die "PID is stale. Automatic recovery is disabled."

    process_matches_agent "$pid" ||
        die "Process identity mismatch. Refusing to signal PID $pid."

    info "Requesting graceful shutdown of PID $pid."

    kill -TERM "$pid" ||
        die "Unable to send SIGTERM."

    local elapsed=0

    while (( elapsed < STOP_TIMEOUT )); do

        if ! is_process_running "$pid"; then
            success "Agent process stopped."

            if [[ -e "$PID_FILE" || -L "$PID_FILE" ]]; then
                warning "PID file remains. Verify index.js cleanup."
            fi

            if [[ -e "$LOCK_FILE" || -L "$LOCK_FILE" ]]; then
                warning "Lock file remains. Verify index.js cleanup."
            fi

            write_log "Agent stopped after graceful shutdown request."
            return 0
        fi

        sleep 1
        elapsed=$((elapsed + 1))
    done

    warning "Graceful shutdown timed out."
    warning "No SIGKILL was sent."
    write_error "Shutdown timeout for PID $pid." || true

    return 1
}

# =============================================================================
# 15. RESTART
# =============================================================================

restart_agent() {
    info "Restarting agent."

    stop_agent ||
        die "Safe shutdown failed. Restart cancelled."

    # index.js must release its own PID and lock.
    # Startup refuses to overwrite remaining state.

    start_agent
}

# =============================================================================
# 16. STATUS
# =============================================================================

status_agent() {
    initialize_runtime

    local pid

    pid="$(get_pid 2>/dev/null)" || {
        if [[ -e "$PID_FILE" || -L "$PID_FILE" ]]; then
            warning "Agent status: INVALID PID FILE"
            return 1
        fi

        if [[ -e "$LOCK_FILE" || -L "$LOCK_FILE" ]]; then
            warning "Agent status: LOCK PRESENT"
            warning "Manual ownership verification required."
            return 1
        fi

        warning "Agent status: STOPPED"
        return 1
    }

    is_process_running "$pid" || {
        warning "Agent status: STALE PID"
        return 1
    }

    process_matches_agent "$pid" || {
        warning "Agent process identity mismatch."
        return 1
    }

    success "Agent status: RUNNING"
    info "PID: $pid"

    if [[ -e "$LOCK_FILE" ]]; then
        info "Lock file: present"
    else
        warning "Lock file: absent"
    fi

    info "Runtime log: $LOG_FILE"
    info "Error log: $ERROR_LOG"

    return 0
}

# =============================================================================
# 17. LOGS
# =============================================================================

show_logs() {
    initialize_runtime

    info "Recent runtime logs."

    if [[ -s "$LOG_FILE" ]]; then
        tail -n "$LOG_TAIL_LINES" "$LOG_FILE"
    else
        warning "Runtime log is empty."
    fi

    printf '\n'

    info "Recent error logs."

    if [[ -s "$ERROR_LOG" ]]; then
        tail -n "$ERROR_TAIL_LINES" "$ERROR_LOG"
    else
        success "No error log entries."
    fi
}

# =============================================================================
# 18. CONFIGURATION REPORT
# =============================================================================

show_configuration() {
    printf '\n'
    info "Launcher configuration"

    printf '  Launcher version : %s\n' "$VERSION"
    printf '  Project version  : %s\n' "$PROJECT_VERSION"
    printf '  Bash version     : %s\n' "$BASH_VERSION"
    printf '  Project root     : %s\n' "$PROJECT_ROOT"
    printf '  Runtime root     : %s\n' "$SCRIPT_DIR"
    printf '  Agent entry      : %s\n' "$AGENT_ENTRY"
    printf '  Node executable  : %s\n' "${NODE_EXECUTABLE:-not resolved}"
    printf '  Node minimum     : %s\n' "$NODE_MIN_VERSION"
    printf '  Start timeout    : %s seconds\n' "$START_TIMEOUT"
    printf '  Stop timeout     : %s seconds\n' "$STOP_TIMEOUT"
    printf '  PID file         : %s\n' "$PID_FILE"
    printf '  Lock file        : %s\n' "$LOCK_FILE"
    printf '  Runtime log      : %s\n' "$LOG_FILE"
    printf '  Error log        : %s\n' "$ERROR_LOG"
    printf '\n'
}

# =============================================================================
# 19. HEALTH CHECK
# =============================================================================

health_check() {
    info "Checking launcher configuration."

    initialize_runtime
    validate_configuration
    check_dependencies

    success "Project root validated."
    success "Agent entry point validated."
    success "Runtime filesystem validated."
    success "Node.js dependency validated."
    success "Timeout configuration validated."

    write_log "Launcher health check completed."
}

# =============================================================================
# 20. HELP
# =============================================================================

show_usage() {
    cat <<EOF

$SCRIPT_NAME v$VERSION
MedOrbits Global Project $PROJECT_VERSION

Usage:
  ./run.sh <command>

Commands:
  start       Start the local agent
  stop        Request graceful shutdown
  restart     Safely restart the agent
  status      Show process and lock status
  check       Validate runtime configuration
  logs        Show recent runtime and error logs
  config      Display resolved configuration
  version     Display launcher version
  help        Display help

Environment:
  MEDORBITS_PROJECT_ROOT
  MEDORBITS_AGENT_ENTRY
  MEDORBITS_NODE_BIN
  MEDORBITS_AGENT_ENV
  MEDORBITS_NODE_MIN_VERSION
  MEDORBITS_START_TIMEOUT
  MEDORBITS_STOP_TIMEOUT
  MEDORBITS_AGENT_DEBUG

Default Node.js minimum:
  $DEFAULT_NODE_MIN_VERSION

Runtime ownership:
  PID and lock lifecycle belongs to index.js.
  No automatic stale-state deletion.
  No automatic SIGKILL.

EOF
}

# =============================================================================
# 21. ERROR TRAP
# =============================================================================

handle_error() {
    local exit_code="$?"
    local line="${1:-unknown}"

    if [[ -n "${ERROR_LOG:-}" &&
          -f "${ERROR_LOG:-}" &&
          ! -L "${ERROR_LOG:-}" ]]; then
        write_error "Launcher failure at line $line; exit code $exit_code." || true
    fi

    return "$exit_code"
}

trap 'handle_error "$LINENO"' ERR

# =============================================================================
# 22. MAIN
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
            health_check
            show_configuration
            success "Launcher checks passed."
            ;;
        logs)
            show_logs
            ;;
        config)
            initialize_runtime
            validate_configuration
            check_dependencies
            show_configuration
            ;;
        version|--version|-v)
            printf '%s %s\n' "$SCRIPT_NAME" "$VERSION"
            ;;
        help|--help|-h)
            show_usage
            ;;
        *)
            error "Unknown command: $command"
            show_usage
            return 2
            ;;
    esac
}

main "$@"
