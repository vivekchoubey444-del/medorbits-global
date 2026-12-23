#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# TERMINAL COLOR AND FORMATTING UTILITIES
# File: shell/functions/colors.sh
# Version: 2.0.0
# Project: MedOrbits Global 4.1.0
# Policy: MO-SHELL-COLORS-002
# Runtime: Bash >= 4.0
#
# PURPOSE
#   Centralized terminal color, formatting and display utilities.
#
# FEATURES
#   - Automatic terminal color detection
#   - Standard and bright ANSI colors
#   - 256-color and RGB support
#   - Hexadecimal color conversion
#   - Text formatting
#   - Semantic status colors
#   - Named color themes
#   - Colored messages and labels
#   - Table, header and separator formatting
#   - Status badges
#   - Logging integration without a logging dependency
#
# USAGE
#   source shell/functions/colors.sh
#   mo_color success "Build completed"
#   mo_color error "Build failed"
#   mo_color info "Starting application"
#
# SAFETY
#   - No external commands required during normal initialization.
#   - No files or directories are created.
#   - No network access.
#   - No environment files are loaded.
# =============================================================================

# -----------------------------------------------------------------------------
# 00. Runtime requirement
# -----------------------------------------------------------------------------

if [[ -z "${BASH_VERSION:-}" ]] || (( BASH_VERSINFO[0] < 4 )); then
  printf '[ERROR] colors.sh requires Bash >= 4.0.\n' >&2
  return 1 2>/dev/null || exit 1
fi

# -----------------------------------------------------------------------------
# 01. Load guard
# -----------------------------------------------------------------------------

if [[ "${MEDORBITS_COLORS_LOADED:-false}" == "true" ]]; then
  return 0
fi

# -----------------------------------------------------------------------------
# 02. Module identity
# -----------------------------------------------------------------------------

MO_COLORS_NAME="MedOrbits Terminal Colors"
MO_COLORS_VERSION="2.0.0"
MO_COLORS_POLICY="MO-SHELL-COLORS-002"

# -----------------------------------------------------------------------------
# 03. Color configuration
# -----------------------------------------------------------------------------

MO_COLOR_MODE="${MEDORBITS_COLOR_MODE:-${MEDORBITS_SHELL_COLOR:-auto}}"
MO_COLOR_THEME="${MEDORBITS_COLOR_THEME:-medorbits}"
MO_COLOR_ENABLED=0

# -----------------------------------------------------------------------------
# 04. ANSI formatting variables
# -----------------------------------------------------------------------------

MO_COLOR_RESET=""
MO_COLOR_BOLD=""
MO_COLOR_DIM=""
MO_COLOR_ITALIC=""
MO_COLOR_UNDERLINE=""
MO_COLOR_BLINK=""
MO_COLOR_REVERSE=""
MO_COLOR_HIDDEN=""
MO_COLOR_STRIKE=""

# -----------------------------------------------------------------------------
# 05. Standard foreground colors
# -----------------------------------------------------------------------------

MO_COLOR_BLACK=""
MO_COLOR_RED=""
MO_COLOR_GREEN=""
MO_COLOR_YELLOW=""
MO_COLOR_BLUE=""
MO_COLOR_MAGENTA=""
MO_COLOR_CYAN=""
MO_COLOR_WHITE=""

# -----------------------------------------------------------------------------
# 06. Bright foreground colors
# -----------------------------------------------------------------------------

MO_COLOR_BRIGHT_BLACK=""
MO_COLOR_BRIGHT_RED=""
MO_COLOR_BRIGHT_GREEN=""
MO_COLOR_BRIGHT_YELLOW=""
MO_COLOR_BRIGHT_BLUE=""
MO_COLOR_BRIGHT_MAGENTA=""
MO_COLOR_BRIGHT_CYAN=""
MO_COLOR_BRIGHT_WHITE=""

# -----------------------------------------------------------------------------
# 07. Standard background colors
# -----------------------------------------------------------------------------

