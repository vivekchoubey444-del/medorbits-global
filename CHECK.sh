
#!/usr/bin/env bash
# ============================================================
# MedOrbits -- Read-Only Project Check Utility
# File: /CHECK.sh
# Version: 3.1.0
#
# Purpose:
#   Perform read-only repository, JSON, Node.js, Git and
#   basic security-configuration checks.
#
# Commands:
#   all          Run all checks (default)
#   files        Check required files and project structure
#   json         Validate discovered JSON files
#   node         Check Node.js and package.json
#   git          Inspect Git state without modifying it
#   security     Check basic security safeguards
#   scripts      List package.json script names only
#   help         Display help
#
# Safety:
#   - Does not modify repository files.
#   - Does not install dependencies.
#   - Does not run package.json scripts.
#   - Does not run database migrations.
#   - Does not deploy or publish.
#   - Does not change Git state.
#   - Does not print environment variable values or Git remotes.
#   - Does not follow symbolic links during fallback discovery.
#
# Requirements:
#   Bash 4+
#   find, grep, awk
#   Optional: Node.js >=22, Git
#
# Usage:
#   ./CHECK.sh
#   ./CHECK.sh all
#   ./CHECK.sh json
#   ./CHECK.sh security
#   ./CHECK.sh --root /path/to/project all
#   ./CHECK.sh all --strict
# ============================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

readonly SCRIPT_NAME="CHECK.sh"
readonly MIN_NODE_MAJOR=22

PROJECT_ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
COMMAND="all"

STRICT=0
CHECK_IGNORED=0

ERRORS=0
WARNINGS=0
CHECKS=0
PASSED=0

# ------------------------------------------------------------
# Logging
# ------------------------------------------------------------

log() {
    printf '[CHECK] %s\n' "$*"
}

pass() {
    PASSED=$((PASSED + 1))
    CHECKS=$((CHECKS + 1))
    printf '[PASS] %s\n' "$*"
}

warn() {
    WARNINGS=$((WARNINGS + 1))
    CHECKS=$((CHECKS + 1))
    printf '[WARN] %s\n' "$*" >&2
}

fail() {
    ERRORS=$((ERRORS + 1))
    CHECKS=$((CHECKS + 1))
    printf '[FAIL] %s\n' "$*" >&2
}

die() {
    printf '[ERROR] %s\n' "$*" >&2
    exit 2
}

# ------------------------------------------------------------
# Help
# ------------------------------------------------------------

usage() {
    cat <<'USAGE'
MedOrbits Project Check Utility

Usage:
  ./CHECK.sh [options] [command]

Commands:
  all          Run all available checks (default)
  files        Check required files and project structure
  json         Validate discovered JSON files
  node         Check Node.js runtime and package metadata
  git          Inspect Git status and conflict markers
  security     Check basic security safeguards
  scripts      List package.json script names
  help         Display help

Options:
  --root PATH          Project root directory
  --strict             Treat warnings as failures
  --check-ignored      Include ignored files in JSON discovery
  --help, -h           Display this help

Examples:
  ./CHECK.sh
  ./CHECK.sh all --strict
  ./CHECK.sh json
  ./CHECK.sh security
  ./CHECK.sh --root /path/to/MedOrbits git

Safety:
  This utility is read-only. It does not repair files, install
  dependencies, execute package scripts, resolve Git conflicts,
  deploy applications or remove generated files.

Exit codes:
  0  Checks completed without errors
  1  One or more checks failed, or strict-mode warnings occurred
  2  Invalid usage or configuration
USAGE
}

# ------------------------------------------------------------
# Argument parsing
# ------------------------------------------------------------

