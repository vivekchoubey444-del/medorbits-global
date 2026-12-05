
#!/usr/bin/env bash
#
# MEDORBITS -- CONTROLLED INSTALLATION MANAGER
# ==========================================
#
# File: tools/INSTALL.sh
# Version: 2.0.0
#
# Requirements:
#   Node.js >= 22.0.0
#   npm >= 10.8.0
#   Bash >= 4.0 recommended
#
# Features:
#   - Repository root detection
#   - Node.js and npm compatibility checks
#   - package.json and package-lock.json validation
#   - Lockfile consistency checks
#   - Safe npm ci installation
#   - Optional dependency lifecycle scripts
#   - Optional security audit
#   - Post-install verification
#   - Installation logs
#   - Check-only mode
#
# Safety:
#   - No deployment
#   - No database migration
#   - No Git commit or push
#   - No automatic source repair
#   - No npm install
#   - Lifecycle scripts disabled by default
#
# Usage:
#   bash tools/INSTALL.sh
#   bash tools/INSTALL.sh --check-only
#   bash tools/INSTALL.sh --allow-scripts
#   bash tools/INSTALL.sh --security-audit
#   bash tools/INSTALL.sh --full
#

set -Eeuo pipefail
IFS=$'\n\t'

readonly SCRIPT_VERSION="2.0.0"
readonly MIN_NODE="22.0.0"
readonly MIN_NPM="10.8.0"
readonly LOG_DIRECTORY="repository-reports"
readonly LOG_FILE="install.log"

ROOT=""
ALLOW_SCRIPTS=0
CHECK_ONLY=0
SECURITY_AUDIT=0
FULL_MODE=0
QUIET=0

START_TIME="$(date +%s)"
FAILED_STEP=""
TEMP_FILES=()

# ------------------------------------------------------------
# COLORS
# ------------------------------------------------------------

if [[ -t 1 && "${NO_COLOR:-}" == "" ]]; then
    RED=$'\033[0;31m'
    GREEN=$'\033[0;32m'
    YELLOW=$'\033[0;33m'
    BLUE=$'\033[0;34m'
    CYAN=$'\033[0;36m'
    BOLD=$'\033[1m'
    RESET=$'\033[0m'
else
    RED=""
    GREEN=""
    YELLOW=""
    BLUE=""
    CYAN=""
    BOLD=""
    RESET=""
fi

# ------------------------------------------------------------
# OUTPUT
# ------------------------------------------------------------

log() {
    local level="$1"
    shift

    local message="$*"
    local timestamp

    timestamp="$(date '+%Y-%m-%d %H:%M:%S')"

    case "$level" in
        SUCCESS)
            printf '%s[OK]%s %s\n' "$GREEN" "$RESET" "$message"
            ;;
        WARN)
            printf '%s[WARN]%s %s\n' "$YELLOW" "$RESET" "$message"
            ;;
        ERROR)
            printf '%s[ERROR]%s %s\n' "$RED" "$RESET" "$message" >&2
            ;;
        INFO)
            [[ "$QUIET" -eq 1 ]] && return 0
            printf '%s[INFO]%s %s\n' "$CYAN" "$RESET" "$message"
            ;;
        STEP)
            printf '\n%s==> %s%s\n' "$BLUE" "$message" "$RESET"
            ;;
    esac

    if [[ -n "$ROOT" && -d "$ROOT/$LOG_DIRECTORY" ]]; then
        printf '[%s] [%s] %s\n' \
            "$timestamp" "$level" "$message" \
            >> "$ROOT/$LOG_DIRECTORY/$LOG_FILE" 2>/dev/null || true
    fi
}

die() {
    log ERROR "$*"
    exit 1
}

cleanup() {
    local file

    for file in "${TEMP_FILES[@]:-}"; do
        [[ -n "$file" && -f "$file" ]] && rm -f -- "$file"
    done
}

on_error() {
    local code=$?
    local line="${1:-unknown}"

    FAILED_STEP="line $line"

    log ERROR "Installation failed at $FAILED_STEP (exit code $code)."
    log WARN "Review the installation log before retrying."

    exit "$code"
}

trap cleanup EXIT
trap 'on_error "$LINENO"' ERR

