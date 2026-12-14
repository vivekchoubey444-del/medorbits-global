#!/usr/bin/env sh
# =============================================================================
# MEDORBITS -- ENVIRONMENT VALIDATION ENGINE
# File: .husky/scripts/lib/environment.sh
# Version: 2.0.0 | POSIX Shell | Node.js >= 22
#
# Compatibility:
#   Husky 9.x | Git >= 2.30 | npm >= 10.8 | Python >= 3.11 (optional)
#
# Features:
#   - Runtime and dependency validation.
#   - Numeric version comparison.
#   - Safe environment-variable inspection.
#   - .env.example validation without sourcing.
#   - Production configuration checks.
#   - Placeholder detection.
#   - Validation counters and summaries.
#
# Security:
#   Never source environment files.
#   Never print or log secret values.
#   Never modify existing environment variables.
#
# Dependencies: common.sh (optional), logging.sh (optional).
# Source only; never execute directly.
# =============================================================================

# 01. Prevent duplicate loading
if [ "${MEDORBITS_ENVIRONMENT_SH_LOADED:-0}" = "1" ]; then
    return 0
fi
MEDORBITS_ENVIRONMENT_SH_LOADED=1

# 02. Configuration
MEDORBITS_ENV_MIN_NODE="${MEDORBITS_ENV_MIN_NODE:-22.0.0}"
MEDORBITS_ENV_MIN_NPM="${MEDORBITS_ENV_MIN_NPM:-10.8.0}"
MEDORBITS_ENV_MIN_PYTHON="${MEDORBITS_ENV_MIN_PYTHON:-3.11.0}"
MEDORBITS_ENV_MIN_GIT="${MEDORBITS_ENV_MIN_GIT:-2.30.0}"

MEDORBITS_ENV_EXAMPLE_FILE="${MEDORBITS_ENV_EXAMPLE_FILE:-.env.example}"

MEDORBITS_ENV_ERRORS=0
MEDORBITS_ENV_WARNINGS=0
MEDORBITS_ENV_CHECKS=0
MEDORBITS_ENV_ROOT="${MEDORBITS_ROOT:-}"

# 03. Output and counters
medorbits_env_info() {
    printf '[MedOrbits Environment] INFO: %s\n' "$*"
}

medorbits_env_success() {
    printf '[MedOrbits Environment] OK: %s\n' "$*"
}

medorbits_env_warning() {
    MEDORBITS_ENV_WARNINGS=$((MEDORBITS_ENV_WARNINGS + 1))
    printf '[MedOrbits Environment] WARNING: %s\n' "$*" >&2

    if command -v medorbits_log_warning >/dev/null 2>&1; then
        medorbits_log_warning "$*"
    fi
}

medorbits_env_error() {
    MEDORBITS_ENV_ERRORS=$((MEDORBITS_ENV_ERRORS + 1))
    printf '[MedOrbits Environment] ERROR: %s\n' "$*" >&2

    if command -v medorbits_log_error >/dev/null 2>&1; then
        medorbits_log_error "$*"
    fi
}

medorbits_env_debug() {
    [ "${MEDORBITS_HOOK_VERBOSE:-0}" = "1" ] || return 0
    printf '[MedOrbits Environment] DEBUG: %s\n' "$*" >&2
}

medorbits_env_record_check() {
    MEDORBITS_ENV_CHECKS=$((MEDORBITS_ENV_CHECKS + 1))
}

# 04. Command discovery
medorbits_env_command_exists() {
    command -v "$1" >/dev/null 2>&1
}

medorbits_env_require_command() {
    medorbits_env_command_exists "$1" || {
        medorbits_env_error "Required command unavailable: $1"
        return 1
    }
}

# 05. Repository discovery
medorbits_env_find_root() {
    if [ -n "$MEDORBITS_ENV_ROOT" ] &&
       [ -d "$MEDORBITS_ENV_ROOT" ]; then
        (
            CDPATH=
            cd "$MEDORBITS_ENV_ROOT" 2>/dev/null && pwd -P
        )
        return $?
    fi

    medorbits_env_command_exists git || return 1
    git rev-parse --show-toplevel 2>/dev/null
}

