
#!/usr/bin/env bash

# =============================================================================
# MEDORBITS - NPM PUBLISH WORKFLOW VALIDATOR
# File: /npm-publish_yml.sh
# Revision: 3.2.0
# Project version: 3.0.0
#
# Requirements:
#   - Bash 3.2+
#   - Node.js >= 22 (optional, for package validation)
#   - Python 3 (optional, for YAML validation)
#   - PyYAML (optional, must already be installed)
#
# Purpose:
#   Read-only validation of npm package metadata, package-lock.json,
#   and GitHub Actions npm publishing workflow configuration.
#
# Safety:
#   - Does not install packages.
#   - Does not publish packages.
#   - Does not read secret values or environment credentials.
#   - Does not modify repository files.
#   - Does not execute workflow commands.
#   - Does not access the network.
# =============================================================================

set -Eeuo pipefail

readonly SCRIPT_VERSION="3.2.0"
readonly EXPECTED_NODE_MAJOR=22
readonly MAX_FILE_SIZE=$((10 * 1024 * 1024))

PASS=0
FAIL=0
WARN=0
INFO=0

WORKFLOW=""
ROOT_DIR=""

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
    INFO=$((INFO + 1))
}

section() {
    printf '\n--------------------------------------------------\n'
    printf '%s\n' "$1"
    printf '%s\n' "--------------------------------------------------"
}

is_regular_non_symlink() {
    local path="$1"

    [[ -f "$path" && ! -L "$path" ]]
}

check_file_size() {
    local path="$1"
    local size

    size=$(wc -c < "$path" | tr -d '[:space:]')

    [[ "$size" =~ ^[0-9]+$ ]] || return 1
    (( size <= MAX_FILE_SIZE ))
}

# Resolve repository root without following a symlinked script.
if [[ -L "${BASH_SOURCE[0]}" ]]; then
    printf '%sERROR%s Script must not be a symbolic link.\n' "$RED" "$RESET"
    exit 2
fi

SCRIPT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
ROOT_DIR="$SCRIPT_DIR"

cd "$ROOT_DIR"

echo "=================================================="
echo "       MEDORBITS NPM PUBLISH VALIDATION"
echo "=================================================="
echo "Repository: $ROOT_DIR"
echo "Revision:   $SCRIPT_VERSION"
echo "Mode:       READ ONLY"
echo "Network:    DISABLED"
echo "Publishing: DISABLED"
echo

# -----------------------------------------------------------------------------
# 01. Workflow discovery
# -----------------------------------------------------------------------------

section "01. WORKFLOW DISCOVERY"

if is_regular_non_symlink ".github/workflows/npm-publish.yml"; then
    WORKFLOW=".github/workflows/npm-publish.yml"
elif is_regular_non_symlink ".github/workflows/npm-publish.yaml"; then
    WORKFLOW=".github/workflows/npm-publish.yaml"
else
    fail "No regular npm publishing workflow found"
    info "Expected .github/workflows/npm-publish.yml or .yaml"
fi

if [[ -n "$WORKFLOW" ]]; then
    if check_file_size "$WORKFLOW"; then
        pass "Workflow found: $WORKFLOW"
    else
        fail "Workflow exceeds the 10 MiB validation limit"
        WORKFLOW=""
    fi
fi

# -----------------------------------------------------------------------------
# 02. Validation tooling
# -----------------------------------------------------------------------------

section "02. VALIDATION TOOLING"

NODE_AVAILABLE=0
PYTHON_AVAILABLE=0
YAML_AVAILABLE=0

if command -v node >/dev/null 2>&1; then
    NODE_AVAILABLE=1
    pass "Node.js available: $(node --version)"
else
    warn "Node.js unavailable; JSON checks will be skipped"
fi

