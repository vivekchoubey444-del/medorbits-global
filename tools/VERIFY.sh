
#!/usr/bin/env bash
# ==============================================================================
# MEDORBITS -- INDEPENDENT REPOSITORY VERIFICATION
# File: tools/VERIFY.sh
# Version: 2.0.0
#
# Requirements:
#   Bash >= 4
#   Python >= 3.10 recommended
#   Node.js >= 22 recommended
#
# Optional:
#   PyYAML for YAML validation
#   tomli for TOML validation on Python 3.10
#   ShellCheck for additional shell analysis
#
# Safety:
#   - Read-only repository verification.
#   - Does not execute application code.
#   - Does not install dependencies.
#   - Does not modify source files.
#   - Does not repair or delete files.
#   - Does not commit, push, or deploy.
# ==============================================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

readonly VERSION="2.0.0"
readonly DEFAULT_MAX_FILES=20000

STRICT=false
JSON_OUTPUT=false
CHECK_GIT=true
CHECK_REFERENCES=true
MAX_FILES="$DEFAULT_MAX_FILES"

SCRIPT_SOURCE="${BASH_SOURCE[0]}"

if [[ -L "$SCRIPT_SOURCE" ]]; then
    printf '[ERROR] VERIFY.sh must not be a symbolic link.\n' >&2
    exit 2
fi

SCRIPT_DIR="$(
    cd -- "$(dirname -- "$SCRIPT_SOURCE")" &&
    pwd -P
)" || {
    printf '[ERROR] Cannot determine tools directory.\n' >&2
    exit 2
}

ROOT_DIR="$(
    cd -- "$SCRIPT_DIR/.." &&
    pwd -P
)" || {
    printf '[ERROR] Cannot determine repository root.\n' >&2
    exit 2
}

readonly SCRIPT_DIR ROOT_DIR

PASSED=0
FAILED=0
WARNINGS=0
SKIPPED=0

declare -a RESULTS=()

# ------------------------------------------------------------------------------
# OUTPUT
# ------------------------------------------------------------------------------

emit() {
    if [[ "$JSON_OUTPUT" == true ]]; then
        printf '%s\n' "$*" >&2
    else
        printf '%s\n' "$*"
    fi
}

info() {
    emit "[INFO] $*"
}

pass() {
    emit "[PASS] $*"
}

fail() {
    printf '[FAIL] %s\n' "$*" >&2
}

warn() {
    printf '[WARN] %s\n' "$*" >&2
}

skip() {
    emit "[SKIP] $*"
}

record() {
    local status="$1"
    local message="$2"

    RESULTS+=("${status}|${message}")

    case "$status" in
        PASS) PASSED=$((PASSED + 1)) ;;
        FAIL) FAILED=$((FAILED + 1)) ;;
        WARN) WARNINGS=$((WARNINGS + 1)) ;;
        SKIP) SKIPPED=$((SKIPPED + 1)) ;;
        *)
            printf '[ERROR] Invalid report status: %s\n' "$status" >&2
            exit 2
            ;;
    esac
}

report_pass() {
    pass "$1"
    record PASS "$1"
}

report_fail() {
    fail "$1"
    record FAIL "$1"
}

report_warn() {
    warn "$1"
    record WARN "$1"
}

report_skip() {
    skip "$1"
    record SKIP "$1"
}

has() {
    command -v "$1" >/dev/null 2>&1
}

# ------------------------------------------------------------------------------
# HELP
# ------------------------------------------------------------------------------

usage() {
    cat <<'HELP'
MedOrbits Independent Repository Verification v2.0.0

Usage:
  bash tools/VERIFY.sh [OPTIONS]

Options:
  --strict             Treat warnings as verification failures.
  --json               Print machine-readable JSON to stdout.
  --no-git             Skip Git repository checks.
  --no-references      Skip HTML local-reference checks.
  --max-files NUMBER   Maximum static source files to inspect.
  --help, -h           Show this help.

Examples:
  bash tools/VERIFY.sh
  bash tools/VERIFY.sh --strict
  bash tools/VERIFY.sh --json
  bash tools/VERIFY.sh --no-git
  bash tools/VERIFY.sh --strict --no-references
  bash tools/VERIFY.sh --max-files 5000

Safety:
  This script is read-only.
  It does not install packages or modify repository files.
  It does not execute application code.
HELP
}

