
#!/usr/bin/env bash

# ==========================================================
# MEDORBITS - NPM PUBLISH WORKFLOW VALIDATOR
# File: npm-publish_yml.sh
# ==========================================================

set -Eeuo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

PASS=0
FAIL=0
WARN=0

GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
RESET='\033[0m'

pass() {
    echo -e "${GREEN}PASS${RESET} $1"
    ((PASS+=1))
}

fail() {
    echo -e "${RED}FAIL${RESET} $1"
    ((FAIL+=1))
}

warn() {
    echo -e "${YELLOW}WARN${RESET} $1"
    ((WARN+=1))
}

echo "=================================================="
echo "       MEDORBITS NPM PUBLISH VALIDATION"
echo "=================================================="
echo "Repository: $ROOT_DIR"
echo

# ----------------------------------------------------------
# 1. Locate workflow
# ----------------------------------------------------------

WORKFLOW=""

for candidate in \
    ".github/workflows/npm-publish.yml" \
    ".github/workflows/npm-publish.yaml"
do
    if [[ -f "$candidate" ]]; then
        WORKFLOW="$candidate"
        break
    fi
done

if [[ -n "$WORKFLOW" ]]; then
    pass "NPM publish workflow found: $WORKFLOW"
else
    fail "NPM publish workflow not found"
    echo "Expected: .github/workflows/npm-publish.yml"
fi

# ----------------------------------------------------------
# 2. Check package.json
# ----------------------------------------------------------

if [[ -f "package.json" ]]; then
    pass "package.json exists"

    if command -v node >/dev/null 2>&1; then
        if node -e "
          const p = require('./package.json');
          if (!p.name || !p.version) process.exit(1);
          console.log('Package:', p.name);
          console.log('Version:', p.version);
        "; then
            pass "Package name and version are valid"
        else
            fail "package.json has missing or invalid metadata"
        fi

        if node -e "
          const p = require('./package.json');
          process.exit(p.private === true ? 0 : 1);
        "; then
            warn "package.json is private; npm publishing is blocked"
        else
            pass "Package is not marked private"
        fi
    else
        warn "Node.js unavailable; package metadata not checked"
    fi
else
    fail "package.json missing"
fi

# ----------------------------------------------------------
# 3. Check package-lock.json
# ----------------------------------------------------------

if [[ -f "package-lock.json" ]]; then
    pass "package-lock.json exists"

    if command -v node >/dev/null 2>&1; then
        if node -e "
          JSON.parse(require('fs').readFileSync('package-lock.json'));
        " >/dev/null 2>&1; then
            pass "package-lock.json contains valid JSON"
        else
            fail "package-lock.json contains invalid JSON"
        fi
    fi
else
    warn "package-lock.json not found"
fi

# ----------------------------------------------------------
# 4. Validate YAML and duplicate keys
# ----------------------------------------------------------

if [[ -n "$WORKFLOW" ]]; then

    if ! python3 -c "import yaml" >/dev/null 2>&1; then
        warn "PyYAML not installed; attempting installation"

        if ! python3 -m pip install --user PyYAML; then
            fail "Unable to install PyYAML"
        fi
    fi

    if python3 -c "import yaml" >/dev/null 2>&1; then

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

        if key in mapping:
            raise yaml.constructor.ConstructorError(
                "while constructing a mapping",
                node.start_mark,
                f"duplicate key {key!r}",
                key_node.start_mark
            )

        mapping[key] = loader.construct_object(
            value_node, deep=deep
        )

    return mapping

UniqueLoader.add_constructor(
    yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG,
    construct_mapping
)

try:
    with open(path, encoding="utf-8") as f:
        yaml.load(f, Loader=UniqueLoader)
except yaml.YAMLError as e:
    print(e)
    sys.exit(1)
PY
        then
            pass "Workflow YAML syntax and duplicate-key validation"
        else
            fail "Workflow YAML validation failed"
        fi
    fi
fi

# ----------------------------------------------------------
# 5. Inspect npm publishing workflow
# ----------------------------------------------------------

if [[ -n "$WORKFLOW" ]]; then

    if grep -Eq 'actions/setup-node@' "$WORKFLOW"; then
        pass "Node.js setup action found"
    else
        fail "actions/setup-node missing"
    fi

    if grep -Eq 'npm publish|npm-publish' "$WORKFLOW"; then
        pass "NPM publishing command or action found"
    else
        fail "NPM publishing command not found"
    fi

    if grep -Eq 'registry-url:.*npmjs.org' "$WORKFLOW"; then
        pass "NPM registry configuration found"
    else
        warn "Explicit npm registry configuration not found"
    fi

    if grep -Eq 'NPM_TOKEN|NODE_AUTH_TOKEN|id-token:' "$WORKFLOW"; then
        pass "Publishing authentication configuration detected"
    else
        warn "No recognizable publishing authentication configuration"
    fi

    if grep -Eq 'contents:[[:space:]]*read|contents: read' "$WORKFLOW"; then
        pass "Repository read permission detected"
    else
        warn "Explicit contents: read permission not detected"
    fi

    if grep -Eq 'npm ci' "$WORKFLOW"; then
        pass "npm ci dependency installation found"
    else
        warn "npm ci not detected"
    fi

    if grep -Eq 'npm test|npm run test' "$WORKFLOW"; then
        pass "Test command detected"
    else
        warn "No test command detected"
    fi

fi

# ----------------------------------------------------------
# 6. Check GitHub Actions secrets references
# ----------------------------------------------------------

if [[ -n "$WORKFLOW" ]]; then
    if grep -Eq 'secrets\.NPM_TOKEN|secrets\.NODE_AUTH_TOKEN' "$WORKFLOW"; then
        pass "NPM secret reference found"
    else
        warn "NPM token secret reference not found"
    fi
fi

# ----------------------------------------------------------
# 7. Final summary
# ----------------------------------------------------------

echo
echo "=================================================="
echo "             VALIDATION SUMMARY"
echo "=================================================="

echo -e "${GREEN}Passed:   $PASS${RESET}"
echo -e "${RED}Failed:   $FAIL${RESET}"
echo -e "${YELLOW}Warnings: $WARN${RESET}"

echo "=================================================="

if (( FAIL > 0 )); then
    echo -e "${RED}NPM PUBLISH VALIDATION FAILED${RESET}"
    exit 1
fi

echo -e "${GREEN}NPM PUBLISH VALIDATION COMPLETED${RESET}"
exit 0
