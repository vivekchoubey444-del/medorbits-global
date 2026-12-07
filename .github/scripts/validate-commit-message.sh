
#!/usr/bin/env bash
#
# MedOrbits -- Commit Message Validator
# File: .github/scripts/validate-commit-message.sh
# Version: 1.0.0
#
# Purpose:
#   Validate commit messages using Conventional Commits syntax.
#
# Accepted format:
#   type(scope)!: description
#   type: description
#
# Accepted types:
#   feat, fix, docs, style, refactor, perf, test,
#   build, ci, chore, revert, security
#
# Usage:
#   echo "feat: add student registration" |
#     bash .github/scripts/validate-commit-message.sh
#
#   bash .github/scripts/validate-commit-message.sh < commit-message.txt
#
# Exit codes:
#   0 = Valid commit message
#   1 = Invalid commit message
#   2 = Configuration or execution error
#
# Requirements:
#   Bash >= 4

set -Eeuo pipefail

readonly VERSION="1.0.0"

readonly -a ALLOWED_TYPES=(
  feat
  fix
  docs
  style
  refactor
  perf
  test
  build
  ci
  chore
  revert
  security
)

readonly MAX_HEADER_LENGTH=100
readonly MAX_SCOPE_LENGTH=30
readonly MIN_DESCRIPTION_LENGTH=3

fail() {
  printf '[ERROR] %s\n' "$*" >&2
  exit 1
}

configuration_error() {
  printf '[CONFIGURATION ERROR] %s\n' "$*" >&2
  exit 2
}

usage() {
  cat <<'EOF'
MedOrbits Commit Message Validator

Usage:
  echo "feat: add login" | bash validate-commit-message.sh
  bash validate-commit-message.sh < commit-message.txt

Options:
  --help       Show help
  --version    Show version

Format:
  type(scope)!: description

Examples:
  feat: add student registration
  fix(api): handle invalid requests
  docs: update installation guide
  feat(auth)!: change authentication response
EOF
}

case "${1:-}" in
  --help|-h)
    usage
    exit 0
    ;;
  --version)
    printf 'MedOrbits Commit Message Validator %s\n' "$VERSION"
    exit 0
    ;;
  "")
    ;;
  *)
    configuration_error "Unknown argument: $1"
    ;;
esac

if [[ -t 0 ]]; then
  configuration_error "Commit message must be supplied through standard input."
fi

MESSAGE=""

if ! IFS= read -r MESSAGE; then
  if [[ -z "${MESSAGE}" ]]; then
    fail "Commit message is empty."
  fi
fi

# Remove a trailing carriage return from Windows-style input.
MESSAGE="${MESSAGE%$'\r'}"

if [[ -z "${MESSAGE//[[:space:]]/}" ]]; then
  fail "Commit message is empty."
fi

if [[ "${MESSAGE}" == *$'\n'* ]]; then
  fail "Expected one commit-message header line, received multiple lines."
fi

if [[ "${MESSAGE}" == *$'\r'* ]]; then
  fail "Commit message contains an unexpected carriage return."
fi

if (( ${#MESSAGE} > MAX_HEADER_LENGTH )); then
  fail "Commit message exceeds ${MAX_HEADER_LENGTH} characters."
fi

if [[ "${MESSAGE}" =~ ^[[:space:]] ]]; then
  fail "Commit message must not start with whitespace."
fi

if [[ "${MESSAGE}" =~ [[:space:]]$ ]]; then
  fail "Commit message must not end with whitespace."
fi

# Conventional Commits header:
# type(scope)!: description
# type!: description
# type(scope): description
# type: description
HEADER_REGEX='^([a-z]+)(\(([a-zA-Z0-9._/-]+)\))?(!)?: (.+)$'

if [[ ! "${MESSAGE}" =~ ${HEADER_REGEX} ]]; then
  fail "Invalid format. Expected: type(scope)!: description"
fi

TYPE="${BASH_REMATCH[1]}"
SCOPE="${BASH_REMATCH[3]:-}"
DESCRIPTION="${BASH_REMATCH[5]}"

TYPE_ALLOWED=false

for allowed_type in "${ALLOWED_TYPES[@]}"; do
  if [[ "${TYPE}" == "${allowed_type}" ]]; then
    TYPE_ALLOWED=true
    break
  fi
done

if [[ "${TYPE_ALLOWED}" != true ]]; then
  fail "Unsupported commit type: ${TYPE}"
fi

if [[ -n "${SCOPE}" ]]; then
  if (( ${#SCOPE} > MAX_SCOPE_LENGTH )); then
    fail "Scope exceeds ${MAX_SCOPE_LENGTH} characters."
  fi

  if [[ "${SCOPE}" == *..* ]]; then
    fail "Scope must not contain consecutive dots."
  fi
fi

if (( ${#DESCRIPTION} < MIN_DESCRIPTION_LENGTH )); then
  fail "Description must contain at least ${MIN_DESCRIPTION_LENGTH} characters."
fi

if [[ "${DESCRIPTION}" =~ ^[[:space:]] ]]; then
  fail "Description must not start with whitespace."
fi

if [[ "${DESCRIPTION}" =~ [[:space:]]$ ]]; then
  fail "Description must not end with whitespace."
fi

if [[ "${DESCRIPTION}" =~ [.!?]$ ]]; then
  fail "Description must not end with a period or other terminal punctuation."
fi

if [[ "${DESCRIPTION}" =~ ^[A-Z] ]]; then
  fail "Description should start with a lowercase letter."
fi

if [[ "${DESCRIPTION}" =~ ^(add|fix|update|remove|change|improve|refactor|create|implement|prevent|handle|support|enable|disable|configure|document|test|secure|validate|allow|ensure|replace|restore|migrate|introduce|resolve|prevent)[[:space:]] ]]; then
  :
else
  printf '[WARNING] Description may not use an imperative verb.\n' >&2
fi

printf '[OK] Commit message is valid.\n'
printf 'Type: %s\n' "${TYPE}"

if [[ -n "${SCOPE}" ]]; then
  printf 'Scope: %s\n' "${SCOPE}"
fi

printf 'Description: %s\n' "${DESCRIPTION}"

exit 0
