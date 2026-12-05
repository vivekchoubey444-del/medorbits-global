
#!/usr/bin/env bash
# ==============================================================================
# MEDORBITS -- REPOSITORY ENFORCEMENT TOOL
#
# File: tools/ENFORCE.sh
# Version: 3.0.0
#
# Purpose:
#   Repository inventory, syntax validation, structural checks, security
#   heuristics, and controlled whitespace repair.
#
# Requirements:
#   Bash 4+, Git (recommended), and standard Unix utilities.
#
# Usage:
#   bash tools/ENFORCE.sh
#   bash tools/ENFORCE.sh --strict
#   bash tools/ENFORCE.sh --fix
#   bash tools/ENFORCE.sh --security
#   bash tools/ENFORCE.sh --all
#   bash tools/ENFORCE.sh --max-files 10000
#   bash tools/ENFORCE.sh --max-bytes 5242880
#   bash tools/ENFORCE.sh --help
#
# Safety:
#   - Audit-only by default.
#   - --fix explicitly enables whitespace repair.
#   - No dependency installation, deployment, or Git history changes.
#   - No symbolic-link traversal during file discovery.
#   - Repair requires regular files and rejects hard links.
#   - A verified backup is created before each replacement.
#   - No automatic modification of environment secrets.
#   - Security findings are heuristic and require manual review.
# ==============================================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

readonly SCRIPT_VERSION="3.0.0"
readonly SCRIPT_NAME="ENFORCE.sh"

ROOT_DIR=""
SCRIPT_DIR=""
TMP_DIR=""
FILE_MANIFEST=""
BACKUP_DIR=""

STRICT=0
FIX=0
SECURITY=0
QUIET=0

ERRORS=0
WARNINGS=0
CHECKS=0
SKIPS=0
FILES_SCANNED=0
FIXED_FILES=0
FIX_FAILURES=0

MAX_FILES=20000
MAX_BYTES=5242880

START_TIME=$SECONDS

# ------------------------------------------------------------------------------
# Output and error handling
# ------------------------------------------------------------------------------

die() {
    printf '[ERROR] %s\n' "$*" >&2
    exit 2
}

info() {
    if (( QUIET == 0 )); then
        printf '[INFO] %s\n' "$*"
    fi
}

success() {
    printf '[PASS] %s\n' "$*"
}

warn() {
    WARNINGS=$((WARNINGS + 1))
    printf '[WARN] %s\n' "$*" >&2
}

error() {
    ERRORS=$((ERRORS + 1))
    printf '[FAIL] %s\n' "$*" >&2
}

skip() {
    SKIPS=$((SKIPS + 1))
    info "[SKIP] $*"
}

check_start() {
    CHECKS=$((CHECKS + 1))
}

has_command() {
    command -v "$1" >/dev/null 2>&1
}

cleanup() {
    if [[ -n "$TMP_DIR" && -d "$TMP_DIR" && ! -L "$TMP_DIR" ]]; then
        rm -rf -- "$TMP_DIR"
    fi
}

usage() {
    cat <<'USAGE'
MedOrbits Repository Enforcement Tool

Usage:
  bash tools/ENFORCE.sh [options]

Options:
  --strict              Treat warnings as failures.
  --fix                 Back up and remove trailing whitespace.
  --security            Run additional security checks.
  --all                 Enable strict and security checks.
  --quiet               Reduce informational output.
  --max-files NUMBER    Maximum files to inventory (default: 20000).
  --max-bytes NUMBER    Maximum bytes per scanned file (default: 5242880).
  --help, -h            Display help.
  --version             Display version.

Environment:
  ENFORCE_ROOT          Optional repository root directory.

Examples:
  bash tools/ENFORCE.sh
  bash tools/ENFORCE.sh --strict
  bash tools/ENFORCE.sh --fix
  bash tools/ENFORCE.sh --security
  bash tools/ENFORCE.sh --all

Repair:
  - No repair is performed unless --fix is explicitly supplied.
  - Only regular, non-symlink files are eligible.
  - Hard-linked files are skipped.
  - A backup is created and verified before replacement.
  - File permissions are preserved where supported.
  - Ownership, ACLs, extended attributes and hard-link relationships
    are not guaranteed to survive atomic replacement.

Security:
  - Secret detection is heuristic.
  - Secret values are not intentionally printed.
  - npm audit may require network access.
  - No production credentials are automatically changed.
USAGE
}

