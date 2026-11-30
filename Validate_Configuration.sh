
#!/usr/bin/env bash

# ==========================================================
# MedOrbits - Configuration Validation
# File: Validate_Configuration.sh
# Purpose:
#   1. Validate YAML syntax
#   2. Detect duplicate YAML keys
#   3. Check configuration files
#   4. Report exact file and line of failure
# ==========================================================

set -Eeuo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

PASS_COUNT=0
FAIL_COUNT=0
CHECKED_COUNT=0

GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
RESET='\033[0m'

echo "=================================================="
echo "       MEDORBITS CONFIGURATION VALIDATION"
echo "=================================================="
echo "Repository: $ROOT_DIR"
echo

# ----------------------------------------------------------
# Check Python
# ----------------------------------------------------------

if ! command -v python3 >/dev/null 2>&1; then
    echo -e "${RED}ERROR: Python 3 is not installed.${RESET}"
    exit 1
fi

# ----------------------------------------------------------
# Check PyYAML
# ----------------------------------------------------------

if ! python3 -c "import yaml" >/dev/null 2>&1; then
    echo -e "${YELLOW}Installing PyYAML...${RESET}"

    if ! python3 -m pip install --user PyYAML; then
        echo -e "${RED}ERROR: Could not install PyYAML.${RESET}"
        echo "Install it manually using: python3 -m pip install PyYAML"
        exit 1
    fi
fi

# ----------------------------------------------------------
# Validate YAML files
# ----------------------------------------------------------

echo -e "${BLUE}Checking YAML files...${RESET}"
echo

python3 <<'PY'
import os
import sys
import yaml

ROOT = os.getcwd()

EXCLUDED_DIRS = {
    ".git",
    "node_modules",
    ".venv",
    "venv",
    "__pycache__",
    "dist",
    "build",
    ".next",
    "coverage"
}

yaml_files = []

for current_dir, dirs, files in os.walk(ROOT):
    dirs[:] = sorted(
        d for d in dirs
        if d not in EXCLUDED_DIRS
    )

    for filename in sorted(files):
        if filename.lower().endswith((".yaml", ".yml")):
            yaml_files.append(
                os.path.join(current_dir, filename)
            )

class UniqueKeyLoader(yaml.SafeLoader):
    pass

def construct_mapping(loader, node, deep=False):
    mapping = {}

    for key_node, value_node in node.value:
        key = loader.construct_object(key_node, deep=deep)

        try:
            duplicate = key in mapping
        except TypeError:
            raise yaml.constructor.ConstructorError(
                "while constructing a mapping",
                node.start_mark,
                "unhashable key",
                key_node.start_mark
            )

        if duplicate:
            raise yaml.constructor.ConstructorError(
                "while constructing a mapping",
                node.start_mark,
                f"duplicate key {key!r}",
                key_node.start_mark
            )

        mapping[key] = loader.construct_object(
            value_node,
            deep=deep
        )

    return mapping

UniqueKeyLoader.add_constructor(
    yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG,
    construct_mapping
)

passed = 0
failed = 0

if not yaml_files:
    print("WARNING: No YAML files found.")

for path in yaml_files:
    relative_path = os.path.relpath(path, ROOT)

    try:
        with open(path, "r", encoding="utf-8") as file:
            content = file.read()

        yaml.load(content, Loader=UniqueKeyLoader)

        print(f"PASS {relative_path}")
        passed += 1

    except yaml.YAMLError as error:
        failed += 1

        print(f"FAIL {relative_path}")

        mark = getattr(error, "problem_mark", None)

        if mark:
            print(
                f"     Line {mark.line + 1}, "
                f"Column {mark.column + 1}"
            )

        print(f"     {error}")

    except (OSError, UnicodeError) as error:
        failed += 1
        print(f"FAIL {relative_path}")
        print(f"     {error}")

print()
print(f"YAML files checked: {len(yaml_files)}")
print(f"Passed: {passed}")
print(f"Failures: {failed}")

with open("/tmp/medorbits_yaml_validation_status", "w") as status:
    status.write(f"{passed} {failed} {len(yaml_files)}")

sys.exit(1 if failed else 0)
PY

YAML_EXIT_CODE=$?

if [[ -f /tmp/medorbits_yaml_validation_status ]]; then
    read -r PASS_COUNT FAIL_COUNT CHECKED_COUNT \
        < /tmp/medorbits_yaml_validation_status
    rm -f /tmp/medorbits_yaml_validation_status
fi

echo
echo "=================================================="

if [[ "$YAML_EXIT_CODE" -eq 0 ]]; then
    echo -e "${GREEN}CONFIGURATION VALIDATION PASSED${RESET}"
else
    echo -e "${RED}CONFIGURATION VALIDATION FAILED${RESET}"
fi

echo "YAML files checked: $CHECKED_COUNT"
echo "Passed: $PASS_COUNT"
echo "Failed: $FAIL_COUNT"

echo "=================================================="

exit "$YAML_EXIT_CODE"
