#!/usr/bin/env bash
# ==============================================================================
# MEDORBITS -- REPOSITORY ENFORCEMENT TOOL
# File: tools/ENFORCE.sh
# Version: 4.0.0
#
# Audit-only by default. --fix is explicit and creates verified backups.
# No dependency installation, deployment, Git history changes, or secret output.
# ==============================================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

readonly SCRIPT_VERSION="4.0.0"
readonly SCRIPT_NAME="ENFORCE.sh"

ROOT_DIR=""
SCRIPT_DIR=""
TMP_DIR=""
FILE_MANIFEST=""
REPORT_DIR=""

STRICT=0
FIX=0
SECURITY=0
QUIET=0
MAX_FILES=20000
MAX_BYTES=5242880

ERRORS=0
WARNINGS=0
CHECKS=0
SKIPS=0
FILES_SCANNED=0
FIXED_FILES=0
FIX_FAILURES=0
START_TIME=$SECONDS

declare -a ERROR_ITEMS=()
declare -a WARNING_ITEMS=()

die() { printf '[ERROR] %s\n' "$*" >&2; exit 2; }
info() { (( QUIET )) || printf '[INFO] %s\n' "$*"; }
success() { printf '[PASS] %s\n' "$*"; }
warn() {
    WARNINGS=$((WARNINGS + 1))
    WARNING_ITEMS+=("$*")
    printf '[WARN] %s\n' "$*" >&2
}
error() {
    ERRORS=$((ERRORS + 1))
    ERROR_ITEMS+=("$*")
    printf '[FAIL] %s\n' "$*" >&2
}
skip() { SKIPS=$((SKIPS + 1)); info "[SKIP] $*"; }
check_start() { CHECKS=$((CHECKS + 1)); }
has_command() { command -v "$1" >/dev/null 2>&1; }

cleanup() {
    if [[ -n "$TMP_DIR" && -d "$TMP_DIR" && ! -L "$TMP_DIR" ]]; then
        rm -rf -- "$TMP_DIR"
    fi
}

usage() {
    cat <<'USAGE'
MedOrbits Repository Enforcement v4.0.0

Usage:
  bash tools/ENFORCE.sh [options]

Options:
  --strict              Treat warnings as failures.
  --fix                 Back up and remove trailing whitespace.
  --security            Run secret-pattern and npm production audit checks.
  --all                 Enable strict and security checks.
  --quiet               Reduce informational output.
  --max-files NUMBER    Maximum discovered files (default: 20000).
  --max-bytes NUMBER    Maximum scanned file size (default: 5242880).
  --help, -h            Display help.
  --version             Display version.

Environment:
  ENFORCE_ROOT          Optional repository root.
  ENFORCE_REPORT_DIR    Report directory (default: tools/repository-reports/enforce).

Examples:
  bash tools/ENFORCE.sh
  bash tools/ENFORCE.sh --strict
  bash tools/ENFORCE.sh --security
  bash tools/ENFORCE.sh --all
  bash tools/ENFORCE.sh --fix

Repair safety:
  --fix is required. Only regular non-symlink files with one hard link are
  eligible. A byte-verified backup is created before atomic replacement.
  Ownership, ACLs, extended attributes and hard-link relationships are not
  guaranteed to survive replacement.
USAGE
}

parse_positive_integer() {
    local name="$1" value="$2" maximum="$3"
    [[ "$value" =~ ^[1-9][0-9]*$ ]] || die "$name must be a positive integer."
    (( ${#value} <= 9 )) || die "$name is too large."
    (( value <= maximum )) || die "$name cannot exceed $maximum."
    printf '%s\n' "$value"
}

while (($#)); do
    case "$1" in
        --strict) STRICT=1 ;;
        --fix) FIX=1 ;;
        --security) SECURITY=1 ;;
        --all) STRICT=1; SECURITY=1 ;;
        --quiet) QUIET=1 ;;
        --max-files)
            (($# >= 2)) || die "--max-files requires a value."
            MAX_FILES="$(parse_positive_integer "$1" "$2" 200000)"
            shift
            ;;
        --max-bytes)
            (($# >= 2)) || die "--max-bytes requires a value."
            MAX_BYTES="$(parse_positive_integer "$1" "$2" 104857600)"
            shift
            ;;
        --help|-h) usage; exit 0 ;;
        --version) printf '%s %s\n' "$SCRIPT_NAME" "$SCRIPT_VERSION"; exit 0 ;;
        *) usage; die "Unknown option: $1" ;;
    esac
    shift