parse_args() {
    local -a positional=()

    while (($#)); do
        case "$1" in
            --root)
                (($# >= 2)) || die "--root requires a directory."
                [[ -n "$2" ]] || die "--root cannot be empty."
                PROJECT_ROOT="$2"
                shift 2
                ;;

            --strict)
                STRICT=1
                shift
                ;;

            --check-ignored)
                CHECK_IGNORED=1
                shift
                ;;

            --help|-h)
                usage
                exit 0
                ;;

            all|files|json|node|git|security|scripts|help)
                positional+=("$1")
                shift
                ;;

            *)
                die "Unknown option or command: $1"
                ;;
        esac
    done

    ((${#positional[@]} <= 1)) ||
        die "Specify only one command."

    if ((${#positional[@]} == 1)); then
        COMMAND="${positional[0]}"
    fi
}

# ------------------------------------------------------------
# Root validation
# ------------------------------------------------------------

canonicalize_root() {
    [[ -d "$PROJECT_ROOT" ]] ||
        die "Project root does not exist."

    PROJECT_ROOT="$(
        cd -- "$PROJECT_ROOT" &&
        pwd -P
    )"

    [[ -d "$PROJECT_ROOT" ]] ||
        die "Unable to resolve project root."
}

# ------------------------------------------------------------
# File and directory checks
# ------------------------------------------------------------

check_files() {
    log "Checking project structure..."

    local required_file
    local found_any=0

    if [[ -f "$PROJECT_ROOT/package.json" &&
          ! -L "$PROJECT_ROOT/package.json" ]]; then
        pass "Found package.json"
    else
        fail "package.json is missing or is not a regular file"
    fi

    local -a recommended_files=(
        ".gitignore"
        ".env.example"
        "README.md"
        "package-lock.json"
        "pnpm-lock.yaml"
        "yarn.lock"
        "bun.lock"
        "bun.lockb"
        "Dockerfile"
        "docker-compose.yml"
        "compose.yml"
        ".dockerignore"
        "CHANGELOG.md"
    )

    for required_file in "${recommended_files[@]}"; do
        if [[ -f "$PROJECT_ROOT/$required_file" &&
              ! -L "$PROJECT_ROOT/$required_file" ]]; then
            pass "Found $required_file"
            found_any=1
        fi
    done

    if ((found_any == 0)); then
        warn "No recommended project support files were found."
    fi

    local -a candidate_dirs=(
        "api"
        "src"
        "routes"
        "controllers"
        "middleware"
        "middlewares"
        "tests"
        "test"
        "assets"
        "education"
        "python"
        "scripts"
    )

    local dir_found=0
    local dir

    for dir in "${candidate_dirs[@]}"; do
        if [[ -d "$PROJECT_ROOT/$dir" &&
              ! -L "$PROJECT_ROOT/$dir" ]]; then
            dir_found=1
            break
        fi
    done

    if ((dir_found)); then
        pass "Found at least one common source/project directory"
    else
        warn "No common source directories found; this may be intentional."
    fi

    if [[ -f "$PROJECT_ROOT/.gitignore" &&
          ! -L "$PROJECT_ROOT/.gitignore" ]]; then
        if grep -Eq '(^|/)\.env([./*]|$)|node_modules' \
            "$PROJECT_ROOT/.gitignore"; then
            pass ".gitignore contains environment-file or dependency exclusions"
        else
            warn ".gitignore may be missing environment-file or node_modules exclusions"
        fi
    else
        warn ".gitignore is missing or is not a regular file."
    fi
}

# ------------------------------------------------------------
# Node.js and package metadata
# ------------------------------------------------------------

check_node() {
    log "Checking Node.js project metadata..."

    if ! command -v node >/dev/null 2>&1; then
        warn "Node.js is unavailable; runtime checks skipped."
        return 0
    fi

    local version
    local major

    version="$(node --version)"
    major="${version#v}"
    major="${major%%.*}"

    if [[ "$major" =~ ^[0-9]+$ ]] &&
       ((major >= MIN_NODE_MAJOR)); then
        pass "Node.js runtime meets minimum version: $version"
    else
        fail "Node.js >=${MIN_NODE_MAJOR} is required; found $version"
    fi

    if [[ ! -f "$PROJECT_ROOT/package.json" ||
          -L "$PROJECT_ROOT/package.json" ]]; then
        fail "Cannot validate package metadata: package.json is missing or unsafe."
        return 0
    fi

    if node - "$PROJECT_ROOT/package.json" <<'NODE'
const fs = require("node:fs");

const filename = process.argv[2];

try {
  const pkg = JSON.parse(fs.readFileSync(filename, "utf8"));

  if (!pkg || typeof pkg !== "object" || Array.isArray(pkg)) {
    throw new Error("Expected a JSON object.");
  }

  if (typeof pkg.name !== "string" || !pkg.name.trim()) {
    throw new Error("Missing or invalid package name.");
  }

  if (
    pkg.version !== undefined &&
    (typeof pkg.version !== "string" || !pkg.version.trim())
  ) {
    throw new Error("Invalid package version.");
  }

  for (const key of ["scripts", "dependencies", "devDependencies"]) {
    if (
      pkg[key] !== undefined &&
      (!pkg[key] || typeof pkg[key] !== "object" || Array.isArray(pkg[key]))
    ) {
      throw new Error(`${key} must be a JSON object.`);
    }
  }

  if (pkg.engines !== undefined) {
    if (
      !pkg.engines ||
      typeof pkg.engines !== "object" ||
      Array.isArray(pkg.engines)
    ) {
      throw new Error("engines must be a JSON object.");
    }
  }

  console.log(`[PASS] Valid package.json: ${pkg.name}`);

  if (pkg.version) {
    console.log(`[CHECK] Declared package version: ${pkg.version}`);
  }

  if (pkg.engines?.node) {
    console.log(`[CHECK] Declared Node.js requirement: ${pkg.engines.node}`);
  }
} catch (error) {
  console.error(`[FAIL] Invalid package.json: ${error.message}`);
  process.exit(1);
}
NODE
    then
        pass "package.json metadata is valid"
    else
        fail "package.json validation failed"
    fi

    if command -v npm >/dev/null 2>&1; then
        local npm_version
        npm_version="$(npm --version)"
        log "npm version: $npm_version"
    else
        warn "npm is unavailable."
    fi
}

# ------------------------------------------------------------
# JSON discovery
# ------------------------------------------------------------

find_json_files() {
    if command -v git >/dev/null 2>&1 &&
       git -C "$PROJECT_ROOT" rev-parse \
           --is-inside-work-tree >/dev/null 2>&1; then

        if ((CHECK_IGNORED)); then
            git -C "$PROJECT_ROOT" ls-files \
                --cached \
                --others \
                --exclude-standard \
                --ignored \
                -z \
                -- '*.json' ':(glob)**/*.json'
        else
            git -C "$PROJECT_ROOT" ls-files \
                --cached \
                --others \
                --exclude-standard \
                -z \
                -- '*.json' ':(glob)**/*.json'
        fi
    else
        (
            cd -- "$PROJECT_ROOT"

            find . \
                \( -type d \( \
                    -name .git -o \
                    -name node_modules -o \
                    -name backups -o \
                    -name .next -o \
                    -name dist -o \
                    -name build -o \
                    -name coverage -o \
                    -name __pycache__ -o \
                    -name .venv -o \
                    -name venv \
                \) -prune \) \
                -o \
                \( -type f -name '*.json' -print0 \)
        )
    fi
}

# ------------------------------------------------------------
# JSON validation
# ------------------------------------------------------------

check_json() {
    log "Validating JSON files..."

    if ! command -v node >/dev/null 2>&1; then
        warn "Node.js unavailable; JSON syntax validation skipped."
        return 0
    fi

    local total=0
    local valid=0
    local invalid=0
    local skipped=0
    local file

    while IFS= read -r -d '' file; do
        # Git paths are relative to the repository root.
        # Filesystem fallback paths begin with ./.
        file="${file#./}"

        local absolute_path="$PROJECT_ROOT/$file"

        if [[ -L "$absolute_path" ]]; then
            skipped=$((skipped + 1))
            warn "Skipping symbolic-link JSON file: $file"
            continue
        fi

        if [[ ! -f "$absolute_path" ]]; then
            continue
        fi

        total=$((total + 1))

        if node - "$absolute_path" >/dev/null 2>&1 <<'NODE'
const fs = require("node:fs");

try {
  const content = fs.readFileSync(process.argv[2], "utf8");
  JSON.parse(content);
} catch {
  process.exit(1);
}
NODE
        then
            valid=$((valid + 1))
        else
            invalid=$((invalid + 1))
            fail "Invalid JSON: $file"
        fi
    done < <(find_json_files)

    if ((total == 0)); then
        warn "No JSON files found."
        return 0
    fi

    if ((invalid == 0)); then
        pass "Validated $valid JSON file(s)"
    else
        log "JSON results: $valid valid, $invalid invalid, $total total."
    fi

    if ((skipped > 0)); then
        log "Skipped symbolic links: $skipped"
    fi
}

# ------------------------------------------------------------
# Git checks
# ------------------------------------------------------------

check_git() {
    log "Inspecting Git state..."

    if ! command -v git >/dev/null 2>&1; then
        warn "Git is not installed; Git checks skipped."
        return 0
    fi

    if ! git -C "$PROJECT_ROOT" rev-parse \
        --is-inside-work-tree >/dev/null 2>&1; then
        warn "Project root is not inside a Git working tree."
        return 0
    fi

    pass "Git working tree detected"

    local status_output

    status_output="$(
        git -C "$PROJECT_ROOT" status --short 2>/dev/null
    )" || {
        fail "Unable to read Git working-tree status."
        return 0
    }

    if [[ -z "$status_output" ]]; then
        pass "Git working tree has no reported changes"
    else
        warn "Git working tree contains changes; review before repairs."

        printf '%s\n' "$status_output" | awk 'NR <= 40'

        local status_lines
        status_lines="$(printf '%s\n' "$status_output" | awk 'END {print NR}')"

        if ((status_lines > 40)); then
            log "Status output truncated to the first 40 lines."
        fi
    fi

    local unmerged

    unmerged="$(
        git -C "$PROJECT_ROOT" diff \
            --name-only \
            --diff-filter=U 2>/dev/null
    )" || {
        fail "Unable to inspect unmerged Git paths."
        return 0
    }

    if [[ -z "$unmerged" ]]; then
        pass "No unmerged Git index entries detected"
    else
        fail "Unmerged Git paths detected:"
        printf '%s\n' "$unmerged"
    fi

    if git -C "$PROJECT_ROOT" diff --check >/dev/null 2>&1 &&
       git -C "$PROJECT_ROOT" diff --cached --check >/dev/null 2>&1; then
        pass "No whitespace errors detected in Git diffs"
    else
        warn "Git diff whitespace checks reported issues."
    fi

    # Inspect tracked regular files only.
    # Filenames are not printed unless a possible marker is found.

    local conflict_count=0
    local conflict_file

    while IFS= read -r -d '' conflict_file; do
        local absolute_path="$PROJECT_ROOT/$conflict_file"

        [[ -f "$absolute_path" ]] || continue
        [[ ! -L "$absolute_path" ]] || continue

        if grep -IqE \
            '^(<<<<<<< |=======|>>>>>>> )' \
            "$absolute_path"; then

            conflict_count=$((conflict_count + 1))

            printf '[WARN] Potential conflict markers: %s\n' \
                "$conflict_file" >&2
        fi
    done < <(
        git -C "$PROJECT_ROOT" ls-files -z --cached
    )

    if ((conflict_count == 0)); then
        pass "No common conflict-marker patterns found in tracked files"
    else
        warn "Potential conflict-marker patterns found in $conflict_count tracked file(s)."
    fi
}