MO_COLOR_BG_BLACK=""
MO_COLOR_BG_RED=""
MO_COLOR_BG_GREEN=""
MO_COLOR_BG_YELLOW=""
MO_COLOR_BG_BLUE=""
MO_COLOR_BG_MAGENTA=""
MO_COLOR_BG_CYAN=""
MO_COLOR_BG_WHITE=""

# -----------------------------------------------------------------------------
# 08. Semantic colors
# -----------------------------------------------------------------------------

MO_COLOR_PRIMARY=""
MO_COLOR_SECONDARY=""
MO_COLOR_SUCCESS=""
MO_COLOR_WARNING=""
MO_COLOR_ERROR=""
MO_COLOR_INFO=""
MO_COLOR_MUTED=""
MO_COLOR_HIGHLIGHT=""

# -----------------------------------------------------------------------------
# 09. Clear ANSI state
# -----------------------------------------------------------------------------

mo_color_clear_codes() {
  local variable

  for variable in \
    MO_COLOR_RESET \
    MO_COLOR_BOLD \
    MO_COLOR_DIM \
    MO_COLOR_ITALIC \
    MO_COLOR_UNDERLINE \
    MO_COLOR_BLINK \
    MO_COLOR_REVERSE \
    MO_COLOR_HIDDEN \
    MO_COLOR_STRIKE \
    MO_COLOR_BLACK \
    MO_COLOR_RED \
    MO_COLOR_GREEN \
    MO_COLOR_YELLOW \
    MO_COLOR_BLUE \
    MO_COLOR_MAGENTA \
    MO_COLOR_CYAN \
    MO_COLOR_WHITE \
    MO_COLOR_BRIGHT_BLACK \
    MO_COLOR_BRIGHT_RED \
    MO_COLOR_BRIGHT_GREEN \
    MO_COLOR_BRIGHT_YELLOW \
    MO_COLOR_BRIGHT_BLUE \
    MO_COLOR_BRIGHT_MAGENTA \
    MO_COLOR_BRIGHT_CYAN \
    MO_COLOR_BRIGHT_WHITE \
    MO_COLOR_BG_BLACK \
    MO_COLOR_BG_RED \
    MO_COLOR_BG_GREEN \
    MO_COLOR_BG_YELLOW \
    MO_COLOR_BG_BLUE \
    MO_COLOR_BG_MAGENTA \
    MO_COLOR_BG_CYAN \
    MO_COLOR_BG_WHITE \
    MO_COLOR_PRIMARY \
    MO_COLOR_SECONDARY \
    MO_COLOR_SUCCESS \
    MO_COLOR_WARNING \
    MO_COLOR_ERROR \
    MO_COLOR_INFO \
    MO_COLOR_MUTED \
    MO_COLOR_HIGHLIGHT
  do
    printf -v "$variable" '%s' ""
  done
}

# -----------------------------------------------------------------------------
# 10. Terminal color detection
# -----------------------------------------------------------------------------

mo_color_detect() {
  local mode="${MO_COLOR_MODE,,}"

  MO_COLOR_ENABLED=0

  case "$mode" in
    off|none|false|0)
      return 0
      ;;

    on|always|true|1)
      MO_COLOR_ENABLED=1
      ;;

    auto)
      if [[ -t 1 ]]; then
        MO_COLOR_ENABLED=1
      fi
      ;;

    *)
      printf '[WARNING] Unknown color mode; disabling colors.\n' >&2
      MO_COLOR_ENABLED=0
      return 0
      ;;
  esac

  # Respect the standard NO_COLOR convention.
  if [[ -n "${NO_COLOR:-}" ]]; then
    MO_COLOR_ENABLED=0
  fi

  # A terminal explicitly identified as dumb cannot reliably display ANSI.
  if [[ "${TERM:-}" == "dumb" ]]; then
    MO_COLOR_ENABLED=0
  fi

  if (( MO_COLOR_ENABLED == 0 )); then
    mo_color_clear_codes
  fi

  return 0
}

# -----------------------------------------------------------------------------
# 11. Standard ANSI initialization
# -----------------------------------------------------------------------------

