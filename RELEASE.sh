
#!/usr/bin/env bash

# =============================================================================
# MEDORBITS -- SAFE RELEASE UTILITY
# File: /RELEASE.sh
# Revision: 4.0.0
# Project: MedOrbits 3.0.0
#
# Purpose:
#   Inspect release readiness, validate project metadata and optionally
#   create a local annotated Git tag after explicit confirmation.
#
# Requirements:
#   - Bash 3.2+
#   - Git
#   - Node.js >= 22 (optional, for package metadata validation)
#   - Python 3 (optional, for requirements.txt readability validation)
#
# Usage:
#   bash RELEASE.sh
#   bash RELEASE.sh preview
#   bash RELEASE.sh validate
#   bash RELEASE.sh tag 3.0.0
#   bash RELEASE.sh help
#
# Optional:
#   RELEASE_ALLOW_NON_MAIN=true bash RELEASE.sh validate
#
# Safety:
#   - Preview is the default mode.
#   - No automatic commits.
#   - No pushes or remote Git operations.
#   - No deployment.
#   - No git reset, git clean or force push.
#   - No dependency installation.
#   - No execution of package scripts.
#   - Refuses dirty working trees and unresolved conflicts.
#   - Existing tags are never overwritten.
#   - Local tagging requires exact interactive confirmation.
# =============================================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

readonly SCRIPT_NAME="RELEASE.sh"
readonly SCRIPT_VERSION="4.0.0"

ROOT=""
MODE="${1:-preview}"

PASS=0
FAIL=0
WARN=0

log() {
    printf '[RELEASE] %s\n' "$*"
}

warn() {
    printf '[RELEASE][WARNING] %s\n' "$*" >&2
    WARN=$((WARN + 1))
}

pass() {
    printf '[RELEASE][PASS] %s\n' "$*"
    PASS=$((PASS + 1))
}

fail() {
    printf '[RELEASE][FAIL] %s\n' "$*" >&2
    FAIL=$((FAIL + 1))
}

die() {
    printf '[RELEASE][ERROR] %s\n' "$*" >&2
    exit 1
}

usage() {
    cat <<'HELP'
MedOrbits Safe Release Utility

Usage:
  bash RELEASE.sh
  bash RELEASE.sh preview
  bash RELEASE.sh validate
  bash RELEASE.sh tag VERSION
  bash RELEASE.sh help

Commands:

  preview
      Display release readiness information.
      Does not modify repository files.

  validate
      Validate Git state, package metadata and available project files.
      Does not create a release tag.

  tag VERSION
      Validate the repository and create a local annotated Git tag.
      Requires a clean working tree and exact interactive confirmation.

  help
      Display this help.

Examples:

  bash RELEASE.sh preview
  bash RELEASE.sh validate
  bash RELEASE.sh tag 3.0.0
  bash RELEASE.sh tag 3.0.0-rc.1

Optional configuration:

  RELEASE_ALLOW_NON_MAIN=true bash RELEASE.sh validate

Default branch:
  main

Safety:

  - No automatic commits.
  - No remote Git operations.
  - No push.
  - No deployment.
  - No dependency installation.
  - No git reset or git clean.
  - No existing tag overwrite.
  - Local tagging requires explicit confirmation.
HELP
}

require_command() {
    command -v "$1" >/dev/null 2>&1 ||
        die "Required command not found: $1"
}

# -----------------------------------------------------------------------------
# 01. Repository discovery
# -----------------------------------------------------------------------------

find_root() {
    require_command git

    local detected_root

    detected_root="$(
        git rev-parse --show-toplevel 2>/dev/null
    )" || die "Run this command inside a Git repository."

    [[ -n "$detected_root" ]] ||
        die "Git repository root could not be determined."

    (
        cd "$detected_root" &&
            pwd -P
    )
}

initialize_repository() {
    ROOT="$(find_root)"

    [[ -d "$ROOT/.git" || -f "$ROOT/.git" ]] ||
        die "Git metadata is missing from the repository root."

    log "Repository: $ROOT"
    log "Utility revision: $SCRIPT_VERSION"
}

# -----------------------------------------------------------------------------
# 02. Git information
# -----------------------------------------------------------------------------

get_branch() {
    git -C "$ROOT" branch --show-current
}

get_commit() {
    git -C "$ROOT" rev-parse HEAD
}

get_short_commit() {
    git -C "$ROOT" rev-parse --short HEAD
}

get_status() {
    git -C "$ROOT" status --porcelain=v1 --untracked-files=all
}

