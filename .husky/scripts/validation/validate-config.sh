
#!/bin/sh
#
# MedOrbits -- Configuration Integrity Validator
# File: .husky/scripts/validation/validate-config.sh
#
# Purpose:
#   Validate repository configuration files, with primary focus on
#   .husky/config/*.json.
#
# Checks:
#   - Required core configuration files.
#   - JSON syntax and UTF-8 encoding.
#   - Duplicate JSON keys.
#   - Non-standard JSON constants (NaN, Infinity).
#   - File size and configuration directory limits.
#   - Symbolic links and paths escaping the repository.
#   - JSON root structure.
#   - Common policy field types.
#   - Configured regular expression syntax.
#   - Cross-configuration references where recognizable.
#
# Requirements:
#   - POSIX sh
#   - Git
#   - Python 3.9+
#
# Usage:
#   .husky/scripts/validation/validate-config.sh
#   .husky/scripts/validation/validate-config.sh --help
#   .husky/scripts/validation/validate-config.sh --strict
#
# Exit codes:
#   0  Validation passed
#   1  Configuration validation failed
#   2  Invalid invocation or environment
#   3  Repository or configuration directory unavailable
#   4  Required dependency unavailable
#
# Security:
#   - Never executes configuration content.
#   - Never prints environment variable values.
#   - Does not follow symbolic links during directory traversal.
#   - Does not fetch remote schemas.
#   - Does not modify configuration files.
#
# Local validation is not a substitute for CI policy enforcement.
#

set -u

SCRIPT_NAME="validate-config.sh"
STRICT=0

fail() {
    code="$1"
    shift
    printf '[MedOrbits][ERROR] %s: %s\n' "$SCRIPT_NAME" "$*" >&2
    exit "$code"
}

usage() {
    cat <<'USAGE'
MedOrbits configuration integrity validator

Usage:
  validate-config.sh
  validate-config.sh --strict
  validate-config.sh --help

Options:
  --strict    Treat configuration warnings as validation failures.
  --help      Display this help.

The validator checks JSON files under .husky/config/.
It does not modify files or download remote schemas.
USAGE
}

while [ "$#" -gt 0 ]; do
    case "$1" in
        --strict)
            STRICT=1
            ;;
        --help|-h)
            usage
            exit 0
            ;;
        *)
            fail 2 "Unknown argument: $1"
            ;;
    esac
    shift
done

command -v git >/dev/null 2>&1 ||
    fail 4 "Git is required."

command -v python3 >/dev/null 2>&1 ||
    fail 4 "Python 3 is required."

REPO_ROOT=$(git rev-parse --show-toplevel 2>/dev/null) ||
    fail 3 "Run this validator from inside a Git repository."

[ -d "$REPO_ROOT" ] ||
    fail 3 "Repository root is unavailable."

CONFIG_DIR="$REPO_ROOT/.husky/config"

[ -d "$CONFIG_DIR" ] ||
    fail 3 "Configuration directory is missing: .husky/config"

[ ! -L "$CONFIG_DIR" ] ||
    fail 3 "Configuration directory must not be a symbolic link."

export MEDORBITS_CONFIG_REPO_ROOT="$REPO_ROOT"
export MEDORBITS_CONFIG_DIR="$CONFIG_DIR"
export MEDORBITS_CONFIG_STRICT="$STRICT"

python3 - <<'PY'
from __future__ import annotations

import json
import os
import re
import stat
import sys
from pathlib import Path
from typing import Any


EXIT_FAILURE = 1
EXIT_ENVIRONMENT = 2
EXIT_DIRECTORY = 3

MAX_FILE_BYTES = 1_000_000
MAX_TOTAL_BYTES = 5_000_000
MAX_JSON_FILES = 250

REQUIRED_FILES = (
    "hooks.json",
    "branch-rules.json",
    "commit-rules.json",
    "security-rules.json",
    "validation-rules.json",
)

ERRORS: list[str] = []
WARNINGS: list[str] = []
VALIDATED: dict[str, dict[str, Any]] = {}


def add_error(message: str) -> None:
    ERRORS.append(message)