mo_color_initialize_ansi() {
  MO_COLOR_RESET=$'\033[0m'

  MO_COLOR_BOLD=$'\033[1m'
  MO_COLOR_DIM=$'\033[2m'
  MO_COLOR_ITALIC=$'\033[3m'
  MO_COLOR_UNDERLINE=$'\033[4m'
  MO_COLOR_BLINK=$'\033[5m'
  MO_COLOR_REVERSE=$'\033[7m'
  MO_COLOR_HIDDEN=$'\033[8m'
  MO_COLOR_STRIKE=$'\033[9m'

  MO_COLOR_BLACK=$'\033[30m'
  MO_COLOR_RED=$'\033[31m'
  MO_COLOR_GREEN=$'\033[32m'
  MO_COLOR_YELLOW=$'\033[33m'
  MO_COLOR_BLUE=$'\033[34m'
  MO_COLOR_MAGENTA=$'\033[35m'
  MO_COLOR_CYAN=$'\033[36m'
  MO_COLOR_WHITE=$'\033[37m'

  MO_COLOR_BRIGHT_BLACK=$'\033[90m'
  MO_COLOR_BRIGHT_RED=$'\033[91m'
  MO_COLOR_BRIGHT_GREEN=$'\033[92m'
  MO_COLOR_BRIGHT_YELLOW=$'\033[93m'
  MO_COLOR_BRIGHT_BLUE=$'\033[94m'
  MO_COLOR_BRIGHT_MAGENTA=$'\033[95m'
  MO_COLOR_BRIGHT_CYAN=$'\033[96m'
  MO_COLOR_BRIGHT_WHITE=$'\033[97m'

  MO_COLOR_BG_BLACK=$'\033[40m'
  MO_COLOR_BG_RED=$'\033[41m'
  MO_COLOR_BG_GREEN=$'\033[42m'
  MO_COLOR_BG_YELLOW=$'\033[43m'
  MO_COLOR_BG_BLUE=$'\033[44m'
  MO_COLOR_BG_MAGENTA=$'\033[45m'
  MO_COLOR_BG_CYAN=$'\033[46m'
  MO_COLOR_BG_WHITE=$'\033[47m'
}

# -----------------------------------------------------------------------------
# 12. Theme validation
# -----------------------------------------------------------------------------

mo_color_theme_is_valid() {
  case "${1:-}" in
    medorbits|blue|green|monochrome)
      return 0
      ;;
    *)
      return 1
      ;;
  esac
}

# -----------------------------------------------------------------------------
# 13. Theme application
# -----------------------------------------------------------------------------

mo_color_apply_theme() {
  local theme="${1:-medorbits}"

  if ! mo_color_theme_is_valid "$theme"; then
    printf '[ERROR] Unknown color theme: %s\n' "$theme" >&2
    return 1
  fi

  MO_COLOR_THEME="$theme"

  if (( MO_COLOR_ENABLED == 0 )); then
    MO_COLOR_PRIMARY=""
    MO_COLOR_SECONDARY=""
    MO_COLOR_SUCCESS=""
    MO_COLOR_WARNING=""
    MO_COLOR_ERROR=""
    MO_COLOR_INFO=""
    MO_COLOR_MUTED=""
    MO_COLOR_HIGHLIGHT=""
    return 0
  fi

  case "$theme" in
    medorbits)
      MO_COLOR_PRIMARY=$'\033[38;5;33m'
      MO_COLOR_SECONDARY=$'\033[38;5;39m'
      MO_COLOR_SUCCESS=$'\033[38;5;71m'
      MO_COLOR_WARNING=$'\033[38;5;220m'
      MO_COLOR_ERROR=$'\033[38;5;196m'
      MO_COLOR_INFO=$'\033[38;5;81m'
      MO_COLOR_MUTED=$'\033[38;5;245m'
      MO_COLOR_HIGHLIGHT=$'\033[38;5;220m'
      ;;

    blue)
      MO_COLOR_PRIMARY=$'\033[34m'
      MO_COLOR_SECONDARY=$'\033[36m'
      MO_COLOR_SUCCESS=$'\033[32m'
      MO_COLOR_WARNING=$'\033[33m'
      MO_COLOR_ERROR=$'\033[31m'
      MO_COLOR_INFO=$'\033[36m'
      MO_COLOR_MUTED=$'\033[90m'
      MO_COLOR_HIGHLIGHT=$'\033[94m'
      ;;

    green)
      MO_COLOR_PRIMARY=$'\033[32m'
      MO_COLOR_SECONDARY=$'\033[36m'
      MO_COLOR_SUCCESS=$'\033[92m'
      MO_COLOR_WARNING=$'\033[33m'
      MO_COLOR_ERROR=$'\033[31m'
      MO_COLOR_INFO=$'\033[36m'
      MO_COLOR_MUTED=$'\033[90m'
      MO_COLOR_HIGHLIGHT=$'\033[92m'
      ;;

    monochrome)
      MO_COLOR_PRIMARY=$'\033[1m'
      MO_COLOR_SECONDARY=$'\033[2m'
      MO_COLOR_SUCCESS=$'\033[1m'
      MO_COLOR_WARNING=$'\033[1m'
      MO_COLOR_ERROR=$'\033[1m'
      MO_COLOR_INFO=$'\033[1m'
      MO_COLOR_MUTED=$'\033[2m'
      MO_COLOR_HIGHLIGHT=$'\033[4m'
      ;;
  esac

  return 0
}

