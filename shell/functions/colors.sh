#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# File: shell/functions/colors.sh
# Version: 1.0.0
#
# PURPOSE
#   Centralized terminal color and text formatting utilities.
#
# FEATURES
#   - Automatic terminal color detection
#   - Standard ANSI colors
#   - Bright ANSI colors
#   - 256-color support
#   - RGB and hexadecimal color conversion
#   - Bold, dim, italic, underline and other formatting
#   - Semantic status colors
#   - Named color themes
#   - Colored messages and labels
#   - Table and separator formatting
#   - Integration with logging functions
#
# USAGE
#   source shell/functions/colors.sh
#   mo_color success "Build completed"
#   mo_color error "Build failed"
#   mo_color info "Starting application"
# =============================================================================

# ---------------------------------------------------------------------------
# LOAD GUARD
# ---------------------------------------------------------------------------

if [[ "${MEDORBITS_COLORS_LOADED:-0}" == "1" ]]; then
    return 0
fi

MEDORBITS_COLORS_LOADED=1

MO_COLORS_VERSION="1.0.0"

# ---------------------------------------------------------------------------
# CONFIGURATION
# ---------------------------------------------------------------------------

MO_COLOR_MODE="${MEDORBITS_COLOR_MODE:-auto}"
MO_COLOR_THEME="${MEDORBITS_COLOR_THEME:-medorbits}"
MO_COLOR_ENABLED=0

MO_COLOR_RESET=""
MO_COLOR_BOLD=""
MO_COLOR_DIM=""
MO_COLOR_ITALIC=""
MO_COLOR_UNDERLINE=""
MO_COLOR_BLINK=""
MO_COLOR_REVERSE=""
MO_COLOR_HIDDEN=""
MO_COLOR_STRIKE=""

# ---------------------------------------------------------------------------
# STANDARD COLORS
# ---------------------------------------------------------------------------

MO_COLOR_BLACK=""
MO_COLOR_RED=""
MO_COLOR_GREEN=""
MO_COLOR_YELLOW=""
MO_COLOR_BLUE=""
MO_COLOR_MAGENTA=""
MO_COLOR_CYAN=""
MO_COLOR_WHITE=""

# ---------------------------------------------------------------------------
# BRIGHT COLORS
# ---------------------------------------------------------------------------

MO_COLOR_BRIGHT_BLACK=""
MO_COLOR_BRIGHT_RED=""
MO_COLOR_BRIGHT_GREEN=""
MO_COLOR_BRIGHT_YELLOW=""
MO_COLOR_BRIGHT_BLUE=""
MO_COLOR_BRIGHT_MAGENTA=""
MO_COLOR_BRIGHT_CYAN=""
MO_COLOR_BRIGHT_WHITE=""

# ---------------------------------------------------------------------------
# SEMANTIC COLORS
# ---------------------------------------------------------------------------

MO_COLOR_PRIMARY=""
MO_COLOR_SECONDARY=""
MO_COLOR_SUCCESS=""
MO_COLOR_WARNING=""
MO_COLOR_ERROR=""
MO_COLOR_INFO=""
MO_COLOR_MUTED=""
MO_COLOR_HIGHLIGHT=""

# ---------------------------------------------------------------------------
# COLOR DETECTION
# ---------------------------------------------------------------------------

mo_color_detect() {
    case "${MO_COLOR_MODE,,}" in
        off|none|false|0)
            MO_COLOR_ENABLED=0
            return 0
            ;;

        on|always|true|1)
            MO_COLOR_ENABLED=1
            ;;

        auto)
            if [[ -t 1 && -z "${NO_COLOR:-}" ]]; then
                MO_COLOR_ENABLED=1
            else
                MO_COLOR_ENABLED=0
            fi
            ;;

        *)
            MO_COLOR_ENABLED=0
            ;;
    esac

    if [[ "${TERM:-}" == "dumb" ]]; then
        MO_COLOR_ENABLED=0
    fi

    if [[ -n "${NO_COLOR:-}" && "$MO_COLOR_MODE" == "auto" ]]; then
        MO_COLOR_ENABLED=0
    fi
}

# ---------------------------------------------------------------------------
# ANSI INITIALIZATION
# ---------------------------------------------------------------------------

mo_color_initialize() {
    mo_color_detect

    if (( MO_COLOR_ENABLED == 0 )); then
        return 0
    fi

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

    mo_color_apply_theme "$MO_COLOR_THEME"
}

# ---------------------------------------------------------------------------
# THEME MANAGEMENT
# ---------------------------------------------------------------------------

mo_color_apply_theme() {
    local theme="${1:-medorbits}"

    MO_COLOR_THEME="$theme"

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

        *)
            printf 'Unknown color theme: %s\n' "$theme" >&2
            return 1
            ;;
    esac

    if (( MO_COLOR_ENABLED == 0 )); then
        MO_COLOR_PRIMARY=""
        MO_COLOR_SECONDARY=""
        MO_COLOR_SUCCESS=""
        MO_COLOR_WARNING=""
        MO_COLOR_ERROR=""
        MO_COLOR_INFO=""
        MO_COLOR_MUTED=""
        MO_COLOR_HIGHLIGHT=""
    fi
}