check_branch() {
    local branch

    branch="$(get_branch)"

    if [[ -z "$branch" ]]; then
        fail "Detached HEAD detected."
        return 1
    fi

    if [[ "$branch" != "main" &&
        "${RELEASE_ALLOW_NON_MAIN:-false}" != "true" ]]; then
        fail "Current branch is '$branch', not 'main'."
        warn "Switch to main or explicitly set RELEASE_ALLOW_NON_MAIN=true."
        return 1
    fi

    pass "Release branch accepted: $branch"
    return 0
}

# -----------------------------------------------------------------------------
# 03. Merge conflict checks
# -----------------------------------------------------------------------------

check_conflicts() {
    local conflicts

    conflicts="$(
        git -C "$ROOT" ls-files -u
    )" || {
        fail "Unable to inspect Git index for merge conflicts."
        return 1
    }

    if [[ -n "$conflicts" ]]; then
        fail "Unresolved merge conflicts detected."

        printf '%s\n' "$conflicts" |
            sed -E 's/^[0-9]+ [0-9a-f]+ [0-9]+\t/  /'

        return 1
    fi

    pass "No unresolved index conflicts detected."
    return 0
}

# -----------------------------------------------------------------------------
# 04. Working tree validation
# -----------------------------------------------------------------------------

check_clean_tree() {
    local status

    status="$(get_status)" || {
        fail "Unable to inspect working tree."
        return 1
    }

    if [[ -n "$status" ]]; then
        fail "Working tree is not clean."
        printf '%s\n' "$status"
        warn "Preserve or commit your changes before creating a release tag."
        return 1
    fi

    pass "Working tree is clean."
    return 0
}

# -----------------------------------------------------------------------------
# 05. Repository operation state
# -----------------------------------------------------------------------------

check_operation_state() {
    local marker
    local markers=(
        MERGE_HEAD
        CHERRY_PICK_HEAD
        REVERT_HEAD
        BISECT_LOG
        rebase-apply
        rebase-merge
    )

    for marker in "${markers[@]}"; do
        if [[ -e "$ROOT/.git/$marker" ]]; then
            fail "Git operation is in progress: $marker"
            return 1
        fi
    done

    pass "No recognized Git operation is in progress."
    return 0
}

# -----------------------------------------------------------------------------
# 06. Semantic version validation
# -----------------------------------------------------------------------------

validate_version() {
    local version="${1:-}"
    local prerelease=""
    local identifier
    local identifiers
    local IFS='.'

    [[ -n "$version" ]] ||
        die "A release version is required."

    # SemVer 2.0.0:
    # major.minor.patch[-prerelease][+buildmetadata]

    if [[ ! "$version" =~ ^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(-[0-9A-Za-z-]+(\.[0-9A-Za-z-]+)*)?(\+[0-9A-Za-z-]+(\.[0-9A-Za-z-]+)*)?$ ]]; then
        die "Invalid semantic version: $version"
    fi

    if [[ "$version" == *-* ]]; then
        prerelease="${version#*-}"
        prerelease="${prerelease%%+*}"

        read -r -a identifiers <<< "$prerelease"

        for identifier in "${identifiers[@]}"; do
            if [[ "$identifier" =~ ^[0-9]+$ &&
                "$identifier" =~ ^0[0-9]+$ ]]; then
                die "Numeric prerelease identifier has a leading zero: $identifier"
            fi
        done
    fi

    log "Semantic version accepted: $version"
}

# -----------------------------------------------------------------------------
# 07. JSON metadata validation
# -----------------------------------------------------------------------------

validate_package_json() {
    local package_file="$ROOT/package.json"

    if [[ ! -f "$package_file" || -L "$package_file" ]]; then
        warn "package.json missing or unsafe."
        return 1
    fi

    if ! command -v node >/dev/null 2>&1; then
        warn "Node.js unavailable; package.json validation skipped."
        return 0
    fi

    node - "$package_file" <<'NODE'
const fs = require('node:fs');

const file = process.argv[2];

try {
    const raw = fs.readFileSync(file, 'utf8');
    const pkg = JSON.parse(raw);

    if (!pkg || typeof pkg !== 'object' || Array.isArray(pkg)) {
        throw new Error('package.json must contain an object');
    }

    if (typeof pkg.name !== 'string' || !pkg.name.trim()) {
        throw new Error('Package name is missing');
    }

    if (typeof pkg.version !== 'string' || !pkg.version.trim()) {
        throw new Error('Package version is missing');
    }

    const semver =
        /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

    if (!semver.test(pkg.version)) {
        throw new Error('Package version is not valid SemVer');
    }

    console.log(`Package name: ${pkg.name}`);
    console.log(`Package version: ${pkg.version}`);
    console.log(`Package type: ${pkg.type || 'commonjs'}`);
    console.log(`Private package: ${pkg.private === true}`);

    if (pkg.private === true) {
        console.error(
            'WARNING: private=true prevents normal npm publication.'
        );
    }

} catch (error) {
    console.error(`package.json validation failed: ${error.message}`);
    process.exit(1);
}
NODE

    local result=$?

    if (( result == 0 )); then
        pass "package.json validation passed."
        return 0
    fi

    fail "package.json validation failed."
    return 1
}

