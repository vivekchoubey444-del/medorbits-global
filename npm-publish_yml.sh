
#!/usr/bin/env bash

# =============================================================================
# MEDORBITS - NPM PUBLISH WORKFLOW VALIDATOR
# File: npm-publish_yml.sh
# Revision: 3.1.0
# Project version: 3.0.0
# Requirements: Bash 4+, Node.js (optional), Python 3 (optional)
#
# Purpose:
#   Read-only validation of npm package metadata and GitHub Actions
#   npm publishing workflow configuration.
#
# Safety:
#   - Does not install packages.
#   - Does not publish packages.
#   - Does not access npm credentials.
#   - Does not modify repository files.
# =============================================================================

set -Eeuo pipefail

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

PASS=0
FAIL=0
WARN=0

WORKFLOW=""

GREEN=$'\033[0;32m'
RED=$'\033[0;31m'
YELLOW=$'\033[1;33m'
BLUE=$'\033[0;34m'
RESET=$'\033[0m'

pass() {
    printf '%sPASS%s %s\n' "$GREEN" "$RESET" "$1"
    PASS=$((PASS + 1))
}

fail() {
    printf '%sFAIL%s %s\n' "$RED" "$RESET" "$1"
    FAIL=$((FAIL + 1))
}

warn() {
    printf '%sWARN%s %s\n' "$YELLOW" "$RESET" "$1"
    WARN=$((WARN + 1))
}

info() {
    printf '%sINFO%s %s\n' "$BLUE" "$RESET" "$1"
}

section() {
    printf '\n%s\n' "--------------------------------------------------"
    printf '%s\n' "$1"
    printf '%s\n' "--------------------------------------------------"
}

echo "=================================================="
echo "       MEDORBITS NPM PUBLISH VALIDATION"
echo "=================================================="
echo "Repository: $ROOT_DIR"
echo "Revision:   3.1.0"
echo "Mode:       READ ONLY"
echo

# -----------------------------------------------------------------------------
# 01. Locate workflow
# -----------------------------------------------------------------------------

section "01. WORKFLOW DISCOVERY"

if [[ -f ".github/workflows/npm-publish.yml" ]]; then
    WORKFLOW=".github/workflows/npm-publish.yml"
elif [[ -f ".github/workflows/npm-publish.yaml" ]]; then
    WORKFLOW=".github/workflows/npm-publish.yaml"
else
    fail "NPM publishing workflow not found"
    info "Expected .github/workflows/npm-publish.yml or .yaml"
fi

if [[ -n "$WORKFLOW" ]]; then
    pass "Workflow found: $WORKFLOW"
fi

# -----------------------------------------------------------------------------
# 02. Check required tools
# -----------------------------------------------------------------------------

section "02. VALIDATION TOOLING"

if command -v node >/dev/null 2>&1; then
    pass "Node.js available: $(node --version)"
else
    warn "Node.js unavailable; package metadata checks will be limited"
fi

if command -v python3 >/dev/null 2>&1; then
    pass "Python available: $(python3 --version)"
else
    warn "Python unavailable; YAML parsing will be skipped"
fi

# -----------------------------------------------------------------------------
# 03. Validate package.json
# -----------------------------------------------------------------------------

section "03. PACKAGE METADATA"

if [[ ! -f "package.json" ]]; then
    fail "package.json missing"
elif ! command -v node >/dev/null 2>&1; then
    warn "Cannot validate package.json without Node.js"
