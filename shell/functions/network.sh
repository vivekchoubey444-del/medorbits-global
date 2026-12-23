#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# NETWORK UTILITIES
# File: shell/functions/network.sh
# Version: 2.0.0
# Project: MedOrbits Global 4.1.0
# Policy: MO-SHELL-NETWORK-002
# Runtime: Bash >= 4.0
#
# PURPOSE
#   Centralized network operations and connectivity diagnostics.
#
# FEATURES
#   - Internet connectivity checks
#   - DNS resolution
#   - HTTP/HTTPS endpoint checks
#   - HTTP request helpers
#   - Atomic file downloads
#   - Multipart file uploads
#   - Configurable retry and timeout
#   - Proxy inspection with credential redaction
#   - Local and public IP inspection
#   - Network diagnostics
#   - JSON request and response helpers
#   - Optional centralized logging integration
#
# REQUIREMENTS
#   - Bash >= 4.0
#   - curl for HTTP operations
#   - Optional: dig, nslookup, host, ping, ip, ifconfig, jq
#
# USAGE
#   source shell/functions/network.sh
#   mo_network status
#   mo_network dns example.com
#   mo_network http https://example.com
#   mo_network download https://example.com/file.zip ./file.zip
#
# SAFETY
#   - No network requests during module initialization.
#   - No environment files are loaded.
#   - Proxy credentials are redacted from diagnostics.
#   - Downloads use temporary files before replacement.
#   - Existing symlink download destinations are rejected.
#   - Retry attempts and request timeouts are bounded.
# =============================================================================

# -----------------------------------------------------------------------------
# 00. Runtime requirement
# -----------------------------------------------------------------------------

if [[ -z "${BASH_VERSION:-}" ]] || (( BASH_VERSINFO[0] < 4 )); then
  printf '[ERROR] network.sh requires Bash >= 4.0.\n' >&2
  return 1 2>/dev/null || exit 1
fi

# -----------------------------------------------------------------------------
# 01. Load guard
# -----------------------------------------------------------------------------

if [[ "${MEDORBITS_NETWORK_LOADED:-false}" == "true" ]]; then
  return 0
fi

# -----------------------------------------------------------------------------
# 02. Repository root resolution
# -----------------------------------------------------------------------------

_mo_network_source="${BASH_SOURCE[0]}"

_mo_network_function_dir="$(
  CDPATH= cd -- "$(dirname -- "$_mo_network_source")" &&
  pwd -P
)" || {
  printf '[ERROR] Unable to resolve network module directory.\n' >&2
  return 1
}

_mo_network_detected_root="$(
  CDPATH= cd -- "$_mo_network_function_dir/../.." &&
  pwd -P
)" || {
  printf '[ERROR] Unable to resolve MedOrbits project root.\n' >&2
  return 1
}

if [[ -n "${MEDORBITS_PROJECT_ROOT:-}" ]]; then
  _mo_network_requested_root="$MEDORBITS_PROJECT_ROOT"
elif [[ -n "${MEDORBITS_ROOT:-}" ]]; then
  _mo_network_requested_root="$MEDORBITS_ROOT"
elif [[ -n "${PROJECT_ROOT:-}" ]]; then
  _mo_network_requested_root="$PROJECT_ROOT"
else
  _mo_network_requested_root="$_mo_network_detected_root"
fi

if [[ ! -d "$_mo_network_requested_root" ]]; then
  printf '[ERROR] Configured project root is not a directory.\n' >&2
  return 1
fi

MEDORBITS_ROOT="$(
  CDPATH= cd -- "$_mo_network_requested_root" &&
  pwd -P
)" || {
  printf '[ERROR] Unable to canonicalize project root.\n' >&2
  return 1
}

if [[ "$MEDORBITS_ROOT" != "$_mo_network_detected_root" ]]; then
  printf '[ERROR] Configured root does not match network module location.\n' >&2
  return 1
fi

MEDORBITS_PROJECT_ROOT="$MEDORBITS_ROOT"
export MEDORBITS_ROOT MEDORBITS_PROJECT_ROOT

# -----------------------------------------------------------------------------
# 03. Module configuration
# -----------------------------------------------------------------------------

