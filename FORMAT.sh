
#!/usr/bin/env bash
# ============================================================
# MEDORBITS -- SAFE FORMAT UTILITY
# File: /FORMAT.sh
# Version: 2.0.0
#
# Purpose:
#   Check or format supported project files using local tools.
#
# Commands:
#   ./FORMAT.sh help
#   ./FORMAT.sh check
#   ./FORMAT.sh format
#   ./FORMAT.sh check-js
#   ./FORMAT.sh format-js
#   ./FORMAT.sh check-staged
#   ./FORMAT.sh status
#
# Safety:
#   - No automatic dependency installation.
#   - No Git reset, clean, checkout, stash, add, or commit.
#   - No file deletion.
#   - Check commands do not intentionally modify source files.
#   - Formatting requires an explicit format command.
#   - Ignored/generated directories are excluded by Prettier config.
#   - No network access is initiated by this script.
# ============================================================

set -Eeuo pipefail
IFS=$'\n\t'

SCRIPT_NAME="FORMAT.sh"
ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
MODE="${1:-help}"

if (($# > 0)); then
    shift
fi

log() {
    printf '[FORMAT] %s\n' "$*"
}

warn() {
    printf '[WARN] %s\n' "$*" >&2
}

error() {
    printf '[ERROR] %s\n' "$*" >&2
}

success() {
    printf '[OK] %s\n' "$*"
}

have() {
    command -v "$1" >/dev/null 2>&1
}

usage() {
    cat <<'EOF'
MedOrbits Safe Format Utility

Usage:
  ./FORMAT.sh COMMAND

Commands:
  help          Show this help.
  check         Check supported files with Prettier.
  format        Format supported files with Prettier.
  check-js      Run ESLint without modifying source files.
  format-js     Format JavaScript files with Prettier.
  check-staged  Check supported staged files only.
  status        Show tool availability and Git status.

Requirements:
  - Node.js for package.json validation.
  - Locally or globally available Prettier.
  - ESLint for check-js.

Examples:
  ./FORMAT.sh check
  ./FORMAT.sh format
  ./FORMAT.sh check-js
  ./FORMAT.sh format-js
  ./FORMAT.sh check-staged
  ./FORMAT.sh status

Safety:
  - No package installation.
  - No automatic Git staging or committing.
  - No deletion or cleanup operations.
  - Format commands modify files.
  - Review changes with git diff afterward.
EOF
}

check_root() {
    if [[ ! -d "$ROOT_DIR" ]]; then
        error "Repository root does not exist."
        return 1
    fi

    if [[ ! -f "$ROOT_DIR/package.json" ]]; then
        warn "package.json was not found at repository root."
    fi
}

check_package_json() {
    if [[ ! -f "$ROOT_DIR/package.json" ]]; then
        error "package.json not found."
        return 1
    fi

    if ! have node; then
        error "Node.js is unavailable."
        return 1
    fi

    (
        cd "$ROOT_DIR"

        node --input-type=commonjs -e '
            const fs = require("node:fs");

            try {
                const pkg = JSON.parse(
                    fs.readFileSync("package.json", "utf8")
                );

                if (
                    !pkg ||
                    typeof pkg !== "object" ||
                    Array.isArray(pkg)
                ) {
                    throw new Error(
                        "package.json must contain a JSON object"
                    );
                }

                console.log("[OK] package.json is valid.");
            } catch (error) {
                console.error(
                    "[ERROR] Invalid package.json:",
                    error.message
                );
                process.exit(1);
            }
        '
    )
}

find_prettier() {
    local local_bin="$ROOT_DIR/node_modules/.bin/prettier"

    if [[ -x "$local_bin" ]]; then
        printf '%s\n' "$local_bin"
        return 0
    fi

    if have prettier; then
        command -v prettier
        return 0
    fi

    return 1
}

find_eslint() {
    local local_bin="$ROOT_DIR/node_modules/.bin/eslint"

    if [[ -x "$local_bin" ]]; then
        printf '%s\n' "$local_bin"
        return 0
    fi

    if have eslint; then
        command -v eslint
        return 0
    fi

    return 1
}

show_status() {
    log "Repository: $ROOT_DIR"

    if have node; then
        log "Node.js: $(node --version)"
    else
        warn "Node.js is unavailable."
    fi

    if have npm; then
        log "npm: $(npm --version)"
    else
        warn "npm is unavailable."
    fi

    local prettier_bin

    if prettier_bin="$(find_prettier)"; then
        log "Prettier: $("$prettier_bin" --version)"
    else
        warn "Prettier is not installed locally or globally."
    fi

    local eslint_bin

    if eslint_bin="$(find_eslint)"; then
        log "ESLint: $("$eslint_bin" --version)"
    else
        warn "ESLint is not installed locally or globally."
    fi

    if have git &&
       git -C "$ROOT_DIR" rev-parse --is-inside-work-tree >/dev/null 2>&1; then

        log "Git status:"
        git -C "$ROOT_DIR" status --short --branch
    else
        warn "Git repository not detected."
    fi
}

prettier_options() {
    local -a options=()

    if [[ -f "$ROOT_DIR/.prettierignore" ]]; then
        options+=(--ignore-path "$ROOT_DIR/.prettierignore")
    fi

    if [[ -f "$ROOT_DIR/.prettierrc" ||
          -f "$ROOT_DIR/.prettierrc.json" ||
          -f "$ROOT_DIR/.prettierrc.yml" ||
          -f "$ROOT_DIR/.prettierrc.yaml" ||
          -f "$ROOT_DIR/.prettierrc.js" ||
          -f "$ROOT_DIR/.prettierrc.cjs" ||
          -f "$ROOT_DIR/.prettierrc.mjs" ||
          -f "$ROOT_DIR/.prettierrc.json5" ||
          -f "$ROOT_DIR/.prettierrc.toml" ||
          -f "$ROOT_DIR/prettier.config.js" ||
          -f "$ROOT_DIR/prettier.config.cjs" ||
          -f "$ROOT_DIR/prettier.config.mjs" ]]; then
        options+=(--config "$ROOT_DIR")
    fi

    printf '%s\0' "${options[@]}"
}

run_prettier() {
    local action="$1"
    shift

    local prettier_bin

    if ! prettier_bin="$(find_prettier)"; then
        error "Prettier is unavailable."
        error "Install it through your normal project workflow."
        return 1
    fi

    local -a options=()
    local -a patterns=(
        "*.js"
        "*.cjs"
        "*.mjs"
        "*.json"
        "*.jsonc"
        "*.css"
        "*.scss"
        "*.html"
        "*.md"
        "*.mdx"
        "*.yaml"
        "*.yml"
        "*.sh"
        "*.xml"
    )

    while IFS= read -r -d '' option; do
        options+=("$option")
    done < <(prettier_options)

    if [[ "$action" == "check" ]]; then
        log "Checking supported project files..."

        (
            cd "$ROOT_DIR"

            "$prettier_bin" \
                --check \
                "${options[@]}" \
                --no-error-on-unmatched-pattern \
                "${patterns[@]}" \
                "$@"
        )
    elif [[ "$action" == "format" ]]; then
        log "Formatting supported project files..."

        warn "This command modifies matching files."

        (
            cd "$ROOT_DIR"

            "$prettier_bin" \
                --write \
                "${options[@]}" \
                --no-error-on-unmatched-pattern \
                "${patterns[@]}" \
                "$@"
        )

        success "Formatting command completed."
        log "Review changes using: git diff"
    else
        error "Invalid Prettier action: $action"
        return 2
    fi
}

find_eslint_config() {
    local config

    for config in \
        eslint.config.js \
        eslint.config.mjs \
        eslint.config.cjs \
        eslint.config.ts \
        eslint.config.mts \
        eslint.config.cts
    do
        if [[ -f "$ROOT_DIR/$config" ]]; then
            printf '%s\n' "$ROOT_DIR/$config"
            return 0
        fi
    done

    return 1
}

run_eslint_check() {
    local eslint_bin
    local config

    if ! eslint_bin="$(find_eslint)"; then
        error "ESLint is unavailable."
        return 1
    fi

    if ! config="$(find_eslint_config)"; then
        error "No supported ESLint flat configuration found."
        error "Expected eslint.config.js, .mjs, or .cjs."
        return 1
    fi

    log "ESLint configuration: ${config##*/}"
    log "Running ESLint checks..."

    (
        cd "$ROOT_DIR"

        "$eslint_bin" \
            --config "$config" \
            .
    )

    success "ESLint checks completed."
}

is_supported_file() {
    case "$1" in
        *.js|*.cjs|*.mjs|*.json|*.jsonc|*.css|*.scss|*.html|*.md|*.mdx|*.yaml|*.yml|*.sh|*.xml)
            return 0
            ;;
        *)
            return 1
            ;;
    esac
}

