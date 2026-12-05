
#!/usr/bin/env bash
# ============================================================
# MEDORBITS -- EXPRESS ROUTES INTEGRITY CHECKER
# File: /ROUTES-CHECK.sh
# Version: 3.0.4
#
# Checks:
#   1. Repository and runtime
#   2. JavaScript source discovery
#   3. Merge-conflict markers
#   4. Relative import and require paths
#   5. Express route callback heuristics
#   6. Router export heuristics
#   7. Route mounting references
#   8. Duplicate route declaration heuristics
#   9. JavaScript syntax
#
# Safety:
#   - Read-only
#   - No package installation
#   - No network requests
#   - No database access
#   - No file deletion or modification
#   - No Git commit, push, reset, or clean
#
# Requirements:
#   - Bash 4+
#   - Node.js recommended
#   - Git optional
#
# Usage:
#   bash ROUTES-CHECK.sh
# ============================================================

set -uo pipefail
IFS=$'\n\t'
umask 077

readonly SCRIPT_DIR="$(
    cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &&
    pwd -P
)" || exit 2

readonly ROOT="$SCRIPT_DIR"

ERRORS=0
WARNINGS=0
CHECKS=0
SKIPPED=0

declare -a JS_FILES=()
declare -a ROUTE_FILES=()
declare -a ENTRY_FILES=()

log() {
    printf '[INFO] %s\n' "$*"
}

pass() {
    CHECKS=$((CHECKS + 1))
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

skip() {
    SKIPPED=$((SKIPPED + 1))
    printf '[SKIP] %s\n' "$*"
}

section() {
    printf '\n============================================================\n'
    printf '%s\n' "$*"
    printf '============================================================\n'
}

has_cmd() {
    command -v "$1" >/dev/null 2>&1
}

relative_path() {
    local path="$1"
    printf '%s\n' "${path#"$ROOT"/}"
}

# ------------------------------------------------------------
# 1. SAFE SOURCE DISCOVERY
# ------------------------------------------------------------

discover_sources() {
    local file
    local base
    local lower

    JS_FILES=()
    ROUTE_FILES=()

    while IFS= read -r -d '' file; do
        # Avoid following paths outside the repository.
        if [[ ! -f "$file" || -L "$file" ]]; then
            continue
        fi

        JS_FILES+=("$file")

        base="${file##*/}"
        lower="${base,,}"

        case "$lower" in
            route.js|routes.js|route.cjs|routes.cjs|route.mjs|routes.mjs)
                ROUTE_FILES+=("$file")
                ;;
        esac

    done < <(
        find "$ROOT" \
            -type d \( \
                -name .git \
                -o -name node_modules \
                -o -name .agent-backup \
                -o -name coverage \
                -o -name .coverage \
                -o -name dist \
                -o -name build \
                -o -name .venv \
                -o -name venv \
                -o -name .next \
                -o -name .turbo \
            \) -prune \
            -o \
            -type f \( \
                -name '*.js' \
                -o -name '*.cjs' \
                -o -name '*.mjs' \
            \) -print0 \
            2>/dev/null
    )
}

# ------------------------------------------------------------
# 2. REPOSITORY AND RUNTIME
# ------------------------------------------------------------

