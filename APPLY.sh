#!/usr/bin/env bash
# =============================================================================
# MEDORBITS GLOBAL
# File: /APPLY.sh
# Version: 1.0.0
# Policy: MO-GLOBAL-APPLY-001
#
# PURPOSE
#   - Discover scripts throughout the repository.
#   - Execute supported scripts recursively.
#   - Support multiple programming languages.
#   - Process scripts in deterministic alphabetical order.
#   - Continue execution after individual failures.
#   - Capture execution logs and generate a JSON report.
#   - Execute from the repository root.
#   - Report missing interpreters and failed executions.
#
# SUPPORTED
#   Bash, Shell, Python, Node.js, TypeScript, PowerShell,
#   Ruby, Perl and PHP.
#
# =============================================================================

set -uo pipefail

readonly VERSION="1.0.0"
readonly ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
readonly LOG_DIR="$ROOT/.medorbits-local-agent/logs"
readonly REPORT="$LOG_DIR/apply-report.json"
readonly LOG_FILE="$LOG_DIR/apply.log"

mkdir -p "$LOG_DIR"

export REPO_ROOT="$ROOT"
export APPLY_ROOT="$ROOT"
export CI="${CI:-true}"

START_TIME="$(date -u +"%Y-%m-%dT%H:%M:%SZ")"

TOTAL=0
SUCCESS=0
FAILED=0
SKIPPED=0
MISSING=0

declare -a RESULTS=()

log() {
    printf '[%s] %s\n' \
        "$(date -u +"%Y-%m-%dT%H:%M:%SZ")" \
        "$*" | tee -a "$LOG_FILE"
}

finish() {
    local exit_code=0

    [[ "$FAILED" -eq 0 && "$MISSING" -eq 0 ]] || exit_code=1

    export APPLY_VERSION="$VERSION"
    export APPLY_START="$START_TIME"
    export APPLY_TOTAL="$TOTAL"
    export APPLY_SUCCESS="$SUCCESS"
    export APPLY_FAILED="$FAILED"
    export APPLY_SKIPPED="$SKIPPED"
    export APPLY_MISSING="$MISSING"

    node - "$REPORT" <<'NODE'
const fs = require("node:fs");

const report = {
  application: "MEDORBITS GLOBAL APPLY",
  version: process.env.APPLY_VERSION,
  startedAt: process.env.APPLY_START,
  completedAt: new Date().toISOString(),
  summary: {
    total: Number(process.env.APPLY_TOTAL),
    successful: Number(process.env.APPLY_SUCCESS),
    failed: Number(process.env.APPLY_FAILED),
    skipped: Number(process.env.APPLY_SKIPPED),
    missingInterpreters: Number(process.env.APPLY_MISSING)
  },
  results: JSON.parse(process.env.APPLY_RESULTS || "[]")
};

fs.writeFileSync(
  process.argv[2],
  JSON.stringify(report, null, 2) + "\n"
);
NODE

    log "Execution completed."
    log "Total: $TOTAL | Success: $SUCCESS | Failed: $FAILED | Skipped: $SKIPPED"

    exit "$exit_code"
}

record() {
    local file="$1"
    local status="$2"
    local message="${3:-Completed}"

    RESULTS+=("{\"file\":\"$file\",\"status\":\"$status\",\"message\":\"$message\"}")
}