# ------------------------------------------------------------
# Security configuration checks
# ------------------------------------------------------------

check_security() {
    log "Checking basic repository security safeguards..."

    local path

    if [[ -f "$PROJECT_ROOT/.gitignore" &&
          ! -L "$PROJECT_ROOT/.gitignore" ]]; then

        if grep -Eq '(^|/)\.env([./*]|$)' \
            "$PROJECT_ROOT/.gitignore"; then
            pass ".gitignore contains a possible environment-file exclusion"
        else
            warn ".gitignore may not exclude environment files"
        fi

        if grep -Eq '(^|/)node_modules(/|$)' \
            "$PROJECT_ROOT/.gitignore"; then
            pass ".gitignore appears to exclude node_modules"
        else
            warn ".gitignore may not exclude node_modules"
        fi
    else
        fail ".gitignore is missing or is not a regular file."
    fi

    if [[ -f "$PROJECT_ROOT/.env.example" &&
          ! -L "$PROJECT_ROOT/.env.example" ]]; then

        pass ".env.example exists"

        # Inspect variable names only. Never print their values.
        if grep -Eq \
            '^[[:space:]]*([A-Za-z_][A-Za-z0-9_]*(PASSWORD|SECRET|TOKEN|PRIVATE_KEY|API_KEY)[A-Za-z0-9_]*)[[:space:]]*=' \
            "$PROJECT_ROOT/.env.example"; then

            warn ".env.example contains sensitive-variable names; verify that all values are placeholders."
        fi
    else
        warn ".env.example is missing; this may be intentional."
    fi

    local -a optional_paths=(
        ".npmrc"
        ".dockerignore"
        ".github/workflows"
    )

    for path in "${optional_paths[@]}"; do
        if [[ -e "$PROJECT_ROOT/$path" &&
              ! -L "$PROJECT_ROOT/$path" ]]; then
            pass "Found support path: $path"
        else
            warn "Missing optional support path: $path"
        fi
    done

    if [[ -f "$PROJECT_ROOT/Dockerfile" &&
          ! -L "$PROJECT_ROOT/Dockerfile" ]]; then

        if grep -Eq \
            '^[[:space:]]*USER[[:space:]]+[^[:space:]]+' \
            "$PROJECT_ROOT/Dockerfile"; then
            pass "Dockerfile declares a USER instruction"
        else
            warn "Dockerfile does not visibly declare a USER instruction."
        fi
    fi

    if [[ -f "$PROJECT_ROOT/package.json" &&
          ! -L "$PROJECT_ROOT/package.json" ]] &&
       command -v node >/dev/null 2>&1; then

        local audit_script

        audit_script="$(
            node - "$PROJECT_ROOT/package.json" <<'NODE'
const fs = require("node:fs");

try {
  const pkg = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  process.stdout.write(
    pkg.scripts && typeof pkg.scripts.audit === "string"
      ? "yes"
      : "no"
  );
} catch {
  process.stdout.write("no");
}
NODE
        )"

        if [[ "$audit_script" == "yes" ]]; then
            pass "An audit script is configured in package.json"
        else
            warn "No package.json audit script found; no audit command was executed."
        fi
    fi

    log "Security checks are configuration indicators, not a penetration test or complete secret scan."
}

