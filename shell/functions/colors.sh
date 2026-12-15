#!/usr/bin/env sh
# =============================================================================
# MEDORBITS TERMINAL COLOR FUNCTIONS
# File: shell/functions/colors.sh
# Version: 1.0.0
# Project: MedOrbits 3.0.8
# Runtime: POSIX sh
#
# Usage:
#   . "$MEDORBITS_PROJECT_ROOT/shell/functions/colors.sh"
#
# Configuration:
#   MEDORBITS_SHELL_COLOR=auto|always|never
# =============================================================================

# =============================================================================
# INITIALIZATION GUARD
# =============================================================================

if [ "${MEDORBITS_COLORS_LOADED:-false}" = "true" ]; then
  return 0 2>/dev/null || exit 0
fi

# =============================================================================
# COLOR CONFIGURATION
# =============================================================================

MEDORBITS_COLOR_MODE="${MEDORBITS_SHELL_COLOR:-auto}"
MEDORBITS_COLOR_ENABLED=false

# Respect NO_COLOR: https://no-color.org/
if [ -n "${NO_COLOR:-}" ]; then
  MEDORBITS_COLOR_MODE="never"
fi

case "$MEDORBITS_COLOR_MODE" in
  always)
    MEDORBITS_COLOR_ENABLED=true
    ;;
  never)
    MEDORBITS_COLOR_ENABLED=false
    ;;
  auto)
    if [ -t 1 ] && [ -z "${TERM:-}" ]; then
      MEDORBITS_COLOR_ENABLED=false
    elif [ -t 1 ] && [ "${TERM:-dumb}" != "dumb" ]; then
      MEDORBITS_COLOR_ENABLED=true
    else
      MEDORBITS_COLOR_ENABLED=false
    fi
    ;;
  *)
    printf '[WARN] Invalid MEDORBITS_SHELL_COLOR value: %s. Colors disabled.\n' \
      "$MEDORBITS_COLOR_MODE" >&2
    MEDORBITS_COLOR_ENABLED=false
    ;;
esac

# =============================================================================
# ANSI COLOR CODES
# =============================================================================

MEDORBITS_ANSI_RESET=''
MEDORBITS_ANSI_BOLD=''
MEDORBITS_ANSI_DIM=''
MEDORBITS_ANSI_ITALIC=''
MEDORBITS_ANSI_UNDERLINE=''
MEDORBITS_ANSI_BLINK=''
MEDORBITS_ANSI_REVERSE=''

MEDORBITS_ANSI_BLACK=''
MEDORBITS_ANSI_RED=''
MEDORBITS_ANSI_GREEN=''
MEDORBITS_ANSI_YELLOW=''
MEDORBITS_ANSI_BLUE=''
MEDORBITS_ANSI_MAGENTA=''
MEDORBITS_ANSI_CYAN=''
MEDORBITS_ANSI_WHITE=''

MEDORBITS_ANSI_BRIGHT_BLACK=''
MEDORBITS_ANSI_BRIGHT_RED=''
MEDORBITS_ANSI_BRIGHT_GREEN=''
MEDORBITS_ANSI_BRIGHT_YELLOW=''
MEDORBITS_ANSI_BRIGHT_BLUE=''
MEDORBITS_ANSI_BRIGHT_MAGENTA=''
MEDORBITS_ANSI_BRIGHT_CYAN=''
MEDORBITS_ANSI_BRIGHT_WHITE=''

MEDORBITS_ANSI_BG_BLACK=''
MEDORBITS_ANSI_BG_RED=''
MEDORBITS_ANSI_BG_GREEN=''
MEDORBITS_ANSI_BG_YELLOW=''
MEDORBITS_ANSI_BG_BLUE=''
MEDORBITS_ANSI_BG_MAGENTA=''
MEDORBITS_ANSI_BG_CYAN=''
MEDORBITS_ANSI_BG_WHITE=''

# =============================================================================
# INITIALIZE ANSI CODES
# =============================================================================

