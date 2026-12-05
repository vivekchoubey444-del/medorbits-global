
#!/usr/bin/env bash
# ============================================================
# MEDORBITS -- SAFE BUILD UTILITY
# File: /BUILD.sh
# Version: 3.0.0
#
# Requirements:
#   Bash 4+
#   Node.js >=22
#   Selected package manager for script execution
#
# Commands:
#   check       Validate runtime and project configuration
#   build       Run the configured build script
#   test        Run the configured test script
#   lint        Run the configured lint script
#   all         Check, lint, test, and build
#   clean       List generated directories (read-only)
#   help        Display usage
#
# Execution safety:
#   Package scripts are arbitrary executable code.
#   build/test/lint/all require --allow-scripts.
#   No dependency installation is performed.
#   No Git mutations, database migrations, or deployments
#   are initiated directly by this utility.
#
# IMPORTANT:
#   A package script itself may perform network requests,
#   modify files, access databases, or deploy applications.
#   Review package.json before authorizing execution.
# ============================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

readonly SCRIPT_NAME="BUILD.sh"
readonly SCRIPT_VERSION="3.0.0"
readonly MIN_NODE_MAJOR=22

PROJECT_ROOT="$(
  cd -- "$(dirname -- "${BASH_SOURCE[0]}")" &&
    pwd -P
)"

COMMAND="check"
STRICT=0
REQUIRE_LOCKFILE=0
SKIP_DEPENDENCY_CHECK=0
ALLOW_SCRIPTS=0

ERRORS=0
WARNINGS=0

PACKAGE_MANAGER=""
PACKAGE_MANAGER_VERSION=""

# ------------------------------------------------------------
# Logging
# ------------------------------------------------------------

log() {
  printf '[BUILD] %s\n' "$*"
}

success() {
  printf '[OK] %s\n' "$*"
}

warn() {
  WARNINGS=$((WARNINGS + 1))
  printf '[WARN] %s\n' "$*" >&2
}

error() {
  ERRORS=$((ERRORS + 1))
  printf '[ERROR] %s\n' "$*" >&2
}

die() {
  error "$*"
  exit 1
}

has() {
  command -v "$1" >/dev/null 2>&1
}

require_command() {
  has "$1" || die "Required command not found: $1"
}

# ------------------------------------------------------------
# Help
# ------------------------------------------------------------

usage() {
  cat <<'HELP'
MedOrbits Safe Build Utility

Usage:
  bash BUILD.sh [options] [command]

Commands:
  check       Validate project configuration (default)
  build       Execute package.json build script
  test        Execute package.json test script
  lint        Execute package.json lint script
  all         Run check, lint, test, and build
  clean       List generated directories; deletes nothing
  help        Display help

Options:
  --root PATH                Project root directory
  --strict                   Treat warnings as failures
  --require-lockfile         Require a recognized lockfile
  --skip-dependency-check    Skip dependency-directory checks
  --allow-scripts            Explicitly authorize package scripts
  --help                     Display help

Examples:
  bash BUILD.sh
  bash BUILD.sh check
  bash BUILD.sh clean
  bash BUILD.sh build --allow-scripts
  bash BUILD.sh test --allow-scripts
  bash BUILD.sh lint --allow-scripts
  bash BUILD.sh all --allow-scripts --strict
  bash BUILD.sh --root /path/to/MedOrbits check

Safety:
  - No automatic dependency installation.
  - No automatic file deletion.
  - No Git reset, clean, checkout, or stash.
  - No direct database migrations.
  - No direct deployment operation.
  - Package scripts can perform arbitrary actions.
  - Review package.json before using --allow-scripts.
HELP
}

# ------------------------------------------------------------
# Argument parsing
# ------------------------------------------------------------

