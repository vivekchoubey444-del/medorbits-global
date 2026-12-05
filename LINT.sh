
#!/usr/bin/env bash
# =============================================================================
# MedOrbits Lint Utility
# File: /LINT.sh
# Version: 2.0.0
# Project compatibility: MedOrbits 3.x
#
# Purpose:
#   Run available JavaScript, TypeScript, CSS, HTML, JSON and Python checks
#   using tools already installed locally.
#
# Commands:
#   all       Run all available checks
#   js        JavaScript and TypeScript
#   css       CSS / SCSS
#   html      HTML
#   json      JSON syntax validation
#   python    Python syntax and optional Ruff checks
#   check     Inspect available tools and configurations
#   help      Display usage
#
# Options:
#   --root PATH
#   --strict
#   --include-ignored
#
# Safety:
#   - Read-only checks.
#   - No dependency installation.
#   - No automatic formatting or fixes.
#   - No database migrations or deployment.
#   - No automatic Git operations.
#   - No environment variable values or secrets printed.
# =============================================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

readonly SCRIPT_NAME="LINT.sh"
readonly SCRIPT_VERSION="2.0.0"

PROJECT_ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
COMMAND="all"

STRICT=0
INCLUDE_IGNORED=0

ERRORS=0
WARNINGS=0
CHECKS=0
SKIPPED=0

NODE="${NODE:-node}"
NPM="${NPM:-npm}"
PYTHON="${PYTHON:-python3}"
GIT="${GIT:-git}"

# =============================================================================
# LOGGING
# =============================================================================

log() {
    printf '[LINT] %s\n' "$*"
}

warn() {
    WARNINGS=$((WARNINGS + 1))
    printf '[WARN] %s\n' "$*" >&2
}

error() {
    ERRORS=$((ERRORS + 1))
    printf '[FAIL] %s\n' "$*" >&2
}

pass() {
    CHECKS=$((CHECKS + 1))
    printf '[PASS] %s\n' "$*"
}

skip() {
    SKIPPED=$((SKIPPED + 1))
    printf '[SKIP] %s\n' "$*"
}

die() {
    printf '[ERROR] %s\n' "$*" >&2
    exit 2
}

# =============================================================================
# HELP
# =============================================================================

usage() {
    cat <<'USAGE'
MedOrbits Lint Utility v2.0.0

Usage:
  ./LINT.sh [options] [command]

Commands:
  all          Run all available checks (default)
  js           JavaScript and TypeScript
  css          CSS / SCSS
  html         HTML
  json         Validate JSON syntax
  python       Python syntax and optional Ruff checks
  check        Inspect installed tools and configuration
  help         Show help

Options:
  --root PATH          Project root directory
  --strict             Treat warnings and skipped checks as failures
  --include-ignored    Include Git-ignored files in JSON validation
  --help, -h           Show help

Examples:
  ./LINT.sh
  ./LINT.sh all
  ./LINT.sh js
  ./LINT.sh json --strict
  ./LINT.sh --root /path/to/MedOrbits all

Safety:
  - No dependencies are installed.
  - No source files are automatically modified.
  - No package scripts are executed unless selected as a lint fallback.
  - Review package.json before running project-defined scripts.
USAGE
}

# =============================================================================
# ARGUMENT PARSING
# =============================================================================

parse_args() {
    local -a positional=()

    while (($#)); do
        case "$1" in
            --root)
                (($# >= 2)) || die "--root requires a directory."
                PROJECT_ROOT="$2"
                shift 2
                ;;

            --strict)
                STRICT=1
                shift
                ;;

            --include-ignored)
                INCLUDE_IGNORED=1
                shift
                ;;

            --help|-h)
                usage
                exit 0
                ;;

            all|js|css|html|json|python|check|help)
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

# =============================================================================
# PROJECT ROOT
# =============================================================================

canonicalize_root() {
    [[ -d "$PROJECT_ROOT" ]] ||
        die "Project root does not exist: $PROJECT_ROOT"

    PROJECT_ROOT="$(cd -- "$PROJECT_ROOT" && pwd -P)"

    cd -- "$PROJECT_ROOT" ||
        die "Unable to enter project root."
}

# =============================================================================
# TOOL DETECTION
# =============================================================================

has_local_binary() {
    local binary="$1"

    [[ -x "$PROJECT_ROOT/node_modules/.bin/$binary" ]]
}

