
#!/usr/bin/env bash
# ==============================================================================
# MedOrbits -- Repository Bootstrap Auditor
# File: CREATE.sh
# Version: 2.0.0
#
# Purpose:
#   Audit the repository bootstrap structure and identify missing files.
#
# Commands:
#   audit       Inspect the complete bootstrap structure (default)
#   files       Inspect expected files
#   directories Inspect expected directories
#   config      Inspect configuration files
#   help        Display usage
#
# Safety:
#   - Read-only.
#   - Never creates, overwrites, deletes, or moves files.
#   - Never changes file permissions.
#   - Never stages or commits Git changes.
#   - Never installs dependencies.
#   - Never accesses remote services.
#   - Never prints environment-variable values.
#   - Never follows symlinks during repository discovery.
#
# Requirements:
#   Bash 4+, Git.
#   Optional: Python 3, Node.js.
#
# Usage:
#   bash CREATE.sh
#   bash CREATE.sh audit
#   bash CREATE.sh files
#   bash CREATE.sh directories
#   bash CREATE.sh config
#   bash CREATE.sh --strict
# ==============================================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

readonly SCRIPT_NAME="CREATE.sh"
readonly VERSION="2.0.0"

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
COMMAND="audit"
STRICT=0
QUIET=0

ERRORS=0
WARNINGS=0
EXISTING=0
MISSING=0
SYMLINKS=0

log() {
    [[ "$QUIET" -eq 1 ]] && return 0
    printf '[CREATE] %s\n' "$*"
}

pass() {
    printf '[PASS] %s\n' "$*"
}

warn() {
    WARNINGS=$((WARNINGS + 1))
    printf '[WARN] %s\n' "$*" >&2
}

fail() {
    ERRORS=$((ERRORS + 1))
    printf '[FAIL] %s\n' "$*" >&2
}

die() {
    printf '[ERROR] %s\n' "$*" >&2
    exit 2
}

usage() {
    cat <<'EOF'
MedOrbits Repository Bootstrap Auditor

Usage:
  bash CREATE.sh [options] [command]

Commands:
  audit        Inspect all bootstrap requirements (default)
  files        Inspect expected files
  directories  Inspect expected directories
  config       Inspect configuration files
  help         Display usage

Options:
  --root PATH  Specify repository root
  --strict     Treat warnings as failures
  --quiet      Reduce informational output
  --help       Display help

Examples:
  bash CREATE.sh
  bash CREATE.sh audit
  bash CREATE.sh files
  bash CREATE.sh directories
  bash CREATE.sh config
  bash CREATE.sh --strict audit

This version is read-only.
It does not create files or directories.
It does not support --force or --commit.
EOF
}

parse_args() {
    local -a positional=()

    while (($#)); do
        case "$1" in
            --root)
                (($# >= 2)) || die "--root requires a directory."
                ROOT="$2"
                shift 2
                ;;
            --strict)
                STRICT=1
                shift
                ;;
            --quiet)
                QUIET=1
                shift
                ;;
            --help|-h)
                usage
                exit 0
                ;;
            audit|files|directories|config|help)
                positional+=("$1")
                shift
                ;;
            --force|--commit|--apply|--delete)
                die "File modification and Git commit operations are disabled."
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

require_command() {
    command -v "$1" >/dev/null 2>&1 ||
        die "Required command not found: $1"
}

initialize_root() {
    [[ -d "$ROOT" ]] || die "Repository directory does not exist."
    [[ ! -L "$ROOT" ]] || die "Repository root cannot be a symlink."

    ROOT="$(cd -- "$ROOT" && pwd -P)"

    [[ -f "$ROOT/package.json" ]] ||
        die "package.json not found in repository root."

    local git_root
    git_root="$(git -C "$ROOT" rev-parse --show-toplevel 2>/dev/null)" ||
        die "Git repository metadata not found."

    git_root="$(cd -- "$git_root" && pwd -P)"

    [[ "$git_root" == "$ROOT" ]] ||
        die "Specified directory is not the actual Git repository root."

    cd "$ROOT"
}