parse_arguments() {
  local positional=()

  while (($#)); do
    case "$1" in
      --root)
        (($# >= 2)) || die "--root requires a path."
        PROJECT_ROOT="$2"
        shift 2
        ;;

      --strict)
        STRICT=1
        shift
        ;;

      --require-lockfile)
        REQUIRE_LOCKFILE=1
        shift
        ;;

      --skip-dependency-check)
        SKIP_DEPENDENCY_CHECK=1
        shift
        ;;

      --allow-scripts)
        ALLOW_SCRIPTS=1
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

      check|build|test|lint|all|clean|help)
        positional+=("$1")
        shift
        ;;

      *)
        die "Unknown option or command: $1"
        ;;
    esac
  done

  if ((${#positional[@]} > 1)); then
    die "Specify only one command."
  elif ((${#positional[@]} == 1)); then
    COMMAND="${positional[0]}"
  fi
}

# ------------------------------------------------------------
# Project root
# ------------------------------------------------------------

canonicalize_project_root() {
  [[ -d "$PROJECT_ROOT" ]] ||
    die "Project directory does not exist."

  PROJECT_ROOT="$(cd -- "$PROJECT_ROOT" && pwd -P)"

  [[ "$PROJECT_ROOT" != "/" ]] ||
    die "Refusing to use filesystem root as project root."

  [[ -f "$PROJECT_ROOT/package.json" ]] ||
    die "package.json not found in project root: $PROJECT_ROOT"

  [[ ! -L "$PROJECT_ROOT/package.json" ]] ||
    die "Refusing to use a symlinked package.json."
}

# ------------------------------------------------------------
# Node runtime
# ------------------------------------------------------------

check_node_runtime() {
  require_command node

  local node_version
  local node_major

  node_version="$(node --version)"
  node_major="${node_version#v}"
  node_major="${node_major%%.*}"

  [[ "$node_major" =~ ^[0-9]+$ ]] ||
    die "Could not parse Node.js version: $node_version"

  if ((node_major < MIN_NODE_MAJOR)); then
    die "Node.js ${MIN_NODE_MAJOR}+ required; found ${node_version}."
  fi

  success "Node.js runtime: $node_version"
}

# ------------------------------------------------------------
# Package manifest validation
# ------------------------------------------------------------

check_package_json() {
  node - "$PROJECT_ROOT/package.json" <<'NODE'
'use strict';

const fs = require('node:fs');

try {
  const file = process.argv[2];
  const pkg = JSON.parse(fs.readFileSync(file, 'utf8'));

  if (!pkg || typeof pkg !== 'object' || Array.isArray(pkg)) {
    throw new Error('package.json must contain a JSON object.');
  }

  if (typeof pkg.name !== 'string' || !pkg.name.trim()) {
    throw new Error('package.json is missing a valid name.');
  }

  if (pkg.scripts !== undefined &&
      (!pkg.scripts || typeof pkg.scripts !== 'object' ||
       Array.isArray(pkg.scripts))) {
    throw new Error('package.json scripts must be an object.');
  }

  for (const field of [
    'dependencies',
    'devDependencies',
    'optionalDependencies'
  ]) {
    if (pkg[field] !== undefined &&
        (!pkg[field] || typeof pkg[field] !== 'object' ||
         Array.isArray(pkg[field]))) {
      throw new Error(`${field} must be an object.`);
    }
  }

  if (pkg.engines?.node !== undefined &&
      typeof pkg.engines.node !== 'string') {
    throw new Error('engines.node must be a string.');
  }

  console.log(`Package: ${pkg.name}`);
  console.log(`Version: ${pkg.version || '(not specified)'}`);
  console.log(`Node requirement: ${pkg.engines?.node || '(not specified)'}`);

  for (const name of ['start', 'build', 'test', 'lint']) {
    const configured =
      typeof pkg.scripts?.[name] === 'string' &&
      pkg.scripts[name].trim().length > 0;

    console.log(`${name} script: ${configured ? 'configured' : 'missing'}`);
  }
} catch (error) {
  console.error(`[ERROR] ${error.message}`);
  process.exit(1);
}
NODE

  success "package.json validation passed."
}

# ------------------------------------------------------------
# Package manager detection
# ------------------------------------------------------------

detect_package_manager() {
  local declared=""
  local npm_lock=0
  local pnpm_lock=0
  local yarn_lock=0
  local bun_lock=0
  local lock_count=0

  declared="$(
    node - "$PROJECT_ROOT/package.json" <<'NODE'
'use strict';

const fs = require('node:fs');
const pkg = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));

process.stdout.write(
  typeof pkg.packageManager === 'string' ? pkg.packageManager : ''
);
NODE
  )"

  [[ -f "$PROJECT_ROOT/package-lock.json" ||
     -f "$PROJECT_ROOT/npm-shrinkwrap.json" ]] && npm_lock=1

  [[ -f "$PROJECT_ROOT/pnpm-lock.yaml" ]] && pnpm_lock=1
  [[ -f "$PROJECT_ROOT/yarn.lock" ]] && yarn_lock=1

  [[ -f "$PROJECT_ROOT/bun.lock" ||
     -f "$PROJECT_ROOT/bun.lockb" ]] && bun_lock=1

  lock_count=$((npm_lock + pnpm_lock + yarn_lock + bun_lock))

  if ((lock_count > 1)); then
    error "Multiple package-manager lockfiles detected."
  fi

  if [[ -n "$declared" ]]; then
    case "$declared" in
      npm@*) PACKAGE_MANAGER="npm" ;;
      pnpm@*) PACKAGE_MANAGER="pnpm" ;;
      yarn@*) PACKAGE_MANAGER="yarn" ;;
      bun@*) PACKAGE_MANAGER="bun" ;;
      *)
        error "Unsupported packageManager declaration: $declared"
        return 1
        ;;
    esac
  else
    if ((npm_lock)); then
      PACKAGE_MANAGER="npm"
    elif ((pnpm_lock)); then
      PACKAGE_MANAGER="pnpm"
    elif ((yarn_lock)); then
      PACKAGE_MANAGER="yarn"
    elif ((bun_lock)); then
      PACKAGE_MANAGER="bun"
    else
      PACKAGE_MANAGER="npm"

      if ((REQUIRE_LOCKFILE)); then
        error "No recognized package-manager lockfile found."
      else
        warn "No lockfile found; reproducible dependency resolution is not guaranteed."
      fi
    fi
  fi

  case "$PACKAGE_MANAGER" in
    npm)
      if ((npm_lock == 0)); then
        if ((REQUIRE_LOCKFILE)); then
          error "npm selected but no npm lockfile exists."
        else
          warn "npm selected without an npm lockfile."
        fi
      fi
      ;;

    pnpm)
      ((pnpm_lock)) ||
        error "pnpm selected but pnpm-lock.yaml is missing."
      ;;

    yarn)
      ((yarn_lock)) ||
        error "Yarn selected but yarn.lock is missing."
      ;;

    bun)
      ((bun_lock)) ||
        error "Bun selected but bun.lock is missing."
      ;;
  esac

  log "Selected package manager: $PACKAGE_MANAGER"

  if ((lock_count > 1)); then
    return 1
  fi
}