MO_NETWORK_NAME="MedOrbits Network Utilities"
MO_NETWORK_VERSION="2.0.0"
MO_NETWORK_POLICY="MO-SHELL-NETWORK-002"

MO_NETWORK_TIMEOUT="${MEDORBITS_NETWORK_TIMEOUT:-15}"
MO_NETWORK_CONNECT_TIMEOUT="${MEDORBITS_NETWORK_CONNECT_TIMEOUT:-5}"
MO_NETWORK_RETRIES="${MEDORBITS_NETWORK_RETRIES:-3}"
MO_NETWORK_RETRY_DELAY="${MEDORBITS_NETWORK_RETRY_DELAY:-2}"

MO_NETWORK_USER_AGENT="${MEDORBITS_NETWORK_USER_AGENT:-MedOrbits-Global/4.1.0}"
MO_NETWORK_LOG="${MEDORBITS_NETWORK_LOG:-1}"

MO_NETWORK_DEFAULT_URL="${MEDORBITS_NETWORK_DEFAULT_URL:-https://example.com}"
MO_NETWORK_DNS_SERVER="${MEDORBITS_DNS_SERVER:-}"

MO_NETWORK_HTTP_CODE=""
MO_NETWORK_HTTP_STATUS=""
MO_NETWORK_LAST_ERROR=""

# -----------------------------------------------------------------------------
# 04. Optional logging integration
# -----------------------------------------------------------------------------

if [[ "${MEDORBITS_NETWORK_LOAD_LOGGING:-true}" == "true" ]]; then
  _mo_network_logging_file="$MEDORBITS_ROOT/shell/functions/logging.sh"

  if [[ -f "$_mo_network_logging_file" ]] &&
     ! declare -F mo_log >/dev/null 2>&1; then
    if [[ "${MEDORBITS_NETWORK_LOADING_LOGGING:-false}" != "true" ]]; then
      MEDORBITS_NETWORK_LOADING_LOGGING=true
      source "$_mo_network_logging_file" || {
        printf '[WARNING] Optional logging module could not be loaded.\n' >&2
      }
      unset MEDORBITS_NETWORK_LOADING_LOGGING
    fi
  fi
fi

unset _mo_network_logging_file

# -----------------------------------------------------------------------------
# 05. Logging
# -----------------------------------------------------------------------------

mo_network_log() {
  local level="${1:-INFO}"
  shift || true

  [[ "$MO_NETWORK_LOG" == "1" ]] || return 0

  if declare -F mo_log >/dev/null 2>&1; then
    mo_log "$level" "[NETWORK] $*"
    return $?
  fi

  case "$level" in
    ERROR|WARN|WARNING)
      printf '[%s] [NETWORK] %s\n' "$level" "$*" >&2
      ;;
    *)
      printf '[%s] [NETWORK] %s\n' "$level" "$*"
      ;;
  esac
}

mo_network_error() {
  MO_NETWORK_LAST_ERROR="$*"
  mo_network_log ERROR "$*"
  return 1
}

mo_network_warning() {
  mo_network_log WARN "$*"
}

mo_network_success() {
  mo_network_log SUCCESS "$*"
}

mo_network_info() {
  mo_network_log INFO "$*"
}

# -----------------------------------------------------------------------------
# 06. Configuration validation
# -----------------------------------------------------------------------------

