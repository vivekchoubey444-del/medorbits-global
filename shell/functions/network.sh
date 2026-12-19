#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# File: shell/functions/network.sh
# Version: 1.0.0
#
# PURPOSE
#   Centralized network operations and connectivity diagnostics.
#
# FEATURES
#   - Internet connectivity checks
#   - DNS resolution
#   - HTTP/HTTPS endpoint checks
#   - HTTP request helpers
#   - File download and upload
#   - Configurable retry and timeout
#   - Proxy inspection
#   - IP address inspection
#   - Network diagnostics
#   - Endpoint availability monitoring
#   - JSON response support
#   - Centralized logging integration
#
# REQUIREMENTS
#   - Bash 4+
#   - curl for HTTP operations
#   - Optional: dig, nslookup, ping, jq
#
# USAGE
#   source shell/functions/network.sh
#   mo_network status
#   mo_network dns example.com
#   mo_network http https://example.com
#   mo_network download https://example.com/file.zip ./file.zip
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

if [[ "${MEDORBITS_NETWORK_LOADED:-0}" == "1" ]]; then
    return 0
fi

MEDORBITS_NETWORK_LOADED=1

MO_NETWORK_VERSION="1.0.0"

# ---------------------------------------------------------------------------
# CONFIGURATION
# ---------------------------------------------------------------------------

MO_NETWORK_TIMEOUT="${MEDORBITS_NETWORK_TIMEOUT:-15}"
MO_NETWORK_CONNECT_TIMEOUT="${MEDORBITS_NETWORK_CONNECT_TIMEOUT:-5}"
MO_NETWORK_RETRIES="${MEDORBITS_NETWORK_RETRIES:-3}"
MO_NETWORK_RETRY_DELAY="${MEDORBITS_NETWORK_RETRY_DELAY:-2}"

MO_NETWORK_USER_AGENT="${MEDORBITS_NETWORK_USER_AGENT:-MedOrbits-Global/1.0}"
MO_NETWORK_LOG="${MEDORBITS_NETWORK_LOG:-1}"

MO_NETWORK_DEFAULT_URL="${MEDORBITS_NETWORK_DEFAULT_URL:-https://example.com}"
MO_NETWORK_DNS_SERVER="${MEDORBITS_DNS_SERVER:-}"

MO_NETWORK_HTTP_CODE=""
MO_NETWORK_HTTP_STATUS=""
MO_NETWORK_LAST_ERROR=""

# ---------------------------------------------------------------------------
# LOGGING INTEGRATION
# ---------------------------------------------------------------------------

if [[ -f "$MEDORBITS_ROOT/shell/functions/logging.sh" ]]; then
    source "$MEDORBITS_ROOT/shell/functions/logging.sh"
fi

mo_network_log() {
    local level="${1:-INFO}"
    shift || true

    if [[ "$MO_NETWORK_LOG" != "1" ]]; then
        return 0
    fi

    if declare -F mo_log >/dev/null 2>&1; then
        mo_log "$level" "[NETWORK] $*"
    else
        printf '[%s] [NETWORK] %s\n' "$level" "$*" >&2
    fi
}

mo_network_error() {
    MO_NETWORK_LAST_ERROR="$*"
    mo_network_log ERROR "$*"
    return 1
}

mo_network_success() {
    mo_network_log SUCCESS "$*"
}

mo_network_info() {
    mo_network_log INFO "$*"
}

# ---------------------------------------------------------------------------
# BASIC VALIDATION
# ---------------------------------------------------------------------------

mo_network_require_curl() {
    command -v curl >/dev/null 2>&1 || {
        mo_network_error "curl is required but is not installed."
        return 1
    }
}