medorbits_env_initialize() {
    MEDORBITS_ENV_ROOT=$(medorbits_env_find_root) || {
        medorbits_env_error "Unable to determine repository root."
        return 1
    }

    [ -d "$MEDORBITS_ENV_ROOT" ] || {
        medorbits_env_error "Repository root is invalid."
        return 1
    }

    medorbits_env_debug "Environment validation initialized."
    return 0
}

# =============================================================================
# 06. PORTABLE VERSION COMPARISON
# =============================================================================

# Returns:
#   0 = Installed version >= required version
#   1 = Installed version < required version
#   2 = Invalid version input
#
# Accepts one to three numeric components.
# Examples: 22, 22.1, 22.1.0

medorbits_env_version_gte() {
    INSTALLED="$1"
    REQUIRED="$2"

    for VERSION in "$INSTALLED" "$REQUIRED"; do
        case "$VERSION" in
            ""|*[!0-9.]*|.*|*.|*..*|*.*.*.*)
                return 2
                ;;
        esac
    done

    OLD_IFS=$IFS
    IFS=.

    set -- $INSTALLED
    I_MAJOR=${1:-0}
    I_MINOR=${2:-0}
    I_PATCH=${3:-0}

    set -- $REQUIRED
    R_MAJOR=${1:-0}
    R_MINOR=${2:-0}
    R_PATCH=${3:-0}

    IFS=$OLD_IFS

    for PART in "$I_MAJOR" "$I_MINOR" "$I_PATCH" \
                "$R_MAJOR" "$R_MINOR" "$R_PATCH"; do
        case "$PART" in
            ""|*[!0-9]*)
                return 2
                ;;
        esac
    done

    # Remove leading zeroes without arithmetic overflow.
    normalize_version_part() {
        VALUE=$(printf '%s' "$1" | sed 's/^0*//')
        printf '%s\n' "${VALUE:-0}"
    }

    I_MAJOR=$(normalize_version_part "$I_MAJOR")
    I_MINOR=$(normalize_version_part "$I_MINOR")
    I_PATCH=$(normalize_version_part "$I_PATCH")

    R_MAJOR=$(normalize_version_part "$R_MAJOR")
    R_MINOR=$(normalize_version_part "$R_MINOR")
    R_PATCH=$(normalize_version_part "$R_PATCH")

    for PART in \
        "$I_MAJOR:$R_MAJOR" \
        "$I_MINOR:$R_MINOR" \
        "$I_PATCH:$R_PATCH"; do

        LEFT=${PART%%:*}
        RIGHT=${PART#*:}

        if [ "${#LEFT}" -gt "${#RIGHT}" ]; then
            return 0
        elif [ "${#LEFT}" -lt "${#RIGHT}" ]; then
            return 1
        elif [ "$LEFT" != "$RIGHT" ]; then
            if [ "$LEFT" \> "$RIGHT" ]; then
                return 0
            fi
            return 1
        fi
    done

    return 0
}

# =============================================================================
# 07. RUNTIME VERSION RETRIEVAL
# =============================================================================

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
        python3 --version 2>/dev/null | awk '{print $2}'
    elif medorbits_env_command_exists python; then
        python --version 2>/dev/null | awk '{print $2}'
    else
        return 1
    fi
}

medorbits_env_git_version() {
    medorbits_env_command_exists git || return 1

    git --version 2>/dev/null |
        awk '{print $3}' |
        sed 's/[^0-9.].*$//'
}

# =============================================================================
# 08. GENERIC VERSION VALIDATION
# =============================================================================