# ------------------------------------------------------------
# HELP
# ------------------------------------------------------------

usage() {
    cat <<'EOF'
MEDORBITS INSTALLATION MANAGER

Usage:
  bash tools/INSTALL.sh [options]

Options:
  --root PATH          Explicit repository root
  --check-only         Validate environment without installing
  --allow-scripts      Allow npm dependency lifecycle scripts
  --security-audit     Run npm audit after installation
  --full               Install, allow scripts and run security audit
  --quiet              Reduce informational output
  --help               Show help
  --version            Show version

Default behavior:
  - Validate repository and runtime
  - Validate package.json and package-lock.json
  - Run npm ci --ignore-scripts
  - Verify dependency installation

Examples:
  bash tools/INSTALL.sh
  bash tools/INSTALL.sh --check-only
  bash tools/INSTALL.sh --allow-scripts
  bash tools/INSTALL.sh --security-audit
  bash tools/INSTALL.sh --full

Security note:
  --allow-scripts permits npm lifecycle scripts from installed
  dependencies to execute. Use it only after reviewing dependencies.
EOF
}

# ------------------------------------------------------------
# ARGUMENT PARSING
# ------------------------------------------------------------

while [[ $# -gt 0 ]]; do
    case "$1" in
        --root)
            [[ $# -ge 2 ]] || die "--root requires a path"
            ROOT="$2"
            shift 2
            ;;
        --check-only)
            CHECK_ONLY=1
            shift
            ;;
        --allow-scripts)
            ALLOW_SCRIPTS=1
            shift
            ;;
        --security-audit)
            SECURITY_AUDIT=1
            shift
            ;;
        --full)
            FULL_MODE=1
            ALLOW_SCRIPTS=1
            SECURITY_AUDIT=1
            shift
            ;;
        --quiet)
            QUIET=1
            shift
            ;;
        --version)
            printf '%s\n' "$SCRIPT_VERSION"
            exit 0
            ;;
        --help|-h)
            usage
            exit 0
            ;;
        *)
            die "Unknown option: $1"
            ;;
    esac
done

# ------------------------------------------------------------
# ROOT DETECTION
# ------------------------------------------------------------

