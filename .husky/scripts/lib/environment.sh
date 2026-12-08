
#!/bin/sh
#
# ==============================================================================
# MEDORBITS -- ENVIRONMENT VALIDATION LIBRARY
# ==============================================================================
#
# File:
#   .husky/scripts/lib/environment.sh
#
# Purpose:
#   Provide secure environment inspection and validation utilities for
#   MedOrbits Git hooks and repository maintenance scripts.
#
# Compatibility:
#   - POSIX sh
#   - Husky 9
#   - Git 2.30+
#   - Node.js 22+
#   - npm 10.8+
#   - Python 3.11+ (optional)
#
# Security:
#   - Never source .env files.
#   - Never print environment variable values.
#   - Never log credentials.
#   - Never modify existing secret values.
#   - Validate variable names and runtime versions.
#
# Usage:
#
#   . "$(git rev-parse --show-toplevel)/.husky/scripts/lib/environment.sh"
#
#   medorbits_env_initialize
#   medorbits_env_check_node
#   medorbits_env_check_npm
#
# ==============================================================================

# Prevent duplicate initialization.
if [ "${MEDORBITS_ENVIRONMENT_SH_LOADED:-0}" = "1" ]; then
    return 0
fi

MEDORBITS_ENVIRONMENT_SH_LOADED=1

# ------------------------------------------------------------------------------
# Configuration
# ------------------------------------------------------------------------------

MEDORBITS_ENV_MIN_NODE="${MEDORBITS_ENV_MIN_NODE:-22.0.0}"
MEDORBITS_ENV_MIN_NPM="${MEDORBITS_ENV_MIN_NPM:-10.8.0}"
MEDORBITS_ENV_MIN_PYTHON="${MEDORBITS_ENV_MIN_PYTHON:-3.11}"

MEDORBITS_ENV_EXAMPLE_FILE="${MEDORBITS_ENV_EXAMPLE_FILE:-.env.example}"

MEDORBITS_ENV_ERRORS=0
MEDORBITS_ENV_WARNINGS=0
MEDORBITS_ENV_CHECKS=0

MEDORBITS_ENV_ROOT="${MEDORBITS_ROOT:-}"

# ------------------------------------------------------------------------------
# Output
# ------------------------------------------------------------------------------

medorbits_env_info() {
    printf '[MedOrbits Environment] INFO: %s\n' "$*"
}

medorbits_env_success() {
    printf '[MedOrbits Environment] OK: %s\n' "$*"
}

medorbits_env_warning() {
    MEDORBITS_ENV_WARNINGS=$((MEDORBITS_ENV_WARNINGS + 1))
    printf '[MedOrbits Environment] WARNING: %s\n' "$*" >&2
}

medorbits_env_error() {
    MEDORBITS_ENV_ERRORS=$((MEDORBITS_ENV_ERRORS + 1))
    printf '[MedOrbits Environment] ERROR: %s\n' "$*" >&2
}

medorbits_env_debug() {
    if [ "${MEDORBITS_HOOK_VERBOSE:-0}" = "1" ]; then
        printf '[MedOrbits Environment] DEBUG: %s\n' "$*" >&2
    fi
}

# ------------------------------------------------------------------------------
# Command discovery
# ------------------------------------------------------------------------------

medorbits_env_command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# ------------------------------------------------------------------------------
# Repository discovery
# ------------------------------------------------------------------------------

medorbits_env_find_root() {
    if [ -n "$MEDORBITS_ENV_ROOT" ] && [ -d "$MEDORBITS_ENV_ROOT" ]; then
        (
            CDPATH=
            cd "$MEDORBITS_ENV_ROOT" 2>/dev/null && pwd -P
        )
        return $?
    fi

    if medorbits_env_command_exists git; then
        git rev-parse --show-toplevel 2>/dev/null
        return $?
    fi

    return 1
}

medorbits_env_initialize() {
    MEDORBITS_ENV_ROOT="$(medorbits_env_find_root)" || {
        medorbits_env_error "Unable to determine the repository root."
        return 1
    }

    if [ ! -d "$MEDORBITS_ENV_ROOT" ]; then
        medorbits_env_error "Repository root is not a valid directory."
        return 1
    fi

    medorbits_env_debug "Environment validation initialized."
    return 0
}

