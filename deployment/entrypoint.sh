#!/bin/sh
#
# =============================================================================
# MEDORBITS GLOBAL
# DOCKER CONTAINER ENTRYPOINT
# =============================================================================
#
# File:        deployment/entrypoint.sh
# Version:     2.0.0
# Status:      Production-oriented
# Runtime:     POSIX-compatible shell
# Node.js:     >= 22.0.0
#
# =============================================================================
# PURPOSE
# =============================================================================
#
# 1. Validate the production runtime.
# 2. Validate application environment configuration.
# 3. Validate the application working directory.
# 4. Validate the Node.js application entry point.
# 5. Optionally validate JavaScript syntax.
# 6. Support Docker command overrides.
# 7. Export runtime configuration.
# 8. Apply restrictive default file permissions.
# 9. Start Node.js using exec for proper signal forwarding.
#
# =============================================================================
# ENVIRONMENT VARIABLES
# =============================================================================
#
# APP_ROOT
#   Application working directory.
#   Default: /app
#
# APP_ENTRYPOINT
#   Node.js application entry point.
#   Default: server.js
#
# NODE_ENV
#   production | development | test
#   Default: production
#
# NODE_VERSION_MIN
#   Minimum required Node.js major version.
#   Default: 22
#
# PORT
#   Application listening port.
#   Default: 3000
#
# HOST
#   Application bind address.
#   Default: 0.0.0.0
#
# VALIDATE_NODE_SYNTAX
#   true | false
#   Default: false
#
# REQUIRE_PACKAGE_JSON
#   true | false
#   Default: false
#
# ENTRYPOINT_LOG_LEVEL
#   error | warn | info | debug
#   Default: info
#
# =============================================================================
# DOCKER COMMAND OVERRIDE
# =============================================================================
#
# docker run medorbits node --version
# docker run medorbits npm --version
# docker run medorbits sh
#
# Supplied commands replace the default application startup.
#
# =============================================================================

set -eu


# =============================================================================
# 01. DEFAULT CONFIGURATION
# =============================================================================

APP_NAME="MedOrbits"

APP_VERSION="2.0.0"

APP_ROOT="${APP_ROOT:-/app}"

APP_ENTRYPOINT="${APP_ENTRYPOINT:-server.js}"

NODE_ENV="${NODE_ENV:-production}"

NODE_VERSION_MIN="${NODE_VERSION_MIN:-22}"

PORT="${PORT:-3000}"

HOST="${HOST:-0.0.0.0}"

VALIDATE_NODE_SYNTAX="${VALIDATE_NODE_SYNTAX:-false}"

REQUIRE_PACKAGE_JSON="${REQUIRE_PACKAGE_JSON:-false}"

ENTRYPOINT_LOG_LEVEL="${ENTRYPOINT_LOG_LEVEL:-info}"


# =============================================================================
# 02. LOGGING
# =============================================================================

log() {
    if [ "$ENTRYPOINT_LOG_LEVEL" = "error" ]; then
        return 0
    fi

    printf '%s %s\n' \
        "[MEDORBITS-ENTRYPOINT]" \
        "$1"
}

warn() {
    printf '%s WARNING: %s\n' \
        "[MEDORBITS-ENTRYPOINT]" \
        "$1" >&2
}

error() {
    printf '%s ERROR: %s\n' \
        "[MEDORBITS-ENTRYPOINT]" \
        "$1" >&2
}

debug() {
    if [ "$ENTRYPOINT_LOG_LEVEL" = "debug" ]; then
        printf '%s DEBUG: %s\n' \
            "[MEDORBITS-ENTRYPOINT]" \
            "$1" >&2
    fi
}

fail() {
    error "$1"
    exit 1
}


# =============================================================================
# 03. LOG LEVEL VALIDATION
# =============================================================================

case "$ENTRYPOINT_LOG_LEVEL" in
    error|warn|info|debug)
        ;;
    *)
        ENTRYPOINT_LOG_LEVEL="info"
        warn "Invalid ENTRYPOINT_LOG_LEVEL. Falling back to info."
        ;;
esac


# =============================================================================
# 04. BASIC SHELL CONFIGURATION
# =============================================================================