resolve_script_directory() {
    local source="${BASH_SOURCE[0]}"

    while [[ -L "$source" ]]; do
        local directory
        directory="$(cd -P "$(dirname "$source")" >/dev/null 2>&1 && pwd)"
        source="$(readlink "$source")"

        [[ "$source" = /* ]] || source="$directory/$source"
    done

    cd -P "$(dirname "$source")" >/dev/null 2>&1 && pwd
}

if [[ -z "$ROOT" ]]; then
    SCRIPT_DIRECTORY="$(resolve_script_directory)"
    ROOT="$(cd "$SCRIPT_DIRECTORY/.." >/dev/null 2>&1 && pwd)"
fi

[[ -d "$ROOT" ]] || die "Repository root does not exist: $ROOT"

ROOT="$(cd -P "$ROOT" >/dev/null 2>&1 && pwd)" \
    || die "Cannot resolve repository root"

[[ -f "$ROOT/package.json" ]] \
    || die "package.json not found in repository root"

[[ -f "$ROOT/package-lock.json" ]] \
    || die "package-lock.json not found. Refusing an uncontrolled dependency install."

cd "$ROOT" || die "Cannot enter repository root"

# ------------------------------------------------------------
# HEADER
# ------------------------------------------------------------

printf '\n'
printf '%s%s' "$BOLD" "$CYAN"
printf '============================================================\n'
printf '             MEDORBITS INSTALLATION MANAGER\n'
printf '============================================================\n'
printf '%s' "$RESET"

log INFO "Version: $SCRIPT_VERSION"
log INFO "Repository: $ROOT"
log INFO "Minimum Node.js: $MIN_NODE"
log INFO "Minimum npm: $MIN_NPM"

# ------------------------------------------------------------
# REPORT DIRECTORY
# ------------------------------------------------------------

if [[ ! -e "$ROOT/$LOG_DIRECTORY" ]]; then
    if [[ "$CHECK_ONLY" -eq 0 ]]; then
        mkdir -p "$ROOT/$LOG_DIRECTORY" \
            || die "Cannot create report directory"
    fi
elif [[ -L "$ROOT/$LOG_DIRECTORY" ]]; then
    die "Report directory must not be a symbolic link"
elif [[ ! -d "$ROOT/$LOG_DIRECTORY" ]]; then
    die "Report destination exists but is not a directory"
fi

# ------------------------------------------------------------
# TOOL AVAILABILITY
# ------------------------------------------------------------

log STEP "Checking required tools"

for tool in node npm; do
    command -v "$tool" >/dev/null 2>&1 \
        || die "Required tool not found: $tool"
done

NODE_VERSION="$(node --version | sed 's/^v//')"
NPM_VERSION="$(npm --version)"

log SUCCESS "Node.js detected: $NODE_VERSION"
log SUCCESS "npm detected: $NPM_VERSION"

# ------------------------------------------------------------
# SEMVER COMPARISON
# ------------------------------------------------------------

version_at_least() {
    local actual="$1"
    local required="$2"

    node - "$actual" "$required" <<'NODE'
const actual = process.argv[2];
const required = process.argv[3];

function parse(value) {
    const match = value.match(/^(\d+)\.(\d+)\.(\d+)/);

    if (!match) {
        throw new Error(`Invalid version: ${value}`);
    }

    return match.slice(1).map(Number);
}

const a = parse(actual);
const b = parse(required);

for (let i = 0; i < 3; i++) {
    if (a[i] > b[i]) process.exit(0);
    if (a[i] < b[i]) process.exit(1);
}

process.exit(0);
NODE
}

version_at_least "$NODE_VERSION" "$MIN_NODE" \
    || die "Node.js $MIN_NODE or newer is required"

version_at_least "$NPM_VERSION" "$MIN_NPM" \
    || die "npm $MIN_NPM or newer is required"

log SUCCESS "Runtime compatibility confirmed"

# ------------------------------------------------------------
# PACKAGE VALIDATION
# ------------------------------------------------------------

log STEP "Validating package configuration"

node --input-type=module - <<'NODE'
import fs from "node:fs";

const manifestPath = "package.json";
const lockPath = "package-lock.json";

function fail(message) {
    console.error(`[PACKAGE ERROR] ${message}`);
    process.exit(1);
}

let manifest;
let lock;

try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
} catch (error) {
    fail(`Invalid package.json: ${error.message}`);
}

try {
    lock = JSON.parse(fs.readFileSync(lockPath, "utf8"));
} catch (error) {
    fail(`Invalid package-lock.json: ${error.message}`);
}

if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
    fail("package.json must contain a JSON object");
}

if (!lock || typeof lock !== "object" || Array.isArray(lock)) {
    fail("package-lock.json must contain a JSON object");
}

if (!manifest.name || typeof manifest.name !== "string") {
    fail("Package name is missing or invalid");
}

if (!manifest.version || typeof manifest.version !== "string") {
    fail("Package version is missing or invalid");
}

if (![2, 3].includes(lock.lockfileVersion)) {
    fail(`Unsupported package-lock version: ${lock.lockfileVersion}`);
}

if (
    lock.name &&
    lock.name !== manifest.name
) {
    fail("package-lock name does not match package.json");
}

if (
    lock.version &&
    lock.version !== manifest.version
) {
    fail("package-lock version does not match package.json");
}

const groups = [
    "dependencies",
    "devDependencies",
    "optionalDependencies",
    "peerDependencies"
];

for (const group of groups) {
    const value = manifest[group];

    if (value !== undefined &&
        (!value || typeof value !== "object" || Array.isArray(value))) {
        fail(`${group} must be an object`);
    }
}

if (
    lock.packages &&
    lock.packages[""] &&
    lock.packages[""].name &&
    lock.packages[""].name !== manifest.name
) {
    fail("Root lockfile package metadata does not match package.json");
}

console.log(`[PACKAGE OK] ${manifest.name}@${manifest.version}`);
console.log(`[PACKAGE OK] Lockfile version ${lock.lockfileVersion}`);
console.log(`[PACKAGE OK] Module type: ${manifest.type || "not declared"}`);
console.log(`[PACKAGE OK] Declared scripts: ${Object.keys(manifest.scripts || {}).length}`);
NODE

log SUCCESS "Package files passed basic validation"

# ------------------------------------------------------------
# CHECK-ONLY MODE
# ------------------------------------------------------------

if [[ "$CHECK_ONLY" -eq 1 ]]; then
    log SUCCESS "Environment and package checks completed"
    log INFO "Check-only mode: no dependencies were installed"
    exit 0
fi

# ------------------------------------------------------------
# NODE MODULES SAFETY
# ------------------------------------------------------------

log STEP "Preparing dependency installation"

if [[ -L "$ROOT/node_modules" ]]; then
    die "node_modules is a symbolic link. Refusing installation."
fi

if [[ -e "$ROOT/node_modules" && ! -d "$ROOT/node_modules" ]]; then
    die "node_modules exists but is not a directory"
fi

if [[ "$ALLOW_SCRIPTS" -eq 1 ]]; then
    log WARN "Dependency lifecycle scripts are ENABLED"
    log WARN "Only proceed with dependencies you have reviewed"
else
    log INFO "Dependency lifecycle scripts are DISABLED"
fi

# ------------------------------------------------------------
# INSTALLATION
# ------------------------------------------------------------

log STEP "Installing locked dependencies"

NPM_ARGS=(
    ci
    --no-fund
)

if [[ "$ALLOW_SCRIPTS" -eq 0 ]]; then
    NPM_ARGS+=(--ignore-scripts)
fi

log INFO "Executing npm ${NPM_ARGS[*]}"

npm "${NPM_ARGS[@]}" \
    || die "npm ci failed"

log SUCCESS "npm dependency installation completed"

# ------------------------------------------------------------
# INSTALLATION VERIFICATION
# ------------------------------------------------------------

log STEP "Verifying installed dependency tree"

npm ls --depth=0 \
    || die "npm dependency tree verification failed"

log SUCCESS "Top-level dependency verification completed"

# ------------------------------------------------------------
# SECURITY AUDIT
# ------------------------------------------------------------

if [[ "$SECURITY_AUDIT" -eq 1 ]]; then
    log STEP "Running dependency security audit"

    if npm audit --audit-level=high; then
        log SUCCESS "No high or critical dependency audit findings"
    else
        log WARN "npm audit reported vulnerabilities or could not complete"
        log WARN "Review npm audit output before production use"
    fi
else
    log INFO "Security audit not requested"
fi

# ------------------------------------------------------------
# FINAL VERIFICATION
# ------------------------------------------------------------

log STEP "Final installation verification"

node --version
npm --version

[[ -d "$ROOT/node_modules" ]] \
    || die "node_modules directory is missing after installation"

[[ -f "$ROOT/node_modules/.package-lock.json" ]] \
    || log WARN "Hidden node_modules lockfile was not found"

log SUCCESS "Installation verification completed"

# ------------------------------------------------------------
# SUMMARY
# ------------------------------------------------------------

END_TIME="$(date +%s)"
DURATION=$((END_TIME - START_TIME))

printf '\n'
printf '%s%s' "$BOLD" "$GREEN"
printf '============================================================\n'
printf '               INSTALLATION COMPLETED\n'
printf '============================================================\n'
printf '%s' "$RESET"

printf 'Project:       MedOrbits\n'
printf 'Version:       %s\n' "$SCRIPT_VERSION"
printf 'Node.js:       %s\n' "$NODE_VERSION"
printf 'npm:           %s\n' "$NPM_VERSION"
printf 'Duration:      %s seconds\n' "$DURATION"
printf 'Lifecycle:     %s\n' "$([[ "$ALLOW_SCRIPTS" -eq 1 ]] && echo "Enabled" || echo "Disabled")"
printf 'Security audit:%s\n' "$([[ "$SECURITY_AUDIT" -eq 1 ]] && echo " Requested" || echo " Not requested")"

if [[ -d "$ROOT/$LOG_DIRECTORY" ]]; then
    printf 'Log:           %s/%s\n' "$LOG_DIRECTORY" "$LOG_FILE"
fi

printf '\n'
log SUCCESS "MedOrbits dependency installation finished"
