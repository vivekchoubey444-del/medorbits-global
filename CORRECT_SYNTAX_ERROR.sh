
#!/usr/bin/env bash
# ============================================================
# MedOrbits Syntax Auditor
# File: CORRECT_SYNTAX_ERROR.sh
# Version: 3.0.0
#
# Read-only syntax and configuration audit.
#
# Supported:
#   - Python syntax validation
#   - JSON syntax validation
#   - JavaScript syntax validation
#   - YAML syntax validation (when parser exists)
#   - Shell syntax validation
#   - Symlink and protected-directory exclusion
#   - Audit summary and repair recommendations
#
# Prohibited:
#   - Automatic source modifications
#   - Python compilation / __pycache__ generation
#   - Git staging, commits, resets or pushes
#   - Database operations
#   - Dependency installation
#   - Network access
# ============================================================

set -Eeuo pipefail
IFS=$'\n\t'

readonly VERSION="3.0.0"
readonly SCRIPT_PATH="${BASH_SOURCE[0]}"

ROOT=""
STRICT=0
QUIET=0
CHECKED=0
ERRORS=0
WARNINGS=0
SKIPPED=0

PYTHON_COUNT=0
JSON_COUNT=0
JS_COUNT=0
YAML_COUNT=0
SHELL_COUNT=0

say() {
    (( QUIET )) && return 0
    printf '[INFO] %s\n' "$*"
}

warn() {
    (( WARNINGS += 1 ))
    (( QUIET )) && return 0
    printf '[WARN] %s\n' "$*" >&2
}

fail() {
    (( ERRORS += 1 ))
    printf '[FAIL] %s\n' "$*" >&2
}

usage() {
    cat <<'HELP'
MedOrbits Syntax Auditor

Usage:
  bash CORRECT_SYNTAX_ERROR.sh [COMMAND] [OPTIONS]

Commands:
  audit          Run all syntax checks (default)
  python         Check Python files
  json           Check JSON files
  javascript     Check JavaScript files
  yaml           Check YAML files
  shell          Check shell scripts
  summary        Display audit configuration
  help           Display help

Options:
  --root PATH    Repository root
  --strict       Treat skipped checks and warnings as failures
  --quiet        Suppress informational output
  --version      Display version
  --help         Display help

Examples:
  bash CORRECT_SYNTAX_ERROR.sh
  bash CORRECT_SYNTAX_ERROR.sh audit
  bash CORRECT_SYNTAX_ERROR.sh python
  bash CORRECT_SYNTAX_ERROR.sh json
  bash CORRECT_SYNTAX_ERROR.sh javascript
  bash CORRECT_SYNTAX_ERROR.sh yaml
  bash CORRECT_SYNTAX_ERROR.sh shell
  bash CORRECT_SYNTAX_ERROR.sh --strict audit
  bash CORRECT_SYNTAX_ERROR.sh --root /path/to/repository audit

Safety:
  This version is read-only.

  The following legacy options are intentionally unsupported:
    --fix
    --compile
    --commit

  No files are rewritten, compiled, staged, or committed.
HELP
}

has_command() {
    command -v "$1" >/dev/null 2>&1
}

initialize_root() {
    local requested="${ROOT:-$PWD}"

    if ! has_command realpath; then
        fail "realpath is required to validate the repository root."
        return 1
    fi

    if [[ ! -d "$requested" || -L "$requested" ]]; then
        fail "Repository root must be an existing non-symlink directory."
        return 1
    fi

    ROOT="$(realpath "$requested")"

    if [[ ! -d "$ROOT" ]]; then
        fail "Could not resolve repository root."
        return 1
    fi

    if [[ -d "$ROOT/.git" || -f "$ROOT/.git" ]]; then
        say "Git repository metadata detected."
    else
        warn "No Git metadata detected; continuing with directory audit."
    fi
}

is_protected_path() {
    local path="$1"
    local first="${path#./}"
    local component

    IFS='/' read -r -a components <<< "$first"

    for component in "${components[@]}"; do
        case "$component" in
            .git|node_modules|.venv|venv|__pycache__|\
            .pytest_cache|.mypy_cache|.ruff_cache|\
            dist|build|coverage|backups|uploads|logs|\
            .syntax-repair-backup)
                return 0
                ;;
        esac
    done

    return 1
}

is_supported_file() {
    case "$1" in
        *.py|*.json|*.js|*.mjs|*.cjs|*.yml|*.yaml|*.sh)
            return 0
            ;;
        *)
            return 1
            ;;
    esac
}

is_safe_file() {
    local file="$1"

    [[ -f "$file" ]] || return 1
    [[ ! -L "$file" ]] || return 1

    # Avoid checking files with multiple hard links.
    if has_command stat; then
        local links
        links="$(stat -c '%h' "$file" 2>/dev/null || stat -f '%l' "$file" 2>/dev/null || printf '1')"

        if [[ "$links" =~ ^[0-9]+$ ]] && (( links > 1 )); then
            return 1
        fi
    fi

    return 0
}

