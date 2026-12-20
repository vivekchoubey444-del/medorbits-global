#!/usr/bin/env bash

# =============================================================================
# MEDORBITS LOCAL AGENT
# File: /local-agent/apply.sh
# Version: 1.0.0
#
# Purpose:
#   Safely invoke the Local Agent in apply mode.
#
# Runtime:
#   Bash 4+
#   Python 3.12+
#
# Usage:
#   bash local-agent/apply.sh
#   bash local-agent/apply.sh --yes
#   bash local-agent/apply.sh --force --yes
#   bash local-agent/apply.sh --allow-delete --yes
#
# Options:
#   --yes           Confirm planned operations.
#   --force         Allow replacement of existing files.
#   --allow-delete  Allow explicitly planned deletions.
#   --help          Display usage information.
#
# SAFETY:
#   - Always invokes the registered Python agent.
#   - Always enables explicit apply mode.
#   - Rejects unknown arguments.
#   - Does not execute arbitrary shell commands.
#   - Does not install dependencies.
#   - Does not perform Git operations.
#   - Does not independently modify repository files.
#   - Destructive permissions require explicit flags.
#   - Python agent remains responsible for operation validation.
# =============================================================================

set -Eeuo pipefail

# -----------------------------------------------------------------------------
# Configuration
# -----------------------------------------------------------------------------

readonly SCRIPT_DIR="$(
  cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &&
  pwd -P
)"

readonly REPOSITORY_ROOT="$(
  cd -- "$SCRIPT_DIR/.." &&
  pwd -P
)"

readonly AGENT_FILE="$SCRIPT_DIR/agent.py"

# -----------------------------------------------------------------------------
# Exit codes
# -----------------------------------------------------------------------------

readonly EXIT_SUCCESS=0
readonly EXIT_ERROR=1
readonly EXIT_INVALID_ARGUMENT=2
readonly EXIT_MISSING_DEPENDENCY=3

# -----------------------------------------------------------------------------
# Usage
# -----------------------------------------------------------------------------

usage() {
  cat <<'EOF'
MedOrbits Local Agent - Apply Runner

Usage:
  bash local-agent/apply.sh [options]

Options:
  --yes           Confirm planned operations.
  --force         Allow replacement of existing files.
  --allow-delete  Allow explicitly planned deletions.
  --help, -h      Display this help.

Examples:
  bash local-agent/apply.sh
  bash local-agent/apply.sh --yes
  bash local-agent/apply.sh --force --yes
  bash local-agent/apply.sh --allow-delete --yes

Safety:
  Apply mode is always enabled.
  Dry-run remains the default for the Python agent.
  Replacement and deletion require their respective explicit flags.
EOF
}

# -----------------------------------------------------------------------------
# Error reporting
# -----------------------------------------------------------------------------

error() {
  printf '[ERROR] %s\n' "$*" >&2
}

info() {
  printf '[INFO] %s\n' "$*"
}

# -----------------------------------------------------------------------------
# Argument validation
# -----------------------------------------------------------------------------

AGENT_ARGS=(start --apply)

HELP_REQUESTED=false

for argument in "$@"; do
  case "$argument" in
    --yes)
      AGENT_ARGS+=(--yes)
      ;;

    --force)
      AGENT_ARGS+=(--force)
      ;;

    --allow-delete)
      AGENT_ARGS+=(--allow-delete)
      ;;

    --help|-h)
      HELP_REQUESTED=true
      ;;

    *)
      error "Unsupported argument: $argument"
      usage >&2
      exit "$EXIT_INVALID_ARGUMENT"
      ;;
  esac
done

if [[ "$HELP_REQUESTED" == true ]]; then
  usage
  exit "$EXIT_SUCCESS"
fi

# -----------------------------------------------------------------------------
# Repository validation
# -----------------------------------------------------------------------------

if [[ ! -d "$REPOSITORY_ROOT" ]]; then
  error "Repository root is unavailable."
  exit "$EXIT_ERROR"
fi

if [[ ! -f "$AGENT_FILE" || -L "$AGENT_FILE" ]]; then
  error "Agent entry point is missing or is a symbolic link."
  exit "$EXIT_ERROR"
fi

# -----------------------------------------------------------------------------
# Python runtime detection
# -----------------------------------------------------------------------------

PYTHON_BIN=""

for candidate in python3 python; do
  if command -v "$candidate" >/dev/null 2>&1; then
    PYTHON_BIN="$(command -v "$candidate")"
    break
  fi
done

if [[ -z "$PYTHON_BIN" ]]; then
  error "Python 3.12 or later is required."
  exit "$EXIT_MISSING_DEPENDENCY"
fi

# -----------------------------------------------------------------------------
# Python version validation
# -----------------------------------------------------------------------------

if ! "$PYTHON_BIN" -c \
  'import sys; raise SystemExit(0 if sys.version_info >= (3, 12) else 1)' \
  >/dev/null 2>&1; then
  error "Python 3.12 or later is required."
  exit "$EXIT_MISSING_DEPENDENCY"
fi

# -----------------------------------------------------------------------------
# Agent execution
# -----------------------------------------------------------------------------

info "MedOrbits Local Agent apply runner"
info "Repository: $REPOSITORY_ROOT"
info "Python: $PYTHON_BIN"
info "Mode: Apply"

if [[ " ${AGENT_ARGS[*]} " == *" --force "* ]]; then
  info "Replacement permission: enabled"
fi

if [[ " ${AGENT_ARGS[*]} " == *" --allow-delete "* ]]; then
  info "Deletion permission: enabled"
fi

if [[ " ${AGENT_ARGS[*]} " != *" --yes "* ]]; then
  info "Confirmation: required by the agent"
fi

cd -- "$REPOSITORY_ROOT"

exec "$PYTHON_BIN" "$AGENT_FILE" "${AGENT_ARGS[@]}"