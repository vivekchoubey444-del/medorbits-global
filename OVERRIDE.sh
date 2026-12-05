
#!/usr/bin/env bash
#
# MedOrbits Emergency CI Recovery Utility
# Version: 2.0.0
#
# Usage:
#   bash OVERRIDE.sh --check
#   bash OVERRIDE.sh --preview
#   bash OVERRIDE.sh --apply
#   bash OVERRIDE.sh --restore BACKUP_DIRECTORY
#   bash OVERRIDE.sh --help
#
# Safety:
#   - Does not disable or rename existing workflows.
#   - Does not replace existing CI configuration.
#   - Does not install dependencies.
#   - Does not modify application source files.
#   - Does not commit, push, reset, or clean Git.
#   - Creates backups outside the repository.
#   - Requires explicit confirmation before applying changes.

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

VERSION="2.0.0"

readonly WORKFLOW=".github/workflows/medorbits-emergency.yml"
readonly RECOVERY_DOC="OVERRIDE-RECOVERY.md"
readonly GITIGNORE=".gitignore"

ROOT=""
BACKUP_ROOT=""
TEMP_FILES=()

log() {
    printf '[INFO] %s\n' "$*"
}

warn() {
    printf '[WARN] %s\n' "$*" >&2
}

die() {
    printf '[ERROR] %s\n' "$*" >&2
    exit 1
}

cleanup() {
    local item

    for item in "${TEMP_FILES[@]}"; do
        if [[ -f "$item" ]]; then
            rm -f -- "$item"
        fi
    done
}

trap cleanup EXIT

on_error() {
    local code=$?
    printf '[ERROR] Operation failed at line %s (exit %s).\n' \
        "${BASH_LINENO[0]:-unknown}" "$code" >&2
    exit "$code"
}

trap on_error ERR

usage() {
    cat <<'EOF'
MedOrbits Emergency CI Recovery Utility

Commands:

  --check
      Inspect repository and workflow state. No changes.

  --preview
      Show planned recovery changes. No changes.

  --apply
      Create a backup and add a separate emergency workflow.
      Existing CI workflows remain untouched.

  --restore BACKUP_DIRECTORY
      Restore files backed up by a previous --apply operation.
      Requires explicit confirmation.

  --help
      Show this help.

Examples:

  bash OVERRIDE.sh --check
  bash OVERRIDE.sh --preview
  bash OVERRIDE.sh --apply
  bash OVERRIDE.sh --restore "/path/to/backup"

This utility never commits or pushes changes.
EOF
}

require_command() {
    command -v "$1" >/dev/null 2>&1 ||
        die "Required command not found: $1"
}

initialize_repository() {
    require_command git
    require_command date
    require_command mkdir
    require_command cp
    require_command mv
    require_command mktemp

    ROOT="$(git rev-parse --show-toplevel 2>/dev/null)" ||
        die "Run this script inside a Git repository."

    ROOT="$(cd "$ROOT" && pwd -P)"
    cd "$ROOT"

    [[ -d "$ROOT/.git" || -f "$ROOT/.git" ]] ||
        die "Git repository metadata was not found."

    log "Repository: $ROOT"
    log "Version: $VERSION"
}