else
    if node --input-type=module -e '
        import fs from "node:fs";

        let pkg;

        try {
            pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
        } catch (error) {
            console.error(`Invalid package.json: ${error.message}`);
            process.exit(1);
        }

        if (
            typeof pkg.name !== "string" ||
            !pkg.name.trim() ||
            typeof pkg.version !== "string" ||
            !pkg.version.trim()
        ) {
            console.error("Package name and version are required.");
            process.exit(1);
        }

        console.log(`Package: ${pkg.name}`);
        console.log(`Version: ${pkg.version}`);
    '; then
        pass "package.json is valid and has package metadata"
    else
        fail "package.json validation failed"
    fi

    if node --input-type=module -e '
        import fs from "node:fs";
        const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
        process.exit(pkg.private === true ? 0 : 1);
    '; then
        warn "Package is private; npm publishing is blocked while private=true"
    else
        pass "Package is not marked private"
    fi

    if node --input-type=module -e '
        import fs from "node:fs";
        const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
        process.exit(
            typeof pkg.publishConfig?.registry === "string" &&
            pkg.publishConfig.registry.includes("npmjs.org") ? 0 : 1
        );
    '; then
        pass "npm registry is configured in publishConfig"
    else
        info "No npmjs.org publishConfig registry found"
    fi
fi

# -----------------------------------------------------------------------------
# 04. Validate package lock
# -----------------------------------------------------------------------------

section "04. PACKAGE LOCK"

if [[ -f "package-lock.json" ]]; then
    if command -v node >/dev/null 2>&1; then
        if node --input-type=module -e '
            import fs from "node:fs";
            const lock = JSON.parse(
                fs.readFileSync("package-lock.json", "utf8")
            );

            if (
                !Number.isInteger(lock.lockfileVersion) ||
                lock.lockfileVersion < 1
            ) {
                throw new Error("Invalid lockfileVersion");
            }
        ' >/dev/null 2>&1; then
            pass "package-lock.json is valid JSON with a lockfile version"
        else
            fail "package-lock.json is invalid or incomplete"
        fi
    else
        warn "Cannot validate package-lock.json without Node.js"
    fi
else
    warn "package-lock.json not found"
fi

# -----------------------------------------------------------------------------
# 05. Validate workflow YAML
# -----------------------------------------------------------------------------

section "05. WORKFLOW YAML"

if [[ -n "$WORKFLOW" ]]; then
    if ! command -v python3 >/dev/null 2>&1; then
        warn "Python unavailable; YAML syntax validation skipped"
    elif ! python3 -c "import yaml" >/dev/null 2>&1; then
        warn "PyYAML is not installed; YAML syntax validation skipped"
        info "Install PyYAML separately if YAML parsing is required"
    else
        if python3 - "$WORKFLOW" <<'PY'
import sys
import yaml

path = sys.argv[1]

class UniqueLoader(yaml.SafeLoader):
    pass

def construct_mapping(loader, node, deep=False):
    mapping = {}

    for key_node, value_node in node.value:
        key = loader.construct_object(key_node, deep=deep)

        try:
            duplicate = key in mapping
        except TypeError as exc:
            raise yaml.constructor.ConstructorError(
                "while constructing a mapping",
                node.start_mark,
                f"unhashable mapping key: {key!r}",
                key_node.start_mark,
            ) from exc

        if duplicate:
            raise yaml.constructor.ConstructorError(
                "while constructing a mapping",
                node.start_mark,
                f"duplicate key {key!r}",
                key_node.start_mark,
            )

        mapping[key] = loader.construct_object(value_node, deep=deep)

    return mapping

UniqueLoader.add_constructor(
    yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG,
    construct_mapping,
)

try:
    with open(path, encoding="utf-8") as file:
        documents = list(yaml.load_all(file, Loader=UniqueLoader))

    if not documents or not isinstance(documents[0], dict):
        raise ValueError("Workflow must contain a YAML mapping")

except (yaml.YAMLError, OSError, ValueError) as error:
    print(f"YAML validation error: {error}", file=sys.stderr)
    sys.exit(1)
PY
        then
            pass "Workflow YAML syntax and duplicate-key validation passed"
        else
            fail "Workflow YAML validation failed"
        fi
    fi
fi

# -----------------------------------------------------------------------------
# 06. Inspect workflow configuration
# -----------------------------------------------------------------------------

section "06. PUBLISH WORKFLOW CONFIGURATION"