has_package_script() {
    local script_name="$1"
    local package_file="$PROJECT_ROOT/package.json"

    [[ -f "$package_file" && ! -L "$package_file" ]] ||
        return 1

    command -v "$NODE" >/dev/null 2>&1 ||
        return 1

    "$NODE" - "$package_file" "$script_name" <<'NODE'
const fs = require("node:fs");

try {
    const packagePath = process.argv[2];
    const scriptName = process.argv[3];

    const pkg = JSON.parse(
        fs.readFileSync(packagePath, "utf8")
    );

    process.exit(
        pkg.scripts &&
        typeof pkg.scripts[scriptName] === "string"
            ? 0
            : 1
    );
} catch {
    process.exit(1);
}
NODE
}

# =============================================================================
# PACKAGE SCRIPT EXECUTION
# =============================================================================

run_package_script() {
    local script_name="$1"

    if ! has_package_script "$script_name"; then
        skip "No package.json script configured: $script_name"
        return 0
    fi

    if [[ ! -d "$PROJECT_ROOT/node_modules" ]]; then
        warn "Cannot run '$script_name': node_modules is missing."
        return 0
    fi

    log "Running configured npm script: $script_name"

    if "$NPM" --prefix "$PROJECT_ROOT" run "$script_name"; then
        pass "npm script '$script_name' passed"
    else
        error "npm script '$script_name' failed"
    fi
}

# =============================================================================
# CONFIGURATION AND TOOL INSPECTION
# =============================================================================

check_tools() {
    log "Checking locally available lint tools..."

    local tool

    for tool in "$NODE" "$NPM" "$PYTHON" "$GIT"; do
        if command -v "$tool" >/dev/null 2>&1; then
            pass "$tool is available"
        else
            skip "$tool is not installed"
        fi
    done

    local -a binaries=(
        eslint
        prettier
        stylelint
        htmlhint
        biome
        tsc
    )

    for tool in "${binaries[@]}"; do
        if has_local_binary "$tool"; then
            pass "Local tool available: $tool"
        else
            skip "Local tool not found: $tool"
        fi
    done

    if command -v ruff >/dev/null 2>&1; then
        pass "Ruff is available"
    elif "$PYTHON" -m ruff --version >/dev/null 2>&1; then
        pass "Ruff is available through Python"
    else
        skip "Ruff is not installed"
    fi

    local eslint_config_found=0

    local -a eslint_configs=(
        eslint.config.js
        eslint.config.mjs
        eslint.config.cjs
        eslint.config.ts
        .eslintrc
        .eslintrc.json
        .eslintrc.js
        .eslintrc.cjs
        .eslintrc.yaml
        .eslintrc.yml
    )

    for tool in "${eslint_configs[@]}"; do
        if [[ -f "$PROJECT_ROOT/$tool" ]]; then
            eslint_config_found=1
            break
        fi
    done

    if ((eslint_config_found)); then
        pass "ESLint configuration found"
    else
        warn "No standard ESLint configuration detected."
    fi

    if [[ -f "$PROJECT_ROOT/package.json" ]]; then
        pass "Root package.json found"
    else
        warn "Root package.json is missing"
    fi

    if [[ -f "$PROJECT_ROOT/api/package.json" ]]; then
        pass "API package.json found"
    else
        skip "Separate API package.json not found"
    fi
}

# =============================================================================
# JAVASCRIPT AND TYPESCRIPT
# =============================================================================

run_eslint() {
    local target="$1"
    local eslint="$PROJECT_ROOT/node_modules/.bin/eslint"

    if ! has_local_binary eslint; then
        return 1
    fi

    log "Running ESLint: $target"

    if "$eslint" "$target"; then
        pass "ESLint passed: $target"
    else
        error "ESLint reported issues: $target"
    fi

    return 0
}