if command -v python3 >/dev/null 2>&1; then
    PYTHON_AVAILABLE=1
    pass "Python available: $(python3 --version)"

    if python3 -c 'import yaml' >/dev/null 2>&1; then
        YAML_AVAILABLE=1
        pass "Pre-installed PyYAML detected"
    else
        warn "PyYAML unavailable; YAML parser checks will be skipped"
        info "No automatic installation will be attempted"
    fi
else
    warn "Python unavailable; YAML checks will be skipped"
fi

# -----------------------------------------------------------------------------
# 03. package.json validation
# -----------------------------------------------------------------------------

section "03. PACKAGE METADATA"

if ! is_regular_non_symlink "package.json"; then
    fail "package.json missing, invalid, or symlinked"
elif ! check_file_size "package.json"; then
    fail "package.json exceeds the 10 MiB validation limit"
elif (( NODE_AVAILABLE == 0 )); then
    warn "Cannot validate package.json without Node.js"
else
    if node --input-type=module -e '
        import fs from "node:fs";

        const pkg = JSON.parse(
            fs.readFileSync("package.json", "utf8")
        );

        if (!pkg || typeof pkg !== "object" || Array.isArray(pkg)) {
            throw new Error("package.json must contain an object");
        }

        if (typeof pkg.name !== "string" || !pkg.name.trim()) {
            throw new Error("Missing package name");
        }

        if (typeof pkg.version !== "string" || !pkg.version.trim()) {
            throw new Error("Missing package version");
        }

        const versionPattern =
            /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

        if (!versionPattern.test(pkg.version)) {
            throw new Error("Package version is not valid SemVer");
        }

        console.log(`Package: ${pkg.name}`);
        console.log(`Version: ${pkg.version}`);
        console.log(`Private: ${pkg.private === true}`);
        console.log(`Module type: ${pkg.type || "commonjs"}`);

        if (pkg.engines?.node) {
            console.log(`Node requirement: ${pkg.engines.node}`);
        }

        if (pkg.publishConfig?.registry) {
            console.log(`Publish registry: ${pkg.publishConfig.registry}`);
        }
    ' 2>&1; then
        pass "package.json JSON, name, and version validation passed"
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
        const registry = pkg.publishConfig?.registry;

        process.exit(
            typeof registry === "string" &&
            /^https:\/\/registry\.npmjs\.org\/?$/.test(registry)
                ? 0 : 1
        );
    '; then
        pass "npmjs registry explicitly configured"
    else
        info "No explicit npmjs publishConfig registry detected"
    fi

    if node --input-type=module -e '
        import fs from "node:fs";
        const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
        process.exit(
            typeof pkg.scripts?.test === "string" &&
            pkg.scripts.test.trim() ? 0 : 1
        );
    '; then
        pass "Test script exists in package.json"
    else
        warn "No npm test script detected"
    fi
fi

# -----------------------------------------------------------------------------
# 04. package-lock.json validation
# -----------------------------------------------------------------------------

section "04. PACKAGE LOCK"

if ! is_regular_non_symlink "package-lock.json"; then
    warn "package-lock.json missing or not a regular file"
elif ! check_file_size "package-lock.json"; then
    fail "package-lock.json exceeds the 10 MiB validation limit"
elif (( NODE_AVAILABLE == 0 )); then
    warn "Cannot validate package-lock.json without Node.js"
else
    if node --input-type=module -e '
        import fs from "node:fs";

        const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
        const lock = JSON.parse(fs.readFileSync("package-lock.json", "utf8"));

        if (!Number.isInteger(lock.lockfileVersion) ||
            lock.lockfileVersion < 1) {
            throw new Error("Invalid lockfileVersion");
        }

        if (lock.name && lock.name !== pkg.name) {
            throw new Error("Package name differs from lockfile");
        }

        if (lock.version && lock.version !== pkg.version) {
            throw new Error("Package version differs from lockfile");
        }

        if (lock.packages?.[""]?.name &&
            lock.packages[""].name !== pkg.name) {
            throw new Error("Root package name differs from lockfile");
        }

        if (lock.packages?.[""]?.version &&
            lock.packages[""].version !== pkg.version) {
            throw new Error("Root package version differs from lockfile");
        }

        console.log(`Lockfile version: ${lock.lockfileVersion}`);
    ' 2>&1; then
        pass "Lockfile JSON and package metadata consistency passed"
    else
        fail "Lockfile validation failed"
    fi