mo_network_validate_url() {
    local url="${1:-}"

    [[ "$url" =~ ^https?://[^[:space:]]+$ ]] || {
        mo_network_error "Invalid HTTP/HTTPS URL: $url"
        return 1
    }
}

mo_network_validate_number() {
    local name="${1:-value}"
    local value="${2:-}"

    [[ "$value" =~ ^[0-9]+$ ]] || {
        mo_network_error "$name must be a non-negative integer."
        return 1
    }
}

# ---------------------------------------------------------------------------
# CONNECTIVITY
# ---------------------------------------------------------------------------

mo_network_online() {
    mo_network_require_curl || return 1

    local url="${1:-$MO_NETWORK_DEFAULT_URL}"

    mo_network_validate_url "$url" || return 1

    mo_network_info "Checking connectivity: $url"

    curl \
        --silent \
        --show-error \
        --location \
        --head \
        --connect-timeout "$MO_NETWORK_CONNECT_TIMEOUT" \
        --max-time "$MO_NETWORK_TIMEOUT" \
        "$url" >/dev/null 2>&1
}

mo_network_status() {
    local status=0

    printf 'MedOrbits Network Status\n'
    printf '%s\n' '----------------------------------------'

    printf 'Version:       %s\n' "$MO_NETWORK_VERSION"
    printf 'Timeout:       %s seconds\n' "$MO_NETWORK_TIMEOUT"
    printf 'Retries:       %s\n' "$MO_NETWORK_RETRIES"

    if mo_network_online; then
        printf 'Connectivity:  ONLINE\n'
    else
        printf 'Connectivity:  OFFLINE OR UNAVAILABLE\n'
        status=1
    fi

    if command -v curl >/dev/null 2>&1; then
        printf 'curl:          AVAILABLE\n'
    else
        printf 'curl:          MISSING\n'
        status=1
    fi

    if command -v dig >/dev/null 2>&1; then
        printf 'DNS tool:      dig\n'
    elif command -v nslookup >/dev/null 2>&1; then
        printf 'DNS tool:      nslookup\n'
    else
        printf 'DNS tool:      NOT AVAILABLE\n'
    fi

    return "$status"
}

# ---------------------------------------------------------------------------
# DNS RESOLUTION
# ---------------------------------------------------------------------------

mo_network_dns() {
    local domain="${1:-}"

    if [[ -z "$domain" ]]; then
        mo_network_error "Domain name is required."
        return 1
    fi

    if [[ "$domain" =~ [^A-Za-z0-9._:-] ]]; then
        mo_network_error "Invalid DNS hostname."
        return 1
    fi

    mo_network_info "Resolving DNS: $domain"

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

# ---------------------------------------------------------------------------
# HTTP REQUEST
# ---------------------------------------------------------------------------

mo_network_http() {
    mo_network_require_curl || return 1

    local url="${1:-}"

    mo_network_validate_url "$url" || return 1

    shift || true

    mo_network_info "HTTP request: $url"

    curl \
        --silent \
        --show-error \
        --location \
        --connect-timeout "$MO_NETWORK_CONNECT_TIMEOUT" \
        --max-time "$MO_NETWORK_TIMEOUT" \
        --user-agent "$MO_NETWORK_USER_AGENT" \
        "$@" \
        "$url"
}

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
        "$url"
}

mo_network_http_status() {
    mo_network_require_curl || return 1

    local url="${1:-}"

    mo_network_validate_url "$url" || return 1

    MO_NETWORK_HTTP_CODE="$(
        curl \
            --silent \
            --output /dev/null \
            --write-out '%{http_code}' \
            --location \
            --connect-timeout "$MO_NETWORK_CONNECT_TIMEOUT" \
            --max-time "$MO_NETWORK_TIMEOUT" \
            "$url"
    )" || {
        mo_network_error "Unable to retrieve HTTP status: $url"
        return 1
    }

    printf '%s\n' "$MO_NETWORK_HTTP_CODE"
}

mo_network_check_endpoint() {
    local url="${1:-}"

    mo_network_validate_url "$url" || return 1

    local code
    code="$(mo_network_http_status "$url")" || return 1

    if [[ "$code" =~ ^2[0-9][0-9]$ ]]; then
        mo_network_success "Endpoint available: $url (HTTP $code)"
        return 0
    fi

    mo_network_error "Endpoint returned HTTP $code: $url"
}

