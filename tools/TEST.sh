
#!/usr/bin/env bash
# ==============================================================================
# MedOrbits Test Runner
# File: tools/TEST.sh
# Version: 2.0.0
#
# Purpose:
#   Perform bounded, read-only syntax validation of Python, JavaScript,
#   Bash and JSON repository files.
#
# Requirements:
#   Bash 4+
#   Optional: Python 3, Node.js, jq
#
# Safety:
#   - No dependency installation.
#   - No application execution.
#   - No repository source modification.
#   - No symlink traversal during discovery.
#   - Bounded file count and file size.
#   - NUL-delimited file discovery.
#   - Duplicate JSON object keys rejected.
# ==============================================================================

set -uo pipefail
IFS=$'\n\t'
umask 077

readonly SCRIPT_NAME="TEST.sh"
readonly SCRIPT_VERSION="2.0.0"
readonly DEFAULT_MAX_FILES=20000
readonly MAX_FILE_SIZE=$((10 * 1024 * 1024))

SCRIPT_DIR="$(
    cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &&
    pwd -P
)" || exit 2

ROOT_INPUT="${ENFORCE_ROOT:-$(cd -- "${SCRIPT_DIR}/.." && pwd -P)}"

MODE="all"
MAX_FILES="$DEFAULT_MAX_FILES"

PASS=0
FAIL=0
SKIP=0
DISCOVERED=0
TRUNCATED=0
SCAN_ERRORS=0

declare -a FAILURES=()
declare -a SCAN_WARNINGS=()
declare -a FILES=()

usage() {
    cat <<'HELP'
MedOrbits Test Runner

Usage:
  bash tools/TEST.sh [options]

Options:
  --quick          Run all available syntax checks.
  --all            Run all available syntax checks (default).
  --python-only    Python syntax checks only.
  --node-only      JavaScript syntax checks only.
  --shell-only     Bash syntax checks only.
  --json-only      JSON syntax checks only.
  --max-files N    Maximum files per language (default: 20000).
  --help, -h       Show help.
  --version        Show version.

Environment:
  ENFORCE_ROOT     Optional repository root directory.

Safety:
  No dependencies are installed.
  Application code is not executed.
  Repository source files are not modified.
  Symlinked files and directories are skipped.
  Missing runtimes are reported as skipped.
HELP
}

fail_usage() {
    printf '[ERROR] %s\n' "$*" >&2
    usage >&2
    exit 2
}

while (($#)); do
    case "$1" in
        --quick|--all)
            MODE="all"
            ;;
        --python-only)
            MODE="python"
            ;;
        --node-only)
            MODE="node"
            ;;
        --shell-only)
            MODE="shell"
            ;;
        --json-only)
            MODE="json"
            ;;
        --max-files)
            shift
            (($#)) || fail_usage "--max-files requires a number."
            [[ "$1" =~ ^[1-9][0-9]*$ ]] ||
                fail_usage "--max-files must be a positive integer."
            MAX_FILES="$1"
            ;;
        --help|-h)
            usage
            exit 0
            ;;
        --version)
            printf '%s %s\n' "$SCRIPT_NAME" "$SCRIPT_VERSION"
            exit 0
            ;;
        *)
            fail_usage "Unknown option: $1"
            ;;
    esac
    shift
done

# ------------------------------------------------------------------------------
# Repository root validation
# ------------------------------------------------------------------------------

