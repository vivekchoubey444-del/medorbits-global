
#!/bin/sh
#
# ============================================================
# MEDORBITS - DOCKER CONTAINER ENTRYPOINT
# File: deployment/entrypoint.sh
# Version: 1.0.0
#
# Purpose:
#   - Validate the production runtime.
#   - Validate the application entry point.
#   - Start the MedOrbits Node.js application.
#   - Support Docker command overrides.
#   - Forward process signals correctly.
#
# Requirements:
#   - POSIX-compatible shell
#   - Node.js >= 22
# ============================================================

set -eu

# ------------------------------------------------------------
# Configuration
# ------------------------------------------------------------

APP_ENTRYPOINT="${APP_ENTRYPOINT:-server.js}"
NODE_ENV="${NODE_ENV:-production}"
PORT="${PORT:-3000}"

# ------------------------------------------------------------
# Logging
# ------------------------------------------------------------

log() {
    printf '%s %s\n' "[MEDORBITS-ENTRYPOINT]" "$1"
}

fail() {
    printf '%s ERROR: %s\n' "[MEDORBITS-ENTRYPOINT]" "$1" >&2
    exit 1
}

# ------------------------------------------------------------
# Basic environment validation
# ------------------------------------------------------------

case "$NODE_ENV" in
    production|development|test)
        ;;
    *)
        fail "Invalid NODE_ENV. Allowed values: production, development, test."
        ;;
esac

case "$PORT" in
    ''|*[!0-9]*)
        fail "PORT must contain only numeric characters."
        ;;
esac

if [ "$PORT" -lt 1 ] || [ "$PORT" -gt 65535 ]; then
    fail "PORT must be between 1 and 65535."
fi

export NODE_ENV
export PORT

# Restrict permissions for files created by the application.
umask 077

log "Starting MedOrbits container."
log "Environment: $NODE_ENV"
log "Configured port: $PORT"

# ------------------------------------------------------------
# Docker command override support
#
# Example:
# docker run medorbits node --version
#
# If a command is supplied, execute it instead of server.js.
# ------------------------------------------------------------

if [ "$#" -gt 0 ]; then
    log "Executing supplied container command."
    exec "$@"
fi

# ------------------------------------------------------------
# Node.js runtime validation
# ------------------------------------------------------------

if ! command -v node >/dev/null 2>&1; then
    fail "Node.js executable not found."
fi

NODE_MAJOR="$(node -p 'Number(process.versions.node.split(".")[0])')"

case "$NODE_MAJOR" in
    ''|*[!0-9]*)
        fail "Unable to determine the Node.js major version."
        ;;
esac

if [ "$NODE_MAJOR" -lt 22 ]; then
    fail "Node.js 22 or newer is required. Detected major version: $NODE_MAJOR"
fi

log "Node.js runtime validated: $(node --version)"

# ------------------------------------------------------------
# Application entry point validation
# ------------------------------------------------------------

if [ ! -f "$APP_ENTRYPOINT" ]; then
    fail "Application entry point not found: $APP_ENTRYPOINT"
fi

if [ ! -r "$APP_ENTRYPOINT" ]; then
    fail "Application entry point is not readable: $APP_ENTRYPOINT"
fi

log "Application entry point validated: $APP_ENTRYPOINT"

# ------------------------------------------------------------
# Application startup
# ------------------------------------------------------------

log "Launching MedOrbits application."

exec node "$APP_ENTRYPOINT"
