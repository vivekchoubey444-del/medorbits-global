
#!/usr/bin/env python3
“””
MedOrbits Repository Secret Scanner
Version: 3.1.0

Scans tracked repository files for potential exposed credentials.

Features:
- Git-tracked file scanning by default.
- Optional working-tree scanning with —all-files.
- Detection of common API keys and private keys.
- Detection of secret-like configuration assignments.
- Detection of committed .env files.
- Placeholder awareness.
- File-size limits.
- Symlink protection.
- Strict handling of incomplete scans.
- Never prints detected secret values.

Exit codes:
    0: No findings.
    1: Potential secrets detected.
    2: Scanner error or incomplete strict scan.
“””

from __future__ import annotations

import argparse
import os
import re
import subprocess
import sys
from pathlib import Path


VERSION = “3.1.0”
DEFAULT_MAX_FILE_SIZE = 2 * 1024 * 1024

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
    “.ruff_cache”,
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
    “replace-with-your-secret”,
    “not_set”,
    “not-configured”,
}

SECRET_PATTERNS = [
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
        “Database URL with credentials”,
        re.compile(
            r”\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?)://“
            r”[^/\s:@]+:[^@\s/]+@“,
            re.IGNORECASE,
        ),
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
        “Generic high-entropy credential”,
        re.compile(
            r”(?i)\b(?:api[_-]?key|access[_-]?token|”
            r”client[_-]?secret|secret[_-]?key)”
            r”\s*[:=]\s*[‘\”]?”
            r”([A-Za-z0-9_./+=-]{32,})”
        ),
    ),
]