# ------------------------------------------------------------
# Package manager availability
# ------------------------------------------------------------

check_package_manager_available() {
  case "$PACKAGE_MANAGER" in
    npm)
      require_command npm
      PACKAGE_MANAGER_VERSION="$(npm --version)"
      ;;

    pnpm)
      require_command pnpm
      PACKAGE_MANAGER_VERSION="$(pnpm --version)"
      ;;

    yarn)
      require_command yarn
      PACKAGE_MANAGER_VERSION="$(yarn --version)"
      ;;

    bun)
      require_command bun
      PACKAGE_MANAGER_VERSION="$(bun --version)"
      ;;

    *)
      die "Unsupported package manager."
      ;;
  esac

  log "$PACKAGE_MANAGER version: $PACKAGE_MANAGER_VERSION"
}

# ------------------------------------------------------------
# Dependency directory checks
# ------------------------------------------------------------

check_dependencies() {
  if ((SKIP_DEPENDENCY_CHECK)); then
    log "Dependency directory check skipped."
    return 0
  fi

  case "$PACKAGE_MANAGER" in
    npm|pnpm)
      if [[ -d "$PROJECT_ROOT/node_modules" ]]; then
        success "node_modules directory found."
      else
        error "node_modules is missing."
      fi
      ;;

    yarn)
      if [[ -d "$PROJECT_ROOT/node_modules" ||
            -d "$PROJECT_ROOT/.yarn" ]]; then
        success "Yarn dependency directory found."
      else
        error "Yarn dependency directory not found."
      fi
      ;;

    bun)
      if [[ -d "$PROJECT_ROOT/node_modules" ||
            -d "$PROJECT_ROOT/.bun" ]]; then
        success "Bun dependency directory found."
      else
        warn "No common Bun dependency directory found."
      fi
      ;;
  esac

  log "No dependency installation was performed."
}

# ------------------------------------------------------------
# Package script inspection
# ------------------------------------------------------------