check_python() {
    local file="$1"

    if ! has_command python3; then
        warn "Python 3 unavailable; skipped: $file"
        (( SKIPPED += 1 ))
        return 0
    fi

    CHECKED=$((CHECKED + 1))
    PYTHON_COUNT=$((PYTHON_COUNT + 1))

    if python3 - "$file" <<'PY'
import ast
import pathlib
import sys

path = pathlib.Path(sys.argv[1])

try:
    source = path.read_text(encoding="utf-8-sig")
    ast.parse(source, filename=str(path))
except (SyntaxError, UnicodeDecodeError, ValueError, OSError) as exc:
    print(f"{path}: {exc}", file=sys.stderr)
    sys.exit(1)
PY
    then
        say "Python OK: $file"
    else
        fail "Python syntax or encoding error: $file"
    fi
}

check_json() {
    local file="$1"

    CHECKED=$((CHECKED + 1))
    JSON_COUNT=$((JSON_COUNT + 1))

    if has_command python3; then
        if python3 - "$file" <<'PY'
import json
import pathlib
import sys

def reject_duplicates(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError(f"Duplicate JSON key: {key!r}")
        result[key] = value
    return result

path = pathlib.Path(sys.argv[1])

try:
    with path.open("r", encoding="utf-8-sig") as handle:
        json.load(handle, object_pairs_hook=reject_duplicates)
except (json.JSONDecodeError, UnicodeDecodeError, ValueError, OSError) as exc:
    print(f"{path}: {exc}", file=sys.stderr)
    sys.exit(1)
PY
        then
            say "JSON OK: $file"
        else
            fail "Invalid JSON or duplicate JSON key: $file"
        fi

    elif has_command node; then
        if node -e '
const fs = require("fs");
JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
' "$file" >/dev/null 2>&1; then
            say "JSON OK: $file"
        else
            fail "Invalid JSON: $file"
        fi
    else
        warn "Neither Python nor Node.js available; skipped: $file"
        (( SKIPPED += 1 ))
    fi
}

check_javascript() {
    local file="$1"

    if ! has_command node; then
        warn "Node.js unavailable; skipped: $file"
        (( SKIPPED += 1 ))
        return 0
    fi

    CHECKED=$((CHECKED + 1))
    JS_COUNT=$((JS_COUNT + 1))

    if node --check "$file" >/dev/null 2>&1; then
        say "JavaScript OK: $file"
    else
        fail "JavaScript syntax error: $file"
        node --check "$file" 2>&1 || true
    fi
}

check_yaml() {
    local file="$1"

    CHECKED=$((CHECKED + 1))
    YAML_COUNT=$((YAML_COUNT + 1))

    if has_command ruby; then
        if ruby -e '
require "yaml"
YAML.parse_file(ARGV.fetch(0))
' "$file" >/dev/null 2>&1; then
            say "YAML OK: $file"
        else
            fail "Invalid YAML: $file"
            ruby -e '
require "yaml"
YAML.parse_file(ARGV.fetch(0))
' "$file" 2>&1 || true
        fi

    elif has_command python3 && python3 -c 'import yaml' >/dev/null 2>&1; then
        if python3 - "$file" <<'PY'
import pathlib
import sys
import yaml

path = pathlib.Path(sys.argv[1])

try:
    with path.open("r", encoding="utf-8-sig") as handle:
        list(yaml.safe_load_all(handle))
except Exception as exc:
    print(f"{path}: {exc}", file=sys.stderr)
    sys.exit(1)
PY
        then
            say "YAML OK: $file"
        else
            fail "Invalid YAML: $file"
        fi
    else
        warn "No YAML parser available; skipped: $file"
        (( SKIPPED += 1 ))
    fi
}

check_shell() {
    local file="$1"

    if ! has_command bash; then
        warn "Bash unavailable; skipped: $file"
        (( SKIPPED += 1 ))
        return 0
    fi

    CHECKED=$((CHECKED + 1))
    SHELL_COUNT=$((SHELL_COUNT + 1))

    if bash -n "$file" >/dev/null 2>&1; then
        say "Shell OK: $file"
    else
        fail "Shell syntax error: $file"
        bash -n "$file" 2>&1 || true
    fi
}

check_file() {
    local file="$1"

    is_protected_path "$file" && return 0

    if ! is_safe_file "$file"; then
        warn "Skipped unsafe, symlinked, or hard-linked file: $file"
        (( SKIPPED += 1 ))
        return 0
    fi

    case "$file" in
        *.py) check_python "$file" ;;
        *.json) check_json "$file" ;;
        *.js|*.mjs|*.cjs) check_javascript "$file" ;;
        *.yml|*.yaml) check_yaml "$file" ;;
        *.sh) check_shell "$file" ;;
    esac
}