# -----------------------------------------------------------------------------
# 14. Theme management
# -----------------------------------------------------------------------------

mo_color_set_theme() {
  [[ "$#" -eq 1 ]] || {
    printf '[ERROR] Usage: mo_color_set_theme THEME\n' >&2
    return 2
  }

  mo_color_apply_theme "$1"
}

# -----------------------------------------------------------------------------
# 15. Named color lookup
# -----------------------------------------------------------------------------

mo_color_get() {
  [[ "$#" -eq 1 ]] || return 2

  local name="${1,,}"

  case "$name" in
    black) printf '%s' "$MO_COLOR_BLACK" ;;
    red) printf '%s' "$MO_COLOR_RED" ;;
    green) printf '%s' "$MO_COLOR_GREEN" ;;
    yellow) printf '%s' "$MO_COLOR_YELLOW" ;;
    blue) printf '%s' "$MO_COLOR_BLUE" ;;
    magenta) printf '%s' "$MO_COLOR_MAGENTA" ;;
    cyan) printf '%s' "$MO_COLOR_CYAN" ;;
    white) printf '%s' "$MO_COLOR_WHITE" ;;

    bright-black) printf '%s' "$MO_COLOR_BRIGHT_BLACK" ;;
    bright-red) printf '%s' "$MO_COLOR_BRIGHT_RED" ;;
    bright-green) printf '%s' "$MO_COLOR_BRIGHT_GREEN" ;;
    bright-yellow) printf '%s' "$MO_COLOR_BRIGHT_YELLOW" ;;
    bright-blue) printf '%s' "$MO_COLOR_BRIGHT_BLUE" ;;
    bright-magenta) printf '%s' "$MO_COLOR_BRIGHT_MAGENTA" ;;
    bright-cyan) printf '%s' "$MO_COLOR_BRIGHT_CYAN" ;;
    bright-white) printf '%s' "$MO_COLOR_BRIGHT_WHITE" ;;

    primary) printf '%s' "$MO_COLOR_PRIMARY" ;;
    secondary) printf '%s' "$MO_COLOR_SECONDARY" ;;
    success) printf '%s' "$MO_COLOR_SUCCESS" ;;
    warning) printf '%s' "$MO_COLOR_WARNING" ;;
    error) printf '%s' "$MO_COLOR_ERROR" ;;
    info) printf '%s' "$MO_COLOR_INFO" ;;
    muted) printf '%s' "$MO_COLOR_MUTED" ;;
    highlight) printf '%s' "$MO_COLOR_HIGHLIGHT" ;;

    reset) printf '%s' "$MO_COLOR_RESET" ;;
    bold) printf '%s' "$MO_COLOR_BOLD" ;;
    dim) printf '%s' "$MO_COLOR_DIM" ;;
    italic) printf '%s' "$MO_COLOR_ITALIC" ;;
    underline) printf '%s' "$MO_COLOR_UNDERLINE" ;;
    blink) printf '%s' "$MO_COLOR_BLINK" ;;
    reverse) printf '%s' "$MO_COLOR_REVERSE" ;;
    hidden) printf '%s' "$MO_COLOR_HIDDEN" ;;
    strike) printf '%s' "$MO_COLOR_STRIKE" ;;

    *)
      return 1
      ;;
  esac
}