has_script() {
  local script_name="$1"

  node - "$PROJECT_ROOT/package.json" "$script_name" <<'NODE'
'use strict';

const fs = require('node:fs');

const pkg = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const name = process.argv[3];

const script = pkg.scripts?.[name];

process.exit(
  typeof script === 'string' && script.trim().length > 0 ? 0 : 1
);
NODE
}

require_script_permission() {
  if ((ALLOW_SCRIPTS == 0)); then
    die "Package script execution requires explicit --allow-scripts authorization."
  fi

  warn "Authorized package scripts can execute arbitrary repository code."
  warn "Review package.json scripts and their dependencies before continuing."
}

# ------------------------------------------------------------
# Execute a package script
# ------------------------------------------------------------

run_package_script() {
  local script_name="$1"
  local required="${2:-0}"

  if ! has_script "$script_name"; then
    if ((required)); then
      error "Required package.json script is missing: $script_name"
      return 1
    fi

    warn "No '$script_name' script configured; skipping."
    return 0
  fi

  require_script_permission
  check_package_manager_available

  log "Executing package script: $script_name"

  case "$PACKAGE_MANAGER" in
    npm)
      npm --prefix "$PROJECT_ROOT" run "$script_name"
      ;;

    pnpm)
      pnpm --dir "$PROJECT_ROOT" run "$script_name"
      ;;

    yarn)
      yarn --cwd "$PROJECT_ROOT" run "$script_name"
      ;;

    bun)
      (
        cd -- "$PROJECT_ROOT"
        bun run "$script_name"
      )
      ;;

    *)
      error "Unsupported package manager."
      return 1
      ;;
  esac

  success "Completed package script: $script_name"
}

# ------------------------------------------------------------
# Full project checks
# ------------------------------------------------------------

run_checks() {
  canonicalize_project_root

  check_node_runtime
  check_package_json

  detect_package_manager || true

  if ((ERRORS > 0)); then
    return 1
  fi

  check_package_manager_available
  check_dependencies

  if ((ERRORS > 0)); then
    return 1
  fi

  success "Project checks passed."
}

# ------------------------------------------------------------
# Read-only generated directory inspection
# ------------------------------------------------------------

show_generated_directories() {
  canonicalize_project_root

  log "Read-only generated-directory inspection."
  log "No directories or files will be deleted."

  local relative
  local found=0

  for relative in \
    dist \
    build \
    coverage \
    htmlcov \
    .next \
    .nuxt \
    .output \
    .turbo \
    playwright-report \
    test-results
  do
    if [[ -d "$PROJECT_ROOT/$relative" ]]; then
      printf '  Found: %s\n' "$relative"
      found=1
    fi
  done

  if ((found == 0)); then
    log "No common generated directories found."
  fi

  log "Review these directories manually before cleanup."
}

# ------------------------------------------------------------
# Summary
# ------------------------------------------------------------

print_summary() {
  printf '\n%s\n' '============================================================'
  printf '%s\n' 'BUILD SUMMARY'
  printf '%s\n' '============================================================'

  printf 'Errors:   %s\n' "$ERRORS"
  printf 'Warnings: %s\n' "$WARNINGS"

  if ((ERRORS > 0)); then
    error "Build operation failed."
    return 1
  fi

  if ((STRICT && WARNINGS > 0)); then
    error "Strict mode failed because warnings were reported."
    return 1
  fi

  success "Operation completed without reported errors."
  return 0
}

# ------------------------------------------------------------
# Main
# ------------------------------------------------------------

main() {
  parse_arguments "$@"

  case "$COMMAND" in
    help)
      usage
      return 0
      ;;

    clean)
      show_generated_directories
      return 0
      ;;

    check)
      run_checks || true
      print_summary
      ;;

    build|test|lint)
      run_checks || true

      if ((ERRORS == 0)); then
        run_package_script "$COMMAND" 1 ||
          error "'$COMMAND' script failed."
      fi

      print_summary
      ;;

    all)
      run_checks || true

      if ((ERRORS == 0)); then
        run_package_script lint 0 ||
          error "'lint' script failed."
      fi

      if ((ERRORS == 0)); then
        run_package_script test 0 ||
          error "'test' script failed."
      fi

      if ((ERRORS == 0)); then
        run_package_script build 1 ||
          error "'build' script failed."
      fi

      print_summary
      ;;

    *)
      die "Unknown command: $COMMAND"
      ;;
  esac
}

main "$@"