if [ "$MEDORBITS_COLOR_ENABLED" = "true" ]; then
  MEDORBITS_ANSI_RESET=$(printf '\033[0m')
  MEDORBITS_ANSI_BOLD=$(printf '\033[1m')
  MEDORBITS_ANSI_DIM=$(printf '\033[2m')
  MEDORBITS_ANSI_ITALIC=$(printf '\033[3m')
  MEDORBITS_ANSI_UNDERLINE=$(printf '\033[4m')
  MEDORBITS_ANSI_BLINK=$(printf '\033[5m')
  MEDORBITS_ANSI_REVERSE=$(printf '\033[7m')

  MEDORBITS_ANSI_BLACK=$(printf '\033[30m')
  MEDORBITS_ANSI_RED=$(printf '\033[31m')
  MEDORBITS_ANSI_GREEN=$(printf '\033[32m')
  MEDORBITS_ANSI_YELLOW=$(printf '\033[33m')
  MEDORBITS_ANSI_BLUE=$(printf '\033[34m')
  MEDORBITS_ANSI_MAGENTA=$(printf '\033[35m')
  MEDORBITS_ANSI_CYAN=$(printf '\033[36m')
  MEDORBITS_ANSI_WHITE=$(printf '\033[37m')

  MEDORBITS_ANSI_BRIGHT_BLACK=$(printf '\033[90m')
  MEDORBITS_ANSI_BRIGHT_RED=$(printf '\033[91m')
  MEDORBITS_ANSI_BRIGHT_GREEN=$(printf '\033[92m')
  MEDORBITS_ANSI_BRIGHT_YELLOW=$(printf '\033[93m')
  MEDORBITS_ANSI_BRIGHT_BLUE=$(printf '\033[94m')
  MEDORBITS_ANSI_BRIGHT_MAGENTA=$(printf '\033[95m')
  MEDORBITS_ANSI_BRIGHT_CYAN=$(printf '\033[96m')
  MEDORBITS_ANSI_BRIGHT_WHITE=$(printf '\033[97m')

  MEDORBITS_ANSI_BG_BLACK=$(printf '\033[40m')
  MEDORBITS_ANSI_BG_RED=$(printf '\033[41m')
  MEDORBITS_ANSI_BG_GREEN=$(printf '\033[42m')
  MEDORBITS_ANSI_BG_YELLOW=$(printf '\033[43m')
  MEDORBITS_ANSI_BG_BLUE=$(printf '\033[44m')
  MEDORBITS_ANSI_BG_MAGENTA=$(printf '\033[45m')
  MEDORBITS_ANSI_BG_CYAN=$(printf '\033[46m')
  MEDORBITS_ANSI_BG_WHITE=$(printf '\033[47m')
fi

# =============================================================================
# CORE COLOR FUNCTIONS
# =============================================================================

medorbits_color_print() {
  COLOR_NAME="$1"
  shift

  case "$COLOR_NAME" in
    reset) COLOR_CODE="$MEDORBITS_ANSI_RESET" ;;
    bold) COLOR_CODE="$MEDORBITS_ANSI_BOLD" ;;
    dim) COLOR_CODE="$MEDORBITS_ANSI_DIM" ;;
    italic) COLOR_CODE="$MEDORBITS_ANSI_ITALIC" ;;
    underline) COLOR_CODE="$MEDORBITS_ANSI_UNDERLINE" ;;
    reverse) COLOR_CODE="$MEDORBITS_ANSI_REVERSE" ;;
    black) COLOR_CODE="$MEDORBITS_ANSI_BLACK" ;;
    red) COLOR_CODE="$MEDORBITS_ANSI_RED" ;;
    green) COLOR_CODE="$MEDORBITS_ANSI_GREEN" ;;
    yellow) COLOR_CODE="$MEDORBITS_ANSI_YELLOW" ;;
    blue) COLOR_CODE="$MEDORBITS_ANSI_BLUE" ;;
    magenta) COLOR_CODE="$MEDORBITS_ANSI_MAGENTA" ;;
    cyan) COLOR_CODE="$MEDORBITS_ANSI_CYAN" ;;
    white) COLOR_CODE="$MEDORBITS_ANSI_WHITE" ;;
    bright-red) COLOR_CODE="$MEDORBITS_ANSI_BRIGHT_RED" ;;
    bright-green) COLOR_CODE="$MEDORBITS_ANSI_BRIGHT_GREEN" ;;
    bright-yellow) COLOR_CODE="$MEDORBITS_ANSI_BRIGHT_YELLOW" ;;
    bright-blue) COLOR_CODE="$MEDORBITS_ANSI_BRIGHT_BLUE" ;;
    bright-cyan) COLOR_CODE="$MEDORBITS_ANSI_BRIGHT_CYAN" ;;
    bright-magenta) COLOR_CODE="$MEDORBITS_ANSI_BRIGHT_MAGENTA" ;;
    *) return 2 ;;
  esac

  printf '%s' "$COLOR_CODE"
  if [ "$#" -gt 0 ]; then
    printf '%s' "$*"
  fi

  if [ "$COLOR_NAME" != "reset" ] && [ -n "$COLOR_CODE" ]; then
    printf '%s' "$MEDORBITS_ANSI_RESET"
  fi
}

# =============================================================================
# TEXT FORMATTING FUNCTIONS
# =============================================================================