if [[ "$ROOT_INPUT" != /* ]]; then
    ROOT_INPUT="${PWD}/${ROOT_INPUT}"
fi

ROOT_INPUT="${ROOT_INPUT%/}"
[[ -n "$ROOT_INPUT" ]] || ROOT_INPUT="/"

if [[ ! -d "$ROOT_INPUT" || -L "$ROOT_INPUT" ]]; then
    printf '[ERROR] Repository root is missing or is a symlink.\n' >&2
    exit 2
fi

# Reject symlinks in every existing root path component.
check_no_symlink_components() {
    local path="$1"
    local current="/"
    local component
    local -a components=()

    IFS='/' read -r -a components <<< "${path#/}"

    for component in "${components[@]}"; do
        [[ -n "$component" ]] || continue

        current="${current%/}/${component}"

        if [[ -L "$current" ]]; then
            return 1
        fi
    done

    return 0
}

if ! check_no_symlink_components "$ROOT_INPUT"; then
    printf '[ERROR] Repository root contains a symlink.\n' >&2
    exit 2
fi

ROOT_DIR="$(
    cd -- "$ROOT_INPUT" &&
    pwd -P
)" || {
    printf '[ERROR] Cannot resolve repository root.\n' >&2
    exit 2
}

# ------------------------------------------------------------------------------
# Output helpers
# ------------------------------------------------------------------------------

pass() {
    PASS=$((PASS + 1))
    printf '[PASS] %s\n' "$*"
}

fail() {
    FAIL=$((FAIL + 1))
    FAILURES+=("$*")
    printf '[FAIL] %s\n' "$*" >&2
}

skip() {
    SKIP=$((SKIP + 1))
    printf '[SKIP] %s\n' "$*"
}

warn() {
    SCAN_ERRORS=$((SCAN_ERRORS + 1))
    SCAN_WARNINGS+=("$*")
    printf '[WARN] %s\n' "$*" >&2
}

relpath() {
    case "$1" in
        "$ROOT_DIR"/*)
            printf '%s\n' "${1#"$ROOT_DIR"/}"
            ;;
        *)
            printf '%s\n' "$1"
            ;;
    esac
}

# ------------------------------------------------------------------------------
# Safe bounded file discovery
# ------------------------------------------------------------------------------

is_ignored_directory() {
    case "$1" in
        .git|node_modules|vendor|.venv|venv|__pycache__|\
        dist|build|coverage|.next|.nuxt|.pytest_cache|\
        .mypy_cache|.ruff_cache|.turbo|.cache|.tox|\
        .parcel-cache|.svelte-kit|.angular)
            return 0
            ;;
        *)
            return 1
            ;;
    esac
}

discover_files() {
    local kind="$1"
    local path
    local directory
    local filename
    local extension
    local -a patterns=()

    FILES=()
    DISCOVERED=0
    TRUNCATED=0

    case "$kind" in
        python)
            patterns=("*.py")
            ;;
        node)
            patterns=("*.js" "*.mjs" "*.cjs")
            ;;
        shell)
            patterns=("*.sh" "*.bash")
            ;;
        json)
            patterns=("*.json")
            ;;
        *)
            warn "Unknown discovery category: $kind"
            return 1
            ;;
    esac

    # Use find without following symlinks. Directory pruning is explicit.
    while IFS= read -r -d '' path; do
        directory="$(dirname -- "$path")"
        filename="$(basename -- "$path")"

        [[ "$filename" == .* ]] && continue

        # Reject a file whose path contains a symlink component.
        if ! check_no_symlink_components "$path"; then
            warn "Skipped symlinked path: $(relpath "$path")"
            continue
        fi

        [[ -f "$path" ]] || continue

        DISCOVERED=$((DISCOVERED + 1))

        if ((${#FILES[@]} >= MAX_FILES)); then
            TRUNCATED=1
            break
        fi

        FILES+=("$path")

    done < <(
        find "$ROOT_DIR" \
            \( -type d \( \
                -name .git -o \
                -name node_modules -o \
                -name vendor -o \
                -name .venv -o \
                -name venv -o \
                -name __pycache__ -o \
                -name dist -o \
                -name build -o \
                -name coverage -o \
                -name .next -o \
                -name .nuxt -o \
                -name .pytest_cache -o \
                -name .mypy_cache -o \
                -name .ruff_cache -o \
                -name .turbo -o \
                -name .cache -o \
                -name .tox -o \
                -name .parcel-cache -o \
                -name .svelte-kit -o \
                -name .angular \
            \) -prune \) -o \
            \( -type f \( \
                -name '*.py' -o \
                -name '*.js' -o \
                -name '*.mjs' -o \
                -name '*.cjs' -o \
                -name '*.sh' -o \
                -name '*.bash' -o \
                -name '*.json' \
            \) -print0 \) \
            2>/dev/null
    )

    # Filter the broad find result to the requested extension.
    local -a filtered=()

    for path in "${FILES[@]}"; do
        filename="$(basename -- "$path")"

        case "$kind:$filename" in
            python:*.py)
                filtered+=("$path")
                ;;
            node:*.js|node:*.mjs|node:*.cjs)
                filtered+=("$path")
                ;;
            shell:*.sh|shell:*.bash)
                filtered+=("$path")
                ;;
            json:*.json)
                filtered+=("$path")
                ;;
        esac
    done

    FILES=("${filtered[@]}")

    if (( TRUNCATED )); then
        warn "$kind discovery reached the configured file limit ($MAX_FILES)."
    fi
}

# ------------------------------------------------------------------------------
# File size validation
# ------------------------------------------------------------------------------

check_file_size() {
    local file="$1"
    local size

    size="$(wc -c < "$file" 2>/dev/null)" || {
        fail "Cannot read file size: $(relpath "$file")"
        return 1
    }

    size="${size//[[:space:]]/}"

    if [[ ! "$size" =~ ^[0-9]+$ ]]; then
        fail "Invalid file size result: $(relpath "$file")"
        return 1
    fi

    if (( size > MAX_FILE_SIZE )); then
        skip "File exceeds 10 MB limit: $(relpath "$file")"
        return 1
    fi

    return 0
}

# ------------------------------------------------------------------------------
# Python syntax checks
# ------------------------------------------------------------------------------

run_python_checks() {
    if ! command -v python3 >/dev/null 2>&1; then
        skip "Python syntax checks (python3 unavailable)"
        return
    fi

    discover_files python

    if ((${#FILES[@]} == 0)); then
        skip "No Python files found"
        return
    fi

    local file

    for file in "${FILES[@]}"; do
        check_file_size "$file" || continue

        if python3 - "$file" <<'PY'
import ast
import pathlib
import sys
import tokenize

path = pathlib.Path(sys.argv[1])

try:
    with tokenize.open(path) as handle:
        source = handle.read()

    ast.parse(source, filename=str(path))

except (OSError, UnicodeError, SyntaxError, LookupError) as exc:
    print(f"{path}: {exc}", file=sys.stderr)
    raise SystemExit(1)

print(f"OK: {path}")
PY
        then
            pass "Python syntax: $(relpath "$file")"
        else
            fail "Python syntax: $(relpath "$file")"
        fi
    done
}

# ------------------------------------------------------------------------------
# JavaScript syntax checks
# ------------------------------------------------------------------------------

run_node_checks() {
    if ! command -v node >/dev/null 2>&1; then
        skip "JavaScript syntax checks (Node.js unavailable)"
        return
    fi

    discover_files node

    if ((${#FILES[@]} == 0)); then
        skip "No JavaScript files found"
        return
    fi

    local file
    local output

    for file in "${FILES[@]}"; do
        check_file_size "$file" || continue

        if output="$(node --check "$file" 2>&1)"; then
            pass "JavaScript syntax: $(relpath "$file")"
        else
            fail "JavaScript syntax: $(relpath "$file")"

            if [[ -n "$output" ]]; then
                printf '%s\n' "$output" | sed -n '1,12p' >&2
            fi
        fi
    done
}

# ------------------------------------------------------------------------------
# Bash syntax checks
# ------------------------------------------------------------------------------

run_shell_checks() {
    if ! command -v bash >/dev/null 2>&1; then
        skip "Bash syntax checks (Bash unavailable)"
        return
    fi

    discover_files shell

    if ((${#FILES[@]} == 0)); then
        skip "No shell scripts found"
        return
    fi

    local file
    local output

    for file in "${FILES[@]}"; do
        check_file_size "$file" || continue

        if output="$(bash -n "$file" 2>&1)"; then
            pass "Shell syntax: $(relpath "$file")"
        else
            fail "Shell syntax: $(relpath "$file")"

            if [[ -n "$output" ]]; then
                printf '%s\n' "$output" | sed -n '1,12p' >&2
            fi
        fi
    done
}

# ------------------------------------------------------------------------------
# JSON validation
# ------------------------------------------------------------------------------

run_json_checks() {
    local validator=""

    if command -v python3 >/dev/null 2>&1; then
        validator="python3"
    elif command -v jq >/dev/null 2>&1; then
        validator="jq"
    else
        skip "JSON validation requires Python 3 or jq"
        return
    fi

    discover_files json

    if ((${#FILES[@]} == 0)); then
        skip "No JSON files found"
        return
    fi

    local file

    for file in "${FILES[@]}"; do
        check_file_size "$file" || continue

        if [[ "$validator" == "python3" ]]; then
            if python3 - "$file" <<'PY'
import json
import pathlib
import sys

path = pathlib.Path(sys.argv[1])

def reject_constant(value):
    raise ValueError(f"Non-standard JSON constant: {value}")

def unique_object(pairs):
    result = {}

    for key, value in pairs:
        if key in result:
            raise ValueError(f"Duplicate JSON key: {key!r}")
        result[key] = value

    return result

try:
    raw = path.read_bytes()

    if raw.startswith(b"\xef\xbb\xbf"):
        raise ValueError("UTF-8 BOM is not permitted in JSON.")

    text = raw.decode("utf-8", errors="strict")

    json.loads(
        text,
        object_pairs_hook=unique_object,
        parse_constant=reject_constant,
    )

except (OSError, UnicodeError, json.JSONDecodeError, ValueError) as exc:
    print(f"FAIL: {path}: {exc}", file=sys.stderr)
    raise SystemExit(1)

print(f"OK: {path}")
PY
            then
                pass "JSON syntax and duplicate-key check: $(relpath "$file")"
            else
                fail "JSON validation: $(relpath "$file")"
            fi

        else
            if jq empty "$file" >/dev/null 2>&1; then
                pass "JSON syntax: $(relpath "$file")"
            else
                fail "JSON syntax: $(relpath "$file")"
                jq empty "$file" 2>&1 | sed -n '1,12p' >&2 || true
            fi
        fi
    done
}

# ------------------------------------------------------------------------------
# Run selected checks
# ------------------------------------------------------------------------------

case "$MODE" in
    all)
        run_python_checks
        run_node_checks
        run_shell_checks
        run_json_checks
        ;;
    python)
        run_python_checks
        ;;
    node)
        run_node_checks
        ;;
    shell)
        run_shell_checks
        ;;
    json)
        run_json_checks
        ;;
    *)
        printf '[ERROR] Invalid mode: %s\n' "$MODE" >&2
        exit 2
        ;;
esac

# ------------------------------------------------------------------------------
# Summary
# ------------------------------------------------------------------------------

printf '\n'
printf '%s\n' '============================================================'
printf '%s\n' 'MedOrbits Test Summary'
printf '%s\n' '============================================================'
printf 'Repository:       %s\n' "$ROOT_DIR"
printf 'Version:          %s\n' "$SCRIPT_VERSION"
printf 'Mode:             %s\n' "$MODE"
printf 'Max files/type:   %s\n' "$MAX_FILES"
printf 'Passed:           %d\n' "$PASS"
printf 'Failed:           %d\n' "$FAIL"
printf 'Skipped:          %d\n' "$SKIP"
printf 'Scan warnings:    %d\n' "$SCAN_ERRORS"
printf '%s\n' '============================================================'

if ((${#SCAN_WARNINGS[@]})); then
    printf '\nScan warnings:\n'
    printf ' - %s\n' "${SCAN_WARNINGS[@]}"
fi

if ((${#FAILURES[@]})); then
    printf '\nFailed checks:\n' >&2
    printf ' - %s\n' "${FAILURES[@]}" >&2
fi

if (( FAIL > 0 )); then
    printf '\n[RESULT] TEST FAILED\n' >&2
    exit 1
fi

if (( TRUNCATED || SCAN_ERRORS > 0 )); then
    printf '\n[RESULT] INCOMPLETE -- review scan warnings.\n'
    exit 2
fi

if (( SKIP > 0 )); then
    printf '\n[RESULT] Completed with skipped checks.\n'
    printf '[NOTE] Skipped checks are not counted as passed.\n'
else
    printf '\n[RESULT] All available checks passed.\n'
fi

exit 0