# -----------------------------------------------------------------------------
# 16. Colored text
# -----------------------------------------------------------------------------

mo_color_text() {
  [[ "$#" -ge 2 ]] || {
    printf '[ERROR] Usage: mo_color_text COLOR MESSAGE\n' >&2
    return 2
  }

  local color="${1,,}"
  shift

  local code

  code="$(mo_color_get "$color")" || {
    printf '[ERROR] Unknown color or formatting name: %s\n' "$color" >&2
    return 1
  }

  if (( MO_COLOR_ENABLED == 0 )) || [[ -z "$code" ]]; then
    printf '%s' "$*"
    return 0
  fi

  printf '%s%s%s' "$code" "$*" "$MO_COLOR_RESET"
}

mo_color_line() {
  mo_color_text "$@" || return $?
  printf '\n'
}

# -----------------------------------------------------------------------------
# 17. Semantic messages
# -----------------------------------------------------------------------------

mo_color_success() {
  mo_color_line success "✓ $*"
}

mo_color_error() {
  mo_color_line error "✗ $*"
}

mo_color_warning() {
  mo_color_line warning "⚠ $*"
}

mo_color_info() {
  mo_color_line info "ℹ $*"
}

mo_color_debug() {
  mo_color_line muted "DEBUG: $*"
}

mo_color_title() {
  mo_color_line primary "$*"
}

mo_color_subtitle() {
  mo_color_line secondary "$*"
}

mo_color_muted() {
  mo_color_line muted "$*"
}

mo_color_highlight() {
  mo_color_line highlight "$*"
}

# -----------------------------------------------------------------------------
# 18. Text formatting
# -----------------------------------------------------------------------------

mo_color_bold() {
  mo_color_text bold "$@"
}

mo_color_dim() {
  mo_color_text dim "$@"
}

mo_color_italic() {
  mo_color_text italic "$@"
}

mo_color_underline() {
  mo_color_text underline "$@"
}

mo_color_reverse() {
  mo_color_text reverse "$@"
}

mo_color_strike() {
  mo_color_text strike "$@"
}

# -----------------------------------------------------------------------------
# 19. Numeric validation
# -----------------------------------------------------------------------------