medorbits_color_red() {
  medorbits_color_print red "$*"
}

medorbits_color_green() {
  medorbits_color_print green "$*"
}

medorbits_color_yellow() {
  medorbits_color_print yellow "$*"
}

medorbits_color_blue() {
  medorbits_color_print blue "$*"
}

medorbits_color_magenta() {
  medorbits_color_print magenta "$*"
}

medorbits_color_cyan() {
  medorbits_color_print cyan "$*"
}

medorbits_color_bold() {
  medorbits_color_print bold "$*"
}

medorbits_color_dim() {
  medorbits_color_print dim "$*"
}

medorbits_color_underline() {
  medorbits_color_print underline "$*"
}

medorbits_color_bright_red() {
  medorbits_color_print bright-red "$*"
}

medorbits_color_bright_green() {
  medorbits_color_print bright-green "$*"
}

medorbits_color_bright_yellow() {
  medorbits_color_print bright-yellow "$*"
}

# =============================================================================
# SEMANTIC STATUS COLORS
# =============================================================================

medorbits_color_success() {
  medorbits_color_green "$*"
}

medorbits_color_error() {
  medorbits_color_red "$*"
}

medorbits_color_warning() {
  medorbits_color_yellow "$*"
}

medorbits_color_info() {
  medorbits_color_cyan "$*"
}

medorbits_color_debug() {
  medorbits_color_dim "$*"
}

medorbits_color_heading() {
  medorbits_color_bold "$*"
}

# =============================================================================
# STATUS LABELS
# =============================================================================

medorbits_status_label() {
  STATUS_TYPE="$1"
  shift

  case "$STATUS_TYPE" in
    success)
      STATUS_LABEL="$(medorbits_color_success '[PASS]')"
      ;;
    error)
      STATUS_LABEL="$(medorbits_color_error '[FAIL]')"
      ;;
    warning)
      STATUS_LABEL="$(medorbits_color_warning '[WARN]')"
      ;;
    info)
      STATUS_LABEL="$(medorbits_color_info '[INFO]')"
      ;;
    debug)
      STATUS_LABEL="$(medorbits_color_debug '[DEBUG]')"
      ;;
    *)
      STATUS_LABEL="[STATUS]"
      ;;
  esac

  printf '%s %s\n' "$STATUS_LABEL" "$*"
}

# =============================================================================
# COLOR MODE CONTROLS
# =============================================================================

medorbits_colors_enabled() {
  [ "$MEDORBITS_COLOR_ENABLED" = "true" ]
}

medorbits_colors_disable() {
  MEDORBITS_COLOR_ENABLED=false

  MEDORBITS_ANSI_RESET=''
  MEDORBITS_ANSI_BOLD=''
  MEDORBITS_ANSI_DIM=''
  MEDORBITS_ANSI_ITALIC=''
  MEDORBITS_ANSI_UNDERLINE=''
  MEDORBITS_ANSI_BLINK=''
  MEDORBITS_ANSI_REVERSE=''

  MEDORBITS_ANSI_BLACK=''
  MEDORBITS_ANSI_RED=''
  MEDORBITS_ANSI_GREEN=''
  MEDORBITS_ANSI_YELLOW=''
  MEDORBITS_ANSI_BLUE=''
  MEDORBITS_ANSI_MAGENTA=''
  MEDORBITS_ANSI_CYAN=''
  MEDORBITS_ANSI_WHITE=''

  MEDORBITS_ANSI_BRIGHT_BLACK=''
  MEDORBITS_ANSI_BRIGHT_RED=''
  MEDORBITS_ANSI_BRIGHT_GREEN=''
  MEDORBITS_ANSI_BRIGHT_YELLOW=''
  MEDORBITS_ANSI_BRIGHT_BLUE=''
  MEDORBITS_ANSI_BRIGHT_MAGENTA=''
  MEDORBITS_ANSI_BRIGHT_CYAN=''
  MEDORBITS_ANSI_BRIGHT_WHITE=''

  MEDORBITS_ANSI_BG_BLACK=''
  MEDORBITS_ANSI_BG_RED=''
  MEDORBITS_ANSI_BG_GREEN=''
  MEDORBITS_ANSI_BG_YELLOW=''
  MEDORBITS_ANSI_BG_BLUE=''
  MEDORBITS_ANSI_BG_MAGENTA=''
  MEDORBITS_ANSI_BG_CYAN=''
  MEDORBITS_ANSI_BG_WHITE=''
}

# =============================================================================
# INITIALIZATION STATUS
# =============================================================================

MEDORBITS_COLORS_LOADED=true
export MEDORBITS_COLORS_LOADED

# =============================================================================
# END
# =============================================================================