# ------------------------------------------------------------
# Package script names
# ------------------------------------------------------------

list_scripts() {
    log "Reading package.json script names..."

    if ! command -v node >/dev/null 2>&1; then
        warn "Node.js is unavailable; cannot read package.json scripts."
        return 0
    fi

    if [[ ! -f "$PROJECT_ROOT/package.json" ||
          -L "$PROJECT_ROOT/package.json" ]]; then
        fail "package.json is missing or is not a regular file."
        return 0
    fi

    if node - "$PROJECT_ROOT/package.json" <<'NODE'
const fs = require("node:fs");

try {
  const pkg = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  const scripts = pkg.scripts || {};

  if (
    !scripts ||
    typeof scripts !== "object" ||
    Array.isArray(scripts)
  ) {
    throw new Error("scripts must be an object.");
  }

  const names = Object.keys(scripts).sort();

  if (!names.length) {
    console.log("[CHECK] No package scripts are configured.");
  } else {
    console.log("[CHECK] Configured package scripts:");

    for (const name of names) {
      // Script bodies are deliberately never printed.
      console.log(`  ${name}`);
    }
  }
} catch (error) {
  console.error(`[FAIL] Unable to read package scripts: ${error.message}`);
  process.exit(1);
}
NODE
    then
        pass "Package script names inspected"
    else
        fail "Unable to inspect package scripts."
    fi
}