mo_color_validate_component() {
  [[ "$#" -eq 2 ]] || return 2

  local name="$1"
  local value="$2"

  case "$value" in
    ''|*[!0-9]*)
      printf '[ERROR] Invalid numeric component: %s\n' "$name" >&2
      return 1
      ;;
  esac

  # Avoid octal interpretation of leading-zero values.
  local number=$((10#$value))

  if (( number < 0 || number > 255 )); then
    printf '[ERROR] %s must be between 0 and 255.\n' "$name" >&2
    return 1
  fi

  return 0
}

# -----------------------------------------------------------------------------
# 20. 256-color foreground
# -----------------------------------------------------------------------------

mo_color_256() {
  [[ "$#" -ge 2 ]] || {
    printf '[ERROR] Usage: mo_color_256 NUMBER MESSAGE\n' >&2
    return 2
  }

  local number="$1"
  shift

  mo_color_validate_component "color index" "$number" || return 1

  if (( MO_COLOR_ENABLED == 0 )); then
    printf '%s' "$*"
  else
    printf '\033[38;5;%sm%s\033[0m' "$((10#$number))" "$*"
  fi
}

# -----------------------------------------------------------------------------
# 21. 256-color background
# -----------------------------------------------------------------------------

mo_color_background_256() {
  [[ "$#" -ge 2 ]] || {
    printf '[ERROR] Usage: mo_color_background_256 NUMBER MESSAGE\n' >&2
    return 2
  }

  local number="$1"
  shift

  mo_color_validate_component "background color index" "$number" || return 1

  if (( MO_COLOR_ENABLED == 0 )); then
    printf '%s' "$*"
  else
    printf '\033[48;5;%sm%s\033[0m' "$((10#$number))" "$*"
  fi
}

# -----------------------------------------------------------------------------
# 22. RGB foreground
# -----------------------------------------------------------------------------

mo_color_rgb() {
  [[ "$#" -ge 4 ]] || {
    printf '[ERROR] Usage: mo_color_rgb RED GREEN BLUE MESSAGE\n' >&2
    return 2
  }

  local red="$1"
  local green="$2"
  local blue="$3"
  shift 3

  mo_color_validate_component red "$red" || return 1
  mo_color_validate_component green "$green" || return 1
  mo_color_validate_component blue "$blue" || return 1

  if (( MO_COLOR_ENABLED == 0 )); then
    printf '%s' "$*"
  else
    printf '\033[38;2;%s;%s;%sm%s\033[0m' \
      "$((10#$red))" "$((10#$green))" "$((10#$blue))" "$*"
  fi
}

# -----------------------------------------------------------------------------
# 23. RGB background
# -----------------------------------------------------------------------------

mo_color_background_rgb() {
  [[ "$#" -ge 4 ]] || {
    printf '[ERROR] Usage: mo_color_background_rgb RED GREEN BLUE MESSAGE\n' >&2
    return 2
  }

  local red="$1"
  local green="$2"
  local blue="$3"
  shift 3

  mo_color_validate_component red "$red" || return 1
  mo_color_validate_component green "$green" || return 1
  mo_color_validate_component blue "$blue" || return 1

  if (( MO_COLOR_ENABLED == 0 )); then
    printf '%s' "$*"
  else
    printf '\033[48;2;%s;%s;%sm%s\033[0m' \
      "$((10#$red))" "$((10#$green))" "$((10#$blue))" "$*"
  fi
}

# -----------------------------------------------------------------------------
# 24. Hexadecimal foreground
# -----------------------------------------------------------------------------

mo_color_hex() {
  [[ "$#" -ge 2 ]] || {
    printf '[ERROR] Usage: mo_color_hex HEX MESSAGE\n' >&2
    return 2
  }

  local hex="${1#\#}"
  shift

  if [[ ! "$hex" =~ ^[[:xdigit:]]{6}$ ]]; then
    printf '[ERROR] Invalid hexadecimal color. Expected six hex digits.\n' >&2
    return 1
  fi

  local red=$((16#${hex:0:2}))
  local green=$((16#${hex:2:2}))
  local blue=$((16#${hex:4:2}))

  mo_color_rgb "$red" "$green" "$blue" "$@"
}

# -----------------------------------------------------------------------------
# 25. Named background colors
# -----------------------------------------------------------------------------

mo_color_background() {
  [[ "$#" -ge 2 ]] || {
    printf '[ERROR] Usage: mo_color_background COLOR MESSAGE\n' >&2
    return 2
  }

  local name="${1,,}"
  shift

  local code=""

  case "$name" in
    black) code="$MO_COLOR_BG_BLACK" ;;
    red) code="$MO_COLOR_BG_RED" ;;
    green) code="$MO_COLOR_BG_GREEN" ;;
    yellow) code="$MO_COLOR_BG_YELLOW" ;;
    blue) code="$MO_COLOR_BG_BLUE" ;;
    magenta) code="$MO_COLOR_BG_MAGENTA" ;;
    cyan) code="$MO_COLOR_BG_CYAN" ;;
    white) code="$MO_COLOR_BG_WHITE" ;;
    *)
      printf '[ERROR] Unknown background color: %s\n' "$name" >&2
      return 1
      ;;
  esac

  if (( MO_COLOR_ENABLED == 0 )) || [[ -z "$code" ]]; then
    printf '%s' "$*"
  else
    printf '%s%s%s' "$code" "$*" "$MO_COLOR_RESET"
  fi
}

# -----------------------------------------------------------------------------
# 26. Separator formatting
# -----------------------------------------------------------------------------

