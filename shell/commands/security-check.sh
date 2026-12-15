#!/usr/bin/env sh
# =============================================================================
# MEDORBITS SECURITY CHECK
# File: shell/commands/security-check.sh
# Version: 1.0.0
# Project: MedOrbits 3.0.8
# Runtime: POSIX sh
# =============================================================================

set -eu

APP_NAME="medorbits-security-check"
CLI_VERSION="1.0.0"

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)"
PROJECT_ROOT="$(CDPATH= cd -- "$SCRIPT_DIR/../.." && pwd -P)"

PASS_COUNT=0
FAIL_COUNT=0
WARN_COUNT=0
SKIP_COUNT=0

STRICT_MODE="false"
JSON_OUTPUT="false"
RUN_AUDIT="false"

TEMP_DIR="${TMPDIR:-/tmp}/medorbits-security-$$"

if ! mkdir -m 700 "$TEMP_DIR" 2>/dev/null; then
  printf '[ERROR] Cannot create private temporary directory.\n' >&2
  exit 1
fi

cleanup() {
  rm -rf "$TEMP_DIR"
}

trap cleanup 0
trap 'exit 1' HUP INT TERM

# Output helpers.
pass() {
  PASS_COUNT=$((PASS_COUNT + 1))
  printf '[PASS] %s\n' "$*"
}

fail() {
  FAIL_COUNT=$((FAIL_COUNT + 1))
  printf '[FAIL] %s\n' "$*" >&2
}

warn() {
  WARN_COUNT=$((WARN_COUNT + 1))
  printf '[WARN] %s\n' "$*" >&2
}

skip() {
  SKIP_COUNT=$((SKIP_COUNT + 1))
  printf '[SKIP] %s\n' "$*"
}

info() {
  printf '[INFO] %s\n' "$*"
}

section() {
  printf '\n[%s]\n' "$1"
}

usage() {
  cat <<'EOF'
MedOrbits Security Check

Usage:
  sh shell/commands/security-check.sh <command> [options]

Commands:
  all             Run all local security checks
  secrets         Scan for high-confidence exposed-secret patterns
  permissions     Inspect sensitive-file permissions
  dependencies    Inspect dependency audit readiness
  configuration   Check security configuration files
  shell           Validate shell utilities
  audit           Run npm production dependency audit
  summary         Display security-check counters
  version         Display CLI version
  help            Display help

Options:
  --strict        Treat warnings as failures
  --json          Output aggregate JSON results
  --audit         Run npm audit during the all command

Examples:
  sh shell/commands/security-check.sh all
  sh shell/commands/security-check.sh secrets
  sh shell/commands/security-check.sh permissions
  sh shell/commands/security-check.sh audit
  sh shell/commands/security-check.sh all --strict --audit

Safety:
  - Secret values and matching source lines are never printed.
  - No files are modified.
  - npm audit requires network access.
  - No credentials are transmitted by this script except through
    the explicitly requested npm audit operation.

EOF
}

# Check required tools.
has_command() {
  command -v "$1" >/dev/null 2>&1
}

require_command() {
  if ! has_command "$1"; then
    fail "Required command unavailable: $1"
    return 1
  fi
}

# Check project root.
check_project() {
  if [ ! -f "$PROJECT_ROOT/package.json" ]; then
    fail "Root package.json is missing."
    return 1
  fi

  if [ ! -f "$PROJECT_ROOT/project.manifest.json" ]; then
    warn "Project manifest is missing."
  fi

  pass "Project root identified."
}