# ------------------------------------------------------------
# Summary
# ------------------------------------------------------------

print_summary() {
    printf '\n'
    printf '[CHECK] ==========================================\n'
    printf '[CHECK] MedOrbits Check Summary\n'
    printf '[CHECK] ==========================================\n'

    printf '[CHECK] Total checks : %s\n' "$CHECKS"
    printf '[CHECK] Passed       : %s\n' "$PASSED"
    printf '[CHECK] Warnings     : %s\n' "$WARNINGS"
    printf '[CHECK] Failures     : %s\n' "$ERRORS"

    if ((ERRORS > 0)); then
        printf '[CHECK] RESULT: FAILED\n' >&2
        return 1
    fi

    if ((STRICT && WARNINGS > 0)); then
        printf '[CHECK] RESULT: FAILED (strict mode)\n' >&2
        return 1
    fi

    printf '[CHECK] RESULT: COMPLETED\n'
    return 0
}

# ------------------------------------------------------------
# Check dispatcher
# ------------------------------------------------------------

run_selected_check() {
    case "$COMMAND" in
        files)
            check_files
            ;;

        node)
            check_node
            ;;

        json)
            check_json
            ;;

        git)
            check_git
            ;;

        security)
            check_security
            ;;

        scripts)
            list_scripts
            ;;

        all)
            check_files
            check_node
            check_json
            check_git
            check_security
            ;;

        help)
            usage
            ;;

        *)
            die "Unknown command: $COMMAND"
            ;;
    esac
}

# ------------------------------------------------------------
# Main
# ------------------------------------------------------------

main() {
    parse_args "$@"

    if [[ "$COMMAND" == "help" ]]; then
        usage
        return 0
    fi

    canonicalize_root

    log "Project: MedOrbits"
    log "Utility: $SCRIPT_NAME"
    log "Version: 3.1.0"
    log "Project root: $PROJECT_ROOT"
    log "Selected command: $COMMAND"
    log "Strict mode: $STRICT"
    log "Include ignored JSON files: $CHECK_IGNORED"

    run_selected_check

    print_summary
}

main "$@"