SECRET_ASSIGNMENT_PATTERN = re.compile(
    r”””(?ix)
    [“’]?
    (?:password|passwd|secret|token|api[_-]?key|
       private[_-]?key|client[_-]?secret|
       access[_-]?key|refresh[_-]?token|
       webhook[_-]?secret)
    [“’]?
    \s*[:=]\s*
    [“’]?
    ([^”’#,\s}]+)
    “””
)

ENV_ASSIGNMENT_PATTERN = re.compile(
    r”””(?ix)
    ^\s*(?:export\s+)?
    [A-Z0-9_]*(?:SECRET|PASSWORD|TOKEN|API_KEY|PRIVATE_KEY)
    [A-Z0-9_]*\s*=\s*
    [“’]?([^”’#\s]+)
    “””
)

SECRET_FILENAME_PATTERN = re.compile(
    r”^\.env(?:\..+)?$”,
    re.IGNORECASE,
)


def is_placeholder(value: str) -> bool:
    “””Identify common non-secret example values.”””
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


def is_binary(data: bytes) -> bool:
    “””Detect binary content.”””
    return b”\x00” in data


def is_excluded(path: Path) -> bool:
    “””Check excluded directories and generated files.”””
    if any(part in EXCLUDED_DIRS for part in path.parts):
        return True

    return False


def is_allowed_env_file(path: Path) -> bool:
    “””Check whether an environment file is an approved example.”””
    return path.name.lower() in ALLOWED_ENV_FILES


def is_sensitive_env_file(path: Path) -> bool:
    “””Identify real environment files.”””
    return (
        SECRET_FILENAME_PATTERN.match(path.name) is not None
        and not is_allowed_env_file(path)
    )


def get_git_root(root: Path) -> Path:
    “””Find the Git repository root.”””
    result = subprocess.run(
        [“git”, “-C”, str(root), “rev-parse”, “—show-toplevel”],
        capture_output=True,
        text=True,
        check=True,
    )

    return Path(result.stdout.strip()).resolve()


def get_tracked_files(root: Path) -> list[Path]:
    “””Return files tracked by Git.”””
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
        candidate = root / relative

        if is_excluded(relative):
            continue

        files.append(candidate)

    return files


def get_all_files(root: Path) -> tuple[list[Path], list[str]]:
    “””Discover eligible working-tree files.”””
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

            try:
                if path.is_symlink():
                    warnings.append(
                        f”Skipped symbolic link: {path.relative_to(root)}”
                    )
                    continue

                files.append(path)

            except OSError:
                warnings.append(f”Unable to inspect: {path}”)

    return files, warnings


def validate_path(path: Path, root: Path) -> tuple[Path | None, str | None]:
    “””Ensure a file stays inside the repository.”””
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
        return None, “Unable to inspect file path”


def inspect_text(content: str) -> list[str]:
    “””Inspect file contents without returning secret values.”””
    findings = []

    for description, pattern in SECRET_PATTERNS:
        for match in pattern.finditer(content):
            matched_value = match.group(0)

            if description == “Generic high-entropy credential”:
                captured = match.group(1)

                if is_placeholder(captured):
                    continue

            findings.append(description)
            break

    for line in content.splitlines():
        env_match = ENV_ASSIGNMENT_PATTERN.search(line)

        if env_match:
            value = env_match.group(1).strip()

            if not is_placeholder(value):
                findings.append(“Populated sensitive environment variable”)

        assignment_match = SECRET_ASSIGNMENT_PATTERN.search(line)

        if assignment_match:
            value = assignment_match.group(1).strip()

            if not is_placeholder(value):
                findings.append(“Populated secret-like assignment”)

    return sorted(set(findings))


def scan_file(
    path: Path,
    root: Path,
    max_file_size: int,
) -> tuple[list[str], str | None]:
    “””Scan a single file.”””
    resolved, error = validate_path(path, root)

    if error:
        return [], error

    try:
        if resolved is None:
            return [], “Unable to resolve file”

        if resolved.stat().st_size > max_file_size:
            return [], “File exceeds configured size limit”

        data = resolved.read_bytes()

        if is_binary(data):
            return [], None

        text = data.decode(“utf-8”)

        return inspect_text(text), None

    except UnicodeDecodeError:
        return [], “Invalid UTF-8 or unsupported text encoding”

    except OSError:
        return [], “Unable to read file”


def parse_arguments() -> argparse.Namespace:
    “””Parse command-line arguments.”””
    parser = argparse.ArgumentParser(
        description=“Scan MedOrbits repository for potential exposed secrets.”
    )

    parser.add_argument(
        “—root”,
        type=Path,
        default=Path.cwd(),
        help=“Repository root directory.”,
    )

    parser.add_argument(
        “—all-files”,
        action=“store_true”,
        help=“Scan eligible working-tree files, including untracked files.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Return exit code 2 if the scan is incomplete.”,
    )

    parser.add_argument(
        “—max-file-size”,
        type=int,
        default=DEFAULT_MAX_FILE_SIZE,
        help=“Maximum file size in bytes.”,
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
            print(“ERROR: Repository root is not a directory.”)
            return 2

        git_root = get_git_root(root)

        if git_root != root:
            print(“ERROR: The selected root is not the Git repository root.”)
            return 2

        if args.all_files:
            files, warnings = get_all_files(root)
        else:
            files = get_tracked_files(root)
            warnings = []

    except (OSError, subprocess.CalledProcessError) as error:
        print(f”ERROR: Unable to initialize repository scan: {error}”)
        return 2

    findings_count = 0
    scanned_count = 0
    incomplete_count = len(warnings)

    print(“MedOrbits Repository Secret Scanner”)
    print(f”Version: {VERSION}”)
    print(f”Repository: {root}”)
    print(f”Scan mode: {‘All eligible files’ if args.all_files else ‘Git tracked files’}”)
    print(“-“ * 55)

    for warning in warnings:
        print(f”WARNING: {warning}”)

    for path in sorted(set(files)):
        relative = path.relative_to(root)

        if is_excluded(relative):
            continue

        if is_sensitive_env_file(path):
            findings_count += 1
            print(
                f”FAIL: {relative}: “
                “Sensitive environment file should not be committed.”
            )
            continue

        reasons, error = scan_file(
            path,
            root,
            args.max_file_size,
        )

        if error:
            incomplete_count += 1
            print(f”WARNING: {relative}: {error}”)
            continue

        scanned_count += 1

        if reasons:
            findings_count += 1

            for reason in reasons:
                print(f”FAIL: {relative}: {reason}”)

    print(“-“ * 55)
    print(f”Files scanned: {scanned_count}”)
    print(f”Potential findings: {findings_count}”)
    print(f”Incomplete files: {incomplete_count}”)

    if findings_count:
        print(
            “\nSECURITY FAILURE: Potential exposed credentials detected.”
        )
        print(
            “Inspect the affected files privately. “
            “Rotate any genuine exposed credentials.”
        )
        return 1

    if incomplete_count:
        print(“\nWARNING: The scan was incomplete.”)

        if args.strict:
            print(“STRICT MODE: Failing incomplete security scan.”)
            return 2

        print(“Non-strict mode: Review skipped files.”)
        return 0

    print(“\nSUCCESS: No potential embedded secrets detected.”)
    return 0


if __name__ == “__main__”:
    sys.exit(main())