# ---------------------------------------------------------------------------
# RETRY HANDLING
# ---------------------------------------------------------------------------

mo_network_retry() {
    if [[ "$#" -eq 0 ]]; then
        mo_network_error "No command supplied for retry."
        return 2
    fi

    mo_network_validate_number retries "$MO_NETWORK_RETRIES" || return 1
    mo_network_validate_number delay "$MO_NETWORK_RETRY_DELAY" || return 1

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
            sleep "$MO_NETWORK_RETRY_DELAY"
        fi

        (( attempt += 1 ))
    done

    mo_network_error "Operation failed after $MO_NETWORK_RETRIES attempts. Exit code: $result"
    return "$result"
}

# ---------------------------------------------------------------------------
# DOWNLOAD
# ---------------------------------------------------------------------------

mo_network_download() {
    mo_network_require_curl || return 1

    local url="${1:-}"
    local destination="${2:-}"

    mo_network_validate_url "$url" || return 1

    if [[ -z "$destination" ]]; then
        mo_network_error "Download destination is required."
        return 1
    fi

    local directory
    directory="$(dirname "$destination")"

    [[ -d "$directory" ]] || {
        mo_network_error "Destination directory does not exist: $directory"
        return 1
    }

    mo_network_info "Downloading $url"

    curl \
        --fail \
        --show-error \
        --location \
        --retry "$MO_NETWORK_RETRIES" \
        --retry-delay "$MO_NETWORK_RETRY_DELAY" \
        --connect-timeout "$MO_NETWORK_CONNECT_TIMEOUT" \
        --max-time "$MO_NETWORK_TIMEOUT" \
        --user-agent "$MO_NETWORK_USER_AGENT" \
        --output "$destination" \
        "$url" || {
            mo_network_error "Download failed: $url"
            return 1
        }

    mo_network_success "Downloaded file: $destination"
}

# ---------------------------------------------------------------------------
# UPLOAD
# ---------------------------------------------------------------------------

mo_network_upload() {
    mo_network_require_curl || return 1

    local url="${1:-}"
    local file="${2:-}"
    local field="${3:-file}"

    mo_network_validate_url "$url" || return 1

    if [[ ! -f "$file" || ! -r "$file" ]]; then
        mo_network_error "Upload file is missing or unreadable: $file"
        return 1
    fi

    mo_network_info "Uploading file: $file"

    curl \
        --fail \
        --show-error \
        --location \
        --connect-timeout "$MO_NETWORK_CONNECT_TIMEOUT" \
        --max-time "$MO_NETWORK_TIMEOUT" \
        --user-agent "$MO_NETWORK_USER_AGENT" \
        --form "${field}=@${file}" \
        "$url"
}

# ---------------------------------------------------------------------------
# JSON REQUEST
# ---------------------------------------------------------------------------

mo_network_json_get() {
    local url="${1:-}"

    mo_network_validate_url "$url" || return 1

    mo_network_http \
        --header 'Accept: application/json' \
        "$url"
}

mo_network_json_post() {
    mo_network_require_curl || return 1

    local url="${1:-}"
    local data="${2:-}"

    mo_network_validate_url "$url" || return 1

    if [[ -z "$data" ]]; then
        mo_network_error "JSON request body is required."
        return 1
    fi

    mo_network_info "Sending JSON POST request: $url"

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
        --data "$data" \
        "$url"
}

# ---------------------------------------------------------------------------
# PROXY INSPECTION
# ---------------------------------------------------------------------------

mo_network_proxy() {
    printf 'MedOrbits Proxy Configuration\n'
    printf '%s\n' '----------------------------------------'

    local variable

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
            printf '%s=%s\n' "$variable" "${!variable}"
        fi
    done
}