check_path() {
    local relative="$1"
    local expected_type="$2"
    local path="$ROOT/$relative"

    if [[ -L "$path" ]]; then
        SYMLINKS=$((SYMLINKS + 1))
        warn "Symlink found; manual review required: $relative"
        return 0
    fi

    if [[ "$expected_type" == "directory" ]]; then
        if [[ -d "$path" ]]; then
            EXISTING=$((EXISTING + 1))
            pass "Directory exists: $relative"
        elif [[ -e "$path" ]]; then
            fail "Expected directory but found another file type: $relative"
        else
            MISSING=$((MISSING + 1))
            warn "Missing directory: $relative"
        fi
        return 0
    fi

    if [[ -f "$path" ]]; then
        EXISTING=$((EXISTING + 1))
        pass "File exists: $relative"
    elif [[ -e "$path" ]]; then
        fail "Expected regular file but found another file type: $relative"
    else
        MISSING=$((MISSING + 1))
        warn "Missing file: $relative"
    fi
}

check_directories() {
    log "Checking expected repository directories..."

    local directory

    for directory in \
        .github/workflows \
        .github/ISSUE_TEMPLATE \
        assets \
        assets/css \
        assets/js \
        assets/images \
        assets/data \
        api \
        api/schemas \
        docs \
        docs/api \
        scripts \
        tests \
        python \
        local-agent \
        local-agent/tools
    do
        check_path "$directory" directory
    done
}

check_files() {
    log "Checking expected bootstrap files..."

    local file

    for file in \
        .gitignore \
        .npmrc \
        .env.example \
        requirements.txt \
        pytest.ini \
        python/__init__.py \
        python/main.py \
        api/schemas/career.schema.json \
        api/schemas/jobs.schema.json \
        api/schemas/colleges.schema.json \
        scripts/validate-repository.sh \
        .github/workflows/repository-bootstrap-validation.yml
    do
        check_path "$file" file
    done
}

check_json_file() {
    local file="$1"

    [[ -f "$ROOT/$file" && ! -L "$ROOT/$file" ]] || return 0

    if ! have_python; then
        warn "Cannot validate JSON without Python 3: $file"
        return 0
    fi

    if python3 - "$ROOT/$file" <<'PY'
import json
import sys
from pathlib import Path

path = Path(sys.argv[1])

try:
    def unique_object(pairs):
        result = {}
        for key, value in pairs:
            if key in result:
                raise ValueError(f"Duplicate JSON key: {key}")
            result[key] = value
        return result

    json.loads(
        path.read_text(encoding="utf-8-sig"),
        object_pairs_hook=unique_object,
    )
except (OSError, UnicodeError, ValueError, json.JSONDecodeError) as exc:
    print(f"Invalid JSON: {exc}", file=sys.stderr)
    sys.exit(1)
PY
    then
        pass "Valid JSON: $file"
    else
        fail "Invalid JSON: $file"
    fi
}

have_python() {
    command -v python3 >/dev/null 2>&1
}