# -----------------------------------------------------------------------------
# 08. Lockfile validation
# -----------------------------------------------------------------------------

validate_package_lock() {
    local package_file="$ROOT/package.json"
    local lock_file="$ROOT/package-lock.json"

    if [[ ! -f "$lock_file" || -L "$lock_file" ]]; then
        warn "package-lock.json missing or unsafe."
        return 1
    fi

    if ! command -v node >/dev/null 2>&1; then
        warn "Node.js unavailable; package-lock.json validation skipped."
        return 0
    fi

    node - "$package_file" "$lock_file" <<'NODE'
const fs = require('node:fs');

try {
    const pkg = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
    const lock = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));

    if (!lock || typeof lock !== 'object' || Array.isArray(lock)) {
        throw new Error('Lockfile must contain a JSON object');
    }

    if (![2, 3].includes(lock.lockfileVersion)) {
        throw new Error(
            `Unsupported lockfileVersion: ${lock.lockfileVersion}`
        );
    }

    if (lock.name !== pkg.name) {
        throw new Error('Package name mismatch');
    }

    if (lock.version !== pkg.version) {
        throw new Error('Package version mismatch');
    }

    const rootPackage = lock.packages?.[''];

    if (rootPackage) {
        if (rootPackage.name && rootPackage.name !== pkg.name) {
            throw new Error('Root package name mismatch');
        }

        if (rootPackage.version && rootPackage.version !== pkg.version) {
            throw new Error('Root package version mismatch');
        }
    }

    console.log(`Lockfile version: ${lock.lockfileVersion}`);
    console.log('Lockfile metadata matches package.json');

} catch (error) {
    console.error(`Lockfile validation failed: ${error.message}`);
    process.exit(1);
}
NODE

    local result=$?

    if (( result == 0 )); then
        pass "package-lock.json validation passed."
        return 0
    fi

    fail "package-lock.json validation failed."
    return 1
}

# -----------------------------------------------------------------------------
# 09. Requirements validation
# -----------------------------------------------------------------------------

validate_requirements() {
    local requirements="$ROOT/requirements.txt"

    if [[ ! -f "$requirements" ]]; then
        log "requirements.txt not present."
        return 0
    fi

    if [[ -L "$requirements" ]]; then
        fail "requirements.txt must not be a symlink."
        return 1
    fi

    if [[ ! -r "$requirements" ]]; then
        fail "requirements.txt is not readable."
        return 1
    fi

    if [[ ! -s "$requirements" ]]; then
        warn "requirements.txt is empty."
        return 0
    fi

    if command -v python3 >/dev/null 2>&1; then
        python3 - "$requirements" <<'PY'
import pathlib
import sys

path = pathlib.Path(sys.argv[1])

try:
    text = path.read_text(encoding="utf-8")
except (OSError, UnicodeError) as exc:
    print(f"requirements.txt validation failed: {exc}")
    raise SystemExit(1)

if not text.strip():
    print("requirements.txt is empty")
    raise SystemExit(1)

print("requirements.txt is readable and non-empty")
PY
        local result=$?

        if (( result == 0 )); then
            pass "requirements.txt readability check passed."
            return 0
        fi

        fail "requirements.txt validation failed."
        return 1
    fi

    warn "Python unavailable; requirements.txt content validation skipped."
    return 0
}

# -----------------------------------------------------------------------------
# 10. Git whitespace validation
# -----------------------------------------------------------------------------

validate_git_whitespace() {
    if git -C "$ROOT" diff --check; then
        pass "Working tree diff whitespace check passed."
        return 0
    fi

    fail "Git diff whitespace errors detected."
    return 1
}

# -----------------------------------------------------------------------------
# 11. Preview
# -----------------------------------------------------------------------------

show_preview() {
    log "Release readiness preview"
    log "Repository: $ROOT"

    local branch
    local commit

    branch="$(get_branch)"
    commit="$(get_commit)"

    log "Branch: ${branch:-DETACHED HEAD}"
    log "HEAD: $commit"

    printf '\n--- Git status ---\n'

    git -C "$ROOT" status --short --branch

    printf '\n--- Recent commits ---\n'

    git -C "$ROOT" log -5 --oneline --decorate

    printf '\n--- Project metadata ---\n'

    if [[ -f "$ROOT/package.json" ]]; then
        validate_package_json || true
    else
        log "No package.json found."
    fi

    if [[ -f "$ROOT/package-lock.json" ]]; then
        log "package-lock.json found."
    fi

    if [[ -f "$ROOT/requirements.txt" ]]; then
        log "requirements.txt found."
    fi

    printf '\n--- Existing latest tags ---\n'

    git -C "$ROOT" tag --sort=-version:refname |
        head -10 || true

    printf '\n'
    log "Preview completed. No files or Git references were modified."
}

