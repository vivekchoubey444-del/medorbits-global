#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# File: shell/functions/logging.sh
# Version: 3.1.0
#
# PURPOSE
#   Centralized logging and diagnostic functions.
# =============================================================================

# ---------------------------------------------------------------------------
# ROOT INITIALIZATION
# ---------------------------------------------------------------------------

if [[ -z "${MEDORBITS_ROOT:-}" ]]; then
    MEDORBITS_ROOT="$(
        git rev-parse --show-toplevel 2>/dev/null ||
        pwd
    )"
fi

export MEDORBITS_ROOT

# ---------------------------------------------------------------------------
# LOAD GUARD
# ---------------------------------------------------------------------------

if [[ "${MEDORBITS_LOGGING_LOADED:-0}" == "1" ]]; then
    return 0
fi

MEDORBITS_LOGGING_LOADED=1

# ---------------------------------------------------------------------------
# CONFIGURATION
# ---------------------------------------------------------------------------

MO_LOG_VERSION="3.1.0"

MO_LOG_DIR="${MEDORBITS_LOG_DIR:-${MEDORBITS_ROOT}/.medorbits-local-agent/logs}"

MO_LOG_FILE="${MO_LOG_FILE:-${MO_LOG_DIR}/application.log}"
MO_LOG_JSONL="${MO_LOG_JSONL:-${MO_LOG_DIR}/application.log.jsonl}"
MO_LOG_ERROR_FILE="${MO_LOG_ERROR_FILE:-${MO_LOG_DIR}/error.log}"
MO_LOG_WARNING_FILE="${MO_LOG_WARNING_FILE:-${MO_LOG_DIR}/warning.log}"

MO_LOG_LEVEL="${MEDORBITS_LOG_LEVEL:-INFO}"
MO_LOG_CONSOLE="${MEDORBITS_LOG_CONSOLE:-1}"
MO_LOG_FILE_ENABLED="${MEDORBITS_LOG_FILE_ENABLED:-1}"
MO_LOG_JSON_ENABLED="${MEDORBITS_LOG_JSON_ENABLED:-1}"
MO_LOG_COLOR="${MEDORBITS_LOG_COLOR:-auto}"

MO_LOG_MAX_SIZE="${MEDORBITS_LOG_MAX_SIZE:-10485760}"
MO_LOG_ROTATIONS="${MEDORBITS_LOG_ROTATIONS:-5}"

MO_LOG_COMPONENT="${MEDORBITS_LOG_COMPONENT:-MEDORBITS}"
MO_LOG_SESSION="${MEDORBITS_LOG_SESSION:-$$}"

MO_LOG_ERRORS=0
MO_LOG_WARNINGS=0
