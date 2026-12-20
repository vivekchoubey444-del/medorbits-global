#!/usr/bin/env bash

# =============================================================================
# MEDORBITS LOCAL AGENT
# File: /local-agent/run-repository.sh
# Version: 1.0.0
#
# Purpose:
#     Run repository management workflows through the registered Python agent.
#
# Runtime:
#     Bash 4+
#     Python 3.12+
#
# COMMANDS
#     status
#     validate
#     inventory
#     plan
#     start
#
# OPTIONS
#     --apply
#     --yes
#     --force
#     --allow-delete
#     --help
#
# SECURITY
#     - Uses a fixed Python agent entry point.
#     - Rejects unsupported commands and arguments.
#     - Does not execute arbitrary shell commands.
#     - Does not install dependencies.
#     - Does not perform Git operations.
#     - Does not access the network.
#     - Does not independently modify repository files.
#     - Destructive permissions require explicit authorization.
#     - Python agent remains responsible for workflow validation.
# =============================================================================

set -Eeuo pipefail

# -----------------------------------------------------------------------------
# Paths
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
# Output helpers
# -----------------------------------------------------------------------------

info() {
  printf '[INFO] %s\n' "$*"
}

error() {
  printf '[ERROR] %s\n' "$*" >&2
}

usage() {
  cat <<'EOF'
MedOrbits Local Agent - Repository Runner

Usage:
  bash local-agent/run-repository.sh COMMAND [options]

Commands:
  status       Display agent status.
  validate     Validate repository structure and configuration.
  inventory    Generate repository inventory.
  plan         Inspect the planned workflow.
  start        Run the registered workflow.

Options:
  --apply         Enable application mode.
  --yes           Confirm planned operations.
  --force         Allow replacement of existing files.
  --allow-delete  Allow explicitly planned deletions.
  --help, -h      Display this help.

Examples:
  bash local-agent/run-repository.sh status
  bash local-agent/run-repository.sh validate
  bash local-agent/run-repository.sh inventory
  bash local-agent/run-repository.sh plan
  bash local-agent/run-repository.sh start
  bash local-agent/run-repository.sh start --apply
  bash local-agent/run-repository.sh start --apply --yes
  bash local-agent/run-repository.sh start --apply --force --yes
  bash local-agent/run-repository.sh start --apply --allow-delete --yes

Safety:
  - Dry-run is the default.
  - --yes does not independently enable apply mode.
  - --force does not authorize deletion.
  - Deletion requires --allow-delete.
  - The Python agent validates every planned operation.
EOF
}

# -----------------------------------------------------------------------------
# Command validation
# -----------------------------------------------------------------------------

if [[ ! -d "$REPOSITORY_ROOT" ]]; then
  error "Repository root is unavailable."
  exit "$EXIT_ERROR"
fi

if [[ ! -f "$AGENT_FILE" || -L "$AGENT_FILE" ]]; then
  error "Agent entry point is missing or is a symbolic link."
  exit "$EXIT_ERROR"
fi

if [[ $# -eq 0 ]]; then
  usage >&2
  exit "$EXIT_INVALID_ARGUMENT"
fi

COMMAND="$1"
shift

case "$COMMAND" in
  status|validate|inventory|plan|start)
    ;;
  --help|-h)
    usage
    exit "$EXIT_SUCCESS"
    ;;
  *)
    error "Unsupported command: $COMMAND"
    usage >&2
    exit "$EXIT_INVALID_ARGUMENT"
    ;;
esac

# -----------------------------------------------------------------------------
# Argument validation
# -----------------------------------------------------------------------------

AGENT_ARGS=("$COMMAND")
HELP_REQUESTED=false

while [[ $# -gt 0 ]]; do
  argument="$1"
  shift

  case "$argument" in
    --apply)
      AGENT_ARGS+=(--apply)
      ;;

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
# Command-specific safety validation
# -----------------------------------------------------------------------------

for option in "${AGENT_ARGS[@]:1}"; do
  case "$option" in
    --apply|--yes|--force|--allow-delete)
      if [[ "$COMMAND" != "start" ]]; then
        error "Option $option is only supported with the start command."
        exit "$EXIT_INVALID_ARGUMENT"
      fi
      ;;
  esac
done

has_apply=false
has_yes=false
has_force=false
has_delete=false

for option in "${AGENT_ARGS[@]:1}"; do
  case "$option" in
    --apply) has_apply=true ;;
    --yes) has_yes=true ;;
    --force) has_force=true ;;
    --allow-delete) has_delete=true ;;
  esac
done

if [[ "$has_yes" == true && "$has_apply" != true ]]; then
  error "--yes requires --apply."
  exit "$EXIT_INVALID_ARGUMENT"
fi

if [[ "$has_force" == true && "$has_apply" != true ]]; then
  error "--force requires --apply."
  exit "$EXIT_INVALID_ARGUMENT"
fi

if [[ "$has_delete" == true && "$has_apply" != true ]]; then
  error "--allow-delete requires --apply."
  exit "$EXIT_INVALID_ARGUMENT"
fi

if [[ "$has_delete" == true && "$has_yes" != true ]]; then
  error "--allow-delete requires explicit --yes confirmation."
  exit "$EXIT_INVALID_ARGUMENT"
fi

if [[ "$has_force" == true && "$has_yes" != true ]]; then
  error "--force requires explicit --yes confirmation."
  exit "$EXIT_INVALID_ARGUMENT"
fi

# -----------------------------------------------------------------------------
# Python runtime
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

if ! "$PYTHON_BIN" -c \
  'import sys; raise SystemExit(0 if sys.version_info >= (3, 12) else 1)' \
  >/dev/null 2>&1; then
  error "Python 3.12 or later is required."
  exit "$EXIT_MISSING_DEPENDENCY"
fi

# -----------------------------------------------------------------------------
# Agent execution
# -----------------------------------------------------------------------------

info "MedOrbits Local Agent"
info "Repository: $REPOSITORY_ROOT"
info "Command: $COMMAND"
info "Python: $PYTHON_BIN"

if [[ "$has_apply" == true ]]; then
  info "Execution mode: APPLY"
else
  info "Execution mode: DRY-RUN / READ-ONLY"
fi

if [[ "$has_force" == true ]]; then
  info "Replacement permission: enabled"
fi

if [[ "$has_delete" == true ]]; then
  info "Deletion permission: enabled"
fi

cd -- "$REPOSITORY_ROOT"

exec "$PYTHON_BIN" "$AGENT_FILE" "${AGENT_ARGS[@]}"