# -----------------------------------------------------------------------------
# 12. Release validation
# -----------------------------------------------------------------------------

run_validation() {
    local failed=0

    log "Starting release validation."

    check_branch || failed=1
    check_conflicts || failed=1
    check_clean_tree || failed=1
    check_operation_state || failed=1
    validate_package_json || failed=1
    validate_git_whitespace || failed=1

    if [[ -f "$ROOT/package.json" ]]; then
        validate_package_lock || failed=1
    fi

    validate_requirements || failed=1

    if (( failed != 0 )); then
        die "One or more release validation checks failed."
    fi

    log "Basic release validation passed."

    warn "This does not replace automated tests, security audits, CI validation or deployment health checks."

    printf '\nRelease validation summary:\n'
    printf 'Passed checks: %s\n' "$PASS"
    printf 'Failed checks: %s\n' "$FAIL"
    printf 'Warnings: %s\n' "$WARN"
}

# -----------------------------------------------------------------------------
# 13. Existing tag detection
# -----------------------------------------------------------------------------

tag_exists() {
    local tag_name="$1"

    git -C "$ROOT" show-ref \
        --verify \
        --quiet \
        "refs/tags/$tag_name"
}

# -----------------------------------------------------------------------------
# 14. Local annotated tag creation
# -----------------------------------------------------------------------------

create_tag() {
    local version="$1"
    local tag_name="v${version}"
    local confirmation
    local initial_commit

    validate_version "$version"

    run_validation

    if tag_exists "$tag_name"; then
        die "Tag already exists: $tag_name. Existing tags will never be overwritten."
    fi

    initial_commit="$(get_commit)"

    printf '\n'
    printf '%s\n' "----------------------------------------------"
    printf '%s\n' "LOCAL RELEASE TAG PLAN"
    printf '%s\n' "----------------------------------------------"

    printf 'Repository: %s\n' "$ROOT"
    printf 'Branch: %s\n' "$(get_branch)"
    printf 'Commit: %s\n' "$initial_commit"
    printf 'Tag: %s\n' "$tag_name"

    printf '\n'
    printf '%s\n' "Operation:"
    printf '%s\n' "Create one local annotated Git tag."
    printf '%s\n' "No commit, push, network or deployment."

    printf '\n'
    printf 'Type exactly CREATE-%s to continue: ' "$tag_name"

    IFS= read -r confirmation ||
        die "Confirmation was not received."

    [[ "$confirmation" == "CREATE-$tag_name" ]] ||
        die "Confirmation did not match. No tag created."

    # Final pre-write checks.
    check_branch ||
        die "Release branch validation failed."

    check_conflicts ||
        die "Unresolved conflicts detected."

    check_clean_tree ||
        die "Working tree is no longer clean."

    check_operation_state ||
        die "Another Git operation is in progress."

    [[ "$(get_commit)" == "$initial_commit" ]] ||
        die "HEAD changed during confirmation. No tag created."

    if tag_exists "$tag_name"; then
        die "Tag appeared during validation: $tag_name"
    fi

    # This is the only mutating operation in the script.
    # It creates a local annotated tag and does not push it.
    git -C "$ROOT" tag -a "$tag_name" \
        -m "MedOrbits release $version" ||
        die "Git failed to create the local annotated tag."

    log "Local annotated tag created: $tag_name"

    log "Tagged commit: $(
        git -C "$ROOT" rev-parse "$tag_name^{commit}"
    )"

    warn "Tag is local only. No remote operation was performed."
    warn "Review the tag before manually publishing or deploying."
}

# -----------------------------------------------------------------------------
# 15. Main
# -----------------------------------------------------------------------------

main() {
    case "$MODE" in
        help|-h|--help)
            usage
            return 0
            ;;
        preview|validate)
            initialize_repository
            ;;
        tag)
            [[ $# -eq 2 ]] ||
                die "Usage: bash RELEASE.sh tag VERSION"

            initialize_repository
            ;;
        *)
            usage
            die "Unknown command: $MODE"
            ;;
    esac

    case "$MODE" in
        preview)
            show_preview
            ;;
        validate)
            show_preview
            run_validation
            ;;
        tag)
            create_tag "$2"
            ;;
    esac
}

main "$@"
