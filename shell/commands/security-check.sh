#!/usr/bin/env sh
# =============================================================================
# MEDORBITS GLOBAL
# SECURITY CHECK
#
# File: shell/commands/security-check.sh
# Version: 2.0.0
# Project: MedOrbits Global 4.1.0
# Policy: MO-SECURITY-CHECK-002
# Runtime: POSIX sh
#
# Commands:
#   all
#   secrets
#   permissions
#   git
#   dependencies
#   configuration
#   shell
#   audit
#   summary
#   version
#   help
#
# Options:
#   --strict
#   --json
#   --audit
#
# Safety:
#   - Does not print matching secret values or source lines.
#   - Does not modify project files.
#   - Does not change file permissions.
#   - Does not execute environment files.
#   - npm audit is optional and requires network access.
# =============================================================================

set -eu


# =============================================================================
# 01. APPLICATION CONSTANTS
# =============================================================================

APP_NAME="medorbits-security-check"
CLI_VERSION="2.0.0"
PROJECT_VERSION="4.1.0"

SCRIPT_DIR=$(
  CDPATH= cd -P "$(dirname "$0")" 2>/dev/null &&
    pwd -P
) || {
  printf '[ERROR] Cannot determine security-check directory.\n' >&2
  exit 1
}

PROJECT_ROOT=$(
  CDPATH= cd -P "$SCRIPT_DIR/../.." 2>/dev/null &&
    pwd -P
) || {
  printf '[ERROR] Cannot determine project root.\n' >&2
  exit 1
}

PASS_COUNT=0
FAIL_COUNT=0
WARN_COUNT=0
SKIP_COUNT=0

STRICT_MODE=false
JSON_OUTPUT=false
RUN_AUDIT=false

TEMP_BASE=${TMPDIR:-/tmp}
TEMP_DIR="$TEMP_BASE/medorbits-security-$$"


# =============================================================================
# 02. PRIVATE TEMPORARY DIRECTORY
# =============================================================================

if [ -L "$TEMP_BASE" ] || [ ! -d "$TEMP_BASE" ]; then
  printf '[ERROR] Temporary directory base is invalid.\n' >&2
  exit 1
fi

if ! (umask 077 && mkdir "$TEMP_DIR") 2>/dev/null; then
  printf '[ERROR] Cannot create private temporary directory.\n' >&2
  exit 1
fi

if [ -L "$TEMP_DIR" ] || [ ! -d "$TEMP_DIR" ]; then
  printf '[ERROR] Temporary directory validation failed.\n' >&2
  exit 1
fi

cleanup() {
  if [ -n "${TEMP_DIR:-}" ] &&
    [ -d "$TEMP_DIR" ] &&
    [ ! -L "$TEMP_DIR" ]; then
    rm -rf "$TEMP_DIR"
  fi
}

trap cleanup 0
trap 'exit 1' HUP INT TERM

cd "$PROJECT_ROOT"


# =============================================================================
# 03. OUTPUT HELPERS
# =============================================================================

pass() {
  PASS_COUNT=$((PASS_COUNT + 1))

  if [ "$JSON_OUTPUT" != "true" ]; then
    printf '[PASS] %s\n' "$*"
  fi
}

fail() {
  FAIL_COUNT=$((FAIL_COUNT + 1))

  if [ "$JSON_OUTPUT" != "true" ]; then
    printf '[FAIL] %s\n' "$*" >&2
  fi
}

warn() {
  WARN_COUNT=$((WARN_COUNT + 1))

  if [ "$JSON_OUTPUT" != "true" ]; then
    printf '[WARN] %s\n' "$*" >&2
  fi
}

skip() {
  SKIP_COUNT=$((SKIP_COUNT + 1))

  if [ "$JSON_OUTPUT" != "true" ]; then
    printf '[SKIP] %s\n' "$*"
  fi
}

info() {
  if [ "$JSON_OUTPUT" != "true" ]; then
    printf '[INFO] %s\n' "$*"
  fi
}

section() {
  if [ "$JSON_OUTPUT" != "true" ]; then
    printf '\n[%s]\n' "$1"
  fi
}


# =============================================================================
# 04. HELP
# =============================================================================