# Restrict permissions for files created by the application.
umask 077

# Export core application environment.
export NODE_ENV
export PORT
export HOST
export APP_ROOT
export APP_ENTRYPOINT

log "Initializing ${APP_NAME} container."
log "Entrypoint version: ${APP_VERSION}"
log "Environment: ${NODE_ENV}"
log "Configured port: ${PORT}"


# =============================================================================
# 05. NODE ENVIRONMENT VALIDATION
# =============================================================================

case "$NODE_ENV" in
    production|development|test)
        ;;
    *)
        fail "Invalid NODE_ENV. Allowed values: production, development, test."
        ;;
esac


# =============================================================================
# 06. NODE VERSION REQUIREMENT VALIDATION
# =============================================================================

case "$NODE_VERSION_MIN" in
    ''|*[!0-9]*)
        fail "NODE_VERSION_MIN must contain numeric characters only."
        ;;
esac

if [ "${#NODE_VERSION_MIN}" -gt 3 ]; then
    fail "NODE_VERSION_MIN is outside the supported configuration range."
fi

if [ "$NODE_VERSION_MIN" -lt 1 ] || [ "$NODE_VERSION_MIN" -gt 99 ]; then
    fail "NODE_VERSION_MIN must be between 1 and 99."
fi

log "Minimum Node.js major version: ${NODE_VERSION_MIN}"


# =============================================================================
# 07. PORT VALIDATION
# =============================================================================

case "$PORT" in
    ''|*[!0-9]*)
        fail "PORT must contain numeric characters only."
        ;;
esac

if [ "${#PORT}" -gt 5 ]; then
    fail "PORT must be between 1 and 65535."
fi

if [ "$PORT" -lt 1 ] || [ "$PORT" -gt 65535 ]; then
    fail "PORT must be between 1 and 65535."
fi


# =============================================================================
# 08. HOST VALIDATION
# =============================================================================

if [ -z "$HOST" ]; then
    fail "HOST cannot be empty."
fi

case "$HOST" in
    *[!a-zA-Z0-9._:-]*)
        fail "HOST contains unsupported characters."
        ;;
esac


# =============================================================================
# 09. BOOLEAN CONFIGURATION VALIDATION
# =============================================================================

case "$VALIDATE_NODE_SYNTAX" in
    true|false)
        ;;
    *)
        fail "VALIDATE_NODE_SYNTAX must be true or false."
        ;;
esac

case "$REQUIRE_PACKAGE_JSON" in
    true|false)
        ;;
    *)
        fail "REQUIRE_PACKAGE_JSON must be true or false."
        ;;
esac


# =============================================================================
# 10. DOCKER COMMAND OVERRIDE
# =============================================================================
#
# Execute a supplied Docker command instead of starting the application.
#
# This deliberately occurs before application-specific checks so diagnostic
# commands can still run when the application entry point is unavailable.
#
# =============================================================================

if [ "$#" -gt 0 ]; then
    log "Docker command override detected."
    debug "Executing supplied command."

    exec "$@"
fi


# =============================================================================
# 11. WORKING DIRECTORY VALIDATION
# =============================================================================

if [ ! -d "$APP_ROOT" ]; then
    fail "Application root directory does not exist: ${APP_ROOT}"
fi

if [ ! -r "$APP_ROOT" ] || [ ! -x "$APP_ROOT" ]; then
    fail "Application root directory is not accessible."
fi

if ! cd "$APP_ROOT"; then
    fail "Unable to enter application root directory."
fi

# Resolve the actual working directory.
APP_ROOT="$(pwd -P)"

export APP_ROOT

log "Application directory validated: ${APP_ROOT}"


# =============================================================================
# 12. NODE.JS RUNTIME VALIDATION
# =============================================================================

if ! command -v node >/dev/null 2>&1; then
    fail "Node.js executable not found in PATH."
fi

NODE_VERSION="$(node -p 'process.versions.node' 2>/dev/null)" || {
    fail "Unable to determine the Node.js runtime version."
}

case "$NODE_VERSION" in
    ''|*[!0-9.]*)
        fail "Node.js returned an invalid version string."
        ;;
esac

NODE_MAJOR="${NODE_VERSION%%.*}"