discover_files() {
    local mode="$1"
    local file relative

    while IFS= read -r -d '' file; do
        relative="${file#"$ROOT"/}"

        is_protected_path "$relative" && continue
        is_supported_file "$relative" || continue

        case "$mode" in
            all)
                ;;
            python)
                [[ "$relative" == *.py ]] || continue
                ;;
            json)
                [[ "$relative" == *.json ]] || continue
                ;;
            javascript)
                case "$relative" in
                    *.js|*.mjs|*.cjs) ;;
                    *) continue ;;
                esac
                ;;
            yaml)
                case "$relative" in
                    *.yml|*.yaml) ;;
                    *) continue ;;
                esac
                ;;
            shell)
                [[ "$relative" == *.sh ]] || continue
                ;;
        esac

        check_file "$file"

    done < <(
        find "$ROOT" \
            -type d \( \
                -name .git -o \
                -name node_modules -o \
                -name .venv -o \
                -name venv -o \
                -name __pycache__ -o \
                -name .pytest_cache -o \
                -name .mypy_cache -o \
                -name .ruff_cache -o \
                -name dist -o \
                -name build -o \
                -name coverage -o \
                -name backups -o \
                -name uploads -o \
                -name logs \
            \) -prune -o \
            -type f -print0
    )
}

print_summary() {
    printf '\n'
    printf '%s\n' '========================================'
    printf '%s\n' 'MEDORBITS SYNTAX AUDIT SUMMARY'
    printf '%s\n' '========================================'
    printf 'Version:              %s\n' "$VERSION"
    printf 'Repository:           %s\n' "$ROOT"
    printf 'Files checked:        %s\n' "$CHECKED"
    printf 'Files skipped:        %s\n' "$SKIPPED"
    printf 'Errors:               %s\n' "$ERRORS"
    printf 'Warnings:             %s\n' "$WARNINGS"
    printf '\n'
    printf 'Python files:         %s\n' "$PYTHON_COUNT"
    printf 'JSON files:           %s\n' "$JSON_COUNT"
    printf 'JavaScript files:     %s\n' "$JS_COUNT"
    printf 'YAML files:           %s\n' "$YAML_COUNT"
    printf 'Shell files:          %s\n' "$SHELL_COUNT"
    printf '%s\n' '========================================'

    if (( ERRORS > 0 )); then
        printf '%s\n' 'RESULT: FAILED - syntax errors detected.'
        return 1
    fi

    if (( STRICT == 1 && (WARNINGS > 0 || SKIPPED > 0) )); then
        printf '%s\n' 'RESULT: FAILED - strict audit has warnings or skipped checks.'
        return 1
    fi

    if (( WARNINGS > 0 || SKIPPED > 0 )); then
        printf '%s\n' 'RESULT: COMPLETED WITH WARNINGS.'
    else
        printf '%s\n' 'RESULT: PASSED.'
    fi

    return 0
}

parse_arguments() {
    COMMAND="audit"

    while (($#)); do
        case "$1" in
            audit|python|json|javascript|yaml|shell|summary|help)
                COMMAND="$1"
                ;;
            --root)
                shift
                if (($# == 0)); then
                    printf '%s\n' 'ERROR: --root requires a path.' >&2
                    exit 2
                fi
                ROOT="$1"
                ;;
            --strict)
                STRICT=1
                ;;
            --quiet)
                QUIET=1
                ;;
            --version)
                printf '%s\n' "$VERSION"
                exit 0
                ;;
            --help|-h)
                usage
                exit 0
                ;;
            --fix|--compile|--commit)
                printf 'ERROR: %s is intentionally disabled in this read-only auditor.\n' "$1" >&2
                printf '%s\n' 'No files were changed or compiled, and no Git operation was performed.' >&2
                exit 2
                ;;
            *)
                printf 'ERROR: Unknown option or command: %s\n' "$1" >&2
                usage >&2
                exit 2
                ;;
        esac
        shift
    done
}

main() {
    parse_arguments "$@"

    if [[ "$COMMAND" == "help" ]]; then
        usage
        return 0
    fi

    if [[ "$COMMAND" == "summary" ]]; then
        printf 'MedOrbits Syntax Auditor %s\n' "$VERSION"
        printf 'Mode: read-only\n'
        printf 'Automatic repair: disabled\n'
        printf 'Python compilation: disabled\n'
        printf 'Git commit: disabled\n'
        return 0
    fi

    initialize_root || return 1

    say "Starting MedOrbits syntax audit."
    say "Repository: $ROOT"
    say "Mode: read-only"

    discover_files "$COMMAND"

    print_summary
}

main "$@"