execute_script() {
    local file="$1"
    local extension="${file##*.}"
    local interpreter=""
    local relative="${file#"$ROOT"/}"

    TOTAL=$((TOTAL + 1))

    case "$extension" in
        sh)
            interpreter="$(command -v bash || true)"
            ;;
        bash)
            interpreter="$(command -v bash || true)"
            ;;
        py)
            interpreter="$(command -v python3 || true)"
            ;;
        js|cjs|mjs)
            interpreter="$(command -v node || true)"
            ;;
        ts|tsx)
            if command -v tsx >/dev/null 2>&1; then
                interpreter="$(command -v tsx)"
            elif [[ -x "$ROOT/node_modules/.bin/tsx" ]]; then
                interpreter="$ROOT/node_modules/.bin/tsx"
            fi
            ;;
        ps1)
            interpreter="$(command -v pwsh || true)"
            ;;
        rb)
            interpreter="$(command -v ruby || true)"
            ;;
        pl)
            interpreter="$(command -v perl || true)"
            ;;
        php)
            interpreter="$(command -v php || true)"
            ;;
        *)
            SKIPPED=$((SKIPPED + 1))
            return 0
            ;;
    esac

    if [[ -z "$interpreter" ]]; then
        log "MISSING INTERPRETER: $relative"
        MISSING=$((MISSING + 1))
        record "$relative" "missing-interpreter"
        return 1
    fi

    log "EXECUTING: $relative"

    local result=0

    (
        cd "$ROOT"

        export APPLY_SCRIPT="$file"
        export APPLY_SCRIPT_DIRECTORY="$(dirname "$file")"

        case "$extension" in
            sh|bash)
                "$interpreter" "$file"
                ;;
            py)
                "$interpreter" "$file"
                ;;
            js|cjs|mjs)
                "$interpreter" "$file"
                ;;
            ts|tsx)
                "$interpreter" "$file"
                ;;
            ps1)
                "$interpreter" -NoProfile -File "$file"
                ;;
            rb)
                "$interpreter" "$file"
                ;;
            pl)
                "$interpreter" "$file"
                ;;
            php)
                "$interpreter" "$file"
                ;;
        esac
    ) >> "$LOG_FILE" 2>&1 || result=$?

    if [[ "$result" -eq 0 ]]; then
        SUCCESS=$((SUCCESS + 1))
        log "SUCCESS: $relative"
        record "$relative" "success"
    else
        FAILED=$((FAILED + 1))
        log "FAILED: $relative (exit code $result)"
        record "$relative" "failed" "Exit code $result"
    fi
}

# -----------------------------------------------------------------------------
# 1. ENVIRONMENT
# -----------------------------------------------------------------------------

log "============================================================"
log "MEDORBITS GLOBAL APPLY v$VERSION"
log "Repository: $ROOT"
log "============================================================"

command -v find >/dev/null 2>&1 || {
    log "ERROR: find is unavailable."
    exit 1
}

command -v node >/dev/null 2>&1 || {
    log "ERROR: Node.js is required for report generation."
    exit 1
}

# -----------------------------------------------------------------------------
# 2. SCRIPT DISCOVERY
# -----------------------------------------------------------------------------

log "Discovering repository scripts..."

mapfile -d '' SCRIPTS < <(
    find "$ROOT" \
        \( \
            -type d \( \
                -name .git -o \
                -name node_modules -o \
                -name vendor -o \
                -name coverage -o \
                -name dist -o \
                -name build -o \
                -name .next -o \
                -name .nuxt -o \
                -name .turbo -o \
                -name .venv -o \
                -name venv -o \
                -name __pycache__ \
            \) -prune \
        \) -o \
        \( \
            -type f \( \
                -name '*.sh' -o \
                -name '*.bash' -o \
                -name '*.py' -o \
                -name '*.js' -o \
                -name '*.cjs' -o \
                -name '*.mjs' -o \
                -name '*.ts' -o \
                -name '*.tsx' -o \
                -name '*.ps1' -o \
                -name '*.rb' -o \
                -name '*.pl' -o \
                -name '*.php' \
            \) \
            ! -path "$ROOT/APPLY.sh" \
            -print0 \
        \) \
    | sort -z
)

# -----------------------------------------------------------------------------
# 3. SCRIPT EXECUTION
# -----------------------------------------------------------------------------

for file in "${SCRIPTS[@]}"; do

    [[ -f "$file" ]] || continue
    [[ -L "$file" ]] && continue

    relative="${file#"$ROOT"/}"
    directory="$(dirname "$relative")"

    # Execute files in script directories or files with executable permission.
    if [[ "$directory" != "scripts" &&
          "$directory" != */scripts &&
          ! -x "$file" ]]; then
        SKIPPED=$((SKIPPED + 1))
        continue
    fi

    execute_script "$file"

done

# -----------------------------------------------------------------------------
# 4. REPORT GENERATION
# -----------------------------------------------------------------------------

export APPLY_RESULTS="[$(
    IFS=,
    echo "${RESULTS[*]}"
)]"

finish