check_config() {
    log "Inspecting configuration files..."

    local file

    for file in \
        package.json \
        api/schemas/career.schema.json \
        api/schemas/jobs.schema.json \
        api/schemas/colleges.schema.json
    do
        check_json_file "$file"
    done

    if [[ -f "$ROOT/package.json" && ! -L "$ROOT/package.json" ]] &&
       command -v node >/dev/null 2>&1; then

        if node -e '
            const fs = require("node:fs");
            const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));

            if (!pkg || typeof pkg !== "object" || Array.isArray(pkg)) {
                process.exit(1);
            }

            if (typeof pkg.name !== "string" || !pkg.name.trim()) {
                throw new Error("Missing package name");
            }

            if (typeof pkg.version !== "string" || !pkg.version.trim()) {
                throw new Error("Missing package version");
            }

            if (pkg.engines?.node) {
                console.log("Declared Node requirement:", pkg.engines.node);
            }

            console.log("Package metadata structure: valid");
        ' 2>/dev/null; then
            pass "package.json metadata validation"
        else
            fail "package.json metadata validation failed."
        fi
    else
        warn "Node.js unavailable; package metadata check skipped."
    fi

    if [[ -f "$ROOT/.gitignore" && ! -L "$ROOT/.gitignore" ]]; then
        if grep -Eq '(^|/)\.env($|[*/])' "$ROOT/.gitignore"; then
            pass ".gitignore contains a potential environment-file exclusion."
        else
            warn ".gitignore does not show a recognizable .env exclusion."
        fi
    fi

    if [[ -f "$ROOT/.npmrc" && ! -L "$ROOT/.npmrc" ]]; then
        if grep -Eiq '(_authToken|_password|password)[[:space:]]*=' "$ROOT/.npmrc"; then
            fail ".npmrc appears to contain a credential assignment. Values are not displayed."
        else
            pass ".npmrc contains no obvious credential assignment."
        fi
    fi

    if [[ -f "$ROOT/.env.example" && ! -L "$ROOT/.env.example" ]]; then
        log ".env.example exists. This check does not verify whether example values are safe."
    fi
}

check_validation_script() {
    local path="$ROOT/scripts/validate-repository.sh"

    [[ -f "$path" && ! -L "$path" ]] || return 0

    if command -v bash >/dev/null 2>&1; then
        if bash -n "$path"; then
            pass "Validation script Bash syntax"
        else
            fail "Validation script contains Bash syntax errors."
        fi
    fi
}

show_bootstrap_plan() {
    printf '\n'
    log "Bootstrap plan -- missing items only"

    local -a directories=(
        ".github/workflows"
        ".github/ISSUE_TEMPLATE"
        "assets/css"
        "assets/js"
        "assets/images"
        "assets/data"
        "api/schemas"
        "docs/api"
        "scripts"
        "tests"
        "python"
        "local-agent/tools"
    )

    local -a files=(
        ".gitignore"
        ".npmrc"
        ".env.example"
        "requirements.txt"
        "pytest.ini"
        "python/__init__.py"
        "python/main.py"
        "api/schemas/career.schema.json"
        "api/schemas/jobs.schema.json"
        "api/schemas/colleges.schema.json"
        "scripts/validate-repository.sh"
        ".github/workflows/repository-bootstrap-validation.yml"
    )

    local item

    for item in "${directories[@]}"; do
        if [[ ! -e "$ROOT/$item" ]]; then
            printf 'CREATE DIRECTORY: %s\n' "$item"
        fi
    done

    for item in "${files[@]}"; do
        if [[ ! -e "$ROOT/$item" ]]; then
            printf 'CREATE FILE:      %s\n' "$item"
        fi
    done

    log "This is a proposed plan only. No changes were made."
}

print_summary() {
    printf '\n'
    log "Bootstrap audit summary"
    log "  Existing items: $EXISTING"
    log "  Missing items: $MISSING"
    log "  Symlinks requiring review: $SYMLINKS"
    log "  Warnings: $WARNINGS"
    log "  Errors: $ERRORS"

    log "No files or directories were created or modified."

    if ((ERRORS > 0)); then
        return 1
    fi

    if ((STRICT == 1 && WARNINGS > 0)); then
        warn "Strict mode: warnings result in a non-zero exit."
        return 1
    fi

    return 0
}

main() {
    parse_args "$@"

    if [[ "$COMMAND" == "help" ]]; then
        usage
        return 0
    fi

    require_command git
    initialize_root

    log "MedOrbits Repository Bootstrap Auditor v$VERSION"
    log "Repository: $ROOT"
    log "Mode: READ-ONLY"

    case "$COMMAND" in
        audit)
            check_directories
            check_files
            check_config
            check_validation_script
            show_bootstrap_plan
            ;;
        files)
            check_files
            ;;
        directories)
            check_directories
            ;;
        config)
            check_config
            check_validation_script
            ;;
        *)
            die "Unsupported command: $COMMAND"
            ;;
    esac

    print_summary
}

main "$@"