case "$NODE_MAJOR" in
    ''|*[!0-9]*)
        fail "Unable to determine the Node.js major version."
        ;;
esac

if [ "$NODE_MAJOR" -lt "$NODE_VERSION_MIN" ]; then
    fail "Node.js ${NODE_VERSION_MIN}+ is required. Detected: ${NODE_VERSION}"
fi

log "Node.js runtime validated: ${NODE_VERSION}"


# =============================================================================
# 13. NPM RUNTIME DIAGNOSTICS
# =============================================================================

if command -v npm >/dev/null 2>&1; then
    NPM_VERSION="$(npm --version 2>/dev/null || true)"

    if [ -n "$NPM_VERSION" ]; then
        log "npm runtime detected: ${NPM_VERSION}"
    else
        warn "npm is installed but its version could not be determined."
    fi
else
    warn "npm executable not found. Continuing with Node.js runtime."
fi


# =============================================================================
# 14. APPLICATION ROOT PACKAGE VALIDATION
# =============================================================================

PACKAGE_FILE="${APP_ROOT}/package.json"

if [ "$REQUIRE_PACKAGE_JSON" = "true" ]; then

    if [ ! -f "$PACKAGE_FILE" ]; then
        fail "Required package.json was not found."
    fi

    if [ ! -r "$PACKAGE_FILE" ]; then
        fail "package.json is not readable."
    fi

    log "Required package.json validated."

else

    if [ -f "$PACKAGE_FILE" ]; then
        debug "package.json detected."
    else
        debug "No package.json detected; continuing."
    fi

fi


# =============================================================================
# 15. ENTRYPOINT PATH VALIDATION
# =============================================================================

if [ -z "$APP_ENTRYPOINT" ]; then
    fail "APP_ENTRYPOINT cannot be empty."
fi

# Reject path traversal components.
case "$APP_ENTRYPOINT" in
    ..|../*|*/../*|*/..)
        fail "APP_ENTRYPOINT must not contain parent-directory traversal."
        ;;
esac

case "$APP_ENTRYPOINT" in
    /*)
        ENTRYPOINT_PATH="$APP_ENTRYPOINT"
        ;;
    *)
        ENTRYPOINT_PATH="${APP_ROOT}/${APP_ENTRYPOINT}"
        ;;
esac

if [ ! -f "$ENTRYPOINT_PATH" ]; then
    fail "Application entry point not found: ${ENTRYPOINT_PATH}"
fi

if [ ! -r "$ENTRYPOINT_PATH" ]; then
    fail "Application entry point is not readable."
fi

log "Application entry point validated: ${ENTRYPOINT_PATH}"


# =============================================================================
# 16. OPTIONAL JAVASCRIPT SYNTAX VALIDATION
# =============================================================================

if [ "$VALIDATE_NODE_SYNTAX" = "true" ]; then

    log "Validating JavaScript syntax."

    if ! node --check "$ENTRYPOINT_PATH"; then
        fail "JavaScript syntax validation failed."
    fi

    log "JavaScript syntax validation passed."

fi


# =============================================================================
# 17. RUNTIME CONFIGURATION SUMMARY
# =============================================================================

log "Runtime validation completed."

debug "Application: ${APP_NAME}"
debug "Working directory: ${APP_ROOT}"
debug "Entry point: ${ENTRYPOINT_PATH}"
debug "Node.js: ${NODE_VERSION}"
debug "Node environment: ${NODE_ENV}"
debug "Listening port: ${PORT}"
debug "Bind address: ${HOST}"


# =============================================================================
# 18. APPLICATION STARTUP
# =============================================================================

log "Launching ${APP_NAME} application."

# exec replaces the shell process with Node.js.
#
# Benefits:
# - Node.js becomes PID 1.
# - Docker signals reach the Node.js process directly.
# - The shell does not remain as an unnecessary parent process.
# - The Node.js exit code is preserved.
#
# The application must implement its own graceful shutdown behavior
# for SIGTERM and SIGINT.
#
# =============================================================================

exec node "$ENTRYPOINT_PATH"


# =============================================================================
# END OF FILE
# MEDORBITS DOCKER CONTAINER ENTRYPOINT
# =============================================================================