usage() {
  cat <<'EOF'
MedOrbits Global Security Check

Usage:
  sh shell/commands/security-check.sh <command> [options]

Commands:
  all             Run all local security checks
  secrets         Scan for high-confidence exposed-secret patterns
  permissions     Inspect sensitive-file permissions
  git             Check Git tracking and ignore rules
  dependencies    Inspect dependency audit readiness
  configuration   Check security configuration files
  shell           Validate shell utilities and scripts
  audit           Run npm production dependency audit
  summary         Display security-check counters
  version         Display CLI version
  help            Display help

Options:
  --strict        Treat warnings as failures
  --json          Output aggregate JSON results
  --audit         Run npm audit during the all command
  --help, -h      Display help

Examples:
  sh shell/commands/security-check.sh all
  sh shell/commands/security-check.sh secrets
  sh shell/commands/security-check.sh permissions
  sh shell/commands/security-check.sh git
  sh shell/commands/security-check.sh dependencies
  sh shell/commands/security-check.sh audit
  sh shell/commands/security-check.sh all --strict
  sh shell/commands/security-check.sh all --json
  sh shell/commands/security-check.sh all --strict --audit

Runtime:
  POSIX sh
  Node.js: ^22.19.0 || ^24.0.0 || >=26.0.0
  npm: >=10.9.0

Safety:
  - Matching secret values and source lines are never displayed.
  - Project files are not modified.
  - Sensitive file permissions are inspected, not changed.
  - Environment files are never sourced.
  - npm audit requires network access.
  - No database connection or deployment is performed.

Limitations:
  - Pattern scanning cannot guarantee detection of all secrets.
  - A clean scan does not establish that the repository is secure.
  - Dependency audit covers npm's reported dependency advisories only.

EOF
}


# =============================================================================
# 05. COMMAND AVAILABILITY
# =============================================================================

has_command() {
  command -v "$1" >/dev/null 2>&1
}

require_command() {
  if ! has_command "$1"; then
    fail "Required command unavailable: $1"
    return 1
  fi

  return 0
}


# =============================================================================
# 06. PROJECT VALIDATION
# =============================================================================

check_project() {
  section "Project integrity"

  if [ ! -f "$PROJECT_ROOT/package.json" ]; then
    fail "Root package.json is missing."
    return 1
  fi

  pass "Root package.json exists."

  if [ -f "$PROJECT_ROOT/project.manifest.json" ]; then
    pass "Project manifest exists."
  else
    warn "Project manifest is missing."
  fi

  if [ -f "$PROJECT_ROOT/server.js" ]; then
    pass "Application entry point exists."
  else
    warn "Root server.js is missing."
  fi

  return 0
}


# =============================================================================
# 07. SECRET PATTERN DEFINITIONS
# =============================================================================

create_secret_patterns() {
  PATTERNS="$TEMP_DIR/secret-patterns.txt"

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
}


# =============================================================================
# 08. SECRET EXPOSURE SCAN
# =============================================================================

check_secrets() {
  section "Secret exposure scan"

  if ! require_command find; then
    return 1
  fi

  if ! require_command grep; then
    return 1
  fi

  if ! create_secret_patterns; then
    fail "Unable to prepare secret pattern definitions."
    return 1
  fi

  FILE_LIST="$TEMP_DIR/secret-files.txt"
  MATCH_LIST="$TEMP_DIR/secret-matches.txt"

  : >"$MATCH_LIST"

  if ! find "$PROJECT_ROOT" \
    -type d \( \
      -name .git -o \
      -name node_modules -o \
      -name .venv -o \
      -name venv -o \
      -name __pycache__ -o \
      -name .next -o \
      -name .turbo -o \
      -name dist -o \
      -name build -o \
      -name coverage -o \
      -name vendor \
    \) -prune -o \
    -type f \
    ! -name '*.min.js' \
    ! -name '*.map' \
    ! -name '*.png' \
    ! -name '*.jpg' \
    ! -name '*.jpeg' \
    ! -name '*.gif' \
    ! -name '*.webp' \
    ! -name '*.ico' \
    ! -name '*.pdf' \
    ! -name '*.zip' \
    ! -name '*.gz' \
    ! -name '*.dump' \
    ! -name '*.db' \
    ! -name '*.sqlite' \
    -print >"$FILE_LIST"; then
    fail "Unable to enumerate project files for secret scanning."
    return 1
  fi

  MATCH_COUNT=0
  SCANNED_COUNT=0

  while IFS= read -r FILE; do
    [ -n "$FILE" ] || continue

    SCANNED_COUNT=$((SCANNED_COUNT + 1))

    if grep -IqE -f "$PATTERNS" "$FILE" 2>/dev/null; then
      MATCH_COUNT=$((MATCH_COUNT + 1))
      printf '%s\n' "${FILE#"$PROJECT_ROOT"/}" >>"$MATCH_LIST"
    fi
  done <"$FILE_LIST"

  if [ "$MATCH_COUNT" -eq 0 ]; then
    pass "No configured high-confidence secret patterns detected."
  else
    fail "$MATCH_COUNT file(s) contain possible exposed credentials."

    if [ "$JSON_OUTPUT" != "true" ]; then
      while IFS= read -r MATCHED_FILE; do
        [ -n "$MATCHED_FILE" ] || continue
        printf '[REVIEW] %s\n' "$MATCHED_FILE" >&2
      done <"$MATCH_LIST"
    fi

    warn "Review flagged files securely; matching values were not displayed."
  fi

  info "Files inspected: $SCANNED_COUNT"
  info "This pattern scan cannot guarantee detection of all secrets."

  return 0
}