mo_color_set_theme() {
    mo_color_apply_theme "$@"
}

# ---------------------------------------------------------------------------
# NAMED COLOR LOOKUP
# ---------------------------------------------------------------------------

mo_color_get() {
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

        *)
            return 1
            ;;
    esac
}

# ---------------------------------------------------------------------------
# COLORED TEXT
# ---------------------------------------------------------------------------

mo_color_text() {
    local color="${1:-}"
    shift || true

    local code
    code="$(mo_color_get "$color")" || return 1

    if (( MO_COLOR_ENABLED == 0 )); then
        printf '%s' "$*"
        return 0
    fi

    printf '%s%s%s' "$code" "$*" "$MO_COLOR_RESET"
}

mo_color_line() {
    mo_color_text "$@"
    printf '\n'
}

# ---------------------------------------------------------------------------
# SEMANTIC MESSAGES
# ---------------------------------------------------------------------------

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

# ---------------------------------------------------------------------------
# FORMATTING
# ---------------------------------------------------------------------------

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
    if (( MO_COLOR_ENABLED == 0 )); then
        printf '%s' "$*"
    else
        printf '%s%s%s' "$MO_COLOR_REVERSE" "$*" "$MO_COLOR_RESET"
    fi
}

# ---------------------------------------------------------------------------
# 256-COLOR SUPPORT
# ---------------------------------------------------------------------------

mo_color_256() {
    local number="${1:-}"
    shift || true

    [[ "$number" =~ ^[0-9]+$ ]] || return 1
    (( number <= 255 )) || return 1

    if (( MO_COLOR_ENABLED == 0 )); then
        printf '%s' "$*"
    else
        printf '\033[38;5;%sm%s\033[0m' "$number" "$*"
    fi
}

mo_color_background_256() {
    local number="${1:-}"
    shift || true

    [[ "$number" =~ ^[0-9]+$ ]] || return 1
    (( number <= 255 )) || return 1

    if (( MO_COLOR_ENABLED == 0 )); then
        printf '%s' "$*"
    else
        printf '\033[48;5;%sm%s\033[0m' "$number" "$*"
    fi
}

# ---------------------------------------------------------------------------
# RGB COLOR SUPPORT
# ---------------------------------------------------------------------------

mo_color_rgb() {
    local red="${1:-}"
    local green="${2:-}"
    local blue="${3:-}"
    shift 3 || true

    for value in "$red" "$green" "$blue"; do
        [[ "$value" =~ ^[0-9]+$ ]] || return 1
        (( value <= 255 )) || return 1
    done

    if (( MO_COLOR_ENABLED == 0 )); then
        printf '%s' "$*"
    else
        printf '\033[38;2;%s;%s;%sm%s\033[0m' \
            "$red" "$green" "$blue" "$*"
    fi
}

mo_color_background_rgb() {
    local red="${1:-}"
    local green="${2:-}"
    local blue="${3:-}"
    shift 3 || true

    for value in "$red" "$green" "$blue"; do
        [[ "$value" =~ ^[0-9]+$ ]] || return 1
        (( value <= 255 )) || return 1
    done

    if (( MO_COLOR_ENABLED == 0 )); then
        printf '%s' "$*"
    else
        printf '\033[48;2;%s;%s;%sm%s\033[0m' \
            "$red" "$green" "$blue" "$*"
    fi
}

# ---------------------------------------------------------------------------
# HEX COLOR SUPPORT
# ---------------------------------------------------------------------------

mo_color_hex() {
    local hex="${1#\#}"
    shift || true

    if [[ ! "$hex" =~ ^[[:xdigit:]]{6}$ ]]; then
        printf 'Invalid hexadecimal color: %s\n' "$hex" >&2
        return 1
    fi

    local red=$((16#${hex:0:2}))
    local green=$((16#${hex:2:2}))
    local blue=$((16#${hex:4:2}))

    mo_color_rgb "$red" "$green" "$blue" "$@"
}

# ---------------------------------------------------------------------------
# BACKGROUND COLORS
# ---------------------------------------------------------------------------

mo_color_background() {
    local name="${1,,}"
    shift || true

    local code=""

    case "$name" in
        black) code=$'\033[40m' ;;
        red) code=$'\033[41m' ;;
        green) code=$'\033[42m' ;;
        yellow) code=$'\033[43m' ;;
        blue) code=$'\033[44m' ;;
        magenta) code=$'\033[45m' ;;
        cyan) code=$'\033[46m' ;;
        white) code=$'\033[47m' ;;
        *)
            printf 'Unknown background color: %s\n' "$name" >&2
            return 1
            ;;
    esac

    if (( MO_COLOR_ENABLED == 0 )); then
        printf '%s' "$*"
    else
        printf '%s%s%s' "$code" "$*" "$MO_COLOR_RESET"
    fi
}

# ---------------------------------------------------------------------------
# SEPARATORS AND HEADERS
# ---------------------------------------------------------------------------