# ------------------------------------------------------------------------------
# ARGUMENTS
# ------------------------------------------------------------------------------

parse_arguments() {
    while (($#)); do
        case "$1" in
            --strict)
                STRICT=true
                ;;
            --json)
                JSON_OUTPUT=true
                ;;
            --no-git)
                CHECK_GIT=false
                ;;
            --no-references)
                CHECK_REFERENCES=false
                ;;
            --max-files)
                if (($# < 2)); then
                    printf '[ERROR] --max-files requires a number.\n' >&2
                    exit 2
                fi

                MAX_FILES="$2"

                if [[ ! "$MAX_FILES" =~ ^[1-9][0-9]*$ ]]; then
                    printf '[ERROR] --max-files must be a positive integer.\n' >&2
                    exit 2
                fi

                shift
                ;;
            --help|-h)
                usage
                exit 0
                ;;
            *)
                printf '[ERROR] Unknown option: %s\n' "$1" >&2
                usage >&2
                exit 2
                ;;
        esac

        shift
    done
}

# ------------------------------------------------------------------------------
# ROOT VALIDATION
# ------------------------------------------------------------------------------

check_root() {
    if [[ ! -d "$ROOT_DIR" ]]; then
        printf '[ERROR] Repository root does not exist.\n' >&2
        exit 2
    fi

    if [[ ! -d "$SCRIPT_DIR" ]]; then
        printf '[ERROR] Tools directory does not exist.\n' >&2
        exit 2
    fi

    if [[ ! -f "$SCRIPT_DIR/VERIFY.sh" ||
          -L "$SCRIPT_DIR/VERIFY.sh" ]]; then
        printf '[ERROR] VERIFY.sh is not a regular file.\n' >&2
        exit 2
    fi

    if ! cd -- "$ROOT_DIR"; then
        printf '[ERROR] Cannot enter repository root.\n' >&2
        exit 2
    fi

    if [[ "$ROOT_DIR" == "/" ]]; then
        printf '[ERROR] Refusing to verify filesystem root.\n' >&2
        exit 2
    fi
}

# ------------------------------------------------------------------------------
# STRUCTURE VERIFICATION
# ------------------------------------------------------------------------------

check_structure() {
    info "Checking repository structure."

    local required_directories=(
        "tools"
        ".github"
    )

    local optional_directories=(
        "assets"
        "pages"
        "config"
        "data"
        "docs"
        "tests"
        "scripts"
        "infrastructure"
    )

    local required_files=(
        "package.json"
        "README.md"
    )

    local recommended_files=(
        "package-lock.json"
        ".gitignore"
        ".env.example"
        "LICENSE"
        "tools/INSTALL.sh"
        "tools/RUN.sh"
        "tools/TEST.sh"
        "tools/validate_repository.py"
    )

    local path

    for path in "${required_directories[@]}"; do
        if [[ -d "$ROOT_DIR/$path" &&
              ! -L "$ROOT_DIR/$path" ]]; then
            report_pass "Required directory exists: $path"
        else
            report_fail "Required directory missing or unsafe: $path"
        fi
    done

    for path in "${optional_directories[@]}"; do
        if [[ -d "$ROOT_DIR/$path" &&
              ! -L "$ROOT_DIR/$path" ]]; then
            report_pass "Optional directory exists: $path"
        else
            report_warn "Optional directory missing: $path"
        fi
    done

    for path in "${required_files[@]}"; do
        if [[ -f "$ROOT_DIR/$path" &&
              ! -L "$ROOT_DIR/$path" ]]; then
            report_pass "Required file exists: $path"
        else
            report_fail "Required regular file missing: $path"
        fi
    done

    for path in "${recommended_files[@]}"; do
        if [[ -f "$ROOT_DIR/$path" &&
              ! -L "$ROOT_DIR/$path" ]]; then
            report_pass "Recommended file exists: $path"
        else
            report_warn "Recommended file missing: $path"
        fi
    done
}

# ------------------------------------------------------------------------------
# ENVIRONMENT VERIFICATION
# ------------------------------------------------------------------------------