def add_warning(message: str) -> None:
    WARNINGS.append(message)


def print_report() -> int:
    for message in WARNINGS:
        print(f"[MedOrbits][WARN] {message}", file=sys.stderr)

    if ERRORS:
        for message in ERRORS:
            print(f"[MedOrbits][ERROR] {message}", file=sys.stderr)

        print(
            f"[MedOrbits] Configuration validation failed: "
            f"{len(ERRORS)} error(s), {len(WARNINGS)} warning(s).",
            file=sys.stderr,
        )
        return EXIT_FAILURE

    print(
        f"[MedOrbits] Configuration validation passed: "
        f"{len(VALIDATED)} JSON file(s), "
        f"{len(WARNINGS)} warning(s)."
    )
    return 0


def is_within(path: Path, parent: Path) -> bool:
    try:
        path.relative_to(parent)
        return True
    except ValueError:
        return False


def reject_nonstandard_constant(value: str) -> None:
    raise ValueError(f"Non-standard JSON constant is not permitted: {value}")


def reject_duplicate_keys(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    result: dict[str, Any] = {}

    for key, value in pairs:
        if key in result:
            raise ValueError(f"Duplicate JSON key: {key!r}")
        result[key] = value

    return result


def load_json(path: Path) -> dict[str, Any]:
    try:
        metadata = path.lstat()

        if stat.S_ISLNK(metadata.st_mode):
            raise ValueError("Symbolic links are not allowed.")

        if not stat.S_ISREG(metadata.st_mode):
            raise ValueError("Configuration entry is not a regular file.")

        if metadata.st_size > MAX_FILE_BYTES:
            raise ValueError(
                f"File exceeds the {MAX_FILE_BYTES}-byte size limit."
            )

        resolved = path.resolve(strict=True)

        if not is_within(resolved, CONFIG_ROOT):
            raise ValueError("File resolves outside the configuration directory.")

        with resolved.open("r", encoding="utf-8-sig") as handle:
            data = json.load(
                handle,
                object_pairs_hook=reject_duplicate_keys,
                parse_constant=reject_nonstandard_constant,
            )

        if not isinstance(data, dict):
            raise ValueError("JSON root must be an object.")

        return data

    except (
        OSError,
        UnicodeError,
        json.JSONDecodeError,
        ValueError,
        RecursionError,
    ) as exc:
        add_error(f"{relative(path)}: {exc}")
        return {}


def relative(path: Path) -> str:
    try:
        return path.relative_to(REPO_ROOT).as_posix()
    except ValueError:
        return str(path)


def walk_json_files(directory: Path) -> list[Path]:
    """Walk without following symbolic links."""
    found: list[Path] = []

    for current, dirnames, filenames in os.walk(
        directory,
        topdown=True,
        followlinks=False,
    ):
        current_path = Path(current)

        retained_dirs: list[str] = []

        for dirname in sorted(dirnames):
            child = current_path / dirname

            if child.is_symlink():
                add_error(
                    f"{relative(child)}: symbolic-link directory is not allowed."
                )
                continue

            if not child.is_dir():
                add_error(
                    f"{relative(child)}: configuration directory entry is invalid."
                )
                continue

            try:
                resolved = child.resolve(strict=True)
                if not is_within(resolved, CONFIG_ROOT):
                    add_error(
                        f"{relative(child)}: directory resolves outside config root."
                    )
                    continue
            except OSError as exc:
                add_error(f"{relative(child)}: cannot resolve directory: {exc}")
                continue

            retained_dirs.append(dirname)

        dirnames[:] = retained_dirs

        for filename in sorted(filenames):
            child = current_path / filename

            if child.is_symlink():
                add_error(
                    f"{relative(child)}: symbolic-link file is not allowed."
                )
                continue

            if child.suffix.lower() == ".json":
                found.append(child)

    return found


def validate_required_files() -> None:
    for filename in REQUIRED_FILES:
        path = CONFIG_ROOT / filename

        if not path.exists():
            add_error(
                f"Required configuration file is missing: "
                f".husky/config/{filename}"
            )
        elif path.is_symlink():
            add_error(
                f"Required configuration file is a symbolic link: {filename}"
            )
        elif not path.is_file():
            add_error(
                f"Required configuration entry is not a regular file: {filename}"
            )


def get_nested(data: dict[str, Any], *paths: str) -> Any:
    for path in paths:
        current: Any = data

        for component in path.split("."):
            if not isinstance(current, dict) or component not in current:
                current = None
                break

            current = current[component]

        if current is not None:
            return current

    return None


def check_string_list(
    value: Any,
    label: str,
    *,
    allow_empty: bool = True,
) -> list[str]:
    if value is None:
        return []

    if not isinstance(value, list):
        add_error(f"{label} must be an array.")
        return []

    result: list[str] = []

    for index, item in enumerate(value):
        if not isinstance(item, str) or not item.strip():
            add_error(
                f"{label}[{index}] must be a non-empty string."
            )
            continue

        result.append(item.strip())

    if not allow_empty and not result:
        add_error(f"{label} must contain at least one entry.")

    return result


def validate_regex(value: Any, label: str) -> None:
    if value is None:
        return

    if not isinstance(value, str) or not value:
        add_error(f"{label} must be a non-empty regular-expression string.")
        return

    if len(value) > 2_000:
        add_error(f"{label} exceeds the 2,000-character regex limit.")
        return

    try:
        re.compile(value)
    except re.error as exc:
        add_error(f"{label} is invalid: {exc}")


def find_named_values(
    value: Any,
    accepted_keys: set[str],
    prefix: str = "",
) -> list[tuple[str, Any]]:
    """Find selected policy values without executing or interpreting them."""
    found: list[tuple[str, Any]] = []

    if isinstance(value, dict):
        for key, child in value.items():
            path = f"{prefix}.{key}" if prefix else str(key)

            if key in accepted_keys:
                found.append((path, child))

            found.extend(find_named_values(child, accepted_keys, path))

    elif isinstance(value, list):
        for index, child in enumerate(value):
            found.extend(
                find_named_values(
                    child,
                    accepted_keys,
                    f"{prefix}[{index}]",
                )
            )

    return found


def validate_regex_fields(name: str, data: dict[str, Any]) -> None:
    regex_keys = {
        "branchPattern",
        "branchRegex",
        "scopePattern",
        "scopeRegex",
        "pattern",
        "regex",
    }

    for key_path, value in find_named_values(data, regex_keys):
        if isinstance(value, str):
            validate_regex(value, f"{name}:{key_path}")


def validate_common_structure(
    name: str,
    data: dict[str, Any],
) -> None:
    for key in ("version", "project", "name"):
        if key in data and not isinstance(data[key], (str, int, float)):
            add_error(f"{name}: top-level '{key}' must be a string or number.")

    if "$schema" in data:
        schema = data["$schema"]

        if not isinstance(schema, str) or not schema.strip():
            add_error(f"{name}: '$schema' must be a non-empty string.")
        elif schema.startswith(("http://", "https://")):
            add_warning(
                f"{name}: remote schema reference is not fetched or verified."
            )

    validate_regex_fields(name, data)


def validate_branch_rules(data: dict[str, Any]) -> None:
    name = "branch-rules.json"

    protected = get_nested(
        data,
        "protectedBranches",
        "branchPolicy.protectedBranches",
        "branches.protected",
    )

    if protected is not None:
        if isinstance(protected, list):
            check_string_list(
                protected,
                f"{name}: protectedBranches",
                allow_empty=False,
            )
        elif isinstance(protected, dict):
            if not all(isinstance(key, str) and key for key in protected):
                add_error(
                    f"{name}: protectedBranches object has an invalid key."
                )
        else:
            add_error(
                f"{name}: protectedBranches must be an array or object."
            )

    branch_types = get_nested(
        data,
        "branchTypes",
        "branchPolicy.branchTypes",
        "naming.branchTypes",
    )

    if branch_types is not None:
        if isinstance(branch_types, list):
            check_string_list(
                branch_types,
                f"{name}: branchTypes",
                allow_empty=False,
            )
        elif isinstance(branch_types, dict):
            for key, value in branch_types.items():
                if not isinstance(key, str) or not key.strip():
                    add_error(f"{name}: branchTypes contains an invalid key.")
                if not isinstance(value, (dict, str, bool)):
                    add_error(
                        f"{name}: branchTypes.{key} has an invalid value type."
                    )
        else:
            add_error(
                f"{name}: branchTypes must be an array or object."
            )


def validate_commit_rules(data: dict[str, Any]) -> None:
    name = "commit-rules.json"

    types = get_nested(
        data,
        "types",
        "commitTypes",
        "conventionalCommits.types",
        "standard.types",
    )

    if types is not None:
        if isinstance(types, list):
            check_string_list(
                types,
                f"{name}: types",
                allow_empty=False,
            )
        elif isinstance(types, dict):
            for key, value in types.items():
                if not isinstance(key, str) or not key.strip():
                    add_error(f"{name}: types contains an invalid key.")
                if not isinstance(value, (dict, str, bool)):
                    add_error(
                        f"{name}: types.{key} has an invalid value type."
                    )
        else:
            add_error(
                f"{name}: commit types must be an array or object."
            )

    for field in (
        "minLength",
        "maxLength",
        "maxBytes",
        "maxLineLength",
    ):
        matches = find_named_values(data, {field})

        for path, value in matches:
            if isinstance(value, bool) or not isinstance(value, int) or value < 0:
                add_error(
                    f"{name}:{path} must be a non-negative integer."
                )

    subject_min = get_nested(
        data,
        "subject.minLength",
        "subjectPolicy.minLength",
        "subject.min",
    )
    subject_max = get_nested(
        data,
        "subject.maxLength",
        "subjectPolicy.maxLength",
        "subject.max",
    )

    if (
        isinstance(subject_min, int)
        and not isinstance(subject_min, bool)
        and isinstance(subject_max, int)
        and not isinstance(subject_max, bool)
        and subject_min > subject_max
    ):
        add_error(
            f"{name}: minimum subject length exceeds maximum subject length."
        )


def validate_hooks_config(data: dict[str, Any]) -> None:
    name = "hooks.json"

    hooks = get_nested(
        data,
        "hooks",
        "hookRegistry",
        "registry",
    )

    if hooks is None:
        add_warning(
            f"{name}: no recognizable hooks registry was found; "
            "only JSON structure was checked."
        )
        return

    if isinstance(hooks, list):
        check_string_list(hooks, f"{name}: hooks")
    elif isinstance(hooks, dict):
        for hook_name, hook_config in hooks.items():
            if not isinstance(hook_name, str) or not hook_name.strip():
                add_error(f"{name}: hooks contains an invalid hook name.")
            if not isinstance(hook_config, (dict, str, bool)):
                add_error(
                    f"{name}: hooks.{hook_name} has an invalid value type."
                )
    else:
        add_error(f"{name}: hooks registry must be an array or object.")


def validate_security_config(data: dict[str, Any]) -> None:
    name = "security-rules.json"

    for key in ("patterns", "secretPatterns", "sensitiveFiles"):
        value = get_nested(data, key, f"secretScanning.{key}")

        if value is not None and not isinstance(value, (list, dict)):
            add_error(
                f"{name}: '{key}' must be an array or object."
            )


def validate_validation_config(data: dict[str, Any]) -> None:
    name = "validation-rules.json"

    for field in ("requiredFiles", "requiredDirectories", "forbiddenPaths"):
        value = get_nested(
            data,
            field,
            f"repository.{field}",
            f"structure.{field}",
        )

        if value is not None:
            check_string_list(value, f"{name}: {field}")


def validate_policy_files() -> None:
    for filename, data in VALIDATED.items():
        if filename == "branch-rules.json":
            validate_branch_rules(data)
        elif filename == "commit-rules.json":
            validate_commit_rules(data)
        elif filename == "hooks.json":
            validate_hooks_config(data)
        elif filename == "security-rules.json":
            validate_security_config(data)
        elif filename == "validation-rules.json":
            validate_validation_config(data)


def validate_config_references() -> None:
    """
    Check explicit JSON configuration references against files in the
    .husky/config directory. This deliberately avoids treating arbitrary
    strings as filesystem paths.
    """
    known_names = set(VALIDATED)

    for filename, data in VALIDATED.items():
        references = find_named_values(
            data,
            {
                "configFile",
                "rulesFile",
                "branchRulesFile",
                "commitRulesFile",
                "securityRulesFile",
                "validationRulesFile",
            },
        )

        for key_path, value in references:
            if not isinstance(value, str):
                continue

            candidate = Path(value)

            if candidate.is_absolute() or ".." in candidate.parts:
                add_error(
                    f"{filename}:{key_path} contains an unsafe config reference."
                )
                continue

            basename = candidate.name

            if basename.endswith(".json") and basename not in known_names:
                add_error(
                    f"{filename}:{key_path} references missing configuration "
                    f"file '{value}'."
                )


def main() -> int:
    global REPO_ROOT, CONFIG_ROOT

    repo_value = os.environ.get("MEDORBITS_CONFIG_REPO_ROOT")
    config_value = os.environ.get("MEDORBITS_CONFIG_DIR")
    strict_value = os.environ.get("MEDORBITS_CONFIG_STRICT", "0")

    if not repo_value or not config_value:
        print(
            "[MedOrbits][ERROR] Validator environment is incomplete.",
            file=sys.stderr,
        )
        return EXIT_ENVIRONMENT

    REPO_ROOT = Path(repo_value).resolve()
    CONFIG_ROOT = Path(config_value).absolute()

    if not REPO_ROOT.is_dir():
        print("[MedOrbits][ERROR] Repository root is unavailable.", file=sys.stderr)
        return EXIT_DIRECTORY

    if CONFIG_ROOT.is_symlink() or not CONFIG_ROOT.is_dir():
        print(
            "[MedOrbits][ERROR] Configuration directory is unavailable "
            "or is a symbolic link.",
            file=sys.stderr,
        )
        return EXIT_DIRECTORY

    try:
        resolved_config_root = CONFIG_ROOT.resolve(strict=True)

        if not is_within(resolved_config_root, REPO_ROOT):
            print(
                "[MedOrbits][ERROR] Configuration directory resolves "
                "outside the repository.",
                file=sys.stderr,
            )
            return EXIT_DIRECTORY

    except OSError as exc:
        print(
            f"[MedOrbits][ERROR] Cannot resolve configuration directory: {exc}",
            file=sys.stderr,
        )
        return EXIT_DIRECTORY

    validate_required_files()

    files = walk_json_files(resolved_config_root)

    if len(files) > MAX_JSON_FILES:
        add_error(
            f"Configuration directory contains {len(files)} JSON files; "
            f"maximum is {MAX_JSON_FILES}."
        )
        return print_report()

    total_bytes = 0

    for path in files:
        try:
            total_bytes += path.stat().st_size
        except OSError as exc:
            add_error(f"{relative(path)}: cannot read file metadata: {exc}")

    if total_bytes > MAX_TOTAL_BYTES:
        add_error(
            f"Total configuration size exceeds {MAX_TOTAL_BYTES} bytes."
        )

    for path in files:
        filename = path.relative_to(resolved_config_root).as_posix()
        data = load_json(path)

        if data:
            VALIDATED[filename] = data
            validate_common_structure(filename, data)

    # Core policy validation applies to the expected root-level files.
    root_files = {
        Path(filename).name: data
        for filename, data in VALIDATED.items()
        if "/" not in filename
    }

    VALIDATED.clear()
    VALIDATED.update(root_files)

    validate_policy_files()
    validate_config_references()

    if strict_value not in {"0", "1"}:
        add_error("Strict-mode setting must be 0 or 1.")
    elif strict_value == "1" and WARNINGS:
        for message in WARNINGS:
            ERRORS.append(f"Strict mode: warning promoted to error: {message}")
        WARNINGS.clear()

    return print_report()


REPO_ROOT = Path(".")
CONFIG_ROOT = Path(".")
raise SystemExit(main())
PY
