
#!/usr/bin/env bash
# ==============================================================================
# MEDORBITS - COMMIT MESSAGE VALIDATOR
# File: .github/scripts/validate-commit-message.sh
# Version: 4.0.0
# Bash: 4+
#
# Format:
#   type(scope): subject
#   type: subject
#   type(scope)!: subject
#   type!: subject
#
# Exit codes:
#   0 = Valid commit message
#   1 = Invalid commit message
#   2 = Usage or configuration error
#
# Security:
#   - Read-only validation
#   - Rejects symlinked input files
#   - Does not print the commit body or full subject
#   - Enforces a maximum input size
# ==============================================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

# ==============================================================================
# CONFIGURATION
# ==============================================================================

readonly SCRIPT_NAME="validate-commit-message.sh"
readonly VERSION="4.0.0"

readonly DEFAULT_MAX_SUBJECT_LENGTH=100
readonly DEFAULT_MAX_HEADER_LENGTH=120
readonly MAX_MESSAGE_FILE_SIZE=1048576
readonly MAX_CONFIG_LIMIT=10000

readonly ALLOWED_TYPES=(
    feat fix docs style refactor perf test build ci chore revert security
)

# ==============================================================================
# LOGGING
# ==============================================================================

log() {
    printf '[COMMIT-MSG] %s\n' "$*"
}

fail() {
    printf '[COMMIT-MSG] INVALID: %s\n' "$*" >&2
    exit 1
}

usage_error() {
    printf '[COMMIT-MSG] ERROR: %s\n' "$*" >&2
    exit 2
}

# ==============================================================================
# USAGE
# ==============================================================================

usage() {
    cat <<'USAGE'
MedOrbits Commit Message Validator v4.0.0

Usage:
  bash .github/scripts/validate-commit-message.sh MESSAGE_FILE
  bash .github/scripts/validate-commit-message.sh --help
  bash .github/scripts/validate-commit-message.sh --version

Supported types:
  feat fix docs style refactor perf test build ci chore revert security

Conventional Commit formats:
  type(scope): subject
  type: subject
  type(scope)!: subject
  type!: subject

Rules:
  - Type must be lowercase and supported.
  - Scope is optional.
  - Scope allows letters, digits, dots, underscores, hyphens and slashes.
  - Breaking-change marker ! is optional.
  - Exactly one space must follow the colon.
  - Subject must begin with a letter or digit.
  - Subject must not be empty.
  - Subject must not have leading or trailing whitespace.
  - Subject maximum length: 100 characters by default.
  - Header maximum length: 120 characters by default.
  - Merge, fixup, squash and amend headers are rejected.
  - Input must be a readable regular file.
  - Symbolic-link input files are rejected.
  - Maximum message file size: 1 MB.

Environment:
  MAX_SUBJECT_LENGTH
  MAX_HEADER_LENGTH

Exit codes:
  0 = Valid commit message
  1 = Invalid commit message
  2 = Usage or configuration error
USAGE
}

# ==============================================================================
# ARGUMENT VALIDATION
# ==============================================================================

if (($# == 1)); then
    case "$1" in
        --help|-h)
            usage
            exit 0
            ;;
        --version)
            printf '%s %s\n' "$SCRIPT_NAME" "$VERSION"
            exit 0
            ;;
    esac
fi