# ------------------------------------------------------------------------------
# Version comparison
# ------------------------------------------------------------------------------

# Compare numeric version components without relying on external sort tools.
#
# Returns:
#   0 = installed version is greater than or equal to required version
#   1 = installed version is lower than required version
#   2 = invalid version input

medorbits_env_version_gte() {
    MEDORBITS_INSTALLED_VERSION="$1"
    MEDORBITS_REQUIRED_VERSION="$2"

    case "$MEDORBITs_INSTALLED_VERSION" in
        ""|*[!0-9.]*)
            return 2
            ;;
    esac

    case "$MEDORBITs_REQUIRED_VERSION" in
        ""|*[!0-9.]*)
            return 2
            ;;
    esac

    MEDORBITS_OLD_IFS=$IFS
    IFS=.

    set -- $MEDORBITs_INSTALLED_VERSION
    MEDORBITs_INSTALLED_MAJOR="${1:-0}"
    MEDORBITs_INSTALLED_MINOR="${2:-0}"
    MEDORBITs_INSTALLED_PATCH="${3:-0}"

    IFS=.
    set -- $MEDORBITs_REQUIRED_VERSION
    MEDORBITs_REQUIRED_MAJOR="${1:-0}"
    MEDORBITs_REQUIRED_MINOR="${2:-0}"
    MEDORBITs_REQUIRED_PATCH="${3:-0}"

    IFS=$MEDORBITs_OLD_IFS

    # Reject versions with more than three components.
    case "$MEDORBITs_INSTALLED_VERSION" in
        *.*.*.*)
            return 2
            ;;
    esac

    case "$MEDORBITs_REQUIRED_VERSION" in
        *.*.*.*)
            return 2
            ;;
    esac

    # Validate numeric components.
    for MEDORBITs_PART in \
        "$MEDORBITs_INSTALLED_MAJOR" \
        "$MEDORBITs_INSTALLED_MINOR" \
        "$MEDORBITs_INSTALLED_PATCH" \
        "$MEDORBITs_REQUIRED_MAJOR" \
        "$MEDORBITs_REQUIRED_MINOR" \
        "$MEDORBITs_REQUIRED_PATCH"
    do
        case "$MEDORBITs_PART" in
            ""|*[!0-9]*)
                return 2
                ;;
        esac
    done

    # Normalize leading zeroes before shell arithmetic.
    MEDORBITs_INSTALLED_MAJOR=$(printf '%s' "$MEDORBITs_INSTALLED_MAJOR" | sed 's/^0*//')
    MEDORBITs_INSTALLED_MINOR=$(printf '%s' "$MEDORBITs_INSTALLED_MINOR" | sed 's/^0*//')
    MEDORBITs_INSTALLED_PATCH=$(printf '%s' "$MEDORBITs_INSTALLED_PATCH" | sed 's/^0*//')

    MEDORBITs_REQUIRED_MAJOR=$(printf '%s' "$MEDORBITs_REQUIRED_MAJOR" | sed 's/^0*//')
    MEDORBITs_REQUIRED_MINOR=$(printf '%s' "$MEDORBITs_REQUIRED_MINOR" | sed 's/^0*//')
    MEDORBITs_REQUIRED_PATCH=$(printf '%s' "$MEDORBITs_REQUIRED_PATCH" | sed 's/^0*//')

    MEDORBITs_INSTALLED_MAJOR="${MEDORBITs_INSTALLED_MAJOR:-0}"
    MEDORBITs_INSTALLED_MINOR="${MEDORBITs_INSTALLED_MINOR:-0}"
    MEDORBITs_INSTALLED_PATCH="${MEDORBITs_INSTALLED_PATCH:-0}"

    MEDORBITs_REQUIRED_MAJOR="${MEDORBITs_REQUIRED_MAJOR:-0}"
    MEDORBITs_REQUIRED_MINOR="${MEDORBITs_REQUIRED_MINOR:-0}"
    MEDORBITs_REQUIRED_PATCH="${MEDORBITs_REQUIRED_PATCH:-0}"

    if [ "$MEDORBITs_INSTALLED_MAJOR" -gt "$MEDORBITs_REQUIRED_MAJOR" ]; then
        return 0
    fi

    if [ "$MEDORBITs_INSTALLED_MAJOR" -lt "$MEDORBITs_REQUIRED_MAJOR" ]; then
        return 1
    fi

    if [ "$MEDORBITs_INSTALLED_MINOR" -gt "$MEDORBITs_REQUIRED_MINOR" ]; then
        return 0
    fi

    if [ "$MEDORBITs_INSTALLED_MINOR" -lt "$MEDORBITs_REQUIRED_MINOR" ]; then
        return 1
    fi

    if [ "$MEDORBITs_INSTALLED_PATCH" -ge "$MEDORBITs_REQUIRED_PATCH" ]; then
        return 0
    fi

    return 1
}