medorbits_env_check_version() {
    RUNTIME="$1"
    INSTALLED="$2"
    REQUIRED="$3"

    if medorbits_env_version_gte "$INSTALLED" "$REQUIRED"; then
        medorbits_env_record_check
        medorbits_env_success "$RUNTIME version requirement satisfied: $INSTALLED"
        return 0
    else
        VERSION_STATUS=$?
    fi

    if [ "$VERSION_STATUS" -eq 2 ]; then
        medorbits_env_error "Unable to parse $RUNTIME version."
    else
        medorbits_env_error "$RUNTIME $REQUIRED or later is required."
    fi

    return 1
}

# =============================================================================
# 09. RUNTIME VALIDATION
# =============================================================================

medorbits_env_check_node() {
    VERSION=$(medorbits_env_node_version) || {
        medorbits_env_error "Node.js is unavailable."
        return 1
    }

    medorbits_env_check_version \
        "Node.js" "$VERSION" "$MEDORBITS_ENV_MIN_NODE"
}

medorbits_env_check_npm() {
    VERSION=$(medorbits_env_npm_version) || {
        medorbits_env_error "npm is unavailable."
        return 1
    }

    medorbits_env_check_version \
        "npm" "$VERSION" "$MEDORBITS_ENV_MIN_NPM"
}

medorbits_env_check_python() {
    VERSION=$(medorbits_env_python_version) || {
        medorbits_env_warning "Python is unavailable; Python checks skipped."
        return 0
    }

    medorbits_env_check_version \
        "Python" "$VERSION" "$MEDORBITS_ENV_MIN_PYTHON"
}

medorbits_env_check_git() {
    VERSION=$(medorbits_env_git_version) || {
        medorbits_env_error "Git is unavailable."
        return 1
    }

    medorbits_env_check_version \
        "Git" "$VERSION" "$MEDORBITS_ENV_MIN_GIT"
}

# =============================================================================
# 10. ENVIRONMENT VARIABLE VALIDATION
# =============================================================================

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

# Read a variable indirectly only after validating its name.
# The restricted identifier prevents shell-code injection.
medorbits_env_get_variable() {
    VARIABLE_NAME="$1"

    medorbits_env_valid_variable_name "$VARIABLE_NAME" || return 2

    eval 'VARIABLE_VALUE=${'"$VARIABLE_NAME"'-}'

    printf '%s' "$VARIABLE_VALUE"
}

medorbits_env_is_set() {
    VARIABLE_NAME="$1"

    medorbits_env_valid_variable_name "$VARIABLE_NAME" || {
        medorbits_env_error "Invalid environment variable name."
        return 1
    }

    eval '[ "${'"$VARIABLE_NAME"'+set}" = set ]'
}

medorbits_env_is_nonempty() {
    VARIABLE_NAME="$1"

    medorbits_env_valid_variable_name "$VARIABLE_NAME" || {
        medorbits_env_error "Invalid environment variable name."
        return 1
    }

    eval '[ -n "${'"$VARIABLE_NAME"'-}" ]'
}

medorbits_env_require_variable() {
    VARIABLE_NAME="$1"

    medorbits_env_valid_variable_name "$VARIABLE_NAME" || {
        medorbits_env_error "Invalid required variable name."
        return 1
    }

    if ! medorbits_env_is_nonempty "$VARIABLE_NAME"; then
        medorbits_env_error \
            "Required environment variable is missing or empty: $VARIABLE_NAME"
        return 1
    fi

    medorbits_env_record_check
    medorbits_env_debug "Required variable is configured: $VARIABLE_NAME"
    return 0
}

# =============================================================================
# 11. ENVIRONMENT EXAMPLE FILE VALIDATION
# =============================================================================

# Validates KEY=VALUE structure without executing or sourcing the file.
# Assigned values are never displayed.