# Detect high-confidence credential patterns.
check_secrets() {
  section "Secret exposure scan"

  if ! has_command find || ! has_command grep; then
    fail "find and grep are required for secret scanning."
    return 1
  fi

  PATTERNS="$TEMP_DIR/secret-patterns.txt"
  FILE_LIST="$TEMP_DIR/secret-files.txt"

  cat >"$PATTERNS" <<'EOF'
AKIA[0-9A-Z]{16}
gh[pousr]_[A-Za-z0-9_]{30,}
github_pat_[A-Za-z0-9_]{30,}
xox[baprs]-[A-Za-z0-9-]{10,}
sk_live_[A-Za-z0-9]{16,}
rk_live_[A-Za-z0-9]{16,}
AIza[0-9A-Za-z_-]{30,}
-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----
EOF

  find "$PROJECT_ROOT" \
    -type d \( \
      -name .git -o \
      -name node_modules -o \
      -name .venv -o \
      -name venv -o \
      -name __pycache__ -o \
      -name .next -o \
      -name dist -o \
      -name build -o \
      -name coverage -o \
      -name vendor \
    \) -prune -o \
    -type f \
    ! -name 'security-check.sh' \
    ! -name '*.lock' \
    ! -name '*.min.js' \
    ! -name '*.map' \
    ! -name '*.example' \
    ! -name '*.sample' \
    ! -name '*.template' \
    ! -name '*.md' \
    -print >"$FILE_LIST"

  MATCH_COUNT=0

  while IFS= read -r FILE; do
    [ -n "$FILE" ] || continue

    if grep -IqE -f "$PATTERNS" "$FILE" 2>/dev/null; then
      MATCH_COUNT=$((MATCH_COUNT + 1))
      printf '%s\n' "${FILE#"$PROJECT_ROOT"/}" >>"$TEMP_DIR/matches.txt"
    fi
  done <"$FILE_LIST"

  if [ "$MATCH_COUNT" -eq 0 ]; then
    pass "No high-confidence exposed-secret patterns detected."
  else
    fail "$MATCH_COUNT file(s) contain possible exposed credentials."

    while IFS= read -r MATCHED_FILE; do
      [ -n "$MATCHED_FILE" ] || continue
      printf '[REVIEW] %s\n' "$MATCHED_FILE" >&2
    done <"$TEMP_DIR/matches.txt"

    warn "Review flagged files securely; matching values were not displayed."
  fi

  info "This pattern scan cannot guarantee detection of all secrets."
}

# Check sensitive files and their permissions.
check_permissions() {
  section "Sensitive file permissions"

  if ! has_command find; then
    fail "find command is required."
    return 1
  fi

  SENSITIVE_LIST="$TEMP_DIR/sensitive-files.txt"

  find "$PROJECT_ROOT" \
    -type d \( \
      -name .git -o \
      -name node_modules -o \
      -name .venv -o \
      -name venv -o \
      -name __pycache__ \
    \) -prune -o \
    -type f \( \
      -name '.env' -o \
      -name '.env.*' -o \
      -name '*.pem' -o \
      -name '*.key' -o \
      -name '*.p12' -o \
      -name '*.pfx' \
    \) -print >"$SENSITIVE_LIST"

  FOUND=0

  while IFS= read -r FILE; do
    [ -n "$FILE" ] || continue
    FOUND=1

    RELATIVE_FILE="${FILE#"$PROJECT_ROOT"/}"

    case "$RELATIVE_FILE" in
      .env.example|.env.test.example|*.sample|*.template)
        skip "Template file excluded from private-file permission policy: $RELATIVE_FILE"
        continue
        ;;
    esac

    if [ -L "$FILE" ]; then
      warn "Sensitive file is a symbolic link: $RELATIVE_FILE"
      continue
    fi

    if ! has_command stat; then
      skip "Cannot inspect permissions: $RELATIVE_FILE"
      continue
    fi

    MODE="$(stat -c '%a' "$FILE" 2>/dev/null || stat -f '%Lp' "$FILE" 2>/dev/null || true)"

    case "$MODE" in
      600|400)
        pass "Restrictive permissions: $RELATIVE_FILE"
        ;;
      '')
        warn "Unable to determine permissions: $RELATIVE_FILE"
        ;;
      *)
        fail "Sensitive file has non-restrictive permissions ($MODE): $RELATIVE_FILE"
        ;;
    esac
  done <"$SENSITIVE_LIST"

  if [ "$FOUND" -eq 0 ]; then
    info "No sensitive environment or private-key files discovered."
  fi
}