# =============================================================================
# 09. SENSITIVE FILE PERMISSION CHECK
# =============================================================================

check_permissions() {
  section "Sensitive file permissions"

  if ! require_command find; then
    return 1
  fi

  SENSITIVE_LIST="$TEMP_DIR/sensitive-files.txt"

  if ! find "$PROJECT_ROOT" \
    -type d \( \
      -name .git -o \
      -name node_modules -o \
      -name .venv -o \
      -name venv -o \
      -name __pycache__ -o \
      -name vendor \
    \) -prune -o \
    -type f \( \
      -name '.env' -o \
      -name '.env.*' -o \
      -name '*.pem' -o \
      -name '*.key' -o \
      -name '*.p12' -o \
      -name '*.pfx' \
    \) -print >"$SENSITIVE_LIST"; then
    fail "Unable to enumerate sensitive files."
    return 1
  fi

  FOUND=0

  while IFS= read -r FILE; do
    [ -n "$FILE" ] || continue
    FOUND=1

    RELATIVE_FILE=${FILE#"$PROJECT_ROOT"/}

    case "$RELATIVE_FILE" in
      .env.example|.env.test.example|*.sample|*.template)
        skip "Public template excluded: $RELATIVE_FILE"
        continue
        ;;
    esac

    if [ -L "$FILE" ]; then
      fail "Sensitive file is a symbolic link: $RELATIVE_FILE"
      continue
    fi

    if ! has_command stat; then
      skip "stat unavailable; cannot inspect: $RELATIVE_FILE"
      continue
    fi

    MODE=$(stat -c '%a' "$FILE" 2>/dev/null || true)

    if [ -z "$MODE" ]; then
      MODE=$(stat -f '%Lp' "$FILE" 2>/dev/null || true)
    fi

    case "$MODE" in
      400|600)
        pass "Restrictive permissions: $RELATIVE_FILE"
        ;;
      '')
        warn "Unable to determine permissions: $RELATIVE_FILE"
        ;;
      *[!0-7]*)
        warn "Unexpected permission format: $RELATIVE_FILE"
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


# =============================================================================
# 10. GIT EXPOSURE CHECK
# =============================================================================

check_git_exposure() {
  section "Git exposure checks"

  if ! has_command git; then
    skip "Git is unavailable."
    return
  fi

  if ! git -C "$PROJECT_ROOT" rev-parse --is-inside-work-tree \
    >/dev/null 2>&1; then
    skip "Project is not inside a Git working tree."
    return
  fi

  TRACKED_LIST="$TEMP_DIR/tracked-sensitive-files.txt"

  if ! git -C "$PROJECT_ROOT" ls-files -- \
    '.env' '.env.*' '*.pem' '*.key' '*.p12' '*.pfx' \
    >"$TRACKED_LIST"; then
    fail "Unable to inspect Git-tracked sensitive paths."
    return
  fi

  TRACKED_COUNT=0

  while IFS= read -r TRACKED_FILE; do
    [ -n "$TRACKED_FILE" ] || continue

    case "$TRACKED_FILE" in
      .env.example|.env.test.example|*.sample|*.template)
        continue
        ;;
    esac

    TRACKED_COUNT=$((TRACKED_COUNT + 1))
    fail "Potentially sensitive file is tracked by Git: $TRACKED_FILE"
  done <"$TRACKED_LIST"

  if [ "$TRACKED_COUNT" -eq 0 ]; then
    pass "No matching sensitive paths are Git-tracked."
  fi

  if [ ! -f "$PROJECT_ROOT/.gitignore" ]; then
    warn ".gitignore is missing."
    return
  fi

  if git -C "$PROJECT_ROOT" check-ignore -q .env; then
    pass ".env is ignored by Git."
  else
    warn ".env is not confirmed as ignored by Git."
  fi

  if git -C "$PROJECT_ROOT" check-ignore -q .env.production; then
    pass ".env.production is ignored by Git."
  else
    warn ".env.production is not confirmed as ignored by Git."
  fi
}