check_environment() {
    info "Checking development tools."

    if (( BASH_VERSINFO[0] >= 4 )); then
        report_pass "Bash version: ${BASH_VERSION}"
    else
        report_fail "Bash 4 or newer is required."
    fi

    if has python3; then
        local python_version
        local python_major
        local python_minor

        if ! python_version="$(
            python3 -c \
                'import sys; print(".".join(map(str, sys.version_info[:3])))'
        )"; then
            report_fail "Unable to determine Python version."
            return 0
        fi

        IFS=. read -r python_major python_minor _ <<< "$python_version"

        if (( python_major > 3 ||
              (python_major == 3 && python_minor >= 10) )); then
            report_pass "Python version: $python_version"
        else
            report_warn "Python $python_version; Python 3.10+ is recommended."
        fi
    else
        report_warn "Python 3 is unavailable; Python-based checks will be skipped."
    fi

    if has node; then
        local node_version
        local node_major

        if ! node_version="$(node --version 2>/dev/null)"; then
            report_warn "Unable to determine Node.js version."
        else
            node_version="${node_version#v}"
            node_major="${node_version%%.*}"

            if [[ "$node_major" =~ ^[0-9]+$ ]] &&
               (( node_major >= 22 )); then
                report_pass "Node.js version: $node_version"
            else
                report_warn "Node.js $node_version; Node.js 22+ is recommended."
            fi
        fi
    else
        report_warn "Node.js is unavailable."
    fi

    if has npm; then
        local npm_version

        if npm_version="$(npm --version 2>/dev/null)"; then
            report_pass "npm version: $npm_version"
        else
            report_warn "Unable to determine npm version."
        fi
    else
        report_warn "npm is unavailable."
    fi

    if has shellcheck; then
        report_pass "ShellCheck is available."
    else
        report_skip "ShellCheck is not installed."
    fi
}

# ------------------------------------------------------------------------------
# STATIC SOURCE VALIDATION
#
# One bounded Python traversal validates:
#   - JSON syntax and duplicate keys
#   - Python syntax without importing files
#   - YAML syntax when PyYAML is available
#   - TOML syntax when a TOML parser is available
#   - HTML local references, when enabled
#
# Directory symlinks and file symlinks are excluded.
# ------------------------------------------------------------------------------