check_runtime() {
    section "Repository and runtime"

    if has_cmd git &&
        git -C "$ROOT" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
        pass "Git repository detected"
    else
        warn "Git repository metadata unavailable"
    fi

    if has_cmd node; then
        pass "Node.js available: $(node --version)"
    else
        warn "Node.js unavailable; JavaScript checks will be skipped"
    fi

    if has_cmd bash; then
        pass "Bash available: $BASH_VERSION"
    fi

    if [[ -f "$ROOT/package.json" ]]; then
        pass "Root package.json found"
    else
        warn "Root package.json not found"
    fi

    discover_sources

    if ((${#JS_FILES[@]} > 0)); then
        pass "Discovered ${#JS_FILES[@]} JavaScript source file(s)"
    else
        warn "No JavaScript source files found"
    fi

    if ((${#ROUTE_FILES[@]} > 0)); then
        pass "Discovered ${#ROUTE_FILES[@]} conventional route file(s)"
    else
        warn "No conventional route filenames detected"
    fi
}

# ------------------------------------------------------------
# 3. MERGE-CONFLICT MARKERS
# ------------------------------------------------------------

check_conflicts() {
    local file
    local found=0
    local matches

    section "Merge-conflict marker scan"

    for file in "${JS_FILES[@]}"; do
        matches="$(
            grep -nE \
                '^(<<<<<<<([[:space:]].*)?|=======$|>>>>>>>([[:space:]].*)?)$' \
                "$file" 2>/dev/null || true
        )"

        if [[ -n "$matches" ]]; then
            fail "Possible conflict markers in $(relative_path "$file")"
            printf '%s\n' "$matches" | head -n 10
            found=1
        fi
    done

    if ((found == 0)); then
        pass "No standard conflict markers found"
    fi
}

# ------------------------------------------------------------
# 4. RELATIVE IMPORT EXTRACTION
# ------------------------------------------------------------

check_relative_imports() {
    local file
    local spec
    local errors=0
    local inspected=0

    section "Relative import and require path checks"

    if ! has_cmd node; then
        skip "Node.js unavailable; import extraction skipped"
        return
    fi

    for file in "${JS_FILES[@]}"; do

        while IFS= read -r spec; do
            [[ -n "$spec" ]] || continue

            case "$spec" in
                ./*|../*)
                    ;;
                *)
                    continue
                    ;;
            esac

            inspected=$((inspected + 1))

            if ! resolve_module "$file" "$spec"; then
                fail "Unresolved relative dependency: $(relative_path "$file") -> $spec"
                errors=$((errors + 1))
            fi

        done < <(
            node --input-type=module - "$file" <<'NODE'
import fs from "node:fs";

const file = process.argv[2];

let source;

try {
    source = fs.readFileSync(file, "utf8");
} catch {
    process.exit(0);
}

const patterns = [
    /\bimport\s+(?:[^"'`;]*?\s+from\s+)?["'](\.{1,2}\/[^"']+)["']/g,
    /\bexport\s+[^"'`;]*?\s+from\s+["'](\.{1,2}\/[^"']+)["']/g,
    /\bimport\s*\(\s*["'](\.{1,2}\/[^"']+)["']\s*\)/g,
    /\brequire\s*\(\s*["'](\.{1,2}\/[^"']+)["']\s*\)/g,
];

const found = new Set();

for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) {
        found.add(match[1]);
    }
}

for (const specifier of found) {
    console.log(specifier);
}
NODE
        )
    done

    if ((errors == 0)); then
        pass "No unresolved relative dependencies detected ($inspected inspected)"
    fi

    log "Relative specifiers inspected: $inspected"
}

# Resolve a module using common Node.js extensions.
# This is deliberately not a complete Node.js resolver.
resolve_module() {
    local source_file="$1"
    local spec="$2"

    local source_dir
    local target
    local candidate

    source_dir="$(dirname "$source_file")"
    target="$source_dir/$spec"

    if [[ -e "$target" ]]; then
        return 0
    fi

    for candidate in \
        "${target}.js" \
        "${target}.cjs" \
        "${target}.mjs" \
        "${target}.json" \
        "${target}.node" \
        "${target}.ts" \
        "${target}.cts" \
        "${target}.mts" \
        "${target}.tsx" \
        "${target}.jsx" \
        "${target}/index.js" \
        "${target}/index.cjs" \
        "${target}/index.mjs" \
        "${target}/index.json" \
        "${target}/index.ts" \
        "${target}/index.tsx"; do

        if [[ -e "$candidate" ]]; then
            return 0
        fi
    done

    return 1
}

# ------------------------------------------------------------
# 5. EXPRESS ROUTE CALLBACK HEURISTICS
# ------------------------------------------------------------

check_route_callbacks() {
    local file
    local rel
    local found=0
    local matches

    section "Express route callback heuristics"

    if ((${#ROUTE_FILES[@]} == 0)); then
        skip "No conventional route files available"
        return
    fi

    for file in "${ROUTE_FILES[@]}"; do
        rel="$(relative_path "$file")"

        # These checks are intentionally heuristic.
        # They do not parse JavaScript syntax or scope.
        matches="$(
            grep -nE \
                '\.(get|post|put|patch|delete|all)[[:space:]]*\([^;]*\b(undefined|null)\b' \
                "$file" 2>/dev/null || true
        )"

        if [[ -n "$matches" ]]; then
            warn "Possible invalid route callback in $rel"
            printf '%s\n' "$matches" | head -n 8
            found=1
        fi

        if ! grep -Eq \
            'express[[:space:]]*\.[[:space:]]*Router[[:space:]]*\(|Router[[:space:]]*\(' \
            "$file"; then
            warn "No obvious Router creation found in $rel"
            found=1
        fi

        if ! grep -Eq \
            'module[[:space:]]*\.[[:space:]]*exports|exports[.]|export[[:space:]]+default|export[[:space:]]*\{' \
            "$file"; then
            warn "No obvious export statement found in $rel"
            found=1
        fi
    done

    if ((found == 0)); then
        pass "No obvious route callback or export issues detected"
    fi
}

# ------------------------------------------------------------
# 6. ROUTE MOUNTING REFERENCES
# ------------------------------------------------------------

check_route_mounts() {
    local candidate
    local route_file
    local entry
    local base
    local referenced
    local rel

    section "Route mounting references"

    ENTRY_FILES=()

    for candidate in \
        "$ROOT/server.js" \
        "$ROOT/app.js" \
        "$ROOT/index.js" \
        "$ROOT/src/server.js" \
        "$ROOT/src/app.js" \
        "$ROOT/src/index.js" \
        "$ROOT/src/server/index.js"; do

        if [[ -f "$candidate" && ! -L "$candidate" ]]; then
            ENTRY_FILES+=("$candidate")
        fi
    done

    if ((${#ENTRY_FILES[@]} == 0)); then
        warn "No conventional Express entry point detected"
        return
    fi

    for entry in "${ENTRY_FILES[@]}"; do
        rel="$(relative_path "$entry")"

        if grep -Eq '\.[[:space:]]*use[[:space:]]*\(' "$entry"; then
            pass "Possible route mounting calls found in $rel"
        else
            warn "No obvious .use() call found in $rel"
        fi
    done

    for route_file in "${ROUTE_FILES[@]}"; do
        base="${route_file##*/}"
        rel="$(relative_path "$route_file")"
        referenced=0

        for entry in "${ENTRY_FILES[@]}"; do
            if grep -Fq -- "$base" "$entry" ||
                grep -Fq -- "$rel" "$entry"; then
                referenced=1
                break
            fi
        done

        if ((referenced == 0)); then
            warn "No direct mount reference found for $rel"
            printf '       Dynamic loaders or centralized route registries may be valid.\n'
        fi
    done
}

# ------------------------------------------------------------
# 7. DUPLICATE ROUTE HEURISTICS
# ------------------------------------------------------------

check_duplicate_routes() {
    local file
    local duplicates
    local count=0

    section "Duplicate route declaration heuristic"

    for file in "${ROUTE_FILES[@]}"; do
        duplicates="$(
            grep -E \
                '^[[:space:]]*(router|app)[[:space:]]*\.[[:space:]]*(get|post|put|patch|delete|all)[[:space:]]*\(' \
                "$file" 2>/dev/null |
                sed -E 's/^[[:space:]]*//; s/[[:space:]]+/ /g' |
                sort |
                uniq -d || true
        )"

        if [[ -n "$duplicates" ]]; then
            warn "Repeated identical route declaration text in $(relative_path "$file")"
            printf '%s\n' "$duplicates" | head -n 10
            count=$((count + 1))
        fi
    done

    if ((count == 0)); then
        pass "No identical duplicate route declaration lines detected"
    fi
}

# ------------------------------------------------------------
# 8. JAVASCRIPT SYNTAX
# ------------------------------------------------------------

check_javascript_syntax() {
    local file
    local failed=0

    section "JavaScript syntax validation"

    if ! has_cmd node; then
        skip "Node.js unavailable; syntax validation skipped"
        return
    fi

    for file in "${JS_FILES[@]}"; do
        if node --check "$file" >/dev/null 2>&1; then
            continue
        fi

        fail "Syntax check failed: $(relative_path "$file")"

        node --check "$file" 2>&1 | head -n 12 || true

        failed=$((failed + 1))
    done

    if ((failed == 0)); then
        pass "Node.js syntax validation passed for ${#JS_FILES[@]} file(s)"
    fi
}

# ------------------------------------------------------------
# 9. SUMMARY
# ------------------------------------------------------------

show_summary() {
    section "Final report"

    printf 'Checks passed: %s\n' "$CHECKS"
    printf 'Warnings:      %s\n' "$WARNINGS"
    printf 'Errors:        %s\n' "$ERRORS"
    printf 'Skipped:       %s\n' "$SKIPPED"

    printf '\n'

    if ((ERRORS > 0)); then
        printf 'RESULT: FAIL -- inspect errors before merging.\n'
        return 1
    fi

    if ((WARNINGS > 0)); then
        printf 'RESULT: PASS WITH WARNINGS -- manual review required.\n'
        return 0
    fi

    printf 'RESULT: PASS -- no issues detected by these checks.\n'
    return 0
}

# ------------------------------------------------------------
# MAIN
# ------------------------------------------------------------

main() {
    section "MEDORBITS EXPRESS ROUTES INTEGRITY CHECKER"

    log "Repository root: $ROOT"
    log "Mode: read-only"

    check_runtime
    check_conflicts
    check_relative_imports
    check_route_callbacks
    check_route_mounts
    check_duplicate_routes
    check_javascript_syntax

    show_summary
}

main "$@"