# ------------------------------------------------------------------------------
# Runtime version retrieval
# ------------------------------------------------------------------------------

medorbits_env_node_version() {
    medorbits_env_command_exists node || return 1

    node --version 2>/dev/null | sed 's/^v//'
}

medorbits_env_npm_version() {
    medorbits_env_command_exists npm || return 1

    npm --version 2>/dev/null
}

medorbits_env_python_version() {
    if medorbits_env_command_exists python3; then
        python3 --version 2>/dev/null |
            awk '{print $2}'
        return $?
    fi

    return 1
}

medorbits_env_git_version() {
    medorbits_env_command_exists git || return 1

    git --version 2>/dev/null |
        awk '{print $3}'
}

# ------------------------------------------------------------------------------
# Runtime validation
# ------------------------------------------------------------------------------

medorbits_env_check_node() {
    MEDORBITs_NODE_VERSION="$(medorbits_env_node_version)" || {
        medorbits_env_error "Node.js is not installed or unavailable."
        return 1
    }

    if medorbits_env_version_gte \
        "$MEDORBITs_NODE_VERSION" \
        "$MEDORBITs_ENV_MIN_NODE"
    then
        MEDORBITS_ENV_CHECKS=$((MEDORBITS_ENV_CHECKS + 1))
        medorbits_env_success "Node.js version requirement satisfied."
        return 0
    fi

    MEDORBITs_VERSION_STATUS=$?

    if [ "$MEDORBITs_VERSION_STATUS" -eq 2 ]; then
        medorbits_env_error "Unable to parse the installed Node.js version."
    else
        medorbits_env_error "Node.js $MEDORBITs_ENV_MIN_NODE or later is required."
    fi

    return 1
}

medorbits_env_check_npm() {
    MEDORBITs_NPM_VERSION="$(medorbits_env_npm_version)" || {
        medorbits_env_error "npm is not installed or unavailable."
        return 1
    }

    if medorbits_env_version_gte \
        "$MEDORBITs_NPM_VERSION" \
        "$MEDORBITs_ENV_MIN_NPM"
    then
        MEDORBITS_ENV_CHECKS=$((MEDORBITS_ENV_CHECKS + 1))
        medorbits_env_success "npm version requirement satisfied."
        return 0
    fi

    MEDORBITs_VERSION_STATUS=$?

    if [ "$MEDORBITs_VERSION_STATUS" -eq 2 ]; then
        medorbits_env_error "Unable to parse the installed npm version."
    else
        medorbits_env_error "npm $MEDORBITs_ENV_MIN_NPM or later is required."
    fi

    return 1
}

medorbits_env_check_python() {
    MEDORBITs_PYTHON_VERSION="$(medorbits_env_python_version)" || {
        medorbits_env_warning "Python 3 is unavailable; Python checks are skipped."
        return 0
    }

    if medorbits_env_version_gte \
        "$MEDORBITs_PYTHON_VERSION" \
        "$MEDORBITs_ENV_MIN_PYTHON"
    then
        MEDORBITS_ENV_CHECKS=$((MEDORBITS_ENV_CHECKS + 1))
        medorbits_env_success "Python version requirement satisfied."
        return 0
    fi

    MEDORBITs_VERSION_STATUS=$?

    if [ "$MEDORBITs_VERSION_STATUS" -eq 2 ]; then
        medorbits_env_error "Unable to parse the installed Python version."
    else
        medorbits_env_error "Python $MEDORBITs_ENV_MIN_PYTHON or later is required."
    fi

    return 1
}