check_static_sources() {
    info "Validating static source files."

    if ! has python3; then
        report_skip "Static source validation requires Python 3."
        return 0
    fi

    local reference_mode="$CHECK_REFERENCES"

    if python3 - "$ROOT_DIR" "$MAX_FILES" "$reference_mode" <<'PY'
from __future__ import annotations

import ast
import html.parser
import io
import json
import os
import stat
import sys
import tokenize
import urllib.parse

from pathlib import Path
from typing import Any


root = Path(sys.argv[1]).resolve(strict=True)
max_files = int(sys.argv[2])
check_references = sys.argv[3] == "true"

excluded = {
    ".git",
    ".hg",
    ".svn",
    "node_modules",
    ".venv",
    "venv",
    "__pycache__",
    "dist",
    "build",
    ".next",
    "coverage",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".tox",
    ".turbo",
    ".cache",
    "vendor",
    "repository-reports",
}

suffixes = {
    ".json",
    ".py",
    ".yaml",
    ".yml",
    ".toml",
    ".html",
}

errors = []
warnings = []
checked = 0
truncated = False

files = []


def emit_error(path: Path, message: str) -> None:
    try:
        display = path.relative_to(root).as_posix()
    except ValueError:
        display = str(path)

    errors.append((display, message))
    print(f"[FAIL] {display}: {message}", file=sys.stderr)


def emit_pass(path: Path, label: str) -> None:
    try:
        display = path.relative_to(root).as_posix()
    except ValueError:
        display = str(path)

    print(f"[PASS] {label}: {display}")


def reject_duplicate_keys(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    result = {}

    for key, value in pairs:
        if key in result:
            raise ValueError(f"Duplicate JSON key: {key!r}")
        result[key] = value

    return result


def reject_constant(value: str) -> None:
    raise ValueError(f"Non-standard JSON constant: {value}")


def has_symlink_component(path: Path) -> bool:
    try:
        relative = path.relative_to(root)
    except ValueError:
        return True

    current = root

    for part in relative.parts:
        current = current / part

        try:
            mode = current.lstat().st_mode
        except FileNotFoundError:
            return False
        except OSError:
            return True

        if stat.S_ISLNK(mode):
            return True

    return False


def discover() -> None:
    global truncated

    for current, directories, filenames in os.walk(
        root,
        topdown=True,
        followlinks=False,
    ):
        current_path = Path(current)

        kept = []

        for directory in sorted(directories):
            if directory in excluded:
                continue

            candidate = current_path / directory

            try:
                mode = candidate.lstat().st_mode
            except OSError as exc:
                emit_error(candidate, f"Cannot inspect directory: {exc}")
                continue

            if stat.S_ISDIR(mode):
                kept.append(directory)

        directories[:] = kept

        for filename in sorted(filenames):
            path = current_path / filename

            if path.suffix.lower() not in suffixes:
                continue

            try:
                mode = path.lstat().st_mode
            except OSError as exc:
                emit_error(path, f"Cannot inspect file: {exc}")
                continue

            if not stat.S_ISREG(mode):
                continue

            if has_symlink_component(path):
                continue

            if len(files) >= max_files:
                truncated = True
                return

            files.append(path)


def validate_json(path: Path) -> None:
    try:
        raw = path.read_bytes()

        if len(raw) > 10 * 1024 * 1024:
            raise ValueError("File exceeds 10 MB validation limit.")

        if raw.startswith(b"\xef\xbb\xbf"):
            raise ValueError("UTF-8 BOM is not permitted.")

        source = raw.decode("utf-8")

        json.loads(
            source,
            object_pairs_hook=reject_duplicate_keys,
            parse_constant=reject_constant,
        )

        emit_pass(path, "JSON")

    except (OSError, UnicodeError, ValueError, RecursionError) as exc:
        emit_error(path, str(exc))


def validate_python(path: Path) -> None:
    try:
        raw = path.read_bytes()

        if len(raw) > 10 * 1024 * 1024:
            raise ValueError("File exceeds 10 MB validation limit.")

        encoding, _ = tokenize.detect_encoding(
            io.BytesIO(raw).readline
        )

        source = raw.decode(encoding)

        ast.parse(
            source,
            filename=path.relative_to(root).as_posix(),
        )

        emit_pass(path, "Python syntax")

    except SyntaxError as exc:
        location = f"line {exc.lineno or '?'}"

        if exc.offset is not None:
            location += f", column {exc.offset}"

        emit_error(
            path,
            f"{location}: {exc.msg or 'Invalid Python syntax'}",
        )

    except (
        OSError,
        UnicodeError,
        ValueError,
        LookupError,
        RecursionError,
    ) as exc:
        emit_error(path, str(exc))


def validate_yaml(path: Path, yaml_module: Any) -> None:
    try:
        raw = path.read_bytes()

        if len(raw) > 10 * 1024 * 1024:
            raise ValueError("File exceeds 10 MB validation limit.")

        source = raw.decode("utf-8")

        list(yaml_module.safe_load_all(source))

        emit_pass(path, "YAML")

    except Exception as exc:
        emit_error(path, str(exc))


def validate_toml(path: Path, toml_module: Any) -> None:
    try:
        with path.open("rb") as stream:
            toml_module.load(stream)

        emit_pass(path, "TOML")

    except Exception as exc:
        emit_error(path, str(exc))


class ReferenceParser(html.parser.HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.references = []
        self.base_href = None

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)

        if tag == "base" and attributes.get("href"):
            if self.base_href is None:
                self.base_href = attributes["href"]

        for attribute in ("href", "src", "poster"):
            value = attributes.get(attribute)

            if value:
                self.references.append(value)

        srcset = attributes.get("srcset")

        if srcset:
            for item in srcset.split(","):
                candidate = item.strip().split()

                if candidate:
                    self.references.append(candidate[0])


def validate_html(path: Path) -> None:
    try:
        source = path.read_text(encoding="utf-8")

        if len(source.encode("utf-8")) > 10 * 1024 * 1024:
            raise ValueError("HTML file exceeds 10 MB validation limit.")

        parser = ReferenceParser()
        parser.feed(source)
        parser.close()

    except (OSError, UnicodeError, ValueError) as exc:
        emit_error(path, f"Cannot parse HTML: {exc}")
        return

    document_url = path.relative_to(root).as_posix()

    base_url = document_url

    if parser.base_href:
        base_url = urllib.parse.urljoin(
            document_url,
            parser.base_href,
        )

    for reference in parser.references:
        reference = reference.strip()

        if not reference:
            continue

        resolved_url = urllib.parse.urljoin(
            base_url,
            reference,
        )

        parsed = urllib.parse.urlsplit(resolved_url)

        if parsed.scheme or parsed.netloc:
            continue

        if not parsed.path:
            continue

        decoded = urllib.parse.unquote(parsed.path)

        target = (root / decoded.lstrip("/")).resolve(strict=False)

        try:
            target.relative_to(root)
        except ValueError:
            emit_error(
                path,
                f"Local reference escapes repository: {reference}",
            )
            continue

        if has_symlink_component(target):
            emit_error(
                path,
                f"Local reference contains a symbolic link: {reference}",
            )
            continue

        if not target.exists():
            emit_error(
                path,
                f"Missing local reference: {reference}",
            )

    emit_pass(path, "HTML references")


discover()

yaml_module = None

try:
    import yaml as yaml_module
except ImportError:
    pass

toml_module = None

try:
    import tomllib as toml_module
except ImportError:
    try:
        import tomli as toml_module
    except ImportError:
        pass

for path in files:
    checked += 1
    suffix = path.suffix.lower()

    if suffix == ".json":
        validate_json(path)

    elif suffix == ".py":
        validate_python(path)

    elif suffix in {".yaml", ".yml"}:
        if yaml_module is None:
            warnings.append("PyYAML unavailable; YAML files were not validated.")
        else:
            validate_yaml(path, yaml_module)

    elif suffix == ".toml":
        if toml_module is None:
            warnings.append(
                "TOML parser unavailable; TOML files were not validated."
            )
        else:
            validate_toml(path, toml_module)

    elif suffix == ".html" and check_references:
        validate_html(path)

print(f"Static files discovered: {checked}")
print(f"Static validation errors: {len(errors)}")

if warnings:
    for message in sorted(set(warnings)):
        print(f"[WARN] {message}", file=sys.stderr)

if truncated:
    print(
        f"[WARN] Maximum file limit reached ({max_files}); "
        "the static scan is incomplete.",
        file=sys.stderr,
    )

if errors or truncated:
    sys.exit(1)

sys.exit(0)
PY
    then
        report_pass "Static source validation completed."
    else
        report_fail "Static source validation failed or was incomplete."
    fi
}

# ------------------------------------------------------------------------------
# PACKAGE MANIFEST VALIDATION
# ------------------------------------------------------------------------------

check_package_manifest() {
    info "Checking package.json and package-lock.json."

    if [[ ! -f "$ROOT_DIR/package.json" ||
          -L "$ROOT_DIR/package.json" ]]; then
        report_fail "package.json is missing or unsafe."
        return 0
    fi

    if ! has node; then
        report_skip "Package manifest checks require Node.js."
        return 0
    fi

    if node --input-type=module - "$ROOT_DIR" <<'NODE'
import fs from "node:fs";
import path from "node:path";

const root = process.argv[2];

const manifestPath = path.join(root, "package.json");
const lockPath = path.join(root, "package-lock.json");

function readJson(filePath) {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

try {
    const pkg = readJson(manifestPath);

    if (!pkg || typeof pkg !== "object" || Array.isArray(pkg)) {
        throw new Error("package.json must contain a JSON object.");
    }

    if (typeof pkg.name !== "string" || !pkg.name.trim()) {
        throw new Error("package.json must contain a valid name.");
    }

    if (pkg.version !== undefined && typeof pkg.version !== "string") {
        throw new Error("package.version must be a string.");
    }

    if (
        pkg.scripts !== undefined &&
        (
            typeof pkg.scripts !== "object" ||
            pkg.scripts === null ||
            Array.isArray(pkg.scripts)
        )
    ) {
        throw new Error("package.scripts must be an object.");
    }

    if (
        pkg.dependencies !== undefined &&
        (
            typeof pkg.dependencies !== "object" ||
            pkg.dependencies === null ||
            Array.isArray(pkg.dependencies)
        )
    ) {
        throw new Error("package.dependencies must be an object.");
    }

    if (
        pkg.devDependencies !== undefined &&
        (
            typeof pkg.devDependencies !== "object" ||
            pkg.devDependencies === null ||
            Array.isArray(pkg.devDependencies)
        )
    ) {
        throw new Error("package.devDependencies must be an object.");
    }

    if (fs.existsSync(lockPath)) {
        const lock = readJson(lockPath);

        if (
            !lock ||
            typeof lock !== "object" ||
            Array.isArray(lock)
        ) {
            throw new Error("package-lock.json must contain an object.");
        }

        if (lock.lockfileVersion === undefined) {
            throw new Error("package-lock.json has no lockfileVersion.");
        }

        if (
            lock.name &&
            pkg.name &&
            lock.name !== pkg.name
        ) {
            throw new Error(
                `Package name mismatch: ${pkg.name} vs ${lock.name}`
            );
        }

        const lockRoot = lock.packages?.[""];

        if (lockRoot?.version && pkg.version &&
            lockRoot.version !== pkg.version) {
            throw new Error(
                `Package version mismatch: ${pkg.version} vs ${lockRoot.version}`
            );
        }
    }

    console.log("Package name:", pkg.name);
    console.log("Package version:", pkg.version || "unspecified");
    console.log("Node engine:", pkg.engines?.node || "unspecified");
    console.log("npm engine:", pkg.engines?.npm || "unspecified");
    console.log("Scripts:", Object.keys(pkg.scripts || {}).length);
    console.log(
        "Package lock:",
        fs.existsSync(lockPath) ? "present" : "missing"
    );

} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
}
NODE
    then
        report_pass "Package manifest structure is valid."
    else
        report_fail "Package manifest validation failed."
    fi
}

# ------------------------------------------------------------------------------
# JAVASCRIPT SYNTAX
# ------------------------------------------------------------------------------

check_javascript_files() {
    info "Checking JavaScript syntax."

    if ! has node; then
        report_skip "JavaScript syntax validation requires Node.js."
        return 0
    fi

    local found=0
    local errors=0
    local count=0
    local file

    while IFS= read -r -d '' file; do
        found=1
        count=$((count + 1))

        if (( count > MAX_FILES )); then
            report_warn "JavaScript file limit reached; scan incomplete."
            break
        fi

        if node --check "$file" >/dev/null 2>&1; then
            emit "[PASS] JavaScript syntax: ${file#"$ROOT_DIR"/}"
        else
            errors=$((errors + 1))
            printf '[FAIL] JavaScript syntax: %s\n' \
                "${file#"$ROOT_DIR"/}" >&2
        fi

    done < <(
        find "$ROOT_DIR" \
            -type d \( \
                -name .git -o \
                -name node_modules -o \
                -name .venv -o \
                -name venv -o \
                -name __pycache__ -o \
                -name dist -o \
                -name build -o \
                -name coverage -o \
                -name repository-reports \
            \) -prune -o \
            -type f \( \
                -name '*.js' -o \
                -name '*.cjs' -o \
                -name '*.mjs' \
            \) -print0
    )

    if (( found == 0 )); then
        report_skip "No JavaScript files found."
    elif (( errors == 0 )); then
        report_pass "JavaScript syntax validation completed."
    else
        report_fail "JavaScript syntax errors: $errors"
    fi
}

# ------------------------------------------------------------------------------
# SHELL SYNTAX AND SHELLCHECK
# ------------------------------------------------------------------------------

check_shell_files() {
    info "Checking shell script syntax."

    if ! has bash; then
        report_skip "Bash is unavailable."
        return 0
    fi

    local found=0
    local errors=0
    local count=0
    local file

    while IFS= read -r -d '' file; do
        found=1
        count=$((count + 1))

        if (( count > MAX_FILES )); then
            report_warn "Shell file limit reached; syntax scan incomplete."
            break
        fi

        if bash -n "$file"; then
            emit "[PASS] Shell syntax: ${file#"$ROOT_DIR"/}"
        else
            errors=$((errors + 1))
            printf '[FAIL] Shell syntax: %s\n' \
                "${file#"$ROOT_DIR"/}" >&2
        fi

    done < <(
        find "$ROOT_DIR" \
            -type d \( \
                -name .git -o \
                -name node_modules -o \
                -name .venv -o \
                -name venv -o \
                -name __pycache__ -o \
                -name dist -o \
                -name build -o \
                -name repository-reports \
            \) -prune -o \
            -type f \( \
                -name '*.sh' -o \
                -name '*.bash' \
            \) -print0
    )

    if (( found == 0 )); then
        report_skip "No shell scripts found."
    elif (( errors == 0 )); then
        report_pass "Shell syntax validation completed."
    else
        report_fail "Shell syntax errors: $errors"
    fi

    if ! has shellcheck; then
        report_skip "ShellCheck is not installed."
        return 0
    fi

    local shellcheck_errors=0
    local shellcheck_count=0

    while IFS= read -r -d '' file; do
        shellcheck_count=$((shellcheck_count + 1))

        if (( shellcheck_count > MAX_FILES )); then
            report_warn "ShellCheck file limit reached."
            break
        fi

        if ! shellcheck "$file"; then
            shellcheck_errors=$((shellcheck_errors + 1))
        fi

    done < <(
        find "$ROOT_DIR" \
            -type d \( \
                -name .git -o \
                -name node_modules -o \
                -name .venv -o \
                -name venv -o \
                -name __pycache__ -o \
                -name dist -o \
                -name build -o \
                -name repository-reports \
            \) -prune -o \
            -type f \( \
                -name '*.sh' -o \
                -name '*.bash' \
            \) -print0
    )

    if (( shellcheck_errors == 0 )); then
        report_pass "ShellCheck completed without reported issues."
    else
        report_warn "ShellCheck reported issues in $shellcheck_errors files."
    fi
}

# ------------------------------------------------------------------------------
# ENVIRONMENT FILE SAFETY
# ------------------------------------------------------------------------------

check_environment_files() {
    info "Checking environment-file safety."

    local env_file
    local tracked

    for env_file in \
        ".env" \
        ".env.local" \
        ".env.development" \
        ".env.production" \
        ".env.test"
    do
        if [[ -L "$ROOT_DIR/$env_file" ]]; then
            report_fail "Environment file is a symbolic link: $env_file"

        elif [[ -f "$ROOT_DIR/$env_file" ]]; then
            report_warn \
                "Environment file exists; contents not inspected: $env_file"

            if has git &&
               git -C "$ROOT_DIR" rev-parse --is-inside-work-tree \
                   >/dev/null 2>&1; then

                if git -C "$ROOT_DIR" ls-files --error-unmatch \
                    -- "$env_file" >/dev/null 2>&1; then
                    report_fail \
                        "Environment file is tracked by Git: $env_file"
                fi
            fi
        fi
    done

    if [[ -f "$ROOT_DIR/.env.example" &&
          ! -L "$ROOT_DIR/.env.example" ]]; then
        report_pass ".env.example exists."
    else
        report_warn ".env.example is missing or unsafe."
    fi

    if [[ -f "$ROOT_DIR/.gitignore" &&
          ! -L "$ROOT_DIR/.gitignore" ]]; then

        if grep -Eq \
            '(^|/)\.env([./*]|$)|^\.env$' \
            "$ROOT_DIR/.gitignore"; then
            report_pass ".gitignore contains an environment-file ignore rule."
        else
            report_warn ".gitignore may not exclude environment files."
        fi
    else
        report_warn ".gitignore is missing or unsafe."
    fi
}

# ------------------------------------------------------------------------------
# GIT VERIFICATION
# ------------------------------------------------------------------------------

check_git() {
    if [[ "$CHECK_GIT" != true ]]; then
        report_skip "Git checks disabled."
        return 0
    fi

    info "Checking Git repository."

    if ! has git; then
        report_skip "Git is unavailable."
        return 0
    fi

    if ! git -C "$ROOT_DIR" rev-parse \
        --is-inside-work-tree >/dev/null 2>&1; then
        report_warn "Directory is not a Git repository."
        return 0
    fi

    report_pass "Git repository detected."

    local branch

    if branch="$(
        git -C "$ROOT_DIR" branch --show-current 2>/dev/null
    )"; then
        if [[ -n "$branch" ]]; then
            report_pass "Current branch: $branch"
        else
            report_warn "Git is in detached HEAD state."
        fi
    else
        report_warn "Unable to inspect current Git branch."
    fi

    if git -C "$ROOT_DIR" config --local --get user.name \
        >/dev/null 2>&1; then
        report_pass "Local Git author name is configured."
    else
        report_warn "Local Git author name is not configured."
    fi

    if git -C "$ROOT_DIR" config --local --get user.email \
        >/dev/null 2>&1; then
        report_pass "Local Git author email is configured."
    else
        report_warn "Local Git author email is not configured."
    fi

    if git -C "$ROOT_DIR" remote get-url origin \
        >/dev/null 2>&1; then
        report_pass "Origin remote is configured; URL hidden."
    else
        report_warn "No origin remote is configured."
    fi

    if git -C "$ROOT_DIR" diff --quiet &&
       git -C "$ROOT_DIR" diff --cached --quiet; then
        report_pass "Tracked Git working tree is clean."
    else
        report_warn "Tracked Git working tree contains changes."
    fi

    if [[ -n "$(
        git -C "$ROOT_DIR" ls-files \
            --others --exclude-standard
    )" ]]; then
        report_warn "Untracked files are present."
    else
        report_pass "No untracked files detected."
    fi
}

# ------------------------------------------------------------------------------
# FINAL REPORT
# ------------------------------------------------------------------------------

show_report() {
    local effective_failures="$FAILED"

    if [[ "$STRICT" == true ]]; then
        effective_failures=$((effective_failures + WARNINGS))
    fi

    if [[ "$JSON_OUTPUT" == true ]]; then

        if ! has python3; then
            printf '[ERROR] --json requires Python 3.\n' >&2
            return 2
        fi

        python3 - \
            "$PASSED" \
            "$FAILED" \
            "$WARNINGS" \
            "$SKIPPED" \
            "$STRICT" \
            "$VERSION" \
            "${RESULTS[@]}" <<'PY'
import json
import sys

passed, failed, warnings, skipped = map(int, sys.argv[1:5])
strict = sys.argv[5] == "true"
version = sys.argv[6]

results = []

for item in sys.argv[7:]:
    status, separator, message = item.partition("|")

    if not separator:
        continue

    results.append({
        "status": status,
        "message": message,
    })

effective_failures = failed + (warnings if strict else 0)

report = {
    "project": "MedOrbits",
    "verification_version": version,
    "read_only": True,
    "strict": strict,
    "summary": {
        "passed": passed,
        "failed": failed,
        "warnings": warnings,
        "skipped": skipped,
        "effective_failures": effective_failures,
    },
    "results": results,
    "success": effective_failures == 0,
}

print(json.dumps(report, indent=2, ensure_ascii=False))
PY

    else
        printf '\n'
        printf '%s\n' "============================================================"
        printf '%s\n' "MEDORBITS REPOSITORY VERIFICATION REPORT"
        printf '%s\n' "============================================================"

        printf 'Version:  %s\n' "$VERSION"
        printf 'Passed:   %s\n' "$PASSED"
        printf 'Failed:   %s\n' "$FAILED"
        printf 'Warnings: %s\n' "$WARNINGS"
        printf 'Skipped:  %s\n' "$SKIPPED"
        printf 'Strict:   %s\n' "$STRICT"

        printf '\nDetailed results:\n'

        local item

        for item in "${RESULTS[@]}"; do
            printf '  %s\n' "$item"
        done

        printf '%s\n' "============================================================"

        if (( effective_failures > 0 )); then
            printf '[FAIL] Repository verification did not pass.\n' >&2
        else
            printf '[PASS] Repository verification completed successfully.\n'
        fi
    fi

    if (( effective_failures > 0 )); then
        return 1
    fi

    return 0
}

# ------------------------------------------------------------------------------
# MAIN
# ------------------------------------------------------------------------------

main() {
    parse_arguments "$@"
    check_root

    info "MedOrbits Independent Repository Verification v${VERSION}"
    info "Repository: ${ROOT_DIR}"
    info "Mode: read-only"
    info "Maximum static files: ${MAX_FILES}"

    check_environment
    check_structure
    check_package_manifest
    check_static_sources
    check_javascript_files
    check_shell_files
    check_environment_files
    check_git

    show_report
}

main "$@"