# =============================================================================
# 11. SECURITY CONFIGURATION CHECK
# =============================================================================

check_configuration() {
  section "Security configuration"

  for FILE in \
    .gitignore \
    package.json \
    package-lock.json \
    server.js
  do
    if [ -f "$PROJECT_ROOT/$FILE" ]; then
      pass "Configuration or application file exists: $FILE"
    else
      warn "File missing: $FILE"
    fi
  done

  if [ -f "$PROJECT_ROOT/.env.example" ]; then
    pass "Root environment template exists."
  elif [ -f "$PROJECT_ROOT/shell/environment/environment.example" ]; then
    pass "Shell environment template exists."
  else
    warn "No recognized environment template was found."
  fi

  if [ -f "$PROJECT_ROOT/.github/dependabot.yml" ] ||
    [ -f "$PROJECT_ROOT/.github/dependabot.yaml" ]; then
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

  if [ -d "$PROJECT_ROOT/.github/workflows" ]; then
    if find "$PROJECT_ROOT/.github/workflows" \
      -type f \( -name '*.yml' -o -name '*.yaml' \) \
      -print -quit >"$TEMP_DIR/workflow-check.txt" &&
      [ -s "$TEMP_DIR/workflow-check.txt" ]; then
      pass "GitHub Actions workflow files exist."
    else
      warn "No GitHub Actions workflow files were found."
    fi
  else
    warn "GitHub Actions workflow directory is missing."
  fi
}


# =============================================================================
# 12. DEPENDENCY SECURITY READINESS
# =============================================================================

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

  if ! node -e '
    const fs = require("node:fs");

    try {
      const pkg = JSON.parse(
        fs.readFileSync(process.argv[1], "utf8")
      );

      if (!pkg || typeof pkg !== "object" || Array.isArray(pkg)) {
        process.exit(1);
      }
    } catch {
      process.exit(1);
    }
  ' "$PROJECT_ROOT/package.json"; then
    fail "Root package.json is invalid."
    return
  fi

  pass "Root package manifest is valid JSON."

  if [ -f "$PROJECT_ROOT/package-lock.json" ]; then
    if node -e '
      const fs = require("node:fs");

      try {
        const lock = JSON.parse(
          fs.readFileSync(process.argv[1], "utf8")
        );

        if (
          !lock ||
          ![2, 3].includes(lock.lockfileVersion)
        ) {
          process.exit(1);
        }
      } catch {
        process.exit(1);
      }
    ' "$PROJECT_ROOT/package-lock.json"; then
      pass "Root npm lockfile format is valid."
    else
      fail "Root npm lockfile is invalid or unsupported."
    fi
  else
    fail "Root package-lock.json is missing."
  fi

  if node -e '
    const fs = require("node:fs");

    try {
      const pkg = JSON.parse(
        fs.readFileSync("package.json", "utf8")
      );

      process.exit(
        typeof pkg.scripts?.["security:audit"] === "string" &&
        pkg.scripts["security:audit"].trim().length > 0
          ? 0
          : 1
      );
    } catch {
      process.exit(1);
    }
  '; then
    pass "Dedicated security:audit npm script is configured."
  else
    warn "Dedicated security:audit npm script is not configured."
  fi

  if [ -d "$PROJECT_ROOT/node_modules" ]; then
    pass "Root dependencies appear to be installed."
  else
    warn "Root node_modules directory is not present."
  fi

  if [ "$RUN_AUDIT" = "true" ]; then
    if [ ! -f "$PROJECT_ROOT/package-lock.json" ]; then
      fail "npm audit requires package-lock.json."
      return
    fi

    info "Running npm production dependency audit."

    if npm --prefix "$PROJECT_ROOT" \
      audit --omit=dev --audit-level=high; then
      pass "npm production dependency audit completed without reported high-severity findings."
    else
      fail "npm production dependency audit reported an error or vulnerability."
    fi
  else
    skip "Network-based npm audit not requested; use --audit."
  fi
}


# =============================================================================
# 13. SHELL SCRIPT VALIDATION
# =============================================================================