done

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)" ||
    die "Cannot resolve script directory."

if [[ -n "${ENFORCE_ROOT:-}" ]]; then
    [[ -d "$ENFORCE_ROOT" && ! -L "$ENFORCE_ROOT" ]] ||
        die "ENFORCE_ROOT must be a non-symlink directory."
    ROOT_DIR="$(cd -- "$ENFORCE_ROOT" && pwd -P)" || die "Cannot resolve ENFORCE_ROOT."
elif has_command git && git -C "$SCRIPT_DIR" rev-parse --show-toplevel >/dev/null 2>&1; then
    ROOT_DIR="$(git -C "$SCRIPT_DIR" rev-parse --show-toplevel)"
    ROOT_DIR="$(cd -- "$ROOT_DIR" && pwd -P)" || die "Cannot resolve Git root."
else
    ROOT_DIR="$(cd -- "$SCRIPT_DIR/.." && pwd -P)" || die "Cannot resolve repository root."
fi

[[ -d "$ROOT_DIR" && ! -L "$ROOT_DIR" ]] || die "Unsafe repository root."
cd -- "$ROOT_DIR" || die "Cannot enter repository root."
readonly ROOT_DIR SCRIPT_DIR

TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/medorbits-enforce.XXXXXXXX")" ||
    die "Cannot create temporary workspace."
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

FILE_MANIFEST="$TMP_DIR/files.nul"
BACKUP_DIR="$ROOT_DIR/tools/repository-reports/backups/enforce"
REPORT_DIR="${ENFORCE_REPORT_DIR:-$ROOT_DIR/tools/repository-reports/enforce}"

printf '\n[ENFORCE] MedOrbits Repository Enforcement v%s\n' "$SCRIPT_VERSION"
info "Repository: $ROOT_DIR"
info "Strict: $STRICT | Fix: $FIX | Security: $SECURITY"
info "Limits: $MAX_FILES files / $MAX_BYTES bytes per file"

