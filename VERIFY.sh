
#!/usr/bin/env bash
# ==============================================================================
# MedOrbits -- Repository Verification Runner
# File: /VERIFY.sh
# Version: 1.1.0
#
# Runtime:
#   Bash 4+
#   Python 3.10+
#   Node.js 20+ (optional unless --strict)
#
# Usage:
#   bash VERIFY.sh
#   bash VERIFY.sh --strict
#   bash VERIFY.sh --help
#
# Safety:
#   - Read-only repository verification.
#   - No dependency installation.
#   - No application scripts are executed.
#   - JavaScript is checked using Node.js --check only.
#   - Python files are parsed using ast.parse only.
#   - No file deletion, overwriting, commits, pushes, or deployments.
# ==============================================================================

set -Eeuo pipefail
IFS=$'\n\t'
umask 077

readonly ROOT="$(
    cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P
)"

readonly MAX_FILES=100000
readonly MAX_FILE_BYTES=20971520

STRICT=0
PASS=0
FAIL=0
WARN=0

log()  { printf '[VERIFY] %s\n' "$*"; }
pass() { ((PASS += 1)); log "PASS: $*"; }
fail() { ((FAIL += 1)); log "FAIL: $*" >&2; }
warn() { ((WARN += 1)); log "WARN: $*" >&2; }

usage() {
    cat <<'HELP'
MedOrbits Repository Verification

Usage:
  bash VERIFY.sh [--strict] [--help]

Options:
  --strict   Treat unavailable optional tools and missing expected files
             as failures.
  --help     Display this help.

Checks:
  - Git repository and whitespace status
  - Unresolved Git index conflicts
  - Python syntax
  - JSON syntax
  - HTML local references
  - JavaScript and CommonJS/ES module syntax
  - Required project files
  - File scanning limits and traversal errors

Safety:
  - Does not install dependencies.
  - Does not execute application scripts.
  - Does not modify repository files.
HELP
}

while (($#)); do
    case "$1" in
        --strict)
            STRICT=1
            ;;
        --help|-h)
            usage
            exit 0
            ;;
        *)
            printf 'Unknown argument: %s\n' "$1" >&2
            usage >&2
            exit 2
            ;;
    esac
    shift
done

if ! command -v python3 >/dev/null 2>&1; then
    printf 'Python 3 is required.\n' >&2
    exit 2
fi

cd -- "$ROOT"

log "Repository: $ROOT"
log "Strict mode: $STRICT"

# ------------------------------------------------------------------------------
# 1. Verify this shell script's syntax
# ------------------------------------------------------------------------------

if bash -n "$ROOT/VERIFY.sh"; then
    pass "VERIFY.sh Bash syntax"
else
    fail "VERIFY.sh Bash syntax"
fi

# ------------------------------------------------------------------------------
# 2. Git repository checks
# ------------------------------------------------------------------------------

if command -v git >/dev/null 2>&1 &&
   git -C "$ROOT" rev-parse --is-inside-work-tree >/dev/null 2>&1; then

    pass "Git repository detected"

    if git -C "$ROOT" diff --check; then
        pass "Git whitespace and conflict-marker checks"
    else
        fail "Git diff --check"
    fi

    if [[ -n "$(git -C "$ROOT" ls-files -u)" ]]; then
        fail "Unresolved Git index conflicts exist"
    else
        pass "No unresolved Git index conflicts"
    fi

else
    warn "Git repository not detected"

    if ((STRICT == 1)); then
        fail "Git is required in strict mode"
    fi
fi

# ------------------------------------------------------------------------------
# 3. Python, JSON, and HTML verification
# ------------------------------------------------------------------------------

if python3 - "$ROOT" "$MAX_FILES" "$MAX_FILE_BYTES" <<'PY'
import json
import os
import sys
import ast

from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit

root = Path(sys.argv[1]).resolve()
max_files = int(sys.argv[2])
max_file_bytes = int(sys.argv[3])

excluded = {
    ".git",
    ".venv",
    "venv",
    "env",
    "node_modules",
    "__pycache__",
    "dist",
    "build",
    "coverage",
    "vendor",
    ".next",
    ".nuxt",
    ".cache",
    ".turbo",
    ".output",
    "storage",
    "uploads",
}

python_errors = []
json_errors = []
html_errors = []
scan_errors = []

python_count = 0
json_count = 0
html_count = 0
files_seen = 0
oversized_files = 0
truncated = False


class HTMLLinks(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.references = []

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)

        for key in ("href", "src", "poster"):
            value = attributes.get(key)

            if value:
                self.references.append(value.strip())

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)


def reject_json_constant(value):
    raise ValueError(f"Non-standard JSON constant: {value}")


def on_walk_error(error):
    scan_errors.append(str(error))