fi

# -----------------------------------------------------------------------------
# 05. YAML syntax and duplicate-key validation
# -----------------------------------------------------------------------------

section "05. WORKFLOW YAML"

if [[ -n "$WORKFLOW" ]]; then
    if (( YAML_AVAILABLE == 0 )); then
        warn "Full YAML syntax validation skipped"
    else
        if python3 - "$WORKFLOW" <<'PY'
import sys
import yaml

path = sys.argv[1]

class UniqueLoader(yaml.SafeLoader):
    pass

# Preserve GitHub Actions' "on" key as a string.
# PyYAML's default YAML 1.1 resolver can interpret "on" as boolean.
for first_character, resolvers in list(
    UniqueLoader.yaml_implicit_resolvers.items()
):
    UniqueLoader.yaml_implicit_resolvers[first_character] = [
        (tag, regexp)
        for tag, regexp in resolvers
        if tag != "tag:yaml.org,2002:bool"
    ]

UniqueLoader.add_implicit_resolver(
    "tag:yaml.org,2002:bool",
    __import__("re").compile(
        r"^(?:true|false)$",
        __import__("re").IGNORECASE,
    ),
    list("tTfF"),
)

def construct_unique_mapping(loader, node, deep=False):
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
    construct_unique_mapping,
)

try:
    with open(path, "r", encoding="utf-8-sig") as handle:
        documents = list(yaml.load_all(handle, Loader=UniqueLoader))

    if len(documents) != 1:
        raise ValueError("Expected exactly one YAML document")

    workflow = documents[0]

    if not isinstance(workflow, dict):
        raise ValueError("Workflow root must be a mapping")

    if "on" not in workflow:
        raise ValueError("Missing GitHub Actions trigger declaration")

    if not isinstance(workflow.get("jobs"), dict):
        raise ValueError("Workflow jobs must be a mapping")

    if not workflow["jobs"]:
        raise ValueError("Workflow contains no jobs")

except (yaml.YAMLError, OSError, ValueError) as error:
    print(f"YAML validation error: {error}", file=sys.stderr)
    sys.exit(1)
PY
        then
            pass "YAML syntax, duplicate keys, triggers, and jobs validated"
        else
            fail "Workflow YAML validation failed"
        fi
    fi
fi

# -----------------------------------------------------------------------------
# 06. Workflow static inspection
# -----------------------------------------------------------------------------

section "06. PUBLISH WORKFLOW CONFIGURATION"

if [[ -n "$WORKFLOW" ]]; then
    if grep -Eq '^[[:space:]]*uses:[[:space:]]*actions/setup-node@' "$WORKFLOW"; then
        pass "actions/setup-node detected"
    else
        fail "actions/setup-node not detected"
    fi

    if grep -Eq 'npm[[:space:]]+publish|npm[[:space:]]+run[[:space:]]+publish' "$WORKFLOW"; then
        pass "npm publish command detected"
    else
        warn "Direct npm publish command not detected"
    fi

    if grep -Eq 'registry-url:[[:space:]]*https://registry\.npmjs\.org' "$WORKFLOW"; then
        pass "npm registry URL detected"
    else
        warn "Explicit npm registry URL not detected"
    fi

    if grep -Eq 'npm[[:space:]]+ci' "$WORKFLOW"; then
        pass "npm ci detected"
    else
        warn "npm ci not detected"
    fi

    if grep -Eq 'npm[[:space:]]+(test|run[[:space:]]+test)' "$WORKFLOW"; then
        pass "Test execution command detected"
    else
        warn "Test execution command not detected"
    fi

    if grep -Eq '^[[:space:]]*permissions:' "$WORKFLOW"; then
        pass "Explicit permissions declaration detected"
    else
        warn "Explicit GitHub Actions permissions not detected"
    fi

    if grep -Eq '^[[:space:]]*on:' "$WORKFLOW"; then
        pass "Workflow trigger detected by text inspection"
    else
        warn "Trigger not detected by text inspection"
    fi