path_is_safe() {
    local path="$1"

    [[ -n "$path" ]] || return 1
    [[ "$path" != /* ]] || return 1

    case "/$path/" in
        *"/../"*|*"/./"*)
            return 1
            ;;
    esac

    return 0
}

verify_no_symlink_parent() {
    local relative="$1"
    local current="$ROOT"
    local component
    local parent

    parent="$(dirname "$relative")"

    IFS='/' read -r -a components <<< "$parent"

    for component in "${components[@]}"; do
        [[ -n "$component" && "$component" != "." ]] || continue

        current="$current/$component"

        if [[ -L "$current" ]]; then
            die "Symlink directory rejected: $current"
        fi
    done
}

verify_backup_location() {
    local backup_parent

    backup_parent="$(cd "$(dirname "$BACKUP_ROOT")" && pwd -P)"

    case "$backup_parent/" in
        "$ROOT/"*)
            die "Backup directory must be outside the repository."
            ;;
    esac

    [[ "$BACKUP_ROOT" != "$ROOT" ]] ||
        die "Backup directory cannot be the repository root."
}

create_backup() {
    local stamp
    local destination

    stamp="$(date -u +%Y%m%dT%H%M%SZ)"

    destination="$ROOT/../.medorbits-override-backups/$stamp"

    mkdir -p "$(dirname "$destination")"

    BACKUP_ROOT="$destination"

    verify_backup_location

    mkdir -m 700 "$BACKUP_ROOT"

    printf '%s\n' "$ROOT" > "$BACKUP_ROOT/repository.txt"
    printf '%s\n' "$stamp" > "$BACKUP_ROOT/timestamp.txt"

    if [[ -f "$WORKFLOW" ]]; then
        mkdir -p "$BACKUP_ROOT/$(dirname "$WORKFLOW")"
        cp -p -- "$WORKFLOW" "$BACKUP_ROOT/$WORKFLOW"
    fi

    if [[ -f "$RECOVERY_DOC" ]]; then
        cp -p -- "$RECOVERY_DOC" "$BACKUP_ROOT/$RECOVERY_DOC"
    fi

    if [[ -f "$GITIGNORE" ]]; then
        cp -p -- "$GITIGNORE" "$BACKUP_ROOT/$GITIGNORE"
    fi

    chmod 600 "$BACKUP_ROOT"/* 2>/dev/null || true

    log "Backup created: $BACKUP_ROOT"
}

show_state() {
    printf '\n== Repository state ==\n'

    git status --short

    printf '\n== Existing workflows ==\n'

    if [[ -d .github/workflows ]]; then
        find .github/workflows \
            -maxdepth 1 \
            -type f \
            -print | sort
    else
        printf 'No workflow directory found.\n'
    fi

    printf '\n== Existing emergency workflow ==\n'

    if [[ -e "$WORKFLOW" ]]; then
        warn "$WORKFLOW already exists."
    else
        log "$WORKFLOW does not exist."
    fi

    printf '\n== Existing recovery document ==\n'

    if [[ -e "$RECOVERY_DOC" ]]; then
        warn "$RECOVERY_DOC already exists."
    else
        log "$RECOVERY_DOC does not exist."
    fi
}

write_emergency_workflow() {
    local target="$ROOT/$WORKFLOW"
    local temporary

    mkdir -p "$(dirname "$target")"

    verify_no_symlink_parent "$WORKFLOW"

    [[ ! -L "$target" ]] ||
        die "Refusing to overwrite a symlink workflow."

    [[ ! -e "$target" ]] ||
        die "Emergency workflow already exists. Review it manually."

    temporary="$(mktemp "$ROOT/.medorbits-workflow.XXXXXX")"
    TEMP_FILES+=("$temporary")

    cat > "$temporary" <<'YAML'
name: MedOrbits Emergency Diagnostics

on:
  workflow_dispatch:

permissions:
  contents: read

concurrency:
  group: medorbits-emergency-${{ github.ref }}
  cancel-in-progress: true

jobs:
  repository-diagnostics:
    name: Read-only Repository Diagnostics
    runs-on: ubuntu-latest
    timeout-minutes: 8

    steps:
      - name: Checkout
        uses: actions/checkout@v4
        with:
          persist-credentials: false

      - name: Set up Node.js
        uses: actions/setup-node@v4
        with:
          node-version: "22"

      - name: Set up Python
        uses: actions/setup-python@v5
        with:
          python-version: "3.12"

      - name: Check runtime versions
        shell: bash
        run: |
          set -Eeuo pipefail
          node --version
          npm --version
          python --version

      - name: Validate JSON files
        shell: bash
        run: |
          set -Eeuo pipefail

          python - <<'PY'
          import json
          import os
          from pathlib import Path

          excluded = {
              ".git",
              "node_modules",
              ".venv",
              "venv",
              "dist",
              "build",
              "coverage",
          }

          errors = []
          checked = 0

          for current, directories, filenames in os.walk(
              ".",
              followlinks=False,
          ):
              directories[:] = [
                  name
                  for name in directories
                  if name not in excluded
                  and not (Path(current) / name).is_symlink()
              ]

              for filename in filenames:
                  path = Path(current) / filename

                  if path.suffix.lower() != ".json":
                      continue

                  if path.is_symlink():
                      continue

                  try:
                      json.loads(path.read_text(encoding="utf-8"))
                      checked += 1
                  except Exception as exc:
                      errors.append(f"{path}: {exc}")

          print(f"JSON files checked: {checked}")

          if errors:
              for error in errors:
                  print(f"ERROR: {error}")

              raise SystemExit(1)

          print("JSON validation passed.")
          PY

      - name: Validate Python syntax
        shell: bash
        run: |
          set -Eeuo pipefail

          python - <<'PY'
          import ast
          import os
          from pathlib import Path

          excluded = {
              ".git",
              "node_modules",
              ".venv",
              "venv",
              "__pycache__",
              "dist",
              "build",
          }

          errors = []
          checked = 0

          for current, directories, filenames in os.walk(
              ".",
              followlinks=False,
          ):
              directories[:] = [
                  name
                  for name in directories
                  if name not in excluded
                  and not (Path(current) / name).is_symlink()
              ]

              for filename in filenames:
                  if not filename.endswith(".py"):
                      continue

                  path = Path(current) / filename

                  if path.is_symlink():
                      continue

                  try:
                      ast.parse(
                          path.read_text(encoding="utf-8"),
                          filename=str(path),
                      )
                      checked += 1
                  except Exception as exc:
                      errors.append(f"{path}: {exc}")

          print(f"Python files checked: {checked}")

          if errors:
              for error in errors:
                  print(f"ERROR: {error}")

              raise SystemExit(1)

          print("Python syntax validation passed.")
          PY

      - name: Validate JavaScript syntax
        shell: bash
        run: |
          set -Eeuo pipefail

          python - <<'PY'
          import os
          import subprocess
          import sys
          from pathlib import Path

          excluded = {
              ".git",
              "node_modules",
              ".venv",
              "venv",
              "dist",
              "build",
              "coverage",
          }

          extensions = {".js", ".mjs", ".cjs"}
          files = []

          for current, directories, filenames in os.walk(
              ".",
              followlinks=False,
          ):
              directories[:] = [
                  name
                  for name in directories
                  if name not in excluded
                  and not (Path(current) / name).is_symlink()
              ]

              for filename in filenames:
                  path = Path(current) / filename

                  if path.suffix.lower() in extensions and not path.is_symlink():
                      files.append(path)

          errors = []

          for path in files:
              result = subprocess.run(
                  ["node", "--check", str(path)],
                  capture_output=True,
                  text=True,
                  check=False,
              )

              if result.returncode:
                  errors.append(
                      f"{path}: {result.stderr or result.stdout}"
                  )

          print(f"JavaScript files checked: {len(files)}")

          if errors:
              for error in errors:
                  print(f"ERROR: {error}")

              raise SystemExit(1)

          print("JavaScript syntax validation passed.")
          PY

      - name: Report completion
        shell: bash
        run: |
          set -Eeuo pipefail
          echo "Emergency diagnostics completed."
          echo "This workflow does not replace the main CI pipeline."
YAML

    chmod 600 "$temporary"
    mv -- "$temporary" "$target"

    log "Created separate diagnostic workflow: $WORKFLOW"
}

write_recovery_document() {
    local target="$ROOT/$RECOVERY_DOC"
    local temporary

    [[ ! -L "$target" ]] ||
        die "Refusing to overwrite a symlink recovery document."

    [[ ! -e "$target" ]] ||
        die "$RECOVERY_DOC already exists. Review it manually."

    temporary="$(mktemp "$ROOT/.medorbits-recovery.XXXXXX")"
    TEMP_FILES+=("$temporary")

    cat > "$temporary" <<'DOC'
# MedOrbits Emergency CI Recovery

## Purpose

This temporary workflow provides independent, read-only repository
diagnostics while the main CI pipeline is being investigated.

## Important

- Existing CI workflows are not disabled.
- Existing CI workflows are not renamed or deleted.
- This workflow does not replace the main CI pipeline.
- No application source files are automatically repaired.
- No dependencies are installed.
- No database migrations are executed.
- No deployment is performed.

## Emergency workflow

`.github/workflows/medorbits-emergency.yml`

It can be started manually through GitHub Actions using
`workflow_dispatch`.

## Recovery procedure

1. Inspect the failed main CI job.
2. Identify the failing workflow step and underlying error.
3. Repair the actual source, configuration, or dependency issue.
4. Run the normal CI pipeline.
5. Review the emergency diagnostic workflow.
6. Remove this temporary workflow after normal CI is restored.

## Security

Do not put credentials, access tokens, database passwords, or
private keys in workflow files or logs.
DOC

    chmod 600 "$temporary"
    mv -- "$temporary" "$target"

    log "Created recovery guide: $RECOVERY_DOC"
}

confirm_apply() {
    local answer

    printf '\nThis will add a separate emergency workflow and recovery guide.\n'
    printf 'Existing CI workflows will remain untouched.\n'
    printf 'Type APPLY-MEDORBITS to continue: '

    read -r answer

    [[ "$answer" == "APPLY-MEDORBITS" ]] ||
        die "Confirmation not received. No changes applied."
}

apply_changes() {
    local existing_status

    existing_status="$(git status --porcelain=v1)"

    if [[ -e "$WORKFLOW" || -e "$RECOVERY_DOC" ]]; then
        die "A target file already exists. Inspect it before proceeding."
    fi

    confirm_apply

    create_backup

    write_emergency_workflow
    write_recovery_document

    printf '\n== Applied changes ==\n'
    git status --short

    printf '\nBackup: %s\n' "$BACKUP_ROOT"

    if [[ -n "$existing_status" ]]; then
        warn "Pre-existing Git changes were present before this operation."
        warn "Review git diff carefully; this script does not stage them."
    fi

    log "Emergency diagnostics added."
    log "No existing CI workflow was disabled."
    log "No commit or push was performed."
}

restore_backup() {
    local source="$1"
    local backup_root
    local recorded_root
    local relative
    local source_file
    local destination
    local answer

    [[ -n "$source" ]] ||
        die "Provide a backup directory."

    backup_root="$(cd "$source" 2>/dev/null && pwd -P)" ||
        die "Backup directory does not exist."

    [[ -f "$backup_root/repository.txt" ]] ||
        die "Backup repository manifest is missing."

    recorded_root="$(cat "$backup_root/repository.txt")"

    [[ "$recorded_root" == "$ROOT" ]] ||
        die "Backup belongs to a different repository."

    printf '\nBackup: %s\n' "$backup_root"
    printf 'Repository: %s\n' "$ROOT"

    printf '\nThis operation restores files captured in the backup.\n'
    printf 'It may overwrite the current versions of those files.\n'
    printf 'Type RESTORE-MEDORBITS to continue: '

    read -r answer

    [[ "$answer" == "RESTORE-MEDORBITS" ]] ||
        die "Restore cancelled."

    for relative in \
        "$WORKFLOW" \
        "$RECOVERY_DOC" \
        "$GITIGNORE"
    do
        source_file="$backup_root/$relative"
        destination="$ROOT/$relative"

        if [[ -f "$source_file" ]]; then
            verify_no_symlink_parent "$relative"

            [[ ! -L "$destination" ]] ||
                die "Refusing to overwrite symlink: $destination"

            mkdir -p "$(dirname "$destination")"

            cp -p -- "$source_file" "$destination"

            log "Restored: $relative"

        else
            warn "No backup copy exists for $relative; left unchanged."
        fi
    done

    printf '\n'
    git status --short

    log "Restore operation completed."
    log "Review all restored files before committing."
}

main() {
    local mode="${1:---help}"

    initialize_repository

    case "$mode" in
        --help|-h)
            usage
            ;;

        --check)
            show_state
            ;;

        --preview)
            show_state

            printf '\n== Planned changes ==\n'
            printf 'ADD: %s\n' "$WORKFLOW"
            printf 'ADD: %s\n' "$RECOVERY_DOC"
            printf 'PRESERVE: all existing workflows\n'
            printf 'NO COMMIT OR PUSH\n'
            ;;

        --apply)
            [[ "$#" -eq 1 ]] ||
                die "--apply does not accept additional arguments."

            apply_changes
            ;;

        --restore)
            [[ "$#" -eq 2 ]] ||
                die "Usage: bash OVERRIDE.sh --restore BACKUP_DIRECTORY"

            restore_backup "$2"
            ;;

        *)
            usage
            die "Unknown option: $mode"
            ;;
    esac
}

main "$@"