mo_network_validate_number() {
  local name="${1:-value}"
  local value="${2:-}"
  local minimum="${3:-0}"
  local maximum="${4:-86400}"

  if [[ ! "$value" =~ ^[0-9]+$ ]]; then
    mo_network_error "$name must be a non-negative integer."
    return 1
  fi

  # Avoid arithmetic overflow from unreasonably long input.
  if (( ${#value} > 9 )); then
    mo_network_error "$name exceeds the supported numeric range."
    return 1
  fi

  if (( value < minimum || value > maximum )); then
    mo_network_error "$name must be between $minimum and $maximum."
    return 1
  fi

  return 0
}

mo_network_validate_config() {
  mo_network_validate_number timeout "$MO_NETWORK_TIMEOUT" 1 86400 ||
    return 1

  mo_network_validate_number connect-timeout \
    "$MO_NETWORK_CONNECT_TIMEOUT" 1 86400 || return 1

  mo_network_validate_number retries "$MO_NETWORK_RETRIES" 1 20 ||
    return 1

  mo_network_validate_number retry-delay "$MO_NETWORK_RETRY_DELAY" 0 3600 ||
    return 1

  if (( MO_NETWORK_CONNECT_TIMEOUT > MO_NETWORK_TIMEOUT )); then
    mo_network_error "Connection timeout cannot exceed total request timeout."
    return 1
  fi

  if [[ -z "$MO_NETWORK_USER_AGENT" ||
        "$MO_NETWORK_USER_AGENT" == *$'\n'* ||
        "$MO_NETWORK_USER_AGENT" == *$'\r'* ]]; then
    mo_network_error "Invalid network user-agent configuration."
    return 1
  fi

  return 0
}

# -----------------------------------------------------------------------------
# 07. Dependency validation
# -----------------------------------------------------------------------------

mo_network_require_curl() {
  if ! command -v curl >/dev/null 2>&1; then
    mo_network_error "curl is required but is not installed."
    return 1
  fi

  mo_network_validate_config
}

# -----------------------------------------------------------------------------
# 08. URL validation
# -----------------------------------------------------------------------------

mo_network_validate_url() {
  local url="${1:-}"

  if [[ -z "$url" ]]; then
    mo_network_error "URL is required."
    return 1
  fi

  if [[ "$url" == *[[:space:]]* ||
        "$url" == *$'\r'* ||
        "$url" == *$'\n'* ]]; then
    mo_network_error "URL contains whitespace or control characters."
    return 1
  fi

  # Accept HTTP(S), DNS names, IPv4, bracketed IPv6, optional ports,
  # and optional path/query/fragment. Userinfo is deliberately rejected.
  local pattern='^https?://(\[[0-9A-Fa-f:.]+\]|[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?)(:[0-9]{1,5})?([/?#][^[:space:]]*)?$'

  if [[ ! "$url" =~ $pattern ]]; then
    mo_network_error "Invalid HTTP/HTTPS URL format."
    return 1
  fi

  return 0
}

# -----------------------------------------------------------------------------
# 09. DNS hostname validation
# -----------------------------------------------------------------------------

mo_network_validate_hostname() {
  local hostname="${1:-}"

  if [[ -z "$hostname" || ${#hostname} -gt 253 ]]; then
    mo_network_error "Invalid hostname length."
    return 1
  fi

  if [[ "$hostname" == .* || "$hostname" == *. ||
        "$hostname" == *..* ]]; then
    mo_network_error "Invalid DNS hostname."
    return 1
  fi

  local label
  local -a labels

  IFS='.' read -r -a labels <<< "$hostname"

  for label in "${labels[@]}"; do
    if [[ ${#label} -gt 63 ||
          ! "$label" =~ ^[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?$ ]]; then
      mo_network_error "Invalid DNS hostname label."
      return 1
    fi
  done

  return 0
}

# -----------------------------------------------------------------------------
# 10. Safe diagnostic URL
# -----------------------------------------------------------------------------

mo_network_sanitize_url() {
  local url="${1:-}"

  # Do not print query parameters or fragments, which may contain tokens.
  url="${url%%\?*}"
  url="${url%%\#*}"

  printf '%s\n' "$url"
}

# -----------------------------------------------------------------------------
# 11. Connectivity check
# -----------------------------------------------------------------------------

mo_network_online() {
  mo_network_require_curl || return 1

  local url="${1:-$MO_NETWORK_DEFAULT_URL}"

  mo_network_validate_url "$url" || return 1

  mo_network_info "Checking network connectivity."

  local code

  code="$(
    curl \
      --silent \
      --output /dev/null \
      --write-out '%{http_code}' \
      --range 0-0 \
      --location \
      --connect-timeout "$MO_NETWORK_CONNECT_TIMEOUT" \
      --max-time "$MO_NETWORK_TIMEOUT" \
      --user-agent "$MO_NETWORK_USER_AGENT" \
      -- "$url" 2>/dev/null
  )" || {
    mo_network_error "Network connection failed."
    return 1
  }

  if [[ ! "$code" =~ ^[0-9]{3}$ || "$code" == "000" ]]; then
    mo_network_error "No valid HTTP response received."
    return 1
  fi

  MO_NETWORK_HTTP_CODE="$code"
  MO_NETWORK_HTTP_STATUS="$code"

  mo_network_success "Network connection established (HTTP $code)."
}

# -----------------------------------------------------------------------------
# 12. Network status
# -----------------------------------------------------------------------------

mo_network_status() {
  local status=0

  printf '\n'
  printf '%s\n' '========================================'
  printf '%s\n' 'MEDORBITS NETWORK STATUS'
  printf '%s\n' '========================================'

  printf 'Version:          %s\n' "$MO_NETWORK_VERSION"
  printf 'Timeout:          %s seconds\n' "$MO_NETWORK_TIMEOUT"
  printf 'Connect timeout:  %s seconds\n' "$MO_NETWORK_CONNECT_TIMEOUT"
  printf 'Retries:          %s\n' "$MO_NETWORK_RETRIES"
  printf 'Retry delay:      %s seconds\n' "$MO_NETWORK_RETRY_DELAY"

  if command -v curl >/dev/null 2>&1; then
    printf 'curl:             AVAILABLE\n'
  else
    printf 'curl:             MISSING\n'
    status=1
  fi

  if command -v dig >/dev/null 2>&1; then
    printf 'DNS tool:         dig\n'
  elif command -v nslookup >/dev/null 2>&1; then
    printf 'DNS tool:         nslookup\n'
  elif command -v host >/dev/null 2>&1; then
    printf 'DNS tool:         host\n'
  else
    printf 'DNS tool:         NOT AVAILABLE\n'
  fi

  printf 'Connectivity:     '

  if mo_network_online; then
    printf 'ONLINE\n'
  else
    printf 'UNAVAILABLE\n'
    status=1
  fi

  printf '%s\n' '========================================'

  return "$status"
}

# -----------------------------------------------------------------------------
# 13. DNS resolution
# -----------------------------------------------------------------------------

mo_network_dns() {
  local domain="${1:-}"

  mo_network_validate_hostname "$domain" || return 1

  if [[ -n "$MO_NETWORK_DNS_SERVER" ]]; then
    mo_network_validate_hostname "$MO_NETWORK_DNS_SERVER" || return 1
  fi

  mo_network_info "Resolving DNS hostname: $domain"

  if command -v dig >/dev/null 2>&1; then
    if [[ -n "$MO_NETWORK_DNS_SERVER" ]]; then
      dig "@$MO_NETWORK_DNS_SERVER" "$domain" A +short
    else
      dig "$domain" A +short
    fi
    return $?
  fi

  if command -v nslookup >/dev/null 2>&1; then
    if [[ -n "$MO_NETWORK_DNS_SERVER" ]]; then
      nslookup "$domain" "$MO_NETWORK_DNS_SERVER"
    else
      nslookup "$domain"
    fi
    return $?
  fi

  if command -v host >/dev/null 2>&1; then
    host "$domain"
    return $?
  fi

  mo_network_error "No DNS lookup utility is installed."
}

# -----------------------------------------------------------------------------
# 14. HTTP request
# -----------------------------------------------------------------------------

mo_network_http() {
  mo_network_require_curl || return 1

  local url="${1:-}"

  mo_network_validate_url "$url" || return 1
  shift

  mo_network_info "Sending HTTP request."

  curl \
    --silent \
    --show-error \
    --location \
    --connect-timeout "$MO_NETWORK_CONNECT_TIMEOUT" \
    --max-time "$MO_NETWORK_TIMEOUT" \
    --user-agent "$MO_NETWORK_USER_AGENT" \
    "$@" \
    --url "$url"
}

# -----------------------------------------------------------------------------
# 15. HTTP HEAD request
# -----------------------------------------------------------------------------

mo_network_head() {
  mo_network_require_curl || return 1

  local url="${1:-}"

  mo_network_validate_url "$url" || return 1

  curl \
    --silent \
    --show-error \
    --head \
    --location \
    --connect-timeout "$MO_NETWORK_CONNECT_TIMEOUT" \
    --max-time "$MO_NETWORK_TIMEOUT" \
    --user-agent "$MO_NETWORK_USER_AGENT" \
    --url "$url"
}

# -----------------------------------------------------------------------------
# 16. HTTP status code
# -----------------------------------------------------------------------------

mo_network_http_status() {
  mo_network_require_curl || return 1

  local url="${1:-}"

  mo_network_validate_url "$url" || return 1

  local code

  code="$(
    curl \
      --silent \
      --output /dev/null \
      --write-out '%{http_code}' \
      --location \
      --connect-timeout "$MO_NETWORK_CONNECT_TIMEOUT" \
      --max-time "$MO_NETWORK_TIMEOUT" \
      --user-agent "$MO_NETWORK_USER_AGENT" \
      --url "$url"
  )" || {
    MO_NETWORK_HTTP_CODE=""
    MO_NETWORK_HTTP_STATUS=""
    mo_network_error "Unable to retrieve HTTP status."
    return 1
  }

  if [[ ! "$code" =~ ^[0-9]{3}$ || "$code" == "000" ]]; then
    mo_network_error "No valid HTTP status received."
    return 1
  fi

  MO_NETWORK_HTTP_CODE="$code"
  MO_NETWORK_HTTP_STATUS="$code"

  printf '%s\n' "$code"
}

# -----------------------------------------------------------------------------
# 17. Endpoint availability
# -----------------------------------------------------------------------------

mo_network_check_endpoint() {
  local url="${1:-}"

  mo_network_validate_url "$url" || return 1

  local code

  code="$(mo_network_http_status "$url")" || return 1

  if [[ "$code" =~ ^2[0-9]{2}$ ]]; then
    mo_network_success "Endpoint returned HTTP $code."
    return 0
  fi

  mo_network_error "Endpoint returned HTTP $code."
}

# -----------------------------------------------------------------------------
# 18. Bounded retry helper
# -----------------------------------------------------------------------------

mo_network_retry() {
  if (( $# == 0 )); then
    mo_network_error "No command supplied for retry."
    return 2
  fi

  mo_network_validate_config || return 1

  local attempt=1
  local result=0

  while (( attempt <= MO_NETWORK_RETRIES )); do
    mo_network_info "Attempt $attempt of $MO_NETWORK_RETRIES."

    if "$@"; then
      mo_network_success "Operation completed on attempt $attempt."
      return 0
    else
      result=$?
    fi

    if (( attempt < MO_NETWORK_RETRIES )); then
      sleep "$MO_NETWORK_RETRY_DELAY" || return 1
    fi

    attempt=$((attempt + 1))
  done

  mo_network_error "Operation failed after $MO_NETWORK_RETRIES attempts (exit $result)."

  # Return a conventional nonzero failure code.
  return "$result"
}

# -----------------------------------------------------------------------------
# 19. Download
# -----------------------------------------------------------------------------

mo_network_download() {
  mo_network_require_curl || return 1

  local url="${1:-}"
  local destination="${2:-}"

  mo_network_validate_url "$url" || return 1

  if [[ -z "$destination" ]]; then
    mo_network_error "Download destination is required."
    return 1
  fi

  if [[ -L "$destination" ]]; then
    mo_network_error "Symbolic-link download destinations are not allowed."
    return 1
  fi

  local directory
  directory="$(dirname -- "$destination")"

  if [[ ! -d "$directory" || ! -w "$directory" ]]; then
    mo_network_error "Destination directory is missing or not writable."
    return 1
  fi

  if [[ -e "$destination" && ! -f "$destination" ]]; then
    mo_network_error "Download destination is not a regular file."
    return 1
  fi

  local temporary_file

  temporary_file="$(mktemp "${directory%/}/.medorbits-download.XXXXXXXX")" || {
    mo_network_error "Unable to create temporary download file."
    return 1
  }

  mo_network_info "Downloading file."

  if ! curl \
    --fail \
    --silent \
    --show-error \
    --location \
    --retry "$MO_NETWORK_RETRIES" \
    --retry-delay "$MO_NETWORK_RETRY_DELAY" \
    --connect-timeout "$MO_NETWORK_CONNECT_TIMEOUT" \
    --max-time "$MO_NETWORK_TIMEOUT" \
    --user-agent "$MO_NETWORK_USER_AGENT" \
    --output "$temporary_file" \
    --url "$url"; then

    rm -f -- "$temporary_file"
    mo_network_error "Download failed."
    return 1
  fi

  if [[ ! -f "$temporary_file" || ! -s "$temporary_file" ]]; then
    rm -f -- "$temporary_file"
    mo_network_error "Download produced an empty or invalid file."
    return 1
  fi

  if [[ -L "$destination" ]]; then
    rm -f -- "$temporary_file"
    mo_network_error "Download destination became a symbolic link."
    return 1
  fi

  if ! mv -f -- "$temporary_file" "$destination"; then
    rm -f -- "$temporary_file"
    mo_network_error "Unable to move downloaded file into destination."
    return 1
  fi

  mo_network_success "Download completed: $destination"
}

# -----------------------------------------------------------------------------
# 20. Upload
# -----------------------------------------------------------------------------

mo_network_upload() {
  mo_network_require_curl || return 1

  local url="${1:-}"
  local file="${2:-}"
  local field="${3:-file}"

  mo_network_validate_url "$url" || return 1

  if [[ ! -f "$file" || -L "$file" || ! -r "$file" ]]; then
    mo_network_error "Upload file is missing, unreadable or invalid."
    return 1
  fi

  if [[ ! "$field" =~ ^[A-Za-z_][A-Za-z0-9_.-]*$ ]]; then
    mo_network_error "Invalid multipart upload field name."
    return 1
  fi

  mo_network_info "Uploading file."

  curl \
    --fail \
    --silent \
    --show-error \
    --location \
    --connect-timeout "$MO_NETWORK_CONNECT_TIMEOUT" \
    --max-time "$MO_NETWORK_TIMEOUT" \
    --user-agent "$MO_NETWORK_USER_AGENT" \
    --form "${field}=@${file}" \
    --url "$url"
}

# -----------------------------------------------------------------------------
# 21. JSON validation
# -----------------------------------------------------------------------------

mo_network_validate_json() {
  local data="${1:-}"

  if [[ -z "$data" ]]; then
    mo_network_error "JSON request body is empty."
    return 1
  fi

  if command -v node >/dev/null 2>&1; then
    printf '%s' "$data" |
      node -e '
let input = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", chunk => input += chunk);
process.stdin.on("end", () => {
  try {
    JSON.parse(input);
  } catch {
    process.exitCode = 1;
  }
});
' >/dev/null 2>&1 || {
        mo_network_error "Request body contains invalid JSON."
        return 1
      }

    return 0
  fi

  if command -v python3 >/dev/null 2>&1; then
    printf '%s' "$data" |
      python3 -c '
import json
import sys
json.load(sys.stdin)
' >/dev/null 2>&1 || {
        mo_network_error "Request body contains invalid JSON."
        return 1
      }

    return 0
  fi

  if command -v jq >/dev/null 2>&1; then
    printf '%s' "$data" |
      jq empty >/dev/null 2>&1 || {
        mo_network_error "Request body contains invalid JSON."
        return 1
      }

    return 0
  fi

  mo_network_error "JSON validation requires Node.js, Python 3 or jq."
}

# -----------------------------------------------------------------------------
# 22. JSON GET
# -----------------------------------------------------------------------------

mo_network_json_get() {
  local url="${1:-}"

  mo_network_validate_url "$url" || return 1

  mo_network_http \
    --header 'Accept: application/json' \
    "$url"
}

# -----------------------------------------------------------------------------
# 23. JSON POST
# -----------------------------------------------------------------------------

mo_network_json_post() {
  mo_network_require_curl || return 1

  local url="${1:-}"
  local data="${2:-}"

  mo_network_validate_url "$url" || return 1
  mo_network_validate_json "$data" || return 1

  mo_network_info "Sending JSON POST request."

  curl \
    --fail \
    --silent \
    --show-error \
    --location \
    --connect-timeout "$MO_NETWORK_CONNECT_TIMEOUT" \
    --max-time "$MO_NETWORK_TIMEOUT" \
    --user-agent "$MO_NETWORK_USER_AGENT" \
    --header 'Content-Type: application/json' \
    --header 'Accept: application/json' \
    --data-binary "$data" \
    --url "$url"
}

# -----------------------------------------------------------------------------
# 24. Proxy credential redaction
# -----------------------------------------------------------------------------

mo_network_sanitize_proxy() {
  local proxy="${1:-}"

  if [[ "$proxy" == *"://"* ]]; then
    local scheme="${proxy%%://*}"
    local remainder="${proxy#*://}"

    if [[ "$remainder" == *@* ]]; then
      remainder="${remainder##*@}"
      proxy="${scheme}://[REDACTED]@${remainder}"
    fi
  fi

  # Hide query parameters, which may contain proxy tokens.
  proxy="${proxy%%\?*}"

  printf '%s\n' "$proxy"
}

# -----------------------------------------------------------------------------
# 25. Proxy inspection
# -----------------------------------------------------------------------------

mo_network_proxy() {
  printf '%s\n' 'MedOrbits Proxy Configuration'
  printf '%s\n' '----------------------------------------'

  local variable
  local value

  for variable in \
    HTTP_PROXY \
    HTTPS_PROXY \
    ALL_PROXY \
    NO_PROXY \
    http_proxy \
    https_proxy \
    all_proxy \
    no_proxy
  do
    if [[ -n "${!variable:-}" ]]; then
      value="${!variable}"

      case "$variable" in
        NO_PROXY|no_proxy)
          # Host allowlists are displayed, but values are not interpreted.
          printf '%s=%s\n' "$variable" "$value"
          ;;
        *)
          printf '%s=%s\n' \
            "$variable" "$(mo_network_sanitize_proxy "$value")"
          ;;
      esac
    fi
  done
}

# -----------------------------------------------------------------------------
# 26. Local IP inspection
# -----------------------------------------------------------------------------

mo_network_local_ip() {
  if command -v ip >/dev/null 2>&1; then
    ip -brief address
    return $?
  fi

  if command -v ifconfig >/dev/null 2>&1; then
    ifconfig
    return $?
  fi

  mo_network_error "No local network inspection utility is installed."
}

# -----------------------------------------------------------------------------
# 27. Public IP inspection
# -----------------------------------------------------------------------------

mo_network_public_ip() {
  mo_network_require_curl || return 1

  mo_network_info "Retrieving public IP address."

  curl \
    --silent \
    --show-error \
    --location \
    --connect-timeout "$MO_NETWORK_CONNECT_TIMEOUT" \
    --max-time "$MO_NETWORK_TIMEOUT" \
    --user-agent "$MO_NETWORK_USER_AGENT" \
    --url "https://api.ipify.org"
}

# -----------------------------------------------------------------------------
# 28. Ping
# -----------------------------------------------------------------------------

mo_network_ping() {
  local host="${1:-}"

  mo_network_validate_hostname "$host" || return 1

  if ! command -v ping >/dev/null 2>&1; then
    mo_network_error "ping command is not installed."
    return 1
  fi

  ping -c 4 "$host"
}

# -----------------------------------------------------------------------------
# 29. Diagnostics
# -----------------------------------------------------------------------------

mo_network_diagnostics() {
  printf '\n'
  printf '%s\n' '========================================'
  printf '%s\n' 'MEDORBITS NETWORK DIAGNOSTICS'
  printf '%s\n' '========================================'

  printf 'Version:          %s\n' "$MO_NETWORK_VERSION"
  printf 'Timeout:          %s seconds\n' "$MO_NETWORK_TIMEOUT"
  printf 'Connect timeout:  %s seconds\n' "$MO_NETWORK_CONNECT_TIMEOUT"
  printf 'Retries:          %s\n' "$MO_NETWORK_RETRIES"
  printf 'Retry delay:      %s seconds\n' "$MO_NETWORK_RETRY_DELAY"

  printf '\n%s\n' 'Available tools:'

  local tool

  for tool in curl dig nslookup host ping ip ifconfig jq node python3; do
    if command -v "$tool" >/dev/null 2>&1; then
      printf '  [AVAILABLE] %s\n' "$tool"
    else
      printf '  [MISSING]   %s\n' "$tool"
    fi
  done

  printf '\n%s\n' 'Configuration:'

  if mo_network_validate_config; then
    printf '  [VALID] Network configuration\n'
  else
    printf '  [INVALID] Network configuration\n'
  fi

  printf '\n%s\n' 'Connectivity:'

  if mo_network_online; then
    printf '  [ONLINE] HTTP %s\n' "$MO_NETWORK_HTTP_CODE"
  else
    printf '  [UNAVAILABLE]\n'
  fi

  printf '%s\n' '========================================'
}

# -----------------------------------------------------------------------------
# 30. State management
# -----------------------------------------------------------------------------

mo_network_reset_state() {
  MO_NETWORK_HTTP_CODE=""
  MO_NETWORK_HTTP_STATUS=""
  MO_NETWORK_LAST_ERROR=""
}

mo_network_last_error() {
  if [[ -z "$MO_NETWORK_LAST_ERROR" ]]; then
    printf 'No recorded network error.\n'
    return 0
  fi

  printf '%s\n' "$MO_NETWORK_LAST_ERROR"
}

# -----------------------------------------------------------------------------
# 31. Command router
# -----------------------------------------------------------------------------

mo_network() {
  local command_name="${1:-help}"
  shift || true

  case "$command_name" in
    status)
      mo_network_status
      ;;

    online)
      mo_network_online "$@"
      ;;

    dns)
      mo_network_dns "$@"
      ;;

    http)
      mo_network_http "$@"
      ;;

    head)
      mo_network_head "$@"
      ;;

    http-status)
      mo_network_http_status "$@"
      ;;

    endpoint)
      mo_network_check_endpoint "$@"
      ;;

    retry)
      mo_network_retry "$@"
      ;;

    download)
      mo_network_download "$@"
      ;;

    upload)
      mo_network_upload "$@"
      ;;

    json-get)
      mo_network_json_get "$@"
      ;;

    json-post)
      mo_network_json_post "$@"
      ;;

    proxy)
      mo_network_proxy
      ;;

    local-ip)
      mo_network_local_ip
      ;;

    public-ip)
      mo_network_public_ip
      ;;

    ping)
      mo_network_ping "$@"
      ;;

    diagnostics)
      mo_network_diagnostics
      ;;

    last-error)
      mo_network_last_error
      ;;

    reset)
      mo_network_reset_state
      ;;

    help|--help|-h)
      cat <<'HELP'