medorbits_env_validate_example_file() {
    EXAMPLE_FILE="$1"

    [ -f "$EXAMPLE_FILE" ] || {
        medorbits_env_error "Environment example file is missing."
        return 1
    }

    [ -r "$EXAMPLE_FILE" ] || {
        medorbits_env_error "Environment example file is unreadable."
        return 1
    }

    LINE_NUMBER=0
    INVALID_COUNT=0

    while IFS= read -r LINE || [ -n "$LINE" ]; do
        LINE_NUMBER=$((LINE_NUMBER + 1))

        # Ignore blank lines and comments.
        case "$LINE" in
            ""|[[:space:]]*|#*)
                case "$LINE" in
                    *=*) ;;
                    *) continue ;;
                esac
                ;;
        esac

        # Extract key without exposing its value.
        case "$LINE" in
            *=*) KEY=${LINE%%=*} ;;
            *)
                medorbits_env_error \
                    "Invalid environment entry at line $LINE_NUMBER."
                INVALID_COUNT=$((INVALID_COUNT + 1))
                continue
                ;;
        esac

        case "$KEY" in
            "export "*)
                KEY=${KEY#export }
                ;;
        esac

        if ! medorbits_env_valid_variable_name "$KEY"; then
            medorbits_env_error \
                "Invalid environment variable name at line $LINE_NUMBER."
            INVALID_COUNT=$((INVALID_COUNT + 1))
        fi

    done < "$EXAMPLE_FILE"

    if [ "$INVALID_COUNT" -gt 0 ]; then
        return 1
    fi

    medorbits_env_record_check
    medorbits_env_success "Environment example structure validated."
    return 0
}

# =============================================================================
# 12. PRODUCTION ENVIRONMENT VALIDATION
# =============================================================================

# Call explicitly in deployment validation.
# Do not run automatically in ordinary local Git hooks.

medorbits_env_check_production_variables() {
    medorbits_env_require_variable "DATABASE_URL" || return 1
    medorbits_env_require_variable "SESSION_SECRET" || return 1
    return 0
}

# =============================================================================
# 13. ENVIRONMENT SAFETY CHECKS
# =============================================================================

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
    VARIABLE_NAME="$1"

    medorbits_env_valid_variable_name "$VARIABLE_NAME" || {
        medorbits_env_error "Invalid variable name."
        return 1
    }

    VALUE=$(medorbits_env_get_variable "$VARIABLE_NAME") || {
        medorbits_env_error "Unable to inspect environment variable."
        return 1
    }

    case "$VALUE" in
        ""|*CHANGE_ME*|*REPLACE_ME*|*YOUR_SECRET*|*PLACEHOLDER*|*example*)
            medorbits_env_error \
                "Empty or placeholder value detected: $VARIABLE_NAME"
            return 1
            ;;
        *)
            medorbits_env_record_check
            return 0
            ;;
    esac
}

# =============================================================================
# 14. COMPLETE DEVELOPMENT VALIDATION
# =============================================================================

medorbits_env_validate_development() {
    medorbits_env_initialize || return 1

    medorbits_env_info "Validating development environment."

    medorbits_env_check_git || :
    medorbits_env_check_node || :
    medorbits_env_check_npm || :

    EXAMPLE_PATH="$MEDORBITS_ENV_ROOT/$MEDORBITS_ENV_EXAMPLE_FILE"

    if [ -f "$EXAMPLE_PATH" ]; then
        medorbits_env_validate_example_file "$EXAMPLE_PATH" || :
    else
        medorbits_env_warning "Environment example file not found."
    fi

    medorbits_env_print_summary
}

# =============================================================================
# 15. VALIDATION SUMMARY
# =============================================================================

medorbits_env_print_summary() {
    printf '\n----------------------------------------\n'
    printf '%s\n' "MedOrbits Environment Summary"
    printf 'Checks:   %s\n' "$MEDORBITS_ENV_CHECKS"
    printf 'Warnings: %s\n' "$MEDORBITS_ENV_WARNINGS"
    printf 'Errors:   %s\n' "$MEDORBITS_ENV_ERRORS"
    printf '%s\n' "----------------------------------------"

    [ "$MEDORBITS_ENV_ERRORS" -eq 0 ]
}

# =============================================================================
# 16. INITIALIZATION
# =============================================================================

# No automatic validation occurs when this library is sourced.
# Call the required functions explicitly.

return 0

# =============================================================================
# END OF MEDORBITS ENVIRONMENT VALIDATION ENGINE
# =============================================================================