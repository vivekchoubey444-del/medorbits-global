
#!/usr/bin/env python3
“””
MedOrbits Repository Secret Scanner
Version: 3.2.0

Scans Git-tracked repository files for potential exposed credentials.

Features:
- Git-tracked scanning by default.
- Optional working-tree scanning.
- Common API token and private-key detection.
- Sensitive JSON configuration value detection.
- JSON Schema-aware inspection.
- Committed .env file detection.
- Placeholder awareness.
- Symlink protection.
- File-size limits.
- Strict handling of incomplete scans.
- Never prints detected secret values.

Exit codes:
    0 = No findings.
    1 = Potential secrets detected.
    2 = Scanner error or incomplete strict scan.
“””

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
from pathlib import Path


VERSION = “3.2.0”
DEFAULT_MAX_FILE_SIZE = 5 * 1024 * 1024

EXCLUDED_DIRS = {
    “.git”,
    “node_modules”,
    “.venv”,
    “venv”,
    “__pycache__”,
    “.next”,
    “.nuxt”,
    “dist”,
    “build”,
    “coverage”,
    “.cache”,
    “.pytest_cache”,
    “.mypy_cache”,
}

BINARY_EXTENSIONS = {
    “.png”, “.jpg”, “.jpeg”, “.gif”, “.webp”,
    “.ico”, “.pdf”, “.zip”, “.gz”, “.tar”,
    “.7z”, “.rar”, “.mp3”, “.mp4”, “.mov”,
    “.avi”, “.woff”, “.woff2”, “.ttf”, “.otf”,
    “.eot”, “.exe”, “.dll”, “.so”, “.dylib”,
    “.class”, “.jar”, “.pyc”, “.sqlite”, “.db”,
}

ALLOWED_ENV_FILES = {
    “.env.example”,
    “.env.sample”,
    “.env.template”,
    “.env.defaults”,
}

SECRET_KEY_PATTERN = re.compile(
    r”(?:SECRET|PASSWORD|PASSWD|TOKEN|API_KEY|”
    r”PRIVATE_KEY|CLIENT_SECRET|ACCESS_KEY|WEBHOOK_SECRET)”,
    re.IGNORECASE,
)

PLACEHOLDER_VALUES = {
    “”,
    “null”,
    “none”,
    “undefined”,
    “changeme”,
    “change_me”,
    “your_secret_here”,
    “your_api_key_here”,
    “your_password_here”,
    “example”,
    “placeholder”,
    “dummy”,
    “replace_me”,
    “not_set”,
    “not-configured”,
}

TOKEN_PATTERNS = [
    (
        “PEM private key”,
        re.compile(
            r”——BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY——“
        ),
    ),
    (
        “AWS access key”,
        re.compile(r”\b(?:AKIA|ASIA)[A-Z0-9]{16}\b”),
    ),
    (
        “GitHub token”,
        re.compile(
            r”\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|”
            r”github_pat_[A-Za-z0-9_]{20,})\b”
        ),
    ),
    (
        “Google API key”,
        re.compile(r”\bAIza[0-9A-Za-z_-]{30,}\b”),
    ),
    (
        “Stripe secret key”,
        re.compile(r”\bsk_(?:live|test)_[A-Za-z0-9]{16,}\b”),
    ),
    (
        “Slack token”,
        re.compile(r”\bxox[baprs]-[A-Za-z0-9-]{10,}\b”),
    ),
    (
        “JWT token”,
        re.compile(
            r”\beyJ[A-Za-z0-9_-]{10,}\.”
            r”[A-Za-z0-9_-]{10,}\.”
            r”[A-Za-z0-9_-]{10,}\b”
        ),
    ),
    (
        “Database URL with credentials”,
        re.compile(
            r”\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?)://“
            r”[^/\s:@]+:[^@\s/]+@“,
            re.IGNORECASE,
        ),
    ),
]