mo_color_separator() {
  local character="${1:--}"
  local length="${2:-60}"

  if [[ "$length" != +([0-9]) ]]; then
    printf '[ERROR] Separator length must be a positive integer.\n' >&2
    return 1
  fi

  local numeric_length=$((10#$length))

  if (( numeric_length < 1 || numeric_length > 1000 )); then
    printf '[ERROR] Separator length must be between 1 and 1000.\n' >&2
    return 1
  fi

  if [[ -z "$character" || "$character" == *$'\n'* ]]; then
    printf '[ERROR] Separator character must be non-empty and single-line.\n' >&2
    return 1
  fi

  local line
  printf -v line '%*s' "$numeric_length" ''

  # Repeat the supplied separator character.
  while (( ${#line} > 0 )); do
    break
  done

  line="${line// /$character}"

  mo_color_line muted "$line"
}

# -----------------------------------------------------------------------------
# 27. Header formatting
# -----------------------------------------------------------------------------

mo_color_header() {
  local title="${1:-MEDORBITS}"
  local width="${2:-60}"

  mo_color_separator '=' "$width" || return 1
  mo_color_title "$title"
  mo_color_separator '=' "$width"
}

# -----------------------------------------------------------------------------
# 28. Table formatting
# -----------------------------------------------------------------------------

mo_color_table_row() {
  local first="${1:-}"
  local second="${2:-}"

  printf '%-30s %s\n' "$first" "$second"
}

mo_color_table_header() {
  local first="${1:-NAME}"
  local second="${2:-VALUE}"

  mo_color_line primary "$(printf '%-30s %s' "$first" "$second")"
  mo_color_separator '-' 60
}

# -----------------------------------------------------------------------------
# 29. Status badges
# -----------------------------------------------------------------------------

mo_color_badge() {
  [[ "$#" -ge 1 ]] || {
    printf '[ERROR] Usage: mo_color_badge STATUS [LABEL]\n' >&2
    return 2
  }

  local status="${1,,}"
  local label="${2:-$1}"

  case "$status" in
    success|passed|active|online|healthy)
      mo_color_line success "[ $label ]"
      ;;

    warning|pending|degraded)
      mo_color_line warning "[ $label ]"
      ;;

    error|failed|offline|critical)
      mo_color_line error "[ $label ]"
      ;;

    info|running|processing)
      mo_color_line info "[ $label ]"
      ;;

    *)
      mo_color_line muted "[ $label ]"
      ;;
  esac
}

# -----------------------------------------------------------------------------
# 30. Color state management
# -----------------------------------------------------------------------------

mo_color_enable() {
  MO_COLOR_MODE="always"
  mo_color_initialize
}

mo_color_disable() {
  MO_COLOR_MODE="off"
  MO_COLOR_ENABLED=0
  mo_color_clear_codes
}

mo_color_refresh() {
  mo_color_initialize
}

# -----------------------------------------------------------------------------
# 31. Color initialization
# -----------------------------------------------------------------------------

mo_color_initialize() {
  mo_color_clear_codes
  mo_color_detect

  if (( MO_COLOR_ENABLED == 0 )); then
    return 0
  fi

  mo_color_initialize_ansi
  mo_color_apply_theme "$MO_COLOR_THEME"
}

# -----------------------------------------------------------------------------
# 32. Diagnostics
# -----------------------------------------------------------------------------

mo_color_diagnostics() {
  printf '\n'
  printf '%s\n' '========================================'
  printf '%s\n' 'MEDORBITS COLOR DIAGNOSTICS'
  printf '%s\n' '========================================'

  printf 'Module:         %s\n' "$MO_COLORS_NAME"
  printf 'Version:        %s\n' "$MO_COLORS_VERSION"
  printf 'Mode:           %s\n' "$MO_COLOR_MODE"
  printf 'Theme:          %s\n' "$MO_COLOR_THEME"
  printf 'Enabled:        %s\n' "$MO_COLOR_ENABLED"
  printf 'Terminal:       %s\n' "${TERM:-unknown}"
  printf 'NO_COLOR:       %s\n' "${NO_COLOR:+set}"
  printf 'Standard output: %s\n' "$([[ -t 1 ]] && printf 'terminal' || printf 'redirected')"

  printf '\nColor samples:\n'
  mo_color_success "Success"
  mo_color_warning "Warning"
  mo_color_error "Error"
  mo_color_info "Information"
  mo_color_title "MedOrbits Primary"
  mo_color_subtitle "MedOrbits Secondary"

  mo_color_separator '=' 40
}