if (($# != 1)); then
    usage_error "Expected exactly one commit-message file path."
fi

MESSAGE_FILE="$1"

[[ -n "$MESSAGE_FILE" ]] ||
    usage_error "Commit-message file path cannot be empty."

[[ ! -L "$MESSAGE_FILE" ]] ||
    usage_error "Symbolic-link message files are not permitted."

[[ -f "$MESSAGE_FILE" ]] ||
    usage_error "Commit-message file does not exist or is not a regular file."

[[ -r "$MESSAGE_FILE" ]] ||
    usage_error "Commit-message file is not readable."

# ==============================================================================
# DEPENDENCY VALIDATION
# ==============================================================================

for dependency in awk wc od; do
    command -v "$dependency" >/dev/null 2>&1 ||
        usage_error "Required command '$dependency' is unavailable."
done

# ==============================================================================
# CONFIGURATION VALIDATION
# ==============================================================================

validate_positive_integer() {
    local name="$1"
    local value="$2"

    [[ "$value" =~ ^[1-9][0-9]*$ ]] ||
        usage_error "$name must be a positive integer."

    (( ${#value} <= 5 )) ||
        usage_error "$name exceeds the permitted configuration limit."

    (( 10#$value <= MAX_CONFIG_LIMIT )) ||
        usage_error "$name exceeds the permitted configuration limit."
}

MAX_SUBJECT_LENGTH="${MAX_SUBJECT_LENGTH:-$DEFAULT_MAX_SUBJECT_LENGTH}"
MAX_HEADER_LENGTH="${MAX_HEADER_LENGTH:-$DEFAULT_MAX_HEADER_LENGTH}"

validate_positive_integer "MAX_SUBJECT_LENGTH" "$MAX_SUBJECT_LENGTH"
validate_positive_integer "MAX_HEADER_LENGTH" "$MAX_HEADER_LENGTH"

readonly MAX_SUBJECT_LENGTH
readonly MAX_HEADER_LENGTH

# ==============================================================================
# FILE SIZE VALIDATION
# ==============================================================================

FILE_SIZE="$(wc -c < "$MESSAGE_FILE")"
FILE_SIZE="${FILE_SIZE//[[:space:]]/}"

[[ "$FILE_SIZE" =~ ^[0-9]+$ ]] ||
    usage_error "Unable to determine commit-message file size."

(( FILE_SIZE > 0 )) ||
    fail "Commit-message file is empty."

(( FILE_SIZE <= MAX_MESSAGE_FILE_SIZE )) ||
    fail "Commit-message file exceeds the 1 MB size limit."

# ==============================================================================
# COMPLETE FILE VALIDATION
# ==============================================================================

# Detect null bytes without printing message contents.
if od -An -v -t x1 "$MESSAGE_FILE" |
    awk '
        {
            for (i = 1; i <= NF; i++) {
                if ($i == "00") {
                    found = 1
                }
            }
        }
        END {
            exit(found ? 0 : 1)
        }
    '
then
    fail "Commit message contains a null byte."
fi

# Reject UTF-8 BOM.
FIRST_BYTES="$(od -An -N3 -t x1 "$MESSAGE_FILE" | tr -d '[:space:]')"

[[ "$FIRST_BYTES" != "efbbbf" ]] ||
    fail "UTF-8 BOM is not permitted."

# Reject carriage returns anywhere in the file.
if LC_ALL=C grep -q $'\r' "$MESSAGE_FILE"; then
    fail "Commit message contains carriage returns. Use LF line endings."
fi

# ==============================================================================
# READ HEADER
# ==============================================================================

RAW_HEADER=""

if IFS= read -r RAW_HEADER < "$MESSAGE_FILE"; then
    :
else
    # Accept a final header without a trailing newline.
    :
fi

[[ -n "$RAW_HEADER" ]] ||
    fail "Commit header is empty."

HEADER="$RAW_HEADER"

# ==============================================================================
# HEADER WHITESPACE VALIDATION
# ==============================================================================

if [[ "$HEADER" =~ ^[[:space:]] ]]; then
    fail "Header must not start with whitespace."
fi

if [[ "$HEADER" =~ [[:space:]]$ ]]; then
    fail "Header must not end with whitespace."
fi

if [[ "$HEADER" == *$'\t'* ]]; then
    fail "Header must not contain tab characters."
fi

# Reject control characters.
if LC_ALL=C grep -q '[[:cntrl:]]' <<< "$HEADER"; then
    fail "Header contains unsupported control characters."
fi

# ==============================================================================
# SPECIAL COMMIT HEADER VALIDATION
# ==============================================================================

case "$HEADER" in
    "Merge "*)
        fail "Merge commit messages are not accepted."
        ;;
    "fixup! "*)
        fail "Fixup commit messages are not accepted."
        ;;
    "squash! "*)
        fail "Squash commit messages are not accepted."
        ;;
    "amend! "*)
        fail "Amend commit messages are not accepted."
        ;;
esac

# ==============================================================================
# CONFLICT MARKER VALIDATION
# ==============================================================================

if [[ "$HEADER" == *"<<<<<<<"* ||
      "$HEADER" == *">>>>>>>"* ||
      "$HEADER" == *"======="* ]]; then
    fail "Header contains a possible conflict marker."
fi

# ==============================================================================
# HEADER REGEX
# ==============================================================================

TYPE_PATTERN='(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert|security)'
SCOPE_PATTERN='[A-Za-z0-9._/-]+'

HEADER_REGEX="^${TYPE_PATTERN}(\(${SCOPE_PATTERN}\))?!?: [^[:space:]].*$"

if [[ ! "$HEADER" =~ $HEADER_REGEX ]]; then
    fail "Invalid header. Expected type(scope): subject or type: subject."
fi

# ==============================================================================
# EXTRACT COMPONENTS
# ==============================================================================

TYPE=""
SCOPE=""
SUBJECT=""
BREAKING_MARKER=""
BREAKING_CHANGE=false

if [[ "$HEADER" =~ ^${TYPE_PATTERN}(\(([A-Za-z0-9._/-]+)\))?(!)?:\ (.*)$ ]]; then
    TYPE="${BASH_REMATCH[1]}"
    SCOPE="${BASH_REMATCH[3]:-}"
    BREAKING_MARKER="${BASH_REMATCH[4]:-}"
    SUBJECT="${BASH_REMATCH[5]}"
else
    fail "Unable to extract commit header components."
fi

if [[ -n "$BREAKING_MARKER" ]]; then
    BREAKING_CHANGE=true
fi

# ==============================================================================
# SUBJECT VALIDATION
# ==============================================================================

[[ -n "$SUBJECT" ]] ||
    fail "Commit subject must not be empty."

if [[ "$SUBJECT" =~ ^[[:space:]] ]]; then
    fail "Subject must not start with whitespace."
fi

if [[ "$SUBJECT" =~ [[:space:]]$ ]]; then
    fail "Subject must not end with whitespace."
fi

if [[ "$SUBJECT" =~ ^[^[:alnum:]] ]]; then
    fail "Subject must begin with a letter or digit."
fi

if [[ ! "$SUBJECT" =~ [[:alnum:]] ]]; then
    fail "Subject must contain at least one alphanumeric character."
fi

# ==============================================================================
# SUBJECT LENGTH
# ==============================================================================

SUBJECT_LENGTH="$(
    LC_ALL=C awk -v text="$SUBJECT" \
        'BEGIN { print length(text) }'
)"

[[ "$SUBJECT_LENGTH" =~ ^[0-9]+$ ]] ||
    usage_error "Unable to determine subject length."

if (( SUBJECT_LENGTH > MAX_SUBJECT_LENGTH )); then
    fail "Subject exceeds the configured maximum length of ${MAX_SUBJECT_LENGTH}."
fi

# ==============================================================================
# HEADER LENGTH
# ==============================================================================

HEADER_LENGTH="$(
    LC_ALL=C awk -v text="$HEADER" \
        'BEGIN { print length(text) }'
)"

[[ "$HEADER_LENGTH" =~ ^[0-9]+$ ]] ||
    usage_error "Unable to determine header length."

if (( HEADER_LENGTH > MAX_HEADER_LENGTH )); then
    fail "Header exceeds the configured maximum length of ${MAX_HEADER_LENGTH}."
fi

# ==============================================================================
# SUBJECT QUALITY CHECKS
# ==============================================================================

case "${SUBJECT,,}" in
    "update"|"updates"|"changes"|"misc"|"stuff"|"fixes"|"work")
        fail "Subject is too generic. Describe the actual change."
        ;;
esac

# ==============================================================================
# SUCCESS REPORT
# ==============================================================================

log "VALID"
printf 'Type: %s\n' "$TYPE"

if [[ -n "$SCOPE" ]]; then
    printf 'Scope: present\n'
else
    printf 'Scope: none\n'
fi

printf 'Breaking change: %s\n' "$BREAKING_CHANGE"
printf 'Subject length: %s/%s\n' "$SUBJECT_LENGTH" "$MAX_SUBJECT_LENGTH"
printf 'Header length: %s/%s\n' "$HEADER_LENGTH" "$MAX_HEADER_LENGTH"

exit 0

# ==============================================================================
# END OF MEDORBITS COMMIT MESSAGE VALIDATOR
# ==============================================================================