# ------------------------------------------------------------------------------
# Argument parsing
# ------------------------------------------------------------------------------

parse_positive_integer() {
    local name="$1"
    local value="$2"
    local maximum="$3"

    [[ "$value" =~ ^[1-9][0-9]*$ ]] ||
        die "$name must be a positive integer."

    (( ${#value} <= 9 )) ||
        die "$name is too large."

    (( value <= maximum )) ||
        die "$name cannot exceed $maximum."

    printf '%s\n' "$value"
}

while (($#)); do
    case "$1" in
        --strict)
            STRICT=1
            ;;
        --fix)
            FIX=1
            ;;
        --security)
            SECURITY=1
            ;;
        --all)
            STRICT=1
            SECURITY=1
            ;;
        --quiet)
            QUIET=1
            ;;
        --max-files)
            (($# >= 2)) || die "--max-files requires a value."
            MAX_FILES="$(parse_positive_integer "--max-files" "$2" 200000)"
            shift
            ;;
        --max-bytes)
            (($# >= 2)) || die "--max-bytes requires a value."
            MAX_BYTES="$(parse_positive_integer "--max-bytes" "$2" 104857600)"
            shift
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
            usage
            die "Unknown option: $1"
            ;;
    esac
    shift
done

# ------------------------------------------------------------------------------
# Repository root resolution
# ------------------------------------------------------------------------------

SCRIPT_DIR="$(
    cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &&
    pwd -P
)" || die "Cannot resolve script directory."

if [[ -n "${ENFORCE_ROOT:-}" ]]; then
    [[ -d "$ENFORCE_ROOT" ]] ||
        die "ENFORCE_ROOT is not a directory."

    [[ ! -L "$ENFORCE_ROOT" ]] ||
        die "ENFORCE_ROOT cannot be a symbolic link."

    ROOT_DIR="$(cd -- "$ENFORCE_ROOT" && pwd -P)" ||
        die "Cannot resolve ENFORCE_ROOT."

elif has_command git &&
    git -C "$SCRIPT_DIR" rev-parse --show-toplevel >/dev/null 2>&1; then

    ROOT_DIR="$(git -C "$SCRIPT_DIR" rev-parse --show-toplevel)"
    ROOT_DIR="$(cd -- "$ROOT_DIR" && pwd -P)" ||
        die "Cannot resolve Git repository root."

else
    ROOT_DIR="$(cd -- "$SCRIPT_DIR/.." && pwd -P)" ||
        die "Cannot resolve repository root."
fi

[[ -d "$ROOT_DIR" && ! -L "$ROOT_DIR" ]] ||
    die "Repository root is not a safe directory."

cd -- "$ROOT_DIR" ||
    die "Cannot enter repository root."

readonly ROOT_DIR
readonly SCRIPT_DIR

TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/medorbits-enforce.XXXXXXXX")" ||
    die "Cannot create temporary workspace."

trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

FILE_MANIFEST="${TMP_DIR}/files.nul"
BACKUP_DIR="${ROOT_DIR}/tools/repository-reports/backups/enforce"

printf '\n'
printf '[ENFORCE] MedOrbits Repository Enforcement v%s\n' "$SCRIPT_VERSION"
info "Repository: $ROOT_DIR"
info "Strict: $STRICT | Fix: $FIX | Security: $SECURITY"
info "Maximum files: $MAX_FILES | Maximum file size: $MAX_BYTES bytes"

# ------------------------------------------------------------------------------
# Path safety and exclusions
# ------------------------------------------------------------------------------

is_ignored_path() {
    case "/$1/" in
        */.git/*|*/node_modules/*|*/vendor/*|*/.venv/*|*/venv/*|\
        */__pycache__/*|*/dist/*|*/build/*|*/coverage/*|*/.next/*|\
        */.pytest_cache/*|*/.mypy_cache/*|*/.ruff_cache/*|\
        */tools/repository-reports/backups/enforce/*)
            return 0
            ;;
        *)
            return 1
            ;;
    esac
}

path_has_symlink_component() {
    local relative="$1"
    local current="$ROOT_DIR"
    local component
    local -a components=()

    IFS='/' read -r -a components <<< "$relative"

    for component in "${components[@]}"; do
        [[ -n "$component" && "$component" != "." && "$component" != ".." ]] ||
            return 0

        current="${current}/${component}"

        if [[ -L "$current" ]]; then
            return 0
        fi
    done

    return 1
}

is_regular_safe_file() {
    local relative="$1"
    local full_path="${ROOT_DIR}/${relative}"

    [[ -f "$full_path" && ! -L "$full_path" ]] || return 1
    path_has_symlink_component "$relative" && return 1

    return 0
}

is_text_candidate() {
    case "$1" in
        *.html|*.htm|*.css|*.scss|*.js|*.mjs|*.cjs|*.ts|*.tsx|*.jsx|\
        *.py|*.sh|*.json|*.yml|*.yaml|*.md|*.sql|*.xml|*.txt|*.toml|\
        *.ini|*.conf|*.example|*.env.example|*.properties|*.graphql|\
        *.gql|*.svg|*.csv|*.gitignore|*.npmrc|*.nvmrc|Dockerfile|\
        Makefile|Justfile)
            return 0
            ;;
        *)
            return 1
            ;;
    esac
}

file_size_bytes() {
    wc -c < "$1" | tr -d '[:space:]'
}

is_within_size_limit() {
    local file="$1"
    local size

    size="$(file_size_bytes "$file")"

    [[ "$size" =~ ^[0-9]+$ ]] || return 1
    (( size <= MAX_BYTES ))
}

# ------------------------------------------------------------------------------
# Safe file discovery
# ------------------------------------------------------------------------------

collect_files() {
    local raw_manifest="${TMP_DIR}/raw-files.nul"
    local file
    local count=0

    : > "$FILE_MANIFEST"

    if has_command git &&
        git -C "$ROOT_DIR" rev-parse --is-inside-work-tree >/dev/null 2>&1; then

        git -C "$ROOT_DIR" ls-files \
            -co \
            --exclude-standard \
            -z > "$raw_manifest" ||
            die "Git file discovery failed."

    else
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
                -name .pytest_cache -o \
                -name .mypy_cache -o \
                -name .ruff_cache \
            \) -prune \) -o \
            \( -type f -print0 \) > "$raw_manifest" ||
            die "Filesystem discovery failed."
    fi

    while IFS= read -r -d '' file; do
        # Git paths are repository-relative. The fallback find paths are
        # converted from absolute paths to repository-relative paths.
        if [[ "$file" == "$ROOT_DIR/"* ]]; then
            file="${file#"$ROOT_DIR"/}"
        fi

        [[ -n "$file" ]] || continue

        is_ignored_path "$file" && continue
        is_regular_safe_file "$file" || continue

        count=$((count + 1))

        if (( count > MAX_FILES )); then
            die "File limit exceeded ($MAX_FILES). Narrow the scan or raise --max-files."
        fi

        printf '%s\0' "$file" >> "$FILE_MANIFEST"
    done < "$raw_manifest"

    FILES_SCANNED=$count
}

# ------------------------------------------------------------------------------
# Repository checks
# ------------------------------------------------------------------------------

check_repository_root() {
    check_start

    if has_command git &&
        git -C "$ROOT_DIR" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
        success "Git repository detected"
    else
        warn "Git repository metadata not detected"
    fi

    if [[ -f "$ROOT_DIR/package.json" ]]; then
        success "Root package.json found"
    else
        info "Root package.json not found"
    fi

    if [[ -f "$ROOT_DIR/.env.example" ]]; then
        success ".env.example found"
    else
        warn ".env.example is missing"
    fi

    if [[ -f "$ROOT_DIR/.gitignore" ]]; then
        success ".gitignore found"
    else
        warn ".gitignore is missing"
    fi

    if [[ -f "$ROOT_DIR/.env" ]]; then
        warn "Root .env exists. Check Git tracking and access permissions."
    fi
}

check_required_structure() {
    check_start

    local -a candidates=(
        tools
        assets
        pages
        education
        career
        api
        python
        tests
        monitoring
    )

    local existing=0
    local path

    for path in "${candidates[@]}"; do
        if [[ -d "$ROOT_DIR/$path" && ! -L "$ROOT_DIR/$path" ]]; then
            info "Directory present: $path/"
            existing=$((existing + 1))
        fi
    done

    if [[ -d "$ROOT_DIR/tools" && ! -L "$ROOT_DIR/tools" ]]; then
        success "tools/ directory exists"
    else
        warn "tools/ directory is missing or unsafe"
    fi

    info "Recognized directory scan completed ($existing directories)"
}

check_tooling() {
    check_start

    local tool

    for tool in bash git node npm python3; do
        if has_command "$tool"; then
            info "Available: $tool"
        else
            case "$tool" in
                bash|git)
                    warn "Recommended command unavailable: $tool"
                    ;;
                *)
                    skip "Optional command unavailable: $tool"
                    ;;
            esac
        fi
    done

    if (( BASH_VERSINFO[0] < 4 )); then
        warn "Bash 4+ recommended. Detected: $BASH_VERSION"
    else
        success "Bash version supported: $BASH_VERSION"
    fi

    if has_command node; then
        local node_major

        node_major="$(
            node -p 'process.versions.node.split(".")[0]' 2>/dev/null ||
                printf '0'
        )"

        if [[ "$node_major" =~ ^[0-9]+$ ]] &&
            (( node_major < 22 )); then
            warn "Node.js 22+ recommended. Detected major: $node_major"
        elif [[ "$node_major" =~ ^[0-9]+$ ]]; then
            success "Node.js major version: $node_major"
        else
            warn "Could not determine Node.js version"
        fi
    fi
}

check_file_inventory() {
    check_start
    success "Repository inventory collected ($FILES_SCANNED files)"
}

check_package_json() {
    check_start

    [[ -f "$ROOT_DIR/package.json" ]] ||
        { skip "No root package.json"; return 0; }

    has_command node ||
        { skip "package.json validation requires Node.js"; return 0; }

    if node --input-type=commonjs -e '
        const fs = require("fs");
        const p = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));

        if (!p || typeof p !== "object" || Array.isArray(p))
            throw Error("Root must be an object");

        if (p.name !== undefined && typeof p.name !== "string")
            throw Error("name must be a string");

        if (p.scripts !== undefined &&
            (!p.scripts || typeof p.scripts !== "object" ||
             Array.isArray(p.scripts)))
            throw Error("scripts must be an object");
    ' "$ROOT_DIR/package.json" >/dev/null 2>&1; then
        success "package.json is valid JSON with basic structure"
    else
        error "package.json is invalid or has invalid basic structure"
    fi
}

check_python_syntax() {
    check_start

    has_command python3 ||
        { skip "Python syntax check requires python3"; return 0; }

    local count=0
    local failed=0
    local file
    local full_path

    while IFS= read -r -d '' file; do
        [[ "$file" == *.py ]] || continue
        is_regular_safe_file "$file" || continue

        full_path="$ROOT_DIR/$file"

        if ! is_within_size_limit "$full_path"; then
            warn "Python file exceeds size limit: $file"
            continue
        fi

        count=$((count + 1))

        if ! python3 -c '
import pathlib
import sys

path = pathlib.Path(sys.argv[1])
source = path.read_bytes()

if b"\x00" in source:
    raise SyntaxError("NUL byte in Python source")

compile(source, str(path), "exec")
' "$full_path" >/dev/null 2>&1; then
            error "Python syntax error: $file"
            failed=$((failed + 1))
        fi
    done < "$FILE_MANIFEST"

    if (( count == 0 )); then
        skip "No eligible Python files found"
    elif (( failed == 0 )); then
        success "Python syntax validation passed ($count files)"
    fi
}

check_json_files() {
    check_start

    local count=0
    local failed=0
    local file
    local full_path

    while IFS= read -r -d '' file; do
        [[ "$file" == *.json ]] || continue
        is_regular_safe_file "$file" || continue

        full_path="$ROOT_DIR/$file"

        if ! is_within_size_limit "$full_path"; then
            warn "JSON file exceeds size limit: $file"
            continue
        fi

        count=$((count + 1))

        if has_command node; then
            if ! node --input-type=commonjs -e '
                JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
            ' "$full_path" >/dev/null 2>&1; then
                error "Invalid JSON: $file"
                failed=$((failed + 1))
            fi
        elif has_command python3; then
            if ! python3 -m json.tool "$full_path" >/dev/null 2>&1; then
                error "Invalid JSON: $file"
                failed=$((failed + 1))
            fi
        else
            skip "JSON validation requires Node.js or Python"
            return 0
        fi
    done < "$FILE_MANIFEST"

    if (( count == 0 )); then
        skip "No eligible JSON files found"
    elif (( failed == 0 )); then
        success "JSON validation passed ($count files)"
    fi
}

check_shell_syntax() {
    check_start

    local count=0
    local failed=0
    local file
    local full_path

    while IFS= read -r -d '' file; do
        [[ "$file" == *.sh ]] || continue
        is_regular_safe_file "$file" || continue

        full_path="$ROOT_DIR/$file"

        if ! is_within_size_limit "$full_path"; then
            warn "Shell script exceeds size limit: $file"
            continue
        fi

        count=$((count + 1))

        if ! bash -n "$full_path" 2>/dev/null; then
            error "Shell syntax error: $file"
            failed=$((failed + 1))
        fi
    done < "$FILE_MANIFEST"

    if (( count == 0 )); then
        skip "No eligible shell scripts found"
    elif (( failed == 0 )); then
        success "Shell syntax validation passed ($count files)"
    fi
}

check_javascript_syntax() {
    check_start

    has_command node ||
        { skip "JavaScript syntax check requires Node.js"; return 0; }

    local count=0
    local failed=0
    local file
    local full_path

    while IFS= read -r -d '' file; do
        case "$file" in
            *.js|*.mjs|*.cjs) ;;
            *) continue ;;
        esac

        is_regular_safe_file "$file" || continue
        full_path="$ROOT_DIR/$file"

        if ! is_within_size_limit "$full_path"; then
            warn "JavaScript file exceeds size limit: $file"
            continue
        fi

        count=$((count + 1))

        if ! node --check "$full_path" >/dev/null 2>&1; then
            error "JavaScript syntax error: $file"
            failed=$((failed + 1))
        fi
    done < "$FILE_MANIFEST"

    if (( count == 0 )); then
        skip "No eligible JavaScript files found"
    elif (( failed == 0 )); then
        success "JavaScript syntax validation passed ($count files)"
    fi
}

check_conflict_markers() {
    check_start

    local found=0
    local file
    local full_path

    while IFS= read -r -d '' file; do
        is_text_candidate "$file" || continue
        is_regular_safe_file "$file" || continue

        full_path="$ROOT_DIR/$file"

        if ! is_within_size_limit "$full_path"; then
            continue
        fi

        if grep -nE \
            '^(<<<<<<< |=======|>>>>>>> )' \
            "$full_path" >/dev/null 2>&1; then
            error "Possible Git conflict marker: $file"
            found=$((found + 1))
        fi
    done < "$FILE_MANIFEST"

    if (( found == 0 )); then
        success "No obvious Git conflict markers detected"
    fi
}

# ------------------------------------------------------------------------------
# Whitespace audit and controlled repair
# ------------------------------------------------------------------------------

check_trailing_whitespace() {
    check_start

    local count=0
    local changed=0
    local failed=0
    local file
    local source
    local directory
    local filename
    local temporary
    local backup_parent
    local backup_temporary
    local links
    local mode

    while IFS= read -r -d '' file; do
        is_text_candidate "$file" || continue
        is_regular_safe_file "$file" || continue

        source="$ROOT_DIR/$file"

        if ! is_within_size_limit "$source"; then
            skip "Whitespace check skipped oversized file: $file"
            continue
        fi

        # grep -I ignores binary files. Empty files do not contain trailing
        # whitespace and need no special handling.
        if ! LC_ALL=C grep -Iq . "$source" 2>/dev/null; then
            skip "Whitespace check skipped empty or binary file: $file"
            continue
        fi

        if ! LC_ALL=C grep -qE '[[:blank:]]+$' "$source" 2>/dev/null; then
            continue
        fi

        count=$((count + 1))

        if (( ! FIX )); then
            warn "Trailing whitespace detected: $file"
            continue
        fi

        directory="$(dirname -- "$source")"
        filename="$(basename -- "$source")"

        links="$(
            stat -c '%h' "$source" 2>/dev/null ||
                stat -f '%l' "$source" 2>/dev/null ||
                printf '1'
        )"

        if [[ "$links" =~ ^[0-9]+$ ]] && (( links > 1 )); then
            warn "Skipping hard-linked file: $file"
            SKIPS=$((SKIPS + 1))
            continue
        fi

        if ! is_regular_safe_file "$file"; then
            error "File became unsafe before repair: $file"
            failed=$((failed + 1))
            continue
        fi

        temporary="$(mktemp "${directory}/.${filename}.enforce.XXXXXX")" || {
            error "Cannot create temporary file: $file"
            failed=$((failed + 1))
            continue
        }

        # Copy original metadata to the temporary file first, then replace
        # its contents without changing its copied permission bits.
        if ! cp -p "$source" "$temporary"; then
            rm -f -- "$temporary"
            error "Cannot prepare temporary file: $file"
            failed=$((failed + 1))
            continue
        fi

        if ! sed 's/[[:blank:]]*$//' "$source" > "$temporary"; then
            rm -f -- "$temporary"
            error "Whitespace processing failed: $file"
            failed=$((failed + 1))
            continue
        fi

        backup_parent="${BACKUP_DIR}/$(dirname -- "$file")"

        if ! mkdir -p -- "$backup_parent"; then
            rm -f -- "$temporary"
            error "Cannot create backup directory for: $file"
            failed=$((failed + 1))
            continue
        fi

        if path_has_symlink_component \
            "${BACKUP_DIR#"$ROOT_DIR"/}/$(dirname -- "$file")"; then
            rm -f -- "$temporary"
            error "Unsafe backup path detected for: $file"
            failed=$((failed + 1))
            continue
        fi

        backup_temporary="$(
            mktemp "${backup_parent}/${filename}.backup.XXXXXX"
        )" || {
            rm -f -- "$temporary"
            error "Cannot create backup file for: $file"
            failed=$((failed + 1))
            continue
        }

        if ! cp -p "$source" "$backup_temporary"; then
            rm -f -- "$temporary" "$backup_temporary"
            error "Backup failed; original retained: $file"
            failed=$((failed + 1))
            continue
        fi

        if ! cmp -s "$source" "$backup_temporary"; then
            rm -f -- "$temporary" "$backup_temporary"
            error "Backup verification failed: $file"
            failed=$((failed + 1))
            continue
        fi

        if ! is_regular_safe_file "$file"; then
            rm -f -- "$temporary"
            error "File became unsafe before replacement: $file"
            failed=$((failed + 1))
            continue
        fi

        if mv -f -- "$temporary" "$source"; then
            changed=$((changed + 1))
            FIXED_FILES=$((FIXED_FILES + 1))
            info "Whitespace corrected: $file"
        else
            rm -f -- "$temporary"
            error "Atomic replacement failed: $file"
            failed=$((failed + 1))
        fi
    done < "$FILE_MANIFEST"

    FIX_FAILURES=$((FIX_FAILURES + failed))

    if (( FIX )); then
        success "Whitespace repair completed: $changed changed, $failed failed"
        warn "Backups are stored in: $BACKUP_DIR"
        warn "Replacement may not preserve ownership, ACLs, extended attributes, or hard-link relationships."
    elif (( count == 0 )); then
        success "No trailing whitespace detected"
    fi
}

check_line_endings() {
    check_start

    local found=0
    local file
    local full_path

    while IFS= read -r -d '' file; do
        is_text_candidate "$file" || continue
        is_regular_safe_file "$file" || continue

        full_path="$ROOT_DIR/$file"

        if ! is_within_size_limit "$full_path"; then
            continue
        fi

        if LC_ALL=C grep -q $'\r' "$full_path" 2>/dev/null; then
            warn "Carriage-return characters detected: $file"
            found=$((found + 1))
        fi
    done < "$FILE_MANIFEST"

    if (( found == 0 )); then
        success "No carriage-return characters detected"
    fi
}

# ------------------------------------------------------------------------------
# Environment and configuration checks
# ------------------------------------------------------------------------------

check_environment_safety() {
    check_start

    local gitignore="$ROOT_DIR/.gitignore"

    if [[ ! -f "$gitignore" || -L "$gitignore" ]]; then
        warn ".gitignore is missing or is a symbolic link"
        return 0
    fi

    if grep -Eq '^[[:space:]]*\.env/?([[:space:]]|$)' "$gitignore" &&
        grep -Eq '^[[:space:]]*\.env\.\*([[:space:]]|$)' "$gitignore"; then
        success ".gitignore contains likely environment-file exclusions"
    else
        warn "Review .gitignore for .env and .env.* exclusions"
    fi

    if has_command git &&
        git -C "$ROOT_DIR" rev-parse --is-inside-work-tree >/dev/null 2>&1; then

        if git -C "$ROOT_DIR" ls-files --error-unmatch .env >/dev/null 2>&1; then
            error "Root .env is tracked by Git. Review exposure and rotate exposed credentials."
        else
            success "Root .env is not tracked by Git"
        fi
    else
        skip "Tracked .env check requires Git"
    fi
}

check_html_basics() {
    check_start

    local count=0
    local file
    local full_path

    while IFS= read -r -d '' file; do
        case "$file" in
            *.html|*.htm) ;;
            *) continue ;;
        esac

        is_regular_safe_file "$file" || continue
        full_path="$ROOT_DIR/$file"

        if ! is_within_size_limit "$full_path"; then
            warn "HTML file exceeds size limit: $file"
            continue
        fi

        count=$((count + 1))

        grep -Eiq '<!doctype[[:space:]]+html' "$full_path" ||
            warn "HTML5 doctype missing: $file"

        grep -Eiq '<html([[:space:]>])' "$full_path" ||
            warn "HTML root element missing: $file"

        grep -Eiq '<meta[^>]+charset[[:space:]]*=' "$full_path" ||
            warn "Charset declaration missing: $file"

        grep -Eiq "<meta[^>]+name=[\"']viewport[\"']" "$full_path" ||
            warn "Viewport declaration missing: $file"

    done < "$FILE_MANIFEST"

    if (( count == 0 )); then
        skip "No eligible HTML files found"
    else
        success "HTML metadata scan completed ($count files)"
    fi
}

check_dependency_lockfiles() {
    check_start

    [[ -f "$ROOT_DIR/package.json" ]] ||
        { skip "No root package.json"; return 0; }

    if [[ -f "$ROOT_DIR/package-lock.json" ||
        -f "$ROOT_DIR/npm-shrinkwrap.json" ||
        -f "$ROOT_DIR/yarn.lock" ||
        -f "$ROOT_DIR/pnpm-lock.yaml" ]]; then
        success "Node.js dependency lockfile found"
    else
        warn "package.json exists without a recognized dependency lockfile"
    fi
}

check_npm_scripts() {
    check_start

    [[ -f "$ROOT_DIR/package.json" ]] ||
        { skip "No root package.json"; return 0; }

    has_command node ||
        { skip "npm script inventory requires Node.js"; return 0; }

    local scripts
    local script

    scripts="$(
        node --input-type=commonjs -e '
            const p = require(process.argv[1]);
            console.log(Object.keys(p.scripts || {}).join("\n"));
        ' "$ROOT_DIR/package.json" 2>/dev/null
    )" || {
        error "Cannot read npm scripts"
        return 0
    }

    [[ -n "$scripts" ]] || {
        warn "No npm scripts are configured"
        return 0
    }

    for script in lint test build; do
        if grep -Fxq "$script" <<< "$scripts"; then
            info "Available npm script: $script"
        else
            info "Optional npm script not configured: $script"
        fi
    done

    success "npm script inventory completed"
}

# ------------------------------------------------------------------------------
# Additional security checks
# ------------------------------------------------------------------------------

check_secret_patterns() {
    check_start

    local file
    local full_path
    local findings=0

    while IFS= read -r -d '' file; do
        is_text_candidate "$file" || continue
        is_regular_safe_file "$file" || continue

        full_path="$ROOT_DIR/$file"

        if ! is_within_size_limit "$full_path"; then
            continue
        fi

        case "$file" in
            *.example|*template*|*LICENSE*|*license*)
                continue
                ;;
        esac

        if grep -nEI \
            '(-----BEGIN (RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----|AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{30,}|AIza[0-9A-Za-z_-]{30,})' \
            "$full_path" >/dev/null 2>&1; then

            warn "Possible credential pattern detected: $file"
            findings=$((findings + 1))
        fi
    done < "$FILE_MANIFEST"

    if (( findings == 0 )); then
        success "No configured high-signal secret patterns detected"
        info "This heuristic scan does not establish that the repository is secret-free."
    else
        warn "Manual review required for $findings flagged files"
    fi
}

check_npm_audit() {
    check_start

    [[ -f "$ROOT_DIR/package-lock.json" ]] ||
        { skip "npm audit requires package-lock.json"; return 0; }

    has_command npm ||
        { skip "npm audit requires npm"; return 0; }

    info "Running production npm audit. This may access the network."

    if npm --prefix "$ROOT_DIR" audit --omit=dev --audit-level=high; then
        success "npm production dependency audit passed"
    else
        warn "npm audit reported vulnerabilities or could not reach the registry"
    fi
}

# ------------------------------------------------------------------------------
# Run checks
# ------------------------------------------------------------------------------

collect_files

check_repository_root
check_required_structure
check_tooling
check_file_inventory
check_package_json
check_python_syntax
check_json_files
check_shell_syntax
check_javascript_syntax
check_conflict_markers
check_trailing_whitespace
check_line_endings
check_environment_safety
check_html_basics
check_dependency_lockfiles
check_npm_scripts

if (( SECURITY )); then
    printf '\n'
    info "Running additional security checks"
    check_secret_patterns
    check_npm_audit
fi

# ------------------------------------------------------------------------------
# Final summary
# ------------------------------------------------------------------------------

DURATION=$((SECONDS - START_TIME))

printf '\n'
printf '%s\n' "============================================================"
printf '%s\n' " MEDORBITS ENFORCEMENT SUMMARY"
printf '%s\n' "============================================================"
printf 'Version: %s\n' "$SCRIPT_VERSION"
printf 'Repository: %s\n' "$ROOT_DIR"
printf 'Files inventoried: %s\n' "$FILES_SCANNED"
printf 'Checks run: %s\n' "$CHECKS"
printf 'Errors: %s\n' "$ERRORS"
printf 'Warnings: %s\n' "$WARNINGS"
printf 'Skipped: %s\n' "$SKIPS"
printf 'Files repaired: %s\n' "$FIXED_FILES"
printf 'Repair failures: %s\n' "$FIX_FAILURES"
printf 'Strict mode: %s\n' "$STRICT"
printf 'Security mode: %s\n' "$SECURITY"
printf 'Duration: %ss\n' "$DURATION"
printf '%s\n' "============================================================"

if (( ERRORS > 0 )); then
    printf '[RESULT] FAILED: resolve reported errors.\n' >&2
    exit 1
fi

if (( FIX_FAILURES > 0 )); then
    printf '[RESULT] FAILED: one or more repair operations failed.\n' >&2
    exit 1
fi

if (( STRICT && WARNINGS > 0 )); then
    printf '[RESULT] FAILED: strict mode treats warnings as failures.\n' >&2
    exit 1
fi

printf '[RESULT] PASSED: no blocking errors detected by enabled checks.\n'
exit 0
