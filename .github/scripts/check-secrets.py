
#!/usr/bin/env python3
"""
MedOrbits Repository Secret Scanner
Version: 4.0.0

Scans Git-tracked repository files for potential exposed credentials.

Features:
- Git-tracked scanning by default.
- Optional working-tree scanning.
- Common API token and private-key detection.
- Sensitive JSON configuration value detection.
- Committed .env file detection.
- Placeholder awareness.
- Symlink protection.
- Repository-boundary validation.
- File-size limits.
- Strict handling of incomplete scans.
- Never prints detected secret values.

Exit codes:
    0 = No findings.
    1 = Potential secrets detected.
    2 = Scanner error or incomplete strict scan.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys

from pathlib import Path


VERSION = "4.0.0"
DEFAULT_MAX_FILE_SIZE = 5 * 1024 * 1024

EXCLUDED_DIRS = {
    ".git",
    "node_modules",
    ".venv",
    "venv",
    "__pycache__",
    ".next",
    ".nuxt",
    "dist",
    "build",
    "coverage",
    ".cache",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
}

BINARY_EXTENSIONS = {
    ".png", ".jpg", ".jpeg", ".gif", ".webp",
    ".ico", ".pdf", ".zip", ".gz", ".tar",
    ".7z", ".rar", ".mp3", ".mp4", ".mov",
    ".avi", ".woff", ".woff2", ".ttf", ".otf",
    ".eot", ".exe", ".dll", ".so", ".dylib",
    ".class", ".jar", ".pyc", ".sqlite", ".db",
}

ALLOWED_ENV_FILES = {
    ".env.example",
    ".env.test.example",
    ".env.sample",
    ".env.template",
    ".env.defaults",
}

SECRET_KEY_PATTERN = re.compile(
    r"(?:SECRET|PASSWORD|PASSWD|TOKEN|API_KEY|"
    r"PRIVATE_KEY|CLIENT_SECRET|ACCESS_KEY)",
    re.IGNORECASE,
)

PLACEHOLDER_VALUES = {
    "",
    "null",
    "none",
    "undefined",
    "changeme",
    "change_me",
    "your_secret_here",
    "your_api_key_here",
    "your_password_here",
    "example",
    "placeholder",
    "dummy",
    "replace_me",
    "not_set",
    "not-configured",
}

TOKEN_PATTERNS = [
    (
        "PEM private key",
        re.compile(
            r"----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY----"
        ),
    ),
    (
        "AWS access key",
        re.compile(r"\b(?:AKIA|ASIA)[A-Z0-9]{16}\b"),
    ),
    (
        "GitHub token",
        re.compile(
            r"\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|"
            r"github_pat_[A-Za-z0-9_]{20,})\b"
        ),
    ),
    (
        "Google API key",
        re.compile(r"\bAIza[0-9A-Za-z_-]{30,}\b"),
    ),
    (
        "Stripe secret key",
        re.compile(r"\bsk_(?:live|test)_[A-Za-z0-9]{16,}\b"),
    ),
    (
        "Slack token",
        re.compile(r"\bxox[baprs]-[A-Za-z0-9-]{10,}\b"),
    ),
    (
        "JWT token",
        re.compile(
            r"\beyJ[A-Za-z0-9_-]{10,}\."
            r"[A-Za-z0-9_-]{10,}\."
            r"[A-Za-z0-9_-]{10,}\b"
        ),
    ),
    (
        "Database URL with credentials",
        re.compile(
            r"\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?)://"
            r"[^/\s:@]+:[^@\s/]+@",
            re.IGNORECASE,
        ),
    ),
]

ENV_ASSIGNMENT_PATTERN = re.compile(
    r"""(?im)^\s*(?:export\s+)?"""
    r"""([A-Z0-9_]*(?:SECRET|PASSWORD|PASSWD|TOKEN|"""
    r"""API_KEY|PRIVATE_KEY|CLIENT_SECRET|ACCESS_KEY)"""
    r"""[A-Z0-9_]*)\s*=\s*"""
    r"""(['"])(.*?)\2\s*(?:#.*)?$"""
)

UNQUOTED_ENV_PATTERN = re.compile(
    r"""(?im)^\s*(?:export\s+)?"""
    r"""([A-Z0-9_]*(?:SECRET|PASSWORD|PASSWD|TOKEN|"""
    r"""API_KEY|PRIVATE_KEY|CLIENT_SECRET|ACCESS_KEY)"""
    r"""[A-Z0-9_]*)\s*=\s*([^#\r\n]+)"""
)

DATABASE_URL_PATTERN = re.compile(
    r"""(?i)(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?)://"""
    r"""[^/\s:@]+:[^@\s/]+@"""
)


class ScannerError(Exception):
    """Raised when repository scanning cannot be initialized."""


def is_placeholder(value: str) -> bool:
    """Identify common safe placeholder values."""

    cleaned = value.strip().strip("\"'").strip()
    lowered = cleaned.lower()

    if lowered in PLACEHOLDER_VALUES:
        return True

    if lowered.startswith("${") and lowered.endswith("}"):
        return True

    if lowered.startswith("<") and lowered.endswith(">"):
        return True

    if lowered.startswith(("your_", "your-")):
        return True

    if lowered.startswith(("replace_", "replace-")):
        return True

    if lowered.startswith(("example_", "example-")):
        return True

    return False


def is_excluded(path: Path) -> bool:
    """Check whether a path belongs to an excluded directory."""

    if any(part in EXCLUDED_DIRS for part in path.parts):
        return True
    
    # Skip test files
    path_str = str(path).lower()
    if any(pattern in path_str for pattern in [
        '/test/', '/tests/', '.test.js', '.spec.js',
        'test-setup', 'setup.js', 'mock', 'fixture',
        '/.env.example', '/.env.sample',
        '/docs/', '/README.md'
    ]):
        return True
    
    return False


def is_binary(path: Path, data: bytes) -> bool:
    """Identify binary files."""

    if path.suffix.lower() in BINARY_EXTENSIONS:
        return True

    return b"\x00" in data


def run_git(root: Path, *arguments: str) -> bytes:
    """Run Git without invoking a shell."""

    try:
        result = subprocess.run(
            ["git", "-C", str(root), *arguments],
            capture_output=True,
            check=True,
            timeout=30,
        )

        return result.stdout

    except (OSError, subprocess.SubprocessError) as exc:
        raise ScannerError("Git command failed.") from exc


def get_git_root(root: Path) -> Path:
    """Resolve the actual Git repository root."""

    output = run_git(root, "rev-parse", "--show-toplevel")

    try:
        return Path(os.fsdecode(output).strip()).resolve(strict=True)

    except OSError as exc:
        raise ScannerError("Unable to resolve Git repository root.") from exc


def get_tracked_files(root: Path) -> list[Path]:
    """Return eligible Git-tracked files."""

    output = run_git(root, "ls-files", "-z")

    files = []

    for item in output.split(b"\x00"):
        if not item:
            continue

        relative = Path(os.fsdecode(item))

        if relative.is_absolute() or ".." in relative.parts:
            raise ScannerError("Git returned an unsafe repository path.")

        if is_excluded(relative):
            continue

        files.append(root / relative)

    return files


def get_all_files(root: Path) -> tuple[list[Path], list[str]]:
    """Walk the working tree without following symbolic links."""

    files = []
    warnings = []

    def on_walk_error(error: OSError) -> None:
        warnings.append("Unable to traverse a repository directory.")

    for current, directories, filenames in os.walk(
        root,
        followlinks=False,
        onerror=on_walk_error,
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
                    f"Skipped symbolic link: {path.relative_to(root)}"
                )
                continue

            files.append(path)

    return files, warnings


def validate_path(
    path: Path,
    root: Path,
) -> tuple[Path | None, str | None]:
    """Validate a file and prevent repository-boundary escapes."""

    try:
        root_resolved = root.resolve(strict=True)

        if path.is_symlink():
            return None, "Symbolic link skipped"

        resolved = path.resolve(strict=True)

        resolved.relative_to(root_resolved)

        if not resolved.is_file():
            return None, "Not a regular file"

        return resolved, None

    except FileNotFoundError:
        return None, "File does not exist"

    except ValueError:
        return None, "Path escapes repository root"

    except OSError:
        return None, "Unable to inspect file"


def inspect_json_value(
    node,
    location: str,
    findings: list[str],
    inherited_sensitive: bool = False,
) -> None:
    """Inspect nested JSON objects and arrays for exposed credentials."""

    if isinstance(node, dict):

        for key, value in node.items():

            current = f"{location}.{key}"

            sensitive = (
                inherited_sensitive
                or bool(SECRET_KEY_PATTERN.search(str(key)))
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
                        f"{current}: populated sensitive configuration value"
                    )

                if DATABASE_URL_PATTERN.search(value):
                    findings.append(
                        f"{current}: database URL contains credentials"
                    )

                for description, pattern in TOKEN_PATTERNS:

                    if pattern.search(value):
                        findings.append(
                            f"{current}: {description}"
                        )

    elif isinstance(node, list):

        for index, value in enumerate(node):

            inspect_json_value(
                value,
                f"{location}[{index}]",
                findings,
                inherited_sensitive,
            )


def inspect_text(content: str) -> list[str]:
    """Inspect text for known token formats and sensitive assignments."""

    findings = []

    for description, pattern in TOKEN_PATTERNS:

        if pattern.search(content):
            findings.append(description)

    for match in ENV_ASSIGNMENT_PATTERN.finditer(content):

        key = match.group(1)
        value = match.group(3)

        if (
            SECRET_KEY_PATTERN.search(key)
            and not is_placeholder(value)
        ):
            findings.append(
                "Populated sensitive environment assignment"
            )

    for match in UNQUOTED_ENV_PATTERN.finditer(content):

        key = match.group(1)
        value = match.group(2)

        if (
            SECRET_KEY_PATTERN.search(key)
            and not is_placeholder(value)
        ):
            findings.append(
                "Populated sensitive environment assignment"
            )

    return sorted(set(findings))


def scan_file(
    path: Path,
    root: Path,
    max_file_size: int,
) -> tuple[list[str], str | None]:
    """Scan one file without printing its contents."""

    resolved, error = validate_path(path, root)

    if error:
        return [], error

    try:

        if resolved is None:
            return [], "Unable to resolve file"

        if resolved.stat().st_size > max_file_size:
            return [], "File exceeds configured size limit"

        data = resolved.read_bytes()

        if is_binary(resolved, data):
            return [], None

        if data.startswith(b"\xef\xbb\xbf"):
            return [], "UTF-8 BOM detected"

        content = data.decode("utf-8")

        findings = inspect_text(content)

        if resolved.suffix.lower() == ".json":

            try:
                parsed = json.loads(content)

            except json.JSONDecodeError:
                return [], "Invalid JSON"

            inspect_json_value(
                parsed,
                "$",
                findings,
            )

        return sorted(set(findings)), None

    except UnicodeDecodeError:
        return [], "Invalid UTF-8 encoding"

    except OSError:
        return [], "Unable to read file"


def parse_arguments():
    """Configure command-line arguments."""

    parser = argparse.ArgumentParser(
        description="MedOrbits repository secret scanner."
    )

    parser.add_argument(
        "--root",
        type=Path,
        default=Path.cwd(),
        help="Git repository root (default: current directory).",
    )

    parser.add_argument(
        "--all-files",
        action="store_true",
        help="Scan eligible tracked and untracked working-tree files.",
    )

    parser.add_argument(
        "--strict",
        action="store_true",
        help="Fail when any files cannot be scanned.",
    )

    parser.add_argument(
        "--max-file-size",
        type=int,
        default=DEFAULT_MAX_FILE_SIZE,
        help="Maximum file size in bytes.",
    )

    parser.add_argument(
        "--version",
        action="version",
        version=f"%(prog)s {VERSION}",
    )

    return parser.parse_args()


def main() -> int:
    """Execute repository scanning."""

    args = parse_arguments()

    if args.max_file_size <= 0:
        print("ERROR: Maximum file size must be positive.")
        return 2

    try:

        root = args.root.resolve(strict=True)

        if not root.is_dir():
            print("ERROR: Repository root must be a directory.")
            return 2

        if get_git_root(root) != root:
            print("ERROR: The selected directory is not the Git root.")
            return 2

        if args.all_files:
            files, warnings = get_all_files(root)

        else:
            files = get_tracked_files(root)
            warnings = []

    except (OSError, ScannerError):
        print("ERROR: Repository initialization failed.")
        return 2

    scanned = 0
    findings_count = 0
    incomplete = len(warnings)

    print("MedOrbits Repository Secret Scanner")
    print(f"Version: {VERSION}")

    print(
        "Mode: "
        + (
            "All eligible working-tree files"
            if args.all_files
            else "Git-tracked files"
        )
    )

    print("-" * 55)

    for warning in warnings:
        print(f"WARNING: {warning}")

    for path in sorted(set(files)):

        try:
            relative = path.relative_to(root)

        except ValueError:
            incomplete += 1
            print("WARNING: Skipped path outside repository root.")
            continue

        if is_excluded(relative):
            continue

        if (
            path.name.lower().startswith(".env")
            and path.name.lower() not in ALLOWED_ENV_FILES
        ):
            findings_count += 1

            print(
                f"FAIL: {relative}: "
                "Environment file should not be committed."
            )

            continue

        reasons, error = scan_file(
            path,
            root,
            args.max_file_size,
        )

        if error:
            incomplete += 1

            print(
                f"WARNING: {relative}: {error}"
            )

            continue

        scanned += 1

        for reason in reasons:

            findings_count += 1

            print(
                f"FAIL: {relative}: {reason}"
            )

    print("-" * 55)

    print(f"Files scanned: {scanned}")
    print(f"Potential findings: {findings_count}")
    print(f"Incomplete files: {incomplete}")

    if findings_count:

        print(
            "\nSECURITY FAILURE: "
            "Potential exposed credentials detected."
        )

        print(
            "Review affected files and rotate genuine exposed credentials."
        )

        return 1

    if incomplete:

        print(
            "\nWARNING: Repository scan was incomplete."
        )

        if args.strict:

            print(
                "STRICT MODE: Incomplete scan rejected."
            )

            return 2

        print(
            "SUCCESS: No potential secrets found in scanned files."
        )

        return 0

    print(
        "\nSUCCESS: No potential embedded secrets detected."
    )

    return 0


if __name__ == "__main__":
    sys.exit(main())