fi

# -----------------------------------------------------------------------------
# 07. Authentication configuration
# -----------------------------------------------------------------------------

section "07. PUBLISH AUTHENTICATION"

if [[ -n "$WORKFLOW" ]]; then
    if grep -Eq 'secrets\.(NPM_TOKEN|NODE_AUTH_TOKEN)' "$WORKFLOW"; then
        pass "GitHub Actions npm secret reference detected"
        info "Secret values are not read or displayed"
    else
        info "No recognized npm token secret reference detected"
    fi

    if grep -Eq 'id-token:[[:space:]]*write' "$WORKFLOW"; then
        pass "OIDC id-token write permission detected"
        info "Confirm npm trusted publishing is configured in npm"
    else
        info "OIDC trusted publishing permission not detected"
    fi

    if grep -Eq 'NODE_AUTH_TOKEN' "$WORKFLOW"; then
        pass "NODE_AUTH_TOKEN reference detected"
    else
        info "NODE_AUTH_TOKEN reference not detected"
    fi
fi

# -----------------------------------------------------------------------------
# 08. GitHub Actions supply-chain inspection
# -----------------------------------------------------------------------------

section "08. ACTION PINNING"

if [[ -n "$WORKFLOW" ]]; then
    ACTION_COUNT=0
    UNPINNED_COUNT=0

    while IFS= read -r action_line; do
        [[ -n "$action_line" ]] || continue

        ACTION_COUNT=$((ACTION_COUNT + 1))

        action_ref=$(printf '%s\n' "$action_line" |
            sed -E 's/^[[:space:]]*uses:[[:space:]]*//' |
            sed -E 's/[[:space:]]+#.*$//' |
            tr -d "\"'")

        if [[ "$action_ref" =~ @[0-9a-fA-F]{40}$ ]]; then
            pass "Action pinned to a full-length commit SHA: $action_ref"
        else
            warn "Action is not pinned to a full 40-character SHA: $action_ref"
            UNPINNED_COUNT=$((UNPINNED_COUNT + 1))
        fi
    done < <(grep -E '^[[:space:]]*uses:[[:space:]]*[^[:space:]]+' "$WORKFLOW" || true)

    if (( ACTION_COUNT == 0 )); then
        warn "No GitHub Actions uses: references detected"
    else
        info "Actions inspected: $ACTION_COUNT"
        info "Actions without full SHA pinning: $UNPINNED_COUNT"
    fi
fi

# -----------------------------------------------------------------------------
# 09. Final summary
# -----------------------------------------------------------------------------

section "09. VALIDATION SUMMARY"

printf '%sPassed:   %s%s\n' "$GREEN" "$PASS" "$RESET"
printf '%sFailed:   %s%s\n' "$RED" "$FAIL" "$RESET"
printf '%sWarnings: %s%s\n' "$YELLOW" "$WARN" "$RESET"
printf '%sInfo:     %s%s\n' "$BLUE" "$INFO" "$RESET"

echo "=================================================="

if (( FAIL > 0 )); then
    printf '%sNPM PUBLISH VALIDATION FAILED%s\n' "$RED" "$RESET"
    exit 1
elif (( WARN > 0 )); then
    printf '%sVALIDATION COMPLETED WITH WARNINGS%s\n' "$YELLOW" "$RESET"
    exit 0
else
    printf '%sNPM PUBLISH VALIDATION PASSED%s\n' "$GREEN" "$RESET"
    exit 0
fi