lint_js() {
    log "JavaScript / TypeScript checks..."

    if [[ ! -d "$PROJECT_ROOT/node_modules" ]]; then
        warn "node_modules is missing; local JavaScript tools may be unavailable."
    fi

    if has_local_binary eslint; then
        run_eslint .
    elif has_package_script lint; then
        run_package_script lint
    elif has_local_binary biome; then
        log "Running Biome check..."

        if "$PROJECT_ROOT/node_modules/.bin/biome" check \
            --max-diagnostics=100 .; then
            pass "Biome check passed"
        else
            error "Biome reported issues"
        fi
    elif has_local_binary prettier; then
        log "Running Prettier check..."

        if "$PROJECT_ROOT/node_modules/.bin/prettier" \
            --check \
            '**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}' \
            --ignore-path .gitignore; then
            pass "Prettier JavaScript check passed"
        else
            error "Prettier reported JavaScript formatting issues"
        fi
    else
        skip "No supported JavaScript/TypeScript linter is installed."
    fi

    if has_local_binary tsc && [[ -f "$PROJECT_ROOT/tsconfig.json" ]]; then
        log "Running TypeScript compiler in no-emit mode..."

        if "$PROJECT_ROOT/node_modules/.bin/tsc" \
            --project "$PROJECT_ROOT/tsconfig.json" \
            --noEmit; then
            pass "TypeScript type check passed"
        else
            error "TypeScript type check failed"
        fi
    fi
}

# =============================================================================
# CSS / SCSS
# =============================================================================

lint_css() {
    log "CSS / SCSS checks..."

    if has_local_binary stylelint; then
        if "$PROJECT_ROOT/node_modules/.bin/stylelint" \
            '**/*.{css,scss,sass}' \
            --ignore-pattern '**/node_modules/**'; then
            pass "Stylelint passed"
        else
            error "Stylelint reported issues"
        fi

    elif has_local_binary prettier; then
        if "$PROJECT_ROOT/node_modules/.bin/prettier" \
            --check \
            '**/*.{css,scss,sass}' \
            --ignore-path .gitignore; then
            pass "Prettier CSS check passed"
        else
            error "Prettier reported CSS formatting issues"
        fi

    else
        skip "No local Stylelint or Prettier installation found."
    fi
}

# =============================================================================
# HTML
# =============================================================================

lint_html() {
    log "HTML checks..."

    if has_local_binary htmlhint; then
        if "$PROJECT_ROOT/node_modules/.bin/htmlhint" '**/*.html'; then
            pass "HTMLHint passed"
        else
            error "HTMLHint reported issues"
        fi

    elif has_local_binary prettier; then
        if "$PROJECT_ROOT/node_modules/.bin/prettier" \
            --check '**/*.html' \
            --ignore-path .gitignore; then
            pass "Prettier HTML check passed"
        else
            error "Prettier reported HTML formatting issues"
        fi

    else
        skip "No local HTMLHint or Prettier installation found."
    fi
}

# =============================================================================
# JSON DISCOVERY
# =============================================================================

find_json_files() {
    if command -v "$GIT" >/dev/null 2>&1 &&
       "$GIT" rev-parse --is-inside-work-tree >/dev/null 2>&1; then

        if ((INCLUDE_IGNORED)); then
            "$GIT" ls-files \
                --cached \
                --others \
                --exclude-standard \
                --ignored \
                -z \
                -- '*.json' ':(glob)**/*.json'
        else
            "$GIT" ls-files \
                --cached \
                --others \
                --exclude-standard \
                -z \
                -- '*.json' ':(glob)**/*.json'
        fi
    else
        find . \
            \( -type d \( \
                -name .git -o \
                -name node_modules -o \
                -name .next -o \
                -name dist -o \
                -name build -o \
                -name backups -o \
                -name .venv -o \
                -name venv \
            \) -prune \) -o \
            \( -type f -name '*.json' -print0 \)
    fi
}

# =============================================================================
# JSON VALIDATION
# =============================================================================

lint_json() {
    log "JSON syntax validation..."

    if ! command -v "$NODE" >/dev/null 2>&1; then
        skip "Node.js is unavailable; JSON validation skipped."
        return 0
    fi

    local total=0
    local invalid=0
    local file

    while IFS= read -r -d '' file; do
        # Git discovery and find discovery both produce root-relative paths.
        [[ -f "$PROJECT_ROOT/$file" ]] || continue

        # Never follow symlinks, including tracked symlinks.
        [[ -L "$PROJECT_ROOT/$file" ]] && {
            skip "JSON symlink skipped: $file"
            continue
        }

        total=$((total + 1))

        if "$NODE" - "$PROJECT_ROOT/$file" >/dev/null 2>&1 <<'NODE'
const fs = require("node:fs");

try {
    JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
} catch {
    process.exit(1);
}
NODE
        then
            :
        else
            invalid=$((invalid + 1))
            error "Invalid JSON: $file"
        fi

    done < <(find_json_files)

    if ((total == 0)); then
        skip "No JSON files found."
    elif ((invalid == 0)); then
        pass "All $total JSON file(s) are valid"
    else
        log "JSON summary: $invalid invalid file(s) out of $total."
    fi
}