MedOrbits Network Utilities

Usage:
  mo_network <command> [arguments]

Connectivity:
  status
  online [url]
  dns <hostname>
  ping <hostname>

HTTP:
  http <url> [curl-options...]
  head <url>
  http-status <url>
  endpoint <url>

Transfers:
  download <url> <destination>
  upload <url> <file> [multipart-field]

JSON:
  json-get <url>
  json-post <url> '<json-body>'

Network inspection:
  proxy
  local-ip
  public-ip
  diagnostics

Utilities:
  retry <command> [arguments...]
  last-error
  reset

Configuration:
  MEDORBITS_NETWORK_TIMEOUT
  MEDORBITS_NETWORK_CONNECT_TIMEOUT
  MEDORBITS_NETWORK_RETRIES
  MEDORBITS_NETWORK_RETRY_DELAY
  MEDORBITS_NETWORK_USER_AGENT
  MEDORBITS_NETWORK_DEFAULT_URL
  MEDORBITS_NETWORK_LOG
  MEDORBITS_DNS_SERVER

Notes:
  - HTTP requests do not automatically treat HTTP 4xx/5xx as transport errors.
  - endpoint checks accept HTTP 2xx responses.
  - Downloads use temporary files before replacing destinations.
  - Uploads require an HTTP endpoint that accepts multipart/form-data.
  - Retry accepts a command and its arguments; use only trusted commands.
HELP
      ;;

    *)
      mo_network_error "Unknown network command: $command_name"
      return 1
      ;;
  esac
}

# -----------------------------------------------------------------------------
# 32. Public metadata
# -----------------------------------------------------------------------------

export MO_NETWORK_NAME
export MO_NETWORK_VERSION
export MO_NETWORK_POLICY

# -----------------------------------------------------------------------------
# 33. Initialization complete
# -----------------------------------------------------------------------------

unset _mo_network_source
unset _mo_network_function_dir
unset _mo_network_detected_root
unset _mo_network_requested_root

MEDORBITS_NETWORK_LOADED="true"
export MEDORBITS_NETWORK_LOADED

if [[ "${MEDORBITS_NETWORK_QUIET_INIT:-0}" != "1" ]]; then
  mo_network_log DEBUG \
    "Network utilities v${MO_NETWORK_VERSION} initialized."
fi

# =============================================================================
# END OF MEDORBITS NETWORK UTILITIES
# =============================================================================