ENV_ASSIGNMENT_PATTERN = re.compile(
    r”””(?im)^\s*(?:export\s+)?”””
    r”””([A-Z0-9_]*(?:SECRET|PASSWORD|PASSWD|TOKEN|”””
    r”””API_KEY|PRIVATE_KEY|CLIENT_SECRET|ACCESS_KEY)”””
    r”””[A-Z0-9_]*)\s*=\s*”””
    r”””([‘”])(.*?)\2\s*(?:#.*)?$”””
)

JSON_SECRET_ASSIGNMENT_PATTERN = re.compile(
    r”””(?i)(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?)://“””
    r”””[^/\s:@]+:[^@\s/]+@“””
)


def is_placeholder(value: str) -> bool:
    “””Identify common safe placeholder values.”””
    cleaned = value.strip().strip(“\”’”).strip()
    lowered = cleaned.lower()

    if lowered in PLACEHOLDER_VALUES:
        return True

    if lowered.startswith(“${“) and lowered.endswith(“}”):
        return True

    if lowered.startswith(“<“) and lowered.endswith(“>”):
        return True

    if lowered.startswith(“your_”) or lowered.startswith(“your-“):
        return True

    if lowered.startswith(“replace_”) or lowered.startswith(“replace-“):
        return True

    if lowered.startswith(“example_”) or lowered.startswith(“example-“):
        return True

    return False


def is_excluded(path: Path) -> bool:
    return any(part in EXCLUDED_DIRS for part in path.parts)


def is_binary(path: Path, data: bytes) -> bool:
    if path.suffix.lower() in BINARY_EXTENSIONS:
        return True

    return b”\x00” in data


def get_git_root(root: Path) -> Path:
    result = subprocess.run(
        [“git”, “-C”, str(root), “rev-parse”, “—show-toplevel”],
        capture_output=True,
        text=True,
        check=True,
    )

    return Path(result.stdout.strip()).resolve()


def get_tracked_files(root: Path) -> list[Path]:
    result = subprocess.run(
        [“git”, “-C”, str(root), “ls-files”, “-z”],
        capture_output=True,
        check=True,
    )

    files = []

    for item in result.stdout.split(b”\x00”):
        if not item:
            continue

        relative = Path(os.fsdecode(item))

        if is_excluded(relative):
            continue

        files.append(root / relative)

    return files


def get_all_files(root: Path) -> tuple[list[Path], list[str]]:
    files = []
    warnings = []

    for current, directories, filenames in os.walk(
        root,
        followlinks=False,
    ):
        current_path = Path(current)

        directories[:] = [
            name
            for name in directories
            if name not in EXCLUDED_DIRS
            and not (current_path / name).is_symlink()
        ]

        for filename in filenames:
            path = current_path / filename

            if path.is_symlink():
                warnings.append(
                    f”Skipped symbolic link: {path.relative_to(root)}”
                )
                continue

            files.append(path)

    return files, warnings


def validate_path(
    path: Path,
    root: Path,
) -> tuple[Path | None, str | None]:
    try:
        if path.is_symlink():
            return None, “Symbolic link skipped”

        resolved = path.resolve(strict=True)
        resolved.relative_to(root.resolve(strict=True))

        if not resolved.is_file():
            return None, “Not a regular file”

        return resolved, None

    except FileNotFoundError:
        return None, “File does not exist”

    except ValueError:
        return None, “Path escapes repository root”

    except OSError:
        return None, “Unable to inspect file”


def inspect_json_value(
    node,
    location: str,
    findings: list[str],
    inherited_sensitive: bool = False,
):
    “””
    Inspect JSON values.

    Sensitive property names are declarations when their values
    are objects. Actual scalar values under those properties are
    checked, including nested schema defaults and examples.
    “””
    if isinstance(node, dict):
        for key, value in node.items():
            current = f”{location}.{key}”
            sensitive = (
                inherited_sensitive
                or bool(SECRET_KEY_PATTERN.search(key))
            )

            if isinstance(value, (dict, list)):
                inspect_json_value(
                    value,
                    current,
                    findings,
                    sensitive,
                )

            elif isinstance(value, str):
                if sensitive and not is_placeholder(value):
                    findings.append(
                        f”{current}: populated sensitive configuration value”
                    )

                if JSON_SECRET_ASSIGNMENT_PATTERN.search(value):
                    findings.append(
                        f”{current}: database URL contains credentials”
                    )

                for description, pattern in TOKEN_PATTERNS:
                    if pattern.search(value):
                        findings.append(
                            f”{current}: {description}”
                        )

            elif isinstance(value, (int, float, bool)):
                # Boolean and numeric configuration values are not
                # treated as credentials.
                continue

    elif isinstance(node, list):
        for index, value in enumerate(node):
            inspect_json_value(
                value,
                f”{location}[{index}]”,
                findings,
                inherited_sensitive,
            )


def inspect_text(content: str) -> list[str]:
    findings = []

    for description, pattern in TOKEN_PATTERNS:
        if pattern.search(content):
            findings.append(description)

    for match in ENV_ASSIGNMENT_PATTERN.finditer(content):
        key = match.group(1)
        value = match.group(3)

        if SECRET_KEY_PATTERN.search(key) and not is_placeholder(value):
            findings.append(“Populated sensitive environment assignment”)

    return sorted(set(findings))


def scan_file(
    path: Path,
    root: Path,
    max_file_size: int,
) -> tuple[list[str], str | None]:
    resolved, error = validate_path(path, root)

    if error:
        return [], error

    try:
        if resolved is None:
            return [], “Unable to resolve file”

        if resolved.stat().st_size > max_file_size:
            return [], “File exceeds configured size limit”

        data = resolved.read_bytes()

        if is_binary(resolved, data):
            return [], None

        if data.startswith(b”\xef\xbb\xbf”):
            return [], “UTF-8 BOM detected”

        content = data.decode(“utf-8”)

        findings = inspect_text(content)

        if resolved.suffix.lower() == “.json”:
            try:
                parsed = json.loads(content)
            except json.JSONDecodeError:
                return [], “Invalid JSON”

            inspect_json_value(parsed, “$”, findings)

        return sorted(set(findings)), None

    except UnicodeDecodeError:
        return [], “Invalid UTF-8 encoding”

    except OSError:
        return [], “Unable to read file”


def parse_arguments():
    parser = argparse.ArgumentParser(
        description=“MedOrbits repository secret scanner.”
    )

    parser.add_argument(
        “—root”,
        type=Path,
        default=Path.cwd(),
    )

    parser.add_argument(
        “—all-files”,
        action=“store_true”,
        help=“Scan eligible tracked and untracked working-tree files.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Fail when any files cannot be scanned.”,
    )

    parser.add_argument(
        “—max-file-size”,
        type=int,
        default=DEFAULT_MAX_FILE_SIZE,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”%(prog)s {VERSION}”,
    )

    return parser.parse_args()


def main() -> int:
    args = parse_arguments()

    if args.max_file_size <= 0:
        print(“ERROR: Maximum file size must be positive.”)
        return 2

    try:
        root = args.root.resolve(strict=True)

        if not root.is_dir():
            print(“ERROR: Repository root must be a directory.”)
            return 2

        if get_git_root(root) != root:
            print(“ERROR: The selected directory is not the Git root.”)
            return 2

        if args.all_files:
            files, warnings = get_all_files(root)
        else:
            files = get_tracked_files(root)
            warnings = []

    except (OSError, subprocess.CalledProcessError) as error:
        print(f”ERROR: Repository initialization failed: {error}”)
        return 2

    scanned = 0
    findings_count = 0
    incomplete = len(warnings)

    print(“MedOrbits Repository Secret Scanner”)
    print(f”Version: {VERSION}”)
    print(f”Mode: {‘All eligible files’ if args.all_files else ‘Git tracked files’}”)
    print(“-“ * 55)

    for warning in warnings:
        print(f”WARNING: {warning}”)

    for path in sorted(set(files)):
        relative = path.relative_to(root)

        if is_excluded(relative):
            continue

        if (
            path.name.lower().startswith(“.env”)
            and path.name.lower() not in ALLOWED_ENV_FILES
        ):
            findings_count += 1
            print(
                f”FAIL: {relative}: “
                “Environment file should not be committed.”
            )
            continue

        reasons, error = scan_file(
            path,
            root,
            args.max_file_size,
        )

        if error:
            incomplete += 1
            print(f”WARNING: {relative}: {error}”)
            continue

        scanned += 1

        for reason in reasons:
            findings_count += 1
            print(f”FAIL: {relative}: {reason}”)

    print(“-“ * 55)
    print(f”Files scanned: {scanned}”)
    print(f”Potential findings: {findings_count}”)
    print(f”Incomplete files: {incomplete}”)

    if findings_count:
        print(“\nSECURITY FAILURE: Potential exposed credentials detected.”)
        print(“Review the affected files and rotate genuine exposed credentials.”)
        return 1

    if incomplete:
        print(“\nWARNING: Repository scan was incomplete.”)

        if args.strict:
            print(“STRICT MODE: Incomplete scan rejected.”)
            return 2

    print(“\nSUCCESS: No potential embedded secrets detected.”)
    return 0


if __name__ == “__main__”:
    sys.exit(main())