if [[ -n "$WORKFLOW" ]]; then

    if grep -Eq '^[[:space:]]*uses:[[:space:]]*actions/setup-node@' "$WORKFLOW"; then
        pass "Node.js setup action detected"
    else
        fail "actions/setup-node action not detected"
    fi

    if grep -Eq '^[[:space:]]*run:.*npm publish|^[[:space:]]*run:.*npm publish' "$WORKFLOW"; then
        pass "npm publish command detected"
    elif grep -Eq '^[[:space:]]*run:.*npm[[:space:]]+publish' "$WORKFLOW"; then
        pass "npm publish command detected"
    else
        warn "Direct npm publish command not detected; inspect custom scripts/actions"
    fi

    if grep -Eq 'registry-url:[[:space:]]*https?://registry\.npmjs\.org' "$WORKFLOW"; then
        pass "npm registry URL detected"
    else
        warn "Explicit npm registry URL not detected"
    fi

    if grep -Eq 'NODE_AUTH_TOKEN|NPM_TOKEN|id-token:[[:space:]]*write' "$WORKFLOW"; then
        pass "Token or OIDC authentication configuration detected"
    else
        warn "No recognizable npm authentication configuration detected"
    fi

    if grep -Eq '^[[:space:]]*permissions:' "$WORKFLOW"; then
        pass "Explicit GitHub Actions permissions block detected"
    else
        warn "Explicit GitHub Actions permissions block not detected"
    fi

    if grep -Eq '^[[:space:]]*-[[:space:]]*contents:[[:space:]]*read|^[[:space:]]*contents:[[:space:]]*read' "$WORKFLOW"; then
        pass "Repository read permission detected"
    else
        warn "Explicit contents: read permission not detected"
    fi

    if grep -Eq 'npm ci' "$WORKFLOW"; then
        pass "npm ci dependency installation detected"
    else
        warn "npm ci not detected"
    fi

    if grep -Eq 'npm test|npm run test' "$WORKFLOW"; then
        pass "Test command detected"
    else
        warn "No test command detected"
    fi

    if grep -Eq '^[[:space:]]*on:' "$WORKFLOW"; then
        pass "Workflow trigger declaration detected"
    else
        warn "Workflow trigger declaration not detected by simple text inspection"
    fi
fi

# -----------------------------------------------------------------------------
# 07. Authentication checks
# -----------------------------------------------------------------------------

section "07. PUBLISH AUTHENTICATION"

if [[ -n "$WORKFLOW" ]]; then
    if grep -Eq 'secrets\.(NPM_TOKEN|NODE_AUTH_TOKEN)' "$WORKFLOW"; then
        pass "GitHub Actions npm secret reference detected"
    else
        warn "No GitHub Actions npm token secret reference detected"
    fi

    if grep -Eq 'id-token:[[:space:]]*write' "$WORKFLOW"; then
        pass "OIDC id-token write permission detected"
        info "Verify npm trusted publishing is configured for this repository"
    else
        info "OIDC trusted publishing is not configured or not detected"
    fi
fi

# -----------------------------------------------------------------------------
# 08. Final summary
# -----------------------------------------------------------------------------

section "08. VALIDATION SUMMARY"

printf '%sPassed:   %s%s\n' "$GREEN" "$PASS" "$RESET"
printf '%sFailed:   %s%s\n' "$RED" "$FAIL" "$RESET"
printf '%sWarnings: %s%s\n' "$YELLOW" "$WARN" "$RESET"

echo "=================================================="

if (( FAIL > 0 )); then
    printf '%sNPM PUBLISH VALIDATION FAILED%s\n' "$RED" "$RESET"
    exit 1
fi

if (( WARN > 0 )); then
    printf '%sVALIDATION COMPLETED WITH WARNINGS%s\n' "$YELLOW" "$RESET"
else
    printf '%sNPM PUBLISH VALIDATION PASSED%s\n' "$GREEN" "$RESET"
fi

exit 0