medorbits_env_check_git() {
    MEDORBITs_GIT_VERSION="$(medorbits_env_git_version)" || {
        medorbits_env_error "Git is not installed or unavailable."
        return 1
    }

    if medorbits_env_version_gte "$MEDORBITs_GIT_VERSION" "2.30.0"; then
        MEDORBITS_ENV_CHECKS=$((MEDORBITS_ENV_CHECKS + 1))
        medorbits_env_success "Git version requirement satisfied."
        return 0
    fi

    MEDORBITs_VERSION_STATUS=$?

    if [ "$MEDORBITs_VERSION_STATUS" -eq 2 ]; then
        medorbits_env_error "Unable to parse the installed Git version."
    else
        medorbits_env_error "Git 2.30.0 or later is required."
    fi

    return 1
}

# ------------------------------------------------------------------------------
# Environment variable name validation
# ------------------------------------------------------------------------------

medorbits_env_valid_variable_name() {
    case "$1" in
        ""|[0-9]*|*[!A-Za-z0-9_]*)
            return 1
            ;;
        *)
            return 0
            ;;
    esac
}

# ------------------------------------------------------------------------------
# Environment variable presence checks
# ------------------------------------------------------------------------------

# Check whether a variable is set without printing its value.
medorbits_env_is_set() {
    MEDORBITs_VARIABLE_NAME="$1"

    medorbits_env_valid_variable_name "$MEDORBITs_VARIABLE_NAME" || {
        medorbits_env_error "Invalid environment variable name."
        return 1
    }

    eval 'MEDORBITs_VARIABLE_IS_SET=${'"$MEDORBITs_VARIABLE_NAME"'+yes}'

    [ "$MEDORBITs_VARIABLE_IS_SET" = "yes" ]
}

# Check whether a variable is set and non-empty.
medorbits_env_is_nonempty() {
    MEDORBITs_VARIABLE_NAME="$1"

    medorbits_env_valid_variable_name "$MEDORBITs_VARIABLE_NAME" || {
        medorbits_env_error "Invalid environment variable name."
        return 1
    }

    eval 'MEDORBITs_VARIABLE_VALUE=${'"$MEDORBITs_VARIABLE_NAME"'-}'

    [ -n "$MEDORBITs_VARIABLE_VALUE" ]
}

medorbits_env_require_variable() {
    MEDORBITs_VARIABLE_NAME="$1"

    if ! medorbits_env_valid_variable_name "$MEDORBITs_VARIABLE_NAME"; then
        medorbits_env_error "Invalid required environment variable name."
        return 1
    fi

    if ! medorbits_env_is_nonempty "$MEDORBITs_VARIABLE_NAME"; then
        medorbits_env_error "Required environment variable is missing or empty: $MEDORBITs_VARIABLE_NAME"
        return 1
    fi

    MEDORBITS_ENV_CHECKS=$((MEDORBITS_ENV_CHECKS + 1))
    medorbits_env_debug "Required variable is configured: $MEDORBITs_VARIABLE_NAME"

    return 0
}

# ------------------------------------------------------------------------------
# Environment example file validation
# ------------------------------------------------------------------------------

# Validate variable names in a .env.example file.
#
# This function:
#   - Does not execute the file.
#   - Does not expand variables.
#   - Does not evaluate shell expressions.
#   - Does not print assigned values.
#
medorbits_env_validate_example_file() {
    MEDORBITs_EXAMPLE_PATH="$1"

    [ -f "$MEDORBITs_EXAMPLE_PATH" ] || {
        medorbits_env_error "Environment example file is missing."
        return 1
    }

    if [ ! -r "$MEDORBITs_EXAMPLE_PATH" ]; then
        medorbits_env_error "Environment example file is not readable."
        return 1
    fi

    MEDORBITs_LINE_NUMBER=0
    MEDORBITs_INVALID_COUNT=0

    while IFS= read -r MEDORBITs_LINE || [ -n "$MEDORBITs_LINE" ]; do
        MEDORBITs_LINE_NUMBER=$((MEDORBITs_LINE_NUMBER + 1))

        case "$MEDORBITs_LINE" in
            ""|\#*)
                continue
                ;;
        esac

        MEDORBITs_KEY="${MEDORBITs_LINE%%=*}"

        # Remove an optional export prefix.
        case "$MEDORBITs_KEY" in
            export\ *)
                MEDORBITs_KEY="${MEDORBITs_KEY#export }"
                ;;
        esac

        if ! medorbits_env_valid_variable_name "$MEDORBITs_KEY"; then
            medorbits_env_error "Invalid variable name in environment example at line $MEDORBITs_LINE_NUMBER."
            MEDORBITs_INVALID_COUNT=$((MEDORBITs_INVALID_COUNT + 1))
            continue
        fi

        case "$MEDORBITs_LINE" in
            *=*)
                ;;
            *)
                medorbits_env_error "Environment example entry must use KEY=VALUE syntax at line $MEDORBITs_LINE_NUMBER."
                MEDORBITs_INVALID_COUNT=$((MEDORBITs_INVALID_COUNT + 1))
                ;;
        esac

    done < "$MEDORBITs_EXAMPLE_PATH"

    if [ "$MEDORBITs_INVALID_COUNT" -gt 0 ]; then
        return 1
    fi

    MEDORBITS_ENV_CHECKS=$((MEDORBITS_ENV_CHECKS + 1))
    medorbits_env_success "Environment example variable names are valid."

    return 0
}