# ---------------------------------------------------------------------------
# IP ADDRESS INSPECTION
# ---------------------------------------------------------------------------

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

mo_network_public_ip() {
    mo_network_require_curl || return 1

    mo_network_info "Retrieving public IP address."

    curl \
        --silent \
        --show-error \
        --location \
        --connect-timeout "$MO_NETWORK_CONNECT_TIMEOUT" \
        --max-time "$MO_NETWORK_TIMEOUT" \
        https://api.ipify.org
}

# ---------------------------------------------------------------------------
# PING
# ---------------------------------------------------------------------------

mo_network_ping() {
    local host="${1:-}"

    if [[ -z "$host" ]]; then
        mo_network_error "Hostname or IP address is required."
        return 1
    fi

    if [[ "$host" =~ [^A-Za-z0-9._:-] ]]; then
        mo_network_error "Invalid hostname."
        return 1
    fi

    command -v ping >/dev/null 2>&1 || {
        mo_network_error "ping command is not installed."
        return 1
    }

    ping -c 4 "$host"
}

# ---------------------------------------------------------------------------
# NETWORK DIAGNOSTICS
# ---------------------------------------------------------------------------

mo_network_diagnostics() {
    printf '\n'
    printf '%s\n' '========================================'
    printf '%s\n' 'MEDORBITS NETWORK DIAGNOSTICS'
    printf '%s\n' '========================================'

    printf 'Version:          %s\n' "$MO_NETWORK_VERSION"
    printf 'Timeout:          %s seconds\n' "$MO_NETWORK_TIMEOUT"
    printf 'Connect timeout:  %s seconds\n' "$MO_NETWORK_CONNECT_TIMEOUT"
    printf 'Retries:          %s\n' "$MO_NETWORK_RETRIES"
    printf 'User agent:       %s\n' "$MO_NETWORK_USER_AGENT"

    printf '\n%s\n' 'Available tools:'

    local tool

    for tool in curl dig nslookup host ping ip ifconfig jq; do
        if command -v "$tool" >/dev/null 2>&1; then
            printf '  [AVAILABLE] %s\n' "$tool"
        else
            printf '  [MISSING]   %s\n' "$tool"
        fi
    done

    printf '\n%s\n' 'Connectivity:'

    if mo_network_online; then
        printf '  ONLINE\n'
    else
        printf '  UNAVAILABLE\n'
    fi

    printf '%s\n' '========================================'
}

# ---------------------------------------------------------------------------
# NETWORK COUNTERS AND STATE
# ---------------------------------------------------------------------------

mo_network_reset_state() {
    MO_NETWORK_HTTP_CODE=""
    MO_NETWORK_HTTP_STATUS=""
    MO_NETWORK_LAST_ERROR=""
}

mo_network_last_error() {
    printf '%s\n' "$MO_NETWORK_LAST_ERROR"
}

# ---------------------------------------------------------------------------
# COMMAND ROUTER
# ---------------------------------------------------------------------------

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
MedOrbits Network Functions

Usage:
  mo_network <command> [arguments]

Connectivity:
  status
  online [url]
  dns <domain>
  ping <host>

HTTP:
  http <url> [curl-options...]
  head <url>
  http-status <url>
  endpoint <url>

Transfers:
  download <url> <destination>
  upload <url> <file> [field]

JSON:
  json-get <url>
  json-post <url> '<json-body>'

Network:
  proxy
  local-ip
  public-ip
  diagnostics

Utilities:
  retry <command> [arguments...]
  last-error
  reset
HELP
            ;;

        *)
            mo_network_error "Unknown network command: $command_name"
            return 1
            ;;
    esac
}

# ---------------------------------------------------------------------------
# INITIALIZATION
# ---------------------------------------------------------------------------

if [[ "${MEDORBITS_NETWORK_QUIET_INIT:-0}" != "1" ]]; then
    mo_network_log DEBUG \
        "Network module v${MO_NETWORK_VERSION} initialized."
fi