# -----------------------------------------------------------------------------
# 33. Command router
# -----------------------------------------------------------------------------

mo_color() {
  local command_name="${1:-help}"
  shift || true

  case "$command_name" in
    success) mo_color_success "$@" ;;
    error) mo_color_error "$@" ;;
    warning|warn) mo_color_warning "$@" ;;
    info) mo_color_info "$@" ;;
    debug) mo_color_debug "$@" ;;

    title) mo_color_title "$@" ;;
    subtitle) mo_color_subtitle "$@" ;;
    muted) mo_color_muted "$@" ;;
    highlight) mo_color_highlight "$@" ;;

    text) mo_color_text "$@" ;;
    bold) mo_color_bold "$@" ;;
    dim) mo_color_dim "$@" ;;
    italic) mo_color_italic "$@" ;;
    underline) mo_color_underline "$@" ;;
    reverse) mo_color_reverse "$@" ;;
    strike) mo_color_strike "$@" ;;

    256) mo_color_256 "$@" ;;
    background-256) mo_color_background_256 "$@" ;;
    rgb) mo_color_rgb "$@" ;;
    background-rgb) mo_color_background_rgb "$@" ;;
    hex) mo_color_hex "$@" ;;
    background) mo_color_background "$@" ;;

    badge) mo_color_badge "$@" ;;
    separator) mo_color_separator "$@" ;;
    header) mo_color_header "$@" ;;

    table-header) mo_color_table_header "$@" ;;
    table-row) mo_color_table_row "$@" ;;

    theme) mo_color_set_theme "$@" ;;
    enable) mo_color_enable ;;
    disable) mo_color_disable ;;
    refresh) mo_color_refresh ;;
    diagnostics) mo_color_diagnostics ;;

    help|--help|-h)
      cat <<'HELP'
MedOrbits Terminal Color Utilities

Usage:
  mo_color <command> [arguments]

Semantic messages:
  success <message>
  error <message>
  warning <message>
  info <message>
  debug <message>

Text formatting:
  title <message>
  subtitle <message>
  muted <message>
  highlight <message>
  text <color> <message>
  bold <message>
  dim <message>
  italic <message>
  underline <message>
  reverse <message>
  strike <message>

Color models:
  256 <number> <message>
  background-256 <number> <message>
  rgb <red> <green> <blue> <message>
  background-rgb <red> <green> <blue> <message>
  hex <hex-color> <message>
  background <color> <message>

Display:
  badge <status> [label]
  separator [character] [length]
  header <title> [width]
  table-header [first] [second]
  table-row <first> <second>

Themes:
  theme <medorbits|blue|green|monochrome>
  enable
  disable
  refresh
  diagnostics

Color modes:
  auto
  always
  off

Environment:
  MEDORBITS_COLOR_MODE
  MEDORBITS_SHELL_COLOR
  MEDORBITS_COLOR_THEME
  NO_COLOR
HELP
      ;;

    *)
      printf '[ERROR] Unknown color command: %s\n' "$command_name" >&2
      return 1
      ;;
  esac
}

# -----------------------------------------------------------------------------
# 34. Public exports
# -----------------------------------------------------------------------------

export MO_COLORS_NAME
export MO_COLORS_VERSION
export MO_COLORS_POLICY
export MO_COLOR_MODE
export MO_COLOR_THEME
export MO_COLOR_ENABLED

# -----------------------------------------------------------------------------
# 35. Initialization complete
# -----------------------------------------------------------------------------

mo_color_initialize

MEDORBITS_COLORS_LOADED="true"
export MEDORBITS_COLORS_LOADED

# =============================================================================
# END OF MEDORBITS TERMINAL COLOR UTILITIES
# =============================================================================