def walk_files():
    global files_seen, truncated

    for directory, dirs, names in os.walk(
        root,
        followlinks=False,
        onerror=on_walk_error,
    ):
        base = Path(directory)

        dirs[:] = [
            name
            for name in dirs
            if name not in excluded
            and not (base / name).is_symlink()
        ]

        for name in sorted(names):
            path = base / name

            if path.is_symlink():
                continue

            if not path.is_file():
                continue

            files_seen += 1

            if files_seen > max_files:
                truncated = True
                return

            yield path


def check_html_reference(page, raw):
    if not raw or raw.startswith("#"):
        return

    parts = urlsplit(raw)

    # Ignore external URLs, email addresses, data URLs, and protocol-relative
    # URLs. Only local repository references are checked.
    if parts.scheme or parts.netloc or raw.startswith("//"):
        return

    decoded_path = unquote(parts.path)

    if not decoded_path:
        return

    if decoded_path.startswith("/"):
        target = root / decoded_path.lstrip("/")
    else:
        target = page.parent / decoded_path

    try:
        resolved = target.resolve(strict=False)
        resolved.relative_to(root)
    except (ValueError, OSError):
        html_errors.append(
            f"{page.relative_to(root)} -> reference escapes repository: {raw}"
        )
        return

    if resolved.is_dir():
        resolved = resolved / "index.html"

    if not resolved.is_file():
        html_errors.append(
            f"{page.relative_to(root)} -> missing reference: {raw}"
        )


for path in walk_files():
    suffix = path.suffix.lower()

    if suffix not in {".py", ".json", ".html", ".htm"}:
        continue

    try:
        size = path.stat().st_size

        if size > max_file_bytes:
            oversized_files += 1
            scan_errors.append(
                f"{path.relative_to(root)}: exceeds "
                f"{max_file_bytes} byte scan limit"
            )
            continue

        if suffix == ".py":
            python_count += 1

            source = path.read_bytes()

            ast.parse(
                source,
                filename=str(path.relative_to(root)),
            )

        elif suffix == ".json":
            json_count += 1

            with path.open(
                "r",
                encoding="utf-8-sig",
            ) as stream:
                json.load(
                    stream,
                    parse_constant=reject_json_constant,
                )

        elif suffix in {".html", ".htm"}:
            html_count += 1

            parser = HTMLLinks()

            parser.feed(
                path.read_text(
                    encoding="utf-8-sig",
                    errors="strict",
                )
            )

            parser.close()

            for reference in parser.references:
                check_html_reference(path, reference)

    except (
        OSError,
        SyntaxError,
        UnicodeError,
        ValueError,
        RecursionError,
    ) as exc:
        message = f"{path.relative_to(root)}: {exc}"

        if suffix == ".py":
            python_errors.append(message)
        elif suffix == ".json":
            json_errors.append(message)
        elif suffix in {".html", ".htm"}:
            html_errors.append(message)


print()
print("PYTHON VERIFICATION")
print(f"Files checked: {python_count}")

for item in python_errors:
    print("ERROR:", item)

print("Result:", "PASS" if not python_errors else "FAIL")

print()
print("JSON VERIFICATION")
print(f"Files checked: {json_count}")

for item in json_errors:
    print("ERROR:", item)

print("Result:", "PASS" if not json_errors else "FAIL")

print()
print("HTML REFERENCE VERIFICATION")
print(f"Pages checked: {html_count}")

for item in html_errors[:100]:
    print("ERROR:", item)

if len(html_errors) > 100:
    print(f"... {len(html_errors) - 100} additional errors")

print("Result:", "PASS" if not html_errors else "FAIL")

print()
print("SCAN LIMITS")
print(f"Files visited: {min(files_seen, max_files)}")
print(f"Oversized files skipped: {oversized_files}")

for item in scan_errors[:100]:
    print("SCAN WARNING:", item)

if len(scan_errors) > 100:
    print(f"... {len(scan_errors) - 100} additional scan warnings")

if truncated:
    print("SCAN INCOMPLETE: maximum file count reached")

if scan_errors or truncated:
    print("Result: INCOMPLETE")
else:
    print("Result: COMPLETE")

failed = bool(
    python_errors
    or json_errors
    or html_errors
    or scan_errors
    or truncated
)

sys.exit(1 if failed else 0)

PY
then
    pass "Python, JSON, HTML, and repository scan checks"
else
    fail "Python, JSON, HTML, or repository scan checks"
fi

# ------------------------------------------------------------------------------
# 4. JavaScript and ES module syntax
# ------------------------------------------------------------------------------

if command -v node >/dev/null 2>&1; then

    if node - "$ROOT" "$MAX_FILES" "$MAX_FILE_BYTES" <<'JS'
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(process.argv[2]);
const maxFiles = Number(process.argv[3]);
const maxFileBytes = Number(process.argv[4]);

const excluded = new Set([
  ".git",
  ".venv",
  "venv",
  "env",
  "node_modules",
  "__pycache__",
  "dist",
  "build",
  "coverage",
  "vendor",
  ".next",
  ".nuxt",
  ".cache",
  ".turbo",
  ".output",
  "storage",
  "uploads"
]);