# =============================================================================
# PYTHON SYNTAX AND RUFF
# =============================================================================

lint_python() {
    log "Python checks..."

    if ! command -v "$PYTHON" >/dev/null 2>&1; then
        skip "Python is unavailable."
        return 0
    fi

    local -a python_files=()
    local file

    while IFS= read -r -d '' file; do
        python_files+=("$file")
    done < <(
        find . \
            \( -type d \( \
                -name .git -o \
                -name node_modules -o \
                -name .venv -o \
                -name venv -o \
                -name env -o \
                -name __pycache__ -o \
                -name backups -o \
                -name dist -o \
                -name build \
            \) -prune \) -o \
            \( -type f -name '*.py' -print0 \)
    )

    if ((${#python_files[@]} == 0)); then
        skip "No Python files found."
        return 0
    fi

    if "$PYTHON" - "${python_files[@]}" <<'PY'
import ast
import pathlib
import sys

failed = False

for filename in sys.argv[1:]:
    path = pathlib.Path(filename)

    try:
        source = path.read_text(encoding="utf-8")
        ast.parse(source, filename=str(path))
    except (OSError, UnicodeError, SyntaxError) as exc:
        print(f"[FAIL] {path}: {exc}")
        failed = True

sys.exit(1 if failed else 0)
PY
    then
        pass "Python syntax valid for ${#python_files[@]} file(s)"
    else
        error "Python syntax validation failed"
    fi

    if command -v ruff >/dev/null 2>&1; then
        if ruff check "${python_files[@]}"; then
            pass "Ruff checks passed"
        else
            error "Ruff reported issues"
        fi

    elif "$PYTHON" -m ruff --version >/dev/null 2>&1; then
        if "$PYTHON" -m ruff check "${python_files[@]}"; then
            pass "Ruff checks passed"
        else
            error "Ruff reported issues"
        fi

    else
        skip "Ruff is unavailable; Python style checks skipped."
    fi
}

# =============================================================================
# SUMMARY AND EXIT STATUS
# =============================================================================

print_summary() {
    printf '\n'
    printf '%s\n' '============================================================'
    printf 'MedOrbits Lint Summary v%s\n' "$SCRIPT_VERSION"
    printf '%s\n' '============================================================'
    printf 'Passed checks : %s\n' "$CHECKS"
    printf 'Errors        : %s\n' "$ERRORS"
    printf 'Warnings      : %s\n' "$WARNINGS"
    printf 'Skipped       : %s\n' "$SKIPPED"
    printf '%s\n' '============================================================'

    if ((ERRORS > 0)); then
        printf '[LINT] FAILED: errors were detected.\n' >&2
        return 1
    fi

    if ((STRICT && (WARNINGS > 0 || SKIPPED > 0))); then
        printf '[LINT] FAILED: strict mode rejects warnings and skipped checks.\n' >&2
        return 1
    fi

    printf '[LINT] COMPLETED.\n'
    return 0
}

# =============================================================================
# MAIN
# =============================================================================

main() {
    parse_args "$@"
    canonicalize_root

    if [[ "$COMMAND" == "help" ]]; then
        usage
        return 0
    fi

    log "Utility: $SCRIPT_NAME v$SCRIPT_VERSION"
    log "Project root: $PROJECT_ROOT"
    log "Command: $COMMAND"
    log "Mode: read-only; automatic fixes disabled."

    if ((STRICT)); then
        log "Strict mode: enabled"
    fi

    if ((INCLUDE_IGNORED)); then
        log "Git-ignored JSON files: included"
    fi

    case "$COMMAND" in
        check)
            check_tools
            ;;

        js)
            lint_js
            ;;

        css)
            lint_css
            ;;

        html)
            lint_html
            ;;

        json)
            lint_json
            ;;

        python)
            lint_python
            ;;

        all)
            check_tools
            lint_js
            lint_css
            lint_html
            lint_json
            lint_python
            ;;

        *)
            die "Unknown command: $COMMAND"
            ;;
    esac

    print_summary
}

main "$@"