# ------------------------------------------------------------------------------
# Production environment validation
# ------------------------------------------------------------------------------

medorbits_env_check_production_variables() {
    # These checks should only run in a production deployment environment.
    # Do not run them automatically in ordinary local Git hooks.

    medorbits_env_require_variable "DATABASE_URL" || return 1
    medorbits_env_require_variable "SESSION_SECRET" || return 1

    return 0
}

# ------------------------------------------------------------------------------
# Environment safety checks
# ------------------------------------------------------------------------------

medorbits_env_check_not_production() {
    case "${NODE_ENV:-development}" in
        production)
            medorbits_env_warning "Production environment detected."
            return 1
            ;;
        *)
            return 0
            ;;
    esac
}

medorbits_env_check_placeholder() {
    MEDORBITs_VARIABLE_NAME="$1"

    medorbits_env_valid_variable_name "$MEDORBITs_VARIABLE_NAME" || return 1

    eval 'MEDORBITs_VARIABLE_VALUE=${'"$MEDORBITs_VARIABLE_NAME"'-}'

    case "$MEDORBITs_VARIABLE_VALUE" in
        ""|*CHANGE_ME*|*REPLACE_ME*|*YOUR_SECRET*|*PLACEHOLDER*|*example*)
            medorbits_env_error "Environment variable contains an empty or placeholder value: $MEDORBITs_VARIABLE_NAME"
            return 1
            ;;
        *)
            return 0
            ;;
    esac
}

# ------------------------------------------------------------------------------
# Environment summary
# ------------------------------------------------------------------------------

medorbits_env_print_summary() {
    printf '\n'
    printf '%s\n' "----------------------------------------"
    printf '%s\n' "MedOrbits Environment Summary"
    printf '%s\n' "----------------------------------------"
    printf 'Checks:   %s\n' "$MEDORBITS_ENV_CHECKS"
    printf 'Warnings: %s\n' "$MEDORBITS_ENV_WARNINGS"
    printf 'Errors:   %s\n' "$MEDORBITS_ENV_ERRORS"
    printf '%s\n' "----------------------------------------"

    [ "$MEDORBITS_ENV_ERRORS" -eq 0 ]
}

# ------------------------------------------------------------------------------
# Full local development environment validation
# ------------------------------------------------------------------------------

medorbits_env_validate_development() {
    medorbits_env_initialize || return 1

    medorbits_env_info "Validating local development environment."

    medorbits_env_check_git || true
    medorbits_env_check_node || true
    medorbits_env_check_npm || true

    MEDORBITs_EXAMPLE_PATH="$MEDORBITS_ENV_ROOT/$MEDORBITS_ENV_EXAMPLE_FILE"

    if [ -f "$MEDORBITs_EXAMPLE_PATH" ]; then
        medorbits_env_validate_example_file "$MEDORBITs_EXAMPLE_PATH" || true
    else
        medorbits_env_warning "No .env.example file was found."
    fi

    medorbits_env_print_summary
}

# ------------------------------------------------------------------------------
# Initialization
# ------------------------------------------------------------------------------

# This library intentionally performs no automatic validation when sourced.
# Call medorbits_env_initialize() or a specific validation function explicitly.

return 0