is_ignored_path() {
    case "/$1/" in
        */.git/*|*/node_modules/*|*/vendor/*|*/.venv/*|*/venv/*|\
        */__pycache__/*|*/dist/*|*/build/*|*/coverage/*|*/.next/*|\
        */.pytest_cache/*|*/.mypy_cache/*|*/.ruff_cache/*|\
        */tools/repository-reports/backups/enforce/*|\
        */tools/repository-reports/enforce/*)
            return 0 ;;
        *) return 1 ;;
    esac
}

path_has_symlink_component() {
    local relative="$1" current="$ROOT_DIR" component
    local -a components=()
    IFS='/' read -r -a components <<< "$relative"
    for component in "${components[@]}"; do
        [[ -n "$component" && "$component" != "." && "$component" != ".." ]] || return 0
        current="$current/$component"
        [[ -L "$current" ]] && return 0
    done
    return 1
}

is_regular_safe_file() {
    local full="$ROOT_DIR/$1"
    [[ -f "$full" && ! -L "$full" ]] || return 1
    path_has_symlink_component "$1" && return 1
    return 0
}

is_text_candidate() {
    case "$1" in
        *.html|*.htm|*.css|*.scss|*.js|*.mjs|*.cjs|*.ts|*.tsx|*.jsx|\
        *.py|*.sh|*.json|*.yml|*.yaml|*.md|*.sql|*.xml|*.txt|*.toml|\
        *.ini|*.conf|*.example|*.env.example|*.properties|*.graphql|\
        *.gql|*.svg|*.csv|*.gitignore|*.npmrc|*.nvmrc|Dockerfile|Makefile|Justfile)
            return 0 ;;
        *) return 1 ;;
    esac
}

file_size_bytes() { wc -c < "$1" | tr -d '[:space:]'; }

is_within_size_limit() {
    local size
    size="$(file_size_bytes "$1")"
    [[ "$size" =~ ^[0-9]+$ ]] && (( size <= MAX_BYTES ))
}

collect_files() {
    local raw="$TMP_DIR/raw.nul" file count=0
    : > "$FILE_MANIFEST"

    if has_command git && git -C "$ROOT_DIR" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
        git -C "$ROOT_DIR" ls-files -co --exclude-standard -z > "$raw" ||
            die "Git file discovery failed."
    else
        find "$ROOT_DIR" \
            \( -type d \( -name .git -o -name node_modules -o -name vendor \
                -o -name .venv -o -name venv -o -name __pycache__ -o -name dist \
                -o -name build -o -name coverage -o -name .next \
                -o -name .pytest_cache -o -name .mypy_cache -o -name .ruff_cache \) -prune \) \
            -o \( -type f -print0 \) > "$raw" || die "Filesystem discovery failed."
    fi

    while IFS= read -r -d '' file; do
        [[ "$file" == "$ROOT_DIR/"* ]] && file="${file#"$ROOT_DIR"/}"
        [[ -n "$file" ]] || continue
        is_ignored_path "$file" && continue
        is_regular_safe_file "$file" || continue
        count=$((count + 1))
        (( count <= MAX_FILES )) || die "File limit exceeded ($MAX_FILES)."
        printf '%s\0' "$file" >> "$FILE_MANIFEST"
    done < "$raw"
    FILES_SCANNED=$count
}

check_repository() {
    check_start
    if has_command git && git -C "$ROOT_DIR" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
        success "Git repository detected"
    else
        warn "Git metadata not detected"
    fi
    [[ -f "$ROOT_DIR/package.json" ]] && success "Root package.json found" || info "Root package.json absent"
    [[ -f "$ROOT_DIR/.env.example" ]] && success ".env.example found" || warn ".env.example is missing"
    [[ -f "$ROOT_DIR/.gitignore" ]] && success ".gitignore found" || warn ".gitignore is missing"
    [[ ! -f "$ROOT_DIR/.env" ]] || warn "Root .env exists; verify it is ignored and not tracked."
}

check_structure() {
    check_start
    local -a dirs=(tools assets pages education career api python tests monitoring)
    local dir found=0
    for dir in "${dirs[@]}"; do
        if [[ -d "$ROOT_DIR/$dir" && ! -L "$ROOT_DIR/$dir" ]]; then
            info "Directory present: $dir/"
            found=$((found + 1))
        fi
    done
    [[ -d "$ROOT_DIR/tools" && ! -L "$ROOT_DIR/tools" ]] &&
        success "tools/ directory exists" || warn "tools/ directory missing or unsafe"
    info "Recognized directories present: $found/${#dirs[@]}"
}

check_tooling() {
    check_start
    local tool
    for tool in bash git node npm python3; do
        if has_command "$tool"; then info "Available: $tool"
        elif [[ "$tool" == bash || "$tool" == git ]]; then warn "Recommended command unavailable: $tool"
        else skip "Optional command unavailable: $tool"; fi
    done
    if (( BASH_VERSINFO[0] < 4 )); then warn "Bash 4+ recommended: $BASH_VERSION"
    else success "Bash version supported: $BASH_VERSION"; fi
    if has_command node; then
        local major
        major="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || printf 0)"
        if [[ "$major" =~ ^[0-9]+$ ]] && (( major < 22 )); then
            warn "Node.js 22+ recommended; detected major $major"
        else success "Node.js major version: $major"; fi
    fi
}

check_package_json() {
    check_start
    [[ -f "$ROOT_DIR/package.json" ]] || { skip "No root package.json"; return; }
    has_command node || { skip "package.json validation requires Node.js"; return; }
    if node -e '
      const fs=require("fs");
      const p=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));
      if(!p || typeof p!=="object" || Array.isArray(p)) throw Error("root must be an object");
      if(p.name!==undefined && typeof p.name!=="string") throw Error("name must be a string");
      if(p.scripts!==undefined && (!p.scripts || typeof p.scripts!=="object" || Array.isArray(p.scripts))) throw Error("scripts must be an object");
    ' "$ROOT_DIR/package.json" >/dev/null 2>&1; then
        success "Root package.json is valid"
    else error "Root package.json is invalid"; fi
}

check_json() {
    check_start
    local file full count=0 failed=0
    while IFS= read -r -d '' file; do
        [[ "$file" == *.json ]] || continue
        is_regular_safe_file "$file" || continue
        full="$ROOT_DIR/$file"
        is_within_size_limit "$full" || { warn "Oversized JSON skipped: $file"; continue; }
        count=$((count + 1))
        if has_command node; then
            node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$full" >/dev/null 2>&1 || {
                error "Invalid JSON: $file"; failed=$((failed + 1)); }
        elif has_command python3; then
            python3 -m json.tool "$full" >/dev/null 2>&1 || {
                error "Invalid JSON: $file"; failed=$((failed + 1)); }
        else skip "JSON validation requires Node.js or Python"; return; fi
    done < "$FILE_MANIFEST"
    if (( count == 0 )); then skip "No JSON files found"
    elif (( failed == 0 )); then success "JSON validation passed ($count files)"; fi
}

check_python() {
    check_start
    has_command python3 || { skip "Python syntax check requires python3"; return; }
    local file full count=0 failed=0
    while IFS= read -r -d '' file; do
        [[ "$file" == *.py ]] || continue
        is_regular_safe_file "$file" || continue
        full="$ROOT_DIR/$file"
        is_within_size_limit "$full" || { warn "Oversized Python file skipped: $file"; continue; }
        count=$((count + 1))
        python3 -c 'import pathlib,sys; p=pathlib.Path(sys.argv[1]); b=p.read_bytes(); b"\x00" in b and (_ for _ in ()).throw(SyntaxError("NUL byte")); compile(b,str(p),"exec")' "$full" >/dev/null 2>&1 ||
            { error "Python syntax error: $file"; failed=$((failed + 1)); }
    done < "$FILE_MANIFEST"
    if (( count == 0 )); then skip "No Python files found"
    elif (( failed == 0 )); then success "Python syntax passed ($count files)"; fi
}

check_shell() {
    check_start
    local file full count=0 failed=0
    while IFS= read -r -d '' file; do
        [[ "$file" == *.sh ]] || continue
        is_regular_safe_file "$file" || continue
        full="$ROOT_DIR/$file"
        is_within_size_limit "$full" || { warn "Oversized shell file skipped: $file"; continue; }
        count=$((count + 1))
        bash -n "$full" 2>/dev/null || { error "Shell syntax error: $file"; failed=$((failed + 1)); }
    done < "$FILE_MANIFEST"
    if (( count == 0 )); then skip "No shell scripts found"
    elif (( failed == 0 )); then success "Shell syntax passed ($count files)"; fi
}

check_javascript() {
    check_start
    has_command node || { skip "JavaScript syntax check requires Node.js"; return; }
    local file full count=0 failed=0
    while IFS= read -r -d '' file; do
        case "$file" in *.js|*.mjs|*.cjs) ;; *) continue ;; esac
        is_regular_safe_file "$file" || continue
        full="$ROOT_DIR/$file"
        is_within_size_limit "$full" || { warn "Oversized JavaScript file skipped: $file"; continue; }
        count=$((count + 1))
        node --check "$full" >/dev/null 2>&1 || { error "JavaScript syntax error: $file"; failed=$((failed + 1)); }
    done < "$FILE_MANIFEST"
    if (( count == 0 )); then skip "No JavaScript files found"
    elif (( failed == 0 )); then success "JavaScript syntax passed ($count files)"; fi
}

check_yaml() {
    check_start
    local file full count=0 failed=0
    if has_command ruby; then
        while IFS= read -r -d '' file; do
            [[ "$file" == *.yml || "$file" == *.yaml ]] || continue
            is_regular_safe_file "$file" || continue
            full="$ROOT_DIR/$file"
            is_within_size_limit "$full" || { warn "Oversized YAML skipped: $file"; continue; }
            count=$((count + 1))
            ruby -e 'require "yaml"; YAML.safe_load_file(ARGV[0], permitted_classes: [], aliases: true)' "$full" >/dev/null 2>&1 ||
                { error "Invalid YAML: $file"; failed=$((failed + 1)); }
        done < "$FILE_MANIFEST"
    elif has_command python3 && python3 -c 'import yaml' >/dev/null 2>&1; then
        while IFS= read -r -d '' file; do
            [[ "$file" == *.yml || "$file" == *.yaml ]] || continue
            is_regular_safe_file "$file" || continue
            full="$ROOT_DIR/$file"; count=$((count + 1))
            python3 -c 'import yaml,sys; yaml.safe_load(open(sys.argv[1],encoding="utf-8"))' "$full" >/dev/null 2>&1 ||
                { error "Invalid YAML: $file"; failed=$((failed + 1)); }
        done < "$FILE_MANIFEST"
    else skip "YAML validation requires Ruby or Python PyYAML"; return; fi
    if (( count == 0 )); then skip "No YAML files found"
    elif (( failed == 0 )); then success "YAML validation passed ($count files)"; fi
}

check_conflicts() {
    check_start
    local file full found=0
    while IFS= read -r -d '' file; do
        is_text_candidate "$file" || continue
        is_regular_safe_file "$file" || continue
        full="$ROOT_DIR/$file"
        is_within_size_limit "$full" || continue
        if grep -nE '^(<<<<<<< |=======|>>>>>>> )' "$full" >/dev/null 2>&1; then
            error "Possible Git conflict markers: $file"; found=$((found + 1))
        fi
    done < "$FILE_MANIFEST"
    (( found )) || success "No obvious Git conflict markers detected"
}

check_whitespace() {
    check_start
    local file source directory filename temporary backup_parent backup_temp links count=0 changed=0 failed=0
    while IFS= read -r -d '' file; do
        is_text_candidate "$file" || continue
        is_regular_safe_file "$file" || continue
        source="$ROOT_DIR/$file"
        is_within_size_limit "$source" || { skip "Oversized whitespace scan: $file"; continue; }
        LC_ALL=C grep -Iq . "$source" 2>/dev/null || continue
        LC_ALL=C grep -qE '[[:blank:]]+$' "$source" 2>/dev/null || continue
        count=$((count + 1))
        if (( ! FIX )); then warn "Trailing whitespace: $file"; continue; fi

        links="$(stat -c '%h' "$source" 2>/dev/null || stat -f '%l' "$source" 2>/dev/null || printf 1)"
        if [[ "$links" =~ ^[0-9]+$ ]] && (( links > 1 )); then
            skip "Hard-linked file not repaired: $file"; continue
        fi
        is_regular_safe_file "$file" || { error "File became unsafe: $file"; failed=$((failed + 1)); continue; }

        directory="$(dirname -- "$source")"; filename="$(basename -- "$source")"
        temporary="$(mktemp "$directory/.${filename}.enforce.XXXXXX")" || {
            error "Cannot create repair temporary: $file"; failed=$((failed + 1)); continue; }
        if ! cp -p "$source" "$temporary" || ! sed 's/[[:blank:]]*$//' "$source" > "$temporary"; then
            rm -f -- "$temporary"; error "Whitespace processing failed: $file"; failed=$((failed + 1)); continue
        fi

        backup_parent="$BACKUP_DIR/$(dirname -- "$file")"
        # Refuse symlinked backup ancestors before and after directory creation.
        local backup_rel="${backup_parent#"$ROOT_DIR"/}"
        if path_has_symlink_component "$backup_rel"; then
            rm -f -- "$temporary"; error "Unsafe backup path: $file"; failed=$((failed + 1)); continue
        fi
        if ! mkdir -p -- "$backup_parent" || path_has_symlink_component "$backup_rel"; then
            rm -f -- "$temporary"; error "Cannot safely create backup path: $file"; failed=$((failed + 1)); continue
        fi
        backup_temp="$(mktemp "$backup_parent/${filename}.backup.XXXXXX")" || {
            rm -f -- "$temporary"; error "Cannot create backup: $file"; failed=$((failed + 1)); continue; }
        if ! cp -p "$source" "$backup_temp" || ! cmp -s "$source" "$backup_temp"; then
            rm -f -- "$temporary" "$backup_temp"; error "Backup verification failed: $file"; failed=$((failed + 1)); continue
        fi
        is_regular_safe_file "$file" || {
            rm -f -- "$temporary"; error "Source became unsafe before replace: $file"; failed=$((failed + 1)); continue; }
        if mv -f -- "$temporary" "$source"; then
            changed=$((changed + 1)); FIXED_FILES=$((FIXED_FILES + 1)); info "Repaired: $file"
        else
            rm -f -- "$temporary"; error "Atomic replacement failed: $file"; failed=$((failed + 1))
        fi
    done < "$FILE_MANIFEST"
    FIX_FAILURES=$((FIX_FAILURES + failed))
    if (( FIX )); then
        success "Whitespace repair: $changed changed, $failed failed"
        info "Verified backups: $BACKUP_DIR"
        warn "Atomic replacement may not preserve ownership, ACLs, extended attributes or hard-link relationships."
    elif (( count == 0 )); then success "No trailing whitespace detected"; fi
}

check_line_endings() {
    check_start
    local file full found=0
    while IFS= read -r -d '' file; do
        is_text_candidate "$file" || continue
        is_regular_safe_file "$file" || continue
        full="$ROOT_DIR/$file"; is_within_size_limit "$full" || continue
        if LC_ALL=C grep -q $'\r' "$full" 2>/dev/null; then
            warn "Carriage-return characters detected: $file"; found=$((found + 1))
        fi
    done < "$FILE_MANIFEST"
    (( found )) || success "No carriage-return characters detected"
}

check_environment() {
    check_start
    local gi="$ROOT_DIR/.gitignore"
    if [[ ! -f "$gi" || -L "$gi" ]]; then warn ".gitignore missing or unsafe"; return; fi
    if grep -Eq '^[[:space:]]*\.env/?([[:space:]]|$)' "$gi" &&
       grep -Eq '^[[:space:]]*\.env\.\*([[:space:]]|$)' "$gi"; then
        success ".gitignore has likely .env exclusions"
    else warn "Review .gitignore for .env and .env.* exclusions"; fi
    if has_command git && git -C "$ROOT_DIR" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
        if git -C "$ROOT_DIR" ls-files --error-unmatch .env >/dev/null 2>&1; then
            error "Root .env is tracked; review exposure and rotate exposed credentials."
        else success "Root .env is not tracked"; fi
    else skip "Tracked .env check requires Git"; fi
}

check_html() {
    check_start
    local file full count=0
    while IFS= read -r -d '' file; do
        case "$file" in *.html|*.htm) ;; *) continue ;; esac
        is_regular_safe_file "$file" || continue
        full="$ROOT_DIR/$file"; is_within_size_limit "$full" || { warn "Oversized HTML skipped: $file"; continue; }
        count=$((count + 1))
        grep -Eiq '<!doctype[[:space:]]+html' "$full" || warn "HTML5 doctype missing: $file"
        grep -Eiq '<html([[:space:]>])' "$full" || warn "HTML root element missing: $file"
        grep -Eiq '<meta[^>]+charset[[:space:]]*=' "$full" || warn "Charset declaration missing: $file"
        grep -Eiq "<meta[^>]+name=[\"']viewport[\"']" "$full" || warn "Viewport declaration missing: $file"
    done < "$FILE_MANIFEST"
    (( count )) && success "HTML metadata scan completed ($count files)" || skip "No HTML files found"
}

check_dependencies() {
    check_start
    [[ -f "$ROOT_DIR/package.json" ]] || { skip "No root package.json"; return; }
    if [[ -f "$ROOT_DIR/package-lock.json" || -f "$ROOT_DIR/npm-shrinkwrap.json" ||
          -f "$ROOT_DIR/yarn.lock" || -f "$ROOT_DIR/pnpm-lock.yaml" ]]; then
        success "Node dependency lockfile found"
    else warn "Root package.json has no recognized lockfile"; fi
}

check_npm_scripts() {
    check_start
    [[ -f "$ROOT_DIR/package.json" ]] || { skip "No root package.json"; return; }
    has_command node || { skip "npm script inventory requires Node.js"; return; }
    local scripts script
    scripts="$(node -e 'const p=require(process.argv[1]);console.log(Object.keys(p.scripts||{}).join("\n"))' "$ROOT_DIR/package.json" 2>/dev/null)" ||
        { error "Cannot read npm scripts"; return; }
    [[ -n "$scripts" ]] || { info "No npm scripts configured"; return; }
    for script in lint test build; do
        grep -Fxq "$script" <<< "$scripts" && info "npm script available: $script" ||
            info "Optional npm script absent: $script"
    done
    success "npm script inventory completed"
}

check_secrets() {
    check_start
    local file full findings=0
    while IFS= read -r -d '' file; do
        is_text_candidate "$file" || continue
        is_regular_safe_file "$file" || continue
        case "$file" in *.example|*template*|*LICENSE*|*license*) continue ;; esac
        full="$ROOT_DIR/$file"; is_within_size_limit "$full" || continue
        if grep -qEI '(-----BEGIN (RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----|AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{30,}|AIza[0-9A-Za-z_-]{30,})' "$full" 2>/dev/null; then
            warn "Possible credential pattern detected (value suppressed): $file"
            findings=$((findings + 1))
        fi
    done < "$FILE_MANIFEST"
    if (( findings == 0 )); then
        success "No configured high-signal secret patterns detected"
        info "Heuristic scan does not prove the repository is secret-free."
    else warn "Manual secret review required for $findings file(s)"; fi
}

check_npm_audit() {
    check_start
    [[ -f "$ROOT_DIR/package-lock.json" ]] || { skip "npm audit requires package-lock.json"; return; }
    has_command npm || { skip "npm audit requires npm"; return; }
    info "Running npm production dependency audit (network access may be required)."
    if npm --prefix "$ROOT_DIR" audit --omit=dev --audit-level=high; then
        success "npm production dependency audit passed"
    else warn "npm audit reported vulnerabilities or registry/network failure"; fi
}

write_reports() {
    local duration="$1"
    mkdir -p -- "$REPORT_DIR" || { warn "Cannot create report directory: $REPORT_DIR"; return; }
    [[ ! -L "$REPORT_DIR" ]] || { warn "Report directory is a symlink; reports skipped"; return; }
    if has_command python3; then
        python3 - "$FILE_MANIFEST" "$REPORT_DIR" "$ROOT_DIR" "$SCRIPT_VERSION" \
            "$FILES_SCANNED" "$CHECKS" "$ERRORS" "$WARNINGS" "$SKIPS" \
            "$FIXED_FILES" "$FIX_FAILURES" "$duration" <<'PY'
import csv, json, os, pathlib, sys, time
manifest, out, root, version, files, checks, errors, warnings, skips, fixed, fix_failures, duration = sys.argv[1:]
out = pathlib.Path(out)
items = []
with open(manifest, "rb") as stream:
    for raw in stream.read().split(b"\0"):
        if raw:
            items.append(os.fsdecode(raw))
with (out / "inventory.csv").open("w", newline="", encoding="utf-8") as stream:
    writer = csv.writer(stream)
    writer.writerow(["relative_path", "extension", "size_bytes"])
    for rel in items:
        path = pathlib.Path(root) / rel
        try: size = path.stat().st_size
        except OSError: size = ""
        writer.writerow([rel, path.suffix.lower(), size])
summary = {
    "tool": "MedOrbits ENFORCE", "version": version,
    "generated_at_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    "repository": root, "files_inventoried": int(files),
    "checks_run": int(checks), "errors": int(errors),
    "warnings": int(warnings), "skipped": int(skips),
    "files_repaired": int(fixed), "repair_failures": int(fix_failures),
    "duration_seconds": int(duration),
}
(out / "summary.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
with (out / "summary.txt").open("w", encoding="utf-8") as stream:
    for key, value in summary.items(): stream.write(f"{key}: {value}\n")
PY
    else warn "Python unavailable; structured reports not generated"; fi
    info "Reports: $REPORT_DIR"
}

collect_files
check_repository
check_structure
check_tooling
check_start; success "Repository inventory collected ($FILES_SCANNED files)"
check_package_json
check_python
check_json
check_yaml
check_shell
check_javascript
check_conflicts
check_whitespace
check_line_endings
check_environment
check_html
check_dependencies
check_npm_scripts

if (( SECURITY )); then
    printf '\n'; info "Additional security checks enabled"
    check_secrets
    check_npm_audit
fi

DURATION=$((SECONDS - START_TIME))
write_reports "$DURATION"

printf '\n============================================================\n'
printf ' MEDORBITS ENFORCEMENT SUMMARY v%s\n' "$SCRIPT_VERSION"
printf '============================================================\n'
printf 'Repository: %s\nFiles inventoried: %s\nChecks run: %s\n' "$ROOT_DIR" "$FILES_SCANNED" "$CHECKS"
printf 'Errors: %s\nWarnings: %s\nSkipped: %s\n' "$ERRORS" "$WARNINGS" "$SKIPS"
printf 'Files repaired: %s\nRepair failures: %s\n' "$FIXED_FILES" "$FIX_FAILURES"
printf 'Strict mode: %s\nSecurity mode: %s\nDuration: %ss\n' "$STRICT" "$SECURITY" "$DURATION"
printf '============================================================\n'

if (( ERRORS > 0 || FIX_FAILURES > 0 )); then
    printf '[RESULT] FAILED: blocking errors or repair failures.\n' >&2
    exit 1
fi
if (( STRICT && WARNINGS > 0 )); then
    printf '[RESULT] FAILED: strict mode treats warnings as failures.\n' >&2
    exit 1
fi
printf '[RESULT] PASSED: no blocking errors detected by enabled checks.\n'