const extensions = new Set([
  ".js",
  ".mjs",
  ".cjs"
]);

const errors = [];
let checked = 0;
let visited = 0;
let oversized = 0;
let truncated = false;

function relative(file) {
  return path.relative(root, file);
}

function walk(directory) {
  if (truncated) return;

  let entries;

  try {
    entries = fs.readdirSync(directory, {
      withFileTypes: true
    });
  } catch (error) {
    errors.push(`${relative(directory)}: ${error.message}`);
    return;
  }

  entries.sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    if (truncated) return;

    if (entry.isSymbolicLink()) continue;

    if (entry.isDirectory() && excluded.has(entry.name)) {
      continue;
    }

    const full = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      walk(full);
      continue;
    }

    if (!entry.isFile()) continue;

    visited++;

    if (visited > maxFiles) {
      truncated = true;
      return;
    }

    if (!extensions.has(path.extname(entry.name))) {
      continue;
    }

    let size;

    try {
      size = fs.statSync(full).size;
    } catch (error) {
      errors.push(`${relative(full)}: ${error.message}`);
      continue;
    }

    if (size > maxFileBytes) {
      oversized++;
      errors.push(
        `${relative(full)}: exceeds ${maxFileBytes} byte scan limit`
      );
      continue;
    }

    // Node's syntax checker parses the file without executing it.
    // It supports CommonJS and ES modules using their actual file context.
    const result = spawnSync(
      process.execPath,
      ["--check", full],
      {
        cwd: root,
        encoding: "utf8",
        timeout: 15000,
        maxBuffer: 1024 * 1024,
        windowsHide: true
      }
    );

    checked++;

    if (result.error) {
      errors.push(
        `${relative(full)}: ${result.error.message}`
      );
      continue;
    }

    if (result.status !== 0) {
      errors.push(
        `${relative(full)}:\n${result.stderr || result.stdout || "Syntax check failed"}`
      );
    }
  }
}

walk(root);

console.log();
console.log("JAVASCRIPT VERIFICATION");
console.log(`Files checked: ${checked}`);
console.log(`Oversized files skipped: ${oversized}`);

for (const error of errors.slice(0, 100)) {
  console.error("JS ERROR:", error);
}

if (errors.length > 100) {
  console.error(
    `... ${errors.length - 100} additional JavaScript errors`
  );
}

if (truncated) {
  console.error("JavaScript scan incomplete: maximum file count reached");
}

console.log(
  "Result:",
  errors.length === 0 && !truncated ? "PASS" : "FAIL"
);

process.exitCode = errors.length || truncated ? 1 : 0;
JS
    then
        pass "JavaScript, CommonJS, and ES module syntax"
    else
        fail "JavaScript syntax or scan checks"
    fi

else
    warn "Node.js unavailable; JavaScript syntax not checked"

    if ((STRICT == 1)); then
        fail "Node.js is required in strict mode"
    fi
fi

# ------------------------------------------------------------------------------
# 5. Required project files
# ------------------------------------------------------------------------------

required_files=(
    "index.html"
    "package.json"
)

for required in "${required_files[@]}"; do
    if [[ -f "$ROOT/$required" && ! -L "$ROOT/$required" ]]; then
        pass "Required file exists: $required"
    else
        warn "Expected file missing or invalid: $required"

        if ((STRICT == 1)); then
            fail "Required file missing: $required"
        fi
    fi
done

# ------------------------------------------------------------------------------
# 6. Package manifest validation
# ------------------------------------------------------------------------------

if [[ -f "$ROOT/package.json" && ! -L "$ROOT/package.json" ]]; then

    if python3 - "$ROOT/package.json" <<'PY'
import json
import sys

from pathlib import Path

path = Path(sys.argv[1])

try:
    with path.open("r", encoding="utf-8") as stream:
        package = json.load(stream)

    if not isinstance(package, dict):
        raise ValueError("package.json must contain a JSON object")

    if not isinstance(package.get("name"), str):
        raise ValueError("package.json is missing a valid name")

    if not isinstance(package.get("version"), str):
        raise ValueError("package.json is missing a valid version")

except (OSError, ValueError, UnicodeError) as exc:
    print(f"Package validation failed: {exc}", file=sys.stderr)
    sys.exit(1)

print("Package manifest structure is valid.")
PY
    then
        pass "Package manifest structure"
    else
        fail "Package manifest structure"
    fi
fi

# ------------------------------------------------------------------------------
# 7. Final report
# ------------------------------------------------------------------------------

printf '\n'
log "============================================================"
log "MedOrbits Repository Verification Summary"
log "============================================================"

log "PASS: $PASS"
log "FAIL: $FAIL"
log "WARN: $WARN"

if ((FAIL > 0)); then
    log "RESULT: FAILED"
    exit 1
fi

if ((WARN > 0)); then
    log "RESULT: PASSED WITH WARNINGS"
else
    log "RESULT: ALL CHECKS PASSED"
fi

exit 0