mo_color_separator() {
    local character="${1:--}"
    local length="${2:-60}"

    [[ "$length" =~ ^[0-9]+$ ]] || return 1
    (( length <= 1000 )) || return 1

    local line
    printf -v line '%*s' "$length" ''
    line="${line// /$character}"

    mo_color_line muted "$line"
}

mo_color_header() {
    local title="${1:-MEDORBITS}"
    local width="${2:-60}"

    mo_color_separator '=' "$width"
    mo_color_title "$title"
    mo_color_separator '=' "$width"
}

# ---------------------------------------------------------------------------
# TABLE FORMATTING
# ---------------------------------------------------------------------------

mo_color_table_row() {
    local first="${1:-}"
    local second="${2:-}"

    printf '%-30s %s\n' "$first" "$second"
}

mo_color_table_header() {
    local first="${1:-NAME}"
    local second="${2:-VALUE}"

    mo_color_line primary \
        "$(printf '%-30s %s' "$first" "$second")"

    mo_color_separator '-' 60
}

# ---------------------------------------------------------------------------
# STATUS BADGES
# ---------------------------------------------------------------------------

mo_color_badge() {
    local status="${1:-}"
    local label="${2:-$status}"

    case "${status,,}" in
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

# ---------------------------------------------------------------------------
# COLOR STATE
# ---------------------------------------------------------------------------

mo_color_enable() {
    MO_COLOR_MODE="always"
    mo_color_initialize
}

mo_color_disable() {
    MO_COLOR_MODE="off"
    MO_COLOR_ENABLED=0

    local variable

    for variable in \
        MO_COLOR_RESET MO_COLOR_BOLD MO_COLOR_DIM \
        MO_COLOR_ITALIC MO_COLOR_UNDERLINE MO_COLOR_BLINK \
        MO_COLOR_REVERSE MO_COLOR_HIDDEN MO_COLOR_STRIKE \
        MO_COLOR_BLACK MO_COLOR_RED MO_COLOR_GREEN \
        MO_COLOR_YELLOW MO_COLOR_BLUE MO_COLOR_MAGENTA \
        MO_COLOR_CYAN MO_COLOR_WHITE MO_COLOR_BRIGHT_BLACK \
        MO_COLOR_BRIGHT_RED MO_COLOR_BRIGHT_GREEN \
        MO_COLOR_BRIGHT_YELLOW MO_COLOR_BRIGHT_BLUE \
        MO_COLOR_BRIGHT_MAGENTA MO_COLOR_BRIGHT_CYAN \
        MO_COLOR_BRIGHT_WHITE MO_COLOR_PRIMARY \
        MO_COLOR_SECONDARY MO_COLOR_SUCCESS MO_COLOR_WARNING \
        MO_COLOR_ERROR MO_COLOR_INFO MO_COLOR_MUTED \
        MO_COLOR_HIGHLIGHT
    do
        printf -v "$variable" '%s' ""
    done
}

mo_color_refresh() {
    mo_color_initialize
}

# ---------------------------------------------------------------------------
# DIAGNOSTICS
# ---------------------------------------------------------------------------

mo_color_diagnostics() {
    printf '\n'
    printf '%s\n' '========================================'
    printf '%s\n' 'MEDORBITS COLOR DIAGNOSTICS'
    printf '%s\n' '========================================'

    printf 'Version:       %s\n' "$MO_COLORS_VERSION"
    printf 'Mode:          %s\n' "$MO_COLOR_MODE"
    printf 'Theme:         %s\n' "$MO_COLOR_THEME"
    printf 'Enabled:       %s\n' "$MO_COLOR_ENABLED"
    printf 'Terminal:      %s\n' "${TERM:-unknown}"
    printf 'NO_COLOR:      %s\n' "${NO_COLOR:-not set}"

    printf '\nColor samples:\n'

    mo_color_success "Success"
    mo_color_warning "Warning"
    mo_color_error "Error"
    mo_color_info "Information"
    mo_color_title "MedOrbits Primary"
    mo_color_subtitle "MedOrbits Secondary"

    mo_color_separator '=' 40
}

# ---------------------------------------------------------------------------
# COMMAND ROUTER
# ---------------------------------------------------------------------------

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
MedOrbits Color Functions

Usage:
  mo_color <command> [arguments]

Messages:
  success <message>
  error <message>
  warning <message>
  info <message>
  debug <message>

Formatting:
  title <message>
  subtitle <message>
  muted <message>
  highlight <message>
  text <color> <message>
  bold <message>
  dim <message>
  italic <message>
  underline <message>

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
HELP
            ;;

        *)
            printf 'Unknown color command: %s\n' "$command_name" >&2
            return 1
            ;;
    esac
}

# ---------------------------------------------------------------------------
# INITIALIZATION
# ---------------------------------------------------------------------------

mo_color_initialize

if [[ "${MEDORBITS_COLORS_QUIET_INIT:-0}" != "1" ]]; then
    if declare -F mo_log >/dev/null 2>&1; then
        mo_log DEBUG "Color module v${MO_COLORS_VERSION} initialized."
    fi
fi