# Check Git tracking and ignore policy.
check_git_exposure() {
  section "Git exposure checks"

  if ! has_command git || [ ! -d "$PROJECT_ROOT/.git" ]; then
    skip "Git repository metadata unavailable."
    return
  fi

  for FILE in .env .env.production .env.local; do
    if git -C "$PROJECT_ROOT" ls-files --error-unmatch "$FILE" >/dev/null 2>&1; then
      fail "Sensitive environment file is tracked by Git: $FILE"
    else
      pass "Environment file is not Git-tracked: $FILE"
    fi
  done

  if [ ! -f "$PROJECT_ROOT/.gitignore" ]; then
    warn ".gitignore is missing."
    return
  fi

  for PATTERN in '.env' '.env.*'; do
    if grep -Fxq "$PATTERN" "$PROJECT_ROOT/.gitignore"; then
      pass "Git ignore rule exists: $PATTERN"
    else
      warn "Git ignore rule not found: $PATTERN"
    fi
  done

  if git -C "$PROJECT_ROOT" check-ignore -q .env; then
    pass ".env is ignored by Git."
  else
    warn ".env is not confirmed as ignored by Git."
  fi
}

# Check security configuration files.
check_configuration() {
  section "Security configuration"

  for FILE in \
    .gitignore \
    .env.example \
    package.json \
    package-lock.json
  do
    if [ -f "$PROJECT_ROOT/$FILE" ]; then
      pass "Configuration file exists: $FILE"
    else
      warn "Configuration file missing: $FILE"
    fi
  done

  if [ -f "$PROJECT_ROOT/server.js" ]; then
    pass "Application entry point exists."
  else
    warn "server.js is missing."
  fi

  if [ -f "$PROJECT_ROOT/.github/dependabot.yml" ]; then
    pass "Dependabot configuration exists."
  else
    warn "Dependabot configuration is missing."
  fi

  if [ -f "$PROJECT_ROOT/.github/CODEOWNERS" ] ||
    [ -f "$PROJECT_ROOT/CODEOWNERS" ]; then
    pass "CODEOWNERS file exists."
  else
    warn "CODEOWNERS file not found."
  fi

  if [ -f "$PROJECT_ROOT/.github/workflows/ci.yml" ]; then
    pass "CI workflow exists."
  else
    warn "Expected CI workflow not found at .github/workflows/ci.yml."
  fi
}

# Inspect dependency audit readiness.
check_dependencies() {
  section "Dependency security"

  if ! has_command node || ! has_command npm; then
    skip "Node.js and npm are required for dependency inspection."
    return
  fi

  if [ ! -f "$PROJECT_ROOT/package.json" ]; then
    fail "Root package.json is missing."
    return
  fi

  if [ -f "$PROJECT_ROOT/package-lock.json" ]; then
    pass "Root package lockfile exists."
  else
    fail "Root package-lock.json is missing."
  fi

  if node -e '
    const fs = require("node:fs");
    const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
    process.exit(pkg.scripts?.["security:audit"] ? 0 : 1);
  '; then
    pass "Dedicated security:audit npm script is configured."
  else
    warn "Dedicated security:audit npm script is not configured."
  fi

  if [ "$RUN_AUDIT" = "true" ]; then
    info "Running npm production dependency audit."

    if npm --prefix "$PROJECT_ROOT" audit --omit=dev --audit-level=high; then
      pass "npm production dependency audit completed without high-severity findings."
    else
      fail "npm production dependency audit reported an error or vulnerability."
    fi
  else
    skip "Network-based dependency audit not requested; use --audit to run it."
  fi
}