run_staged_check() {
    if ! have git ||
       ! git -C "$ROOT_DIR" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
        error "Git repository required for check-staged."
        return 1
    fi

    local prettier_bin

    if ! prettier_bin="$(find_prettier)"; then
        error "Prettier is unavailable."
        return 1
    fi

    local -a files=()
    local -a options=()
    local file
    local absolute_path

    while IFS= read -r -d '' option; do
        options+=("$option")
    done < <(prettier_options)

    while IFS= read -r -d '' file; do
        [[ -n "$file" ]] || continue

        if ! is_supported_file "$file"; then
            continue
        fi

        # Reject absolute paths and paths escaping the repository.
        case "$file" in
            /*|../*|*/../*|*/..)
                warn "Skipping unsafe staged path: $file"
                continue
                ;;
        esac

        absolute_path="$ROOT_DIR/$file"

        if [[ -f "$absolute_path" && ! -L "$absolute_path" ]]; then
            files+=("$absolute_path")
        fi

    done < <(
        git -C "$ROOT_DIR" diff \
            --cached \
            --name-only \
            --diff-filter=ACMR \
            -z
    )

    if ((${#files[@]} == 0)); then
        log "No supported staged files found."
        return 0
    fi

    log "Checking ${#files[@]} staged file(s)..."

    (
        cd "$ROOT_DIR"

        "$prettier_bin" \
            --check \
            "${options[@]}" \
            "${files[@]}"
    )

    success "Staged-file formatting check completed."
}

main() {
    check_root

    case "$MODE" in
        help|-h|--help)
            usage
            ;;

        status)
            show_status
            ;;

        check)
            check_package_json
            run_prettier check
            ;;

        format)
            check_package_json
            run_prettier format
            ;;

        check-js)
            run_eslint_check
            ;;

        format-js)
            check_package_json
            run_prettier format \
                --parser babel \
                --no-error-on-unmatched-pattern \
                "*.js" "*.cjs" "*.mjs"
            ;;

        check-staged)
            run_staged_check
            ;;

        *)
            error "Unknown command: $MODE"
            usage
            return 2
            ;;
    esac
}

main "$@"