check_shell() {
  section "Shell script integrity"

  if [ ! -d "$PROJECT_ROOT/shell" ]; then
    fail "Shell directory is missing."
    return
  fi

  if ! require_command find; then
    return
  fi

  if ! require_command sh; then
    return
  fi

  SHELL_LIST="$TEMP_DIR/shell-files.txt"

  if ! find "$PROJECT_ROOT/shell" \
    -type d \( \
      -name .git -o \
      -name node_modules -o \
      -name .venv -o \
      -name __pycache__ -o \
      -name vendor \
    \) -prune -o \
    -type f -name '*.sh' -print >"$SHELL_LIST"; then
    fail "Unable to enumerate shell scripts."
    return
  fi

  SCRIPT_COUNT=0

  while IFS= read -r FILE; do
    [ -n "$FILE" ] || continue

    SCRIPT_COUNT=$((SCRIPT_COUNT + 1))

    if sh -n "$FILE" 2>/dev/null; then
      pass "Valid shell syntax: ${FILE#"$PROJECT_ROOT"/}"
    else
      fail "Invalid shell syntax: ${FILE#"$PROJECT_ROOT"/}"
    fi
  done <"$SHELL_LIST"

  if [ "$SCRIPT_COUNT" -eq 0 ]; then
    warn "No shell scripts were discovered."
  else
    info "Shell scripts inspected: $SCRIPT_COUNT"
  fi
}


# =============================================================================
# 14. AGGREGATE CHECKS
# =============================================================================

run_all() {
  check_project
  check_secrets
  check_permissions
  check_git_exposure
  check_configuration
  check_dependencies
  check_shell
}


# =============================================================================
# 15. SUMMARY
# =============================================================================

show_summary() {
  printf '\n'
  printf '%s\n' '=================================================='
  printf '%s\n' 'MEDORBITS GLOBAL SECURITY SUMMARY'
  printf '%s\n' '=================================================='
  printf 'CLI version: %s\n' "$CLI_VERSION"
  printf 'Project version: %s\n' "$PROJECT_VERSION"
  printf 'Passed:   %s\n' "$PASS_COUNT"
  printf 'Failed:   %s\n' "$FAIL_COUNT"
  printf 'Warnings: %s\n' "$WARN_COUNT"
  printf 'Skipped:  %s\n' "$SKIP_COUNT"
  printf '%s\n' '=================================================='
}

show_json_summary() {
  STATUS=passed

  if [ "$FAIL_COUNT" -gt 0 ]; then
    STATUS=failed
  elif [ "$STRICT_MODE" = "true" ] && [ "$WARN_COUNT" -gt 0 ]; then
    STATUS=failed
  fi

  printf '{\n'
  printf '  "tool": "%s",\n' "$APP_NAME"
  printf '  "version": "%s",\n' "$CLI_VERSION"
  printf '  "projectVersion": "%s",\n' "$PROJECT_VERSION"
  printf '  "status": "%s",\n' "$STATUS"
  printf '  "passed": %s,\n' "$PASS_COUNT"
  printf '  "failed": %s,\n' "$FAIL_COUNT"
  printf '  "warnings": %s,\n' "$WARN_COUNT"
  printf '  "skipped": %s,\n' "$SKIP_COUNT"
  printf '  "strict": %s,\n' "$STRICT_MODE"
  printf '  "auditRequested": %s\n' "$RUN_AUDIT"
  printf '}\n'
}


# =============================================================================
# 16. ARGUMENT PARSING
# =============================================================================

COMMAND=${1:-help}

if [ "$#" -gt 0 ]; then
  shift
fi

while [ "$#" -gt 0 ]; do
  case "$1" in
    --strict)
      STRICT_MODE=true
      ;;

    --json)
      JSON_OUTPUT=true
      ;;

    --audit)
      RUN_AUDIT=true
      ;;

    --help|-h)
      COMMAND=help
      ;;

    *)
      printf '[ERROR] Unsupported option: %s\n' "$1" >&2
      usage >&2
      exit 2
      ;;
  esac

  shift
done


# =============================================================================
# 17. COMMAND DISPATCH
# =============================================================================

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

  git)
    check_git_exposure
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
    RUN_AUDIT=true
    check_dependencies
    ;;

  summary)
    if [ "$JSON_OUTPUT" = "true" ]; then
      show_json_summary
    else
      show_summary
    fi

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
    printf '[ERROR] Unknown command: %s\n' "$COMMAND" >&2
    usage >&2
    exit 2
    ;;
esac


# =============================================================================
# 18. FINAL REPORT
# =============================================================================

if [ "$JSON_OUTPUT" = "true" ]; then
  show_json_summary
else
  show_summary
fi


# =============================================================================
# 19. EXIT POLICY
# =============================================================================

if [ "$FAIL_COUNT" -gt 0 ]; then
  exit 1
fi

if [ "$STRICT_MODE" = "true" ] && [ "$WARN_COUNT" -gt 0 ]; then
  exit 1
fi

exit 0

# =============================================================================
# END OF FILE
# =============================================================================