# Validate shell scripts.
check_shell() {
  section "Shell script integrity"

  if ! has_command find; then
    fail "find command is unavailable."
    return
  fi

  FILE_LIST="$TEMP_DIR/shell-files.txt"

  find "$PROJECT_ROOT/shell" \
    -type d \( \
      -name .git -o \
      -name node_modules -o \
      -name .venv -o \
      -name __pycache__ \
    \) -prune -o \
    -type f -name '*.sh' -print >"$FILE_LIST"

  while IFS= read -r FILE; do
    [ -n "$FILE" ] || continue

    if sh -n "$FILE" 2>/dev/null; then
      pass "Valid shell syntax: ${FILE#"$PROJECT_ROOT"/}"
    else
      fail "Invalid shell syntax: ${FILE#"$PROJECT_ROOT"/}"
    fi
  done <"$FILE_LIST"
}

# Aggregate checks.
run_all() {
  check_project
  check_secrets
  check_permissions
  check_git_exposure
  check_configuration
  check_dependencies
  check_shell
}

# Summary.
show_summary() {
  printf '\nMedOrbits Security Summary\n'
  printf '%s\n' '--------------------------'
  printf 'Passed:   %s\n' "$PASS_COUNT"
  printf 'Failed:   %s\n' "$FAIL_COUNT"
  printf 'Warnings: %s\n' "$WARN_COUNT"
  printf 'Skipped:  %s\n' "$SKIP_COUNT"
}

show_json_summary() {
  STATUS="passed"

  if [ "$FAIL_COUNT" -gt 0 ]; then
    STATUS="failed"
  elif [ "$STRICT_MODE" = "true" ] && [ "$WARN_COUNT" -gt 0 ]; then
    STATUS="warning"
  fi

  printf '{\n'
  printf '  "tool": "%s",\n' "$APP_NAME"
  printf '  "version": "%s",\n' "$CLI_VERSION"
  printf '  "project": "MedOrbits",\n'
  printf '  "status": "%s",\n' "$STATUS"
  printf '  "passed": %s,\n' "$PASS_COUNT"
  printf '  "failed": %s,\n' "$FAIL_COUNT"
  printf '  "warnings": %s,\n' "$WARN_COUNT"
  printf '  "skipped": %s\n' "$SKIP_COUNT"
  printf '}\n'
}

# Parse command and options.
COMMAND="${1:-help}"

if [ "$#" -gt 0 ]; then
  shift
fi

while [ "$#" -gt 0 ]; do
  case "$1" in
    --strict)
      STRICT_MODE="true"
      ;;
    --json)
      JSON_OUTPUT="true"
      ;;
    --audit)
      RUN_AUDIT="true"
      ;;
    --help|-h)
      COMMAND="help"
      ;;
    *)
      error "Unsupported option: $1"
      usage >&2
      exit 2
      ;;
  esac
  shift
done

cd "$PROJECT_ROOT"

# Command dispatch.
case "$COMMAND" in
  all)
    run_all
    ;;
  secrets)
    check_secrets
    ;;
  permissions)
    check_permissions
    ;;
  dependencies)
    check_dependencies
    ;;
  configuration)
    check_configuration
    check_git_exposure
    ;;
  shell)
    check_shell
    ;;
  audit)
    RUN_AUDIT="true"
    check_dependencies
    ;;
  summary)
    show_summary
    exit 0
    ;;
  version|--version|-v)
    printf '%s %s\n' "$APP_NAME" "$CLI_VERSION"
    exit 0
    ;;
  help|-h|--help)
    usage
    exit 0
    ;;
  *)
    error "Unknown command: $COMMAND"
    usage >&2
    exit 2
    ;;
esac

# Final reporting and exit policy.
if [ "$JSON_OUTPUT" = "true" ]; then
  show_json_summary
else
  show_summary
fi

if [ "$FAIL_COUNT" -gt 0 ]; then
  exit 1
fi

if [ "$STRICT_MODE" = "true" ] && [ "$WARN_COUNT" -gt 0 ]; then
  exit 1
fi

exit 0
