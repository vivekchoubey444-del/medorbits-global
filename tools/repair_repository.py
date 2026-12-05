
#!/usr/bin/env python3
“””
MedOrbits — Controlled Repository Repair Utility
=================================================
File: tools/repair_repository.py
Version: 3.0.0
Python: >= 3.10
Dependencies: Python standard library only

DEFAULT BEHAVIOUR
——————
Read-only repository audit.

SAFE REPAIR
————
Only explicitly selected JSON files can be reformatted.
The repair process:
  1. Requires —apply.
  2. Requires —fix-json with an explicit relative path.
  3. Rejects paths outside the repository.
  4. Rejects symbolic links.
  5. Validates JSON before modifying it.
  6. Creates a timestamped backup.
  7. Writes atomically.
  8. Revalidates the result.

This tool DOES NOT:
  - Execute other repository scripts.
  - Run npm, pip, Git, shell commands or applications.
  - Install or update dependencies.
  - Modify package manifests or lockfiles automatically.
  - Modify environment files or secrets.
  - Run database migrations.
  - Deploy applications.
  - Modify files outside the repository.
  - Automatically rewrite source code.

Examples:
  python tools/repair_repository.py
  python tools/repair_repository.py —root .
  python tools/repair_repository.py —report
  python tools/repair_repository.py —fix-json config/settings.json —dry-run
  python tools/repair_repository.py —fix-json config/settings.json —apply

Exit codes:
  0 = Audit passed / repair successful
  1 = Repository issues found
  2 = Execution or configuration error
“””

from __future__ import annotations

import argparse
import ast
import csv
import hashlib
import json
import os
import platform
import re
import stat
import sys
import tempfile

from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


VERSION = “3.0.0”

MAX_FILES = 20000
MAX_FILE_SIZE = 20 * 1024 * 1024
MAX_TOTAL_SIZE = 1024 * 1024 * 1024

SKIP_DIRECTORIES = {
    “.git”,
    “.hg”,
    “.svn”,
    “node_modules”,
    “.venv”,
    “venv”,
    “__pycache__”,
    “.next”,
    “.nuxt”,
    “.output”,
    “dist”,
    “build”,
    “coverage”,
    “.cache”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “vendor”,
    “target”,
    “.turbo”,
    “.parcel-cache”,
}

TEXT_EXTENSIONS = {
    “.py”,
    “.js”,
    “.mjs”,
    “.cjs”,
    “.ts”,
    “.tsx”,
    “.jsx”,
    “.html”,
    “.htm”,
    “.css”,
    “.scss”,
    “.sass”,
    “.json”,
    “.jsonc”,
    “.yaml”,
    “.yml”,
    “.toml”,
    “.md”,
    “.txt”,
    “.sh”,
    “.bash”,
    “.sql”,
    “.xml”,
    “.svg”,
    “.env.example”,
    “.gitignore”,
    “.gitattributes”,
    “.editorconfig”,
    “.conf”,
    “.ini”,
    “.properties”,
}

SENSITIVE_NAMES = {
    “.env”,
    “.env.local”,
    “.env.production”,
    “id_rsa”,
    “id_ed25519”,
    “id_ecdsa”,
    “credentials.json”,
    “service-account.json”,
}

SECRET_PATTERNS = [
    (
        “Possible private key”,
        re.compile(
            r”——BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY——“
        ),
    ),
    (
        “Possible hardcoded API token”,
        re.compile(
            r”””(?i)\b(?:api[_-]?key|access[_-]?token|client[_-]?secret)
            \s*[:=]\s*[“’][A-Za-z0-9_\-./+=]{20,}[“’]”””,
            re.VERBOSE,
        ),
    ),
    (
        “Possible hardcoded password”,
        re.compile(
            r”””(?i)\b(?:password|passwd|secret)
            \s*[:=]\s*[“’][^”’\s]{8,}[“’]”””,
            re.VERBOSE,
        ),
    ),
]

CONFLICT_PATTERNS = [
    re.compile(r”^<<<<<<<(?: .*)?$”, re.MULTILINE),
    re.compile(r”^=======$”, re.MULTILINE),
    re.compile(r”^>>>>>>>(?: .*)?$”, re.MULTILINE),
]


class RepositoryError(Exception):
    “””Raised for unsafe or invalid repository operations.”””


class RepositoryAuditor:
    def __init__(
        self,
        root: Path,
        max_files: int = MAX_FILES,
        max_file_size: int = MAX_FILE_SIZE,
        max_total_size: int = MAX_TOTAL_SIZE,
    ) -> None:
        self.root = self.resolve_root(root)
        self.max_files = max_files
        self.max_file_size = max_file_size
        self.max_total_size = max_total_size

        self.files_scanned = 0
        self.total_bytes = 0

        self.issues: list[dict[str, Any]] = []
        self.warnings: list[dict[str, Any]] = []
        self.inventory: list[dict[str, Any]] = []
        self.json_files: list[Path] = []

        self.truncated = False

    @staticmethod
    def resolve_root(root: Path) -> Path:
        original = Path(os.path.abspath(root))

        try:
            original_stat = original.lstat()
        except OSError as exc:
            raise RepositoryError(
                f”Cannot access repository root: {exc}”
            ) from exc

        if stat.S_ISLNK(original_stat.st_mode):
            raise RepositoryError(
                “Repository root must not be a symbolic link.”
            )

        if not stat.S_ISDIR(original_stat.st_mode):
            raise RepositoryError(
                f”Repository root is not a directory: {original}”
            )

        return original.resolve(strict=True)

    def relative(self, path: Path) -> str:
        try:
            return path.relative_to(self.root).as_posix()
        except ValueError:
            return str(path)

    def add_issue(
        self,
        category: str,
        path: Path,
        message: str,
        severity: str = “error”,
    ) -> None:
        self.issues.append(
            {
                “category”: category,
                “path”: self.relative(path),
                “message”: message,
                “severity”: severity,
            }
        )

    def add_warning(
        self,
        category: str,
        path: Path,
        message: str,
    ) -> None:
        self.warnings.append(
            {
                “category”: category,
                “path”: self.relative(path),
                “message”: message,
            }
        )

    def safe_regular_file(self, path: Path) -> bool:
        try:
            info = path.lstat()
        except OSError:
            return False

        return stat.S_ISREG(info.st_mode)

    def read_bytes(self, path: Path) -> bytes:
        try:
            info = path.lstat()
        except OSError as exc:
            raise RepositoryError(
                f”Cannot inspect {self.relative(path)}: {exc}”
            ) from exc

        if stat.S_ISLNK(info.st_mode):
            raise RepositoryError(
                f”Symbolic links are not accepted: {self.relative(path)}”
            )

        if not stat.S_ISREG(info.st_mode):
            raise RepositoryError(
                f”Not a regular file: {self.relative(path)}”
            )

        if info.st_size > self.max_file_size:
            raise RepositoryError(
                f”File exceeds size limit: {self.relative(path)}”
            )

        flags = os.O_RDONLY | getattr(os, “O_NOFOLLOW”, 0)

        try:
            fd = os.open(path, flags)
        except OSError as exc:
            raise RepositoryError(
                f”Cannot safely open {self.relative(path)}: {exc}”
            ) from exc

        try:
            opened = os.fstat(fd)

            if not stat.S_ISREG(opened.st_mode):
                raise RepositoryError(
                    f”File changed type while opening: {self.relative(path)}”
                )

            if opened.st_size > self.max_file_size:
                raise RepositoryError(
                    f”File exceeds size limit: {self.relative(path)}”
                )

            with os.fdopen(fd, “rb”, closefd=False) as handle:
                content = handle.read(self.max_file_size + 1)

            if len(content) > self.max_file_size:
                raise RepositoryError(
                    f”File exceeds size limit: {self.relative(path)}”
                )

            return content
        finally:
            os.close(fd)

    def walk(self) -> list[Path]:
        collected: list[Path] = []

        for current, directories, filenames in os.walk(
            self.root,
            topdown=True,
            followlinks=False,
        ):
            current_path = Path(current)

            safe_directories = []

            for directory in directories:
                candidate = current_path / directory

                if directory in SKIP_DIRECTORIES:
                    continue

                try:
                    info = candidate.lstat()
                except OSError:
                    self.add_warning(
                        “filesystem”,
                        candidate,
                        “Unable to inspect directory.”,
                    )
                    continue

                if stat.S_ISLNK(info.st_mode):
                    self.add_warning(
                        “symbolic-link”,
                        candidate,
                        “Symbolic directory skipped.”,
                    )
                    continue

                if stat.S_ISDIR(info.st_mode):
                    safe_directories.append(directory)

            directories[:] = safe_directories

            for filename in filenames:
                candidate = current_path / filename

                if len(collected) >= self.max_files:
                    self.truncated = True
                    break

                try:
                    info = candidate.lstat()
                except OSError as exc:
                    self.add_warning(
                        “filesystem”,
                        candidate,
                        f”Cannot inspect file: {exc}”,
                    )
                    continue

                if stat.S_ISLNK(info.st_mode):
                    self.add_warning(
                        “symbolic-link”,
                        candidate,
                        “Symbolic file skipped.”,
                    )
                    continue

                if not stat.S_ISREG(info.st_mode):
                    continue

                if info.st_size > self.max_file_size:
                    self.add_warning(
                        “file-size”,
                        candidate,
                        “File exceeds scan size limit.”,
                    )
                    continue

                self.total_bytes += info.st_size

                if self.total_bytes > MAX_TOTAL_SIZE:
                    self.truncated = True
                    break

                collected.append(candidate)

            if self.truncated:
                break

        return collected

    def inspect_file(self, path: Path) -> None:
        self.files_scanned += 1

        relative = self.relative(path)
        name = path.name.lower()

        try:
            content = self.read_bytes(path)
        except RepositoryError as exc:
            self.add_warning(“read”, path, str(exc))
            return

        digest = hashlib.sha256(content).hexdigest()

        self.inventory.append(
            {
                “path”: relative,
                “size”: len(content),
                “sha256”: digest,
            }
        )

        if name in SENSITIVE_NAMES:
            self.add_warning(
                “sensitive-file”,
                path,
                “Potentially sensitive file exists in repository.”,
            )

        if path.suffix.lower() == “.json”:
            self.json_files.append(path)
            self.inspect_json(path, content)

        if path.suffix.lower() == “.py”:
            self.inspect_python(path, content)

        if path.suffix.lower() in {
            “.js”,
            “.mjs”,
            “.cjs”,
            “.ts”,
            “.tsx”,
            “.jsx”,
        }:
            self.inspect_javascript_text(path, content)

        if path.suffix.lower() in TEXT_EXTENSIONS or name in {
            “.gitignore”,
            “.gitattributes”,
            “.editorconfig”,
        }:
            self.inspect_text(path, content)

    def inspect_json(self, path: Path, content: bytes) -> None:
        try:
            text = content.decode(“utf-8-sig”)
        except UnicodeDecodeError:
            self.add_issue(
                “json-encoding”,
                path,
                “JSON file is not valid UTF-8.”,
            )
            return

        try:
            json.loads(text)
        except json.JSONDecodeError as exc:
            self.add_issue(
                “json-syntax”,
                path,
                f”Invalid JSON at line {exc.lineno}, column {exc.colno}: {exc.msg}”,
            )

    def inspect_python(self, path: Path, content: bytes) -> None:
        try:
            source = content.decode(“utf-8-sig”)
        except UnicodeDecodeError:
            self.add_issue(
                “python-encoding”,
                path,
                “Python source is not valid UTF-8.”,
            )
            return

        try:
            ast.parse(
                source,
                filename=self.relative(path),
            )
        except SyntaxError as exc:
            self.add_issue(
                “python-syntax”,
                path,
                f”Syntax error at line {exc.lineno}: {exc.msg}”,
            )

    def inspect_javascript_text(
        self,
        path: Path,
        content: bytes,
    ) -> None:
        try:
            source = content.decode(“utf-8-sig”)
        except UnicodeDecodeError:
            self.add_warning(
                “javascript-encoding”,
                path,
                “Source is not valid UTF-8; syntax was not inspected.”,
            )
            return

        if “\x00” in source:
            self.add_warning(
                “javascript-binary”,
                path,
                “NUL byte found in source file.”,
            )

        # This utility deliberately does not invoke Node or another runtime.
        # Full JavaScript/TypeScript syntax validation belongs to the
        # project’s dedicated lint and validation tools.

    def inspect_text(self, path: Path, content: bytes) -> None:
        try:
            source = content.decode(“utf-8-sig”)
        except UnicodeDecodeError:
            return

        for pattern in CONFLICT_PATTERNS:
            if pattern.search(source):
                self.add_issue(
                    “merge-conflict”,
                    path,
                    “Possible unresolved Git merge-conflict marker.”,
                )
                break

        for label, pattern in SECRET_PATTERNS:
            if pattern.search(source):
                self.add_warning(
                    “possible-secret”,
                    path,
                    f”{label} pattern detected. Review manually; this may be a false positive.”,
                )

    def inspect_package_files(self) -> None:
        package_path = self.root / “package.json”
        lock_path = self.root / “package-lock.json”

        if not package_path.exists():
            self.add_warning(
                “package”,
                package_path,
                “No package.json found at repository root.”,
            )
            return

        try:
            package = json.loads(
                self.read_bytes(package_path).decode(“utf-8-sig”)
            )
        except (RepositoryError, UnicodeDecodeError, json.JSONDecodeError) as exc:
            self.add_issue(
                “package”,
                package_path,
                f”Cannot inspect package.json: {exc}”,
            )
            return

        if not isinstance(package, dict):
            self.add_issue(
                “package”,
                package_path,
                “package.json root must be an object.”,
            )
            return

        if not isinstance(package.get(“name”), str) or not package[“name”]:
            self.add_issue(
                “package”,
                package_path,
                “package.json is missing a valid name.”,
            )

        if not isinstance(package.get(“version”), str):
            self.add_issue(
                “package”,
                package_path,
                “package.json is missing a version string.”,
            )

        if not lock_path.exists():
            self.add_warning(
                “package-lock”,
                lock_path,
                “package-lock.json is missing.”,
            )
            return

        try:
            lock = json.loads(
                self.read_bytes(lock_path).decode(“utf-8-sig”)
            )
        except (RepositoryError, UnicodeDecodeError, json.JSONDecodeError) as exc:
            self.add_issue(
                “package-lock”,
                lock_path,
                f”Cannot inspect package-lock.json: {exc}”,
            )
            return

        if not isinstance(lock, dict):
            self.add_issue(
                “package-lock”,
                lock_path,
                “package-lock.json root must be an object.”,
            )
            return

        if lock.get(“name”) and lock[“name”] != package.get(“name”):
            self.add_issue(
                “package-lock”,
                lock_path,
                “package name does not match package-lock.json.”,
            )

        if lock.get(“version”) and lock[“version”] != package.get(“version”):
            self.add_issue(
                “package-lock”,
                lock_path,
                “package version does not match package-lock.json.”,
            )

        root_entry = lock.get(“packages”, {}).get(“”)

        if not isinstance(root_entry, dict):
            self.add_warning(
                “package-lock”,
                lock_path,
                ‘Lockfile does not contain a root packages[“”] entry.’,
            )
            return

        for field in (
            “dependencies”,
            “devDependencies”,
            “optionalDependencies”,
            “peerDependencies”,
        ):
            expected = package.get(field, {})
            actual = root_entry.get(field, {})

            if expected != actual:
                self.add_issue(
                    “package-lock”,
                    lock_path,
                    f”Root {field} does not match package.json.”,
                )

    def run(self) -> None:
        log(“Starting read-only repository audit.”)
        log(f”Repository: {self.root}”)

        files = self.walk()

        for file_path in files:
            self.inspect_file(file_path)

        self.inspect_package_files()

        if self.truncated:
            self.add_warning(
                “scan-limit”,
                self.root,
                “Scan stopped after reaching a configured safety limit. Audit is incomplete.”,
            )

    def summary(self) -> dict[str, Any]:
        return {
            “tool”: “MedOrbits Repository Repair Utility”,
            “version”: VERSION,
            “timestamp”: datetime.now(timezone.utc).isoformat(),
            “root”: str(self.root),
            “platform”: platform.platform(),
            “python”: platform.python_version(),
            “files_scanned”: self.files_scanned,
            “bytes_scanned”: self.total_bytes,
            “truncated”: self.truncated,
            “issue_count”: len(self.issues),
            “warning_count”: len(self.warnings),
            “issues_by_category”: dict(
                Counter(item[“category”] for item in self.issues)
            ),
            “warnings_by_category”: dict(
                Counter(item[“category”] for item in self.warnings)
            ),
            “issues”: self.issues,
            “warnings”: self.warnings,
        }

    def print_report(self) -> None:
        print(“\n” + “=“ * 68)
        print(“MEDORBITS REPOSITORY AUDIT”)
        print(“=“ * 68)

        print(f”Files scanned : {self.files_scanned}”)
        print(f”Bytes scanned : {self.total_bytes:,}”)
        print(f”Issues        : {len(self.issues)}”)
        print(f”Warnings      : {len(self.warnings)}”)
        print(f”Scan complete : {‘No’ if self.truncated else ‘Yes’}”)

        if self.issues:
            print(“\nISSUES”)
            print(“-“ * 68)

            for item in self.issues:
                print(
                    f”[{item[‘category’]}] “
                    f”{item[‘path’]}: {item[‘message’]}”
                )

        if self.warnings:
            print(“\nWARNINGS”)
            print(“-“ * 68)

            for item in self.warnings:
                print(
                    f”[{item[‘category’]}] “
                    f”{item[‘path’]}: {item[‘message’]}”
                )

        print(“\n” + “=“ * 68)

        if self.issues:
            print(“RESULT: REVIEW REQUIRED”)
        elif self.truncated:
            print(“RESULT: INCOMPLETE AUDIT”)
        else:
            print(“RESULT: NO AUTOMATICALLY DETECTED ERRORS”)

        print(“=“ * 68)


def safe_target(root: Path, relative: str) -> Path:
    candidate = Path(relative)

    if candidate.is_absolute():
        raise RepositoryError(
            “—fix-json requires a relative path inside the repository.”
        )

    if “..” in candidate.parts:
        raise RepositoryError(
            “Parent-directory traversal is not allowed.”
        )

    target = root / candidate

    # Inspect every existing path component for symlinks.
    current = root

    for part in candidate.parts:
        current = current / part

        try:
            info = current.lstat()
        except FileNotFoundError as exc:
            raise RepositoryError(
                f”Target does not exist: {relative}”
            ) from exc

        if stat.S_ISLNK(info.st_mode):
            raise RepositoryError(
                f”Symbolic links are not allowed: {relative}”
            )

    resolved = target.resolve(strict=True)

    try:
        resolved.relative_to(root)
    except ValueError as exc:
        raise RepositoryError(
            “Target resolves outside the repository.”
        ) from exc

    if not resolved.is_file():
        raise RepositoryError(
            “Selected target is not a regular file.”
        )

    if resolved.suffix.lower() != “.json”:
        raise RepositoryError(
            “—fix-json can only repair .json files.”
        )

    return resolved


def backup_file(target: Path, content: bytes) -> Path:
    timestamp = datetime.now(timezone.utc).strftime(
        “%Y%m%dT%H%M%SZ”
    )

    backup = target.with_name(
        f”{target.name}.backup-{timestamp}”
    )

    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL
    flags |= getattr(os, “O_NOFOLLOW”, 0)

    fd = os.open(
        backup,
        flags,
        0o600,
    )

    try:
        with os.fdopen(fd, “wb”, closefd=False) as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())
    finally:
        os.close(fd)

    return backup


def atomic_write(target: Path, content: bytes) -> None:
    original_stat = target.lstat()

    if stat.S_ISLNK(original_stat.st_mode):
        raise RepositoryError(
            “Target became a symbolic link before writing.”
        )

    if not stat.S_ISREG(original_stat.st_mode):
        raise RepositoryError(
            “Target is no longer a regular file.”
        )

    fd, temporary_name = tempfile.mkstemp(
        prefix=“.medorbits-repair-“,
        suffix=“.tmp”,
        dir=target.parent,
    )

    temporary = Path(temporary_name)

    try:
        with os.fdopen(fd, “wb”) as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())

        os.chmod(
            temporary,
            stat.S_IMODE(original_stat.st_mode),
        )

        # Recheck immediately before replacement.
        current_stat = target.lstat()

        if stat.S_ISLNK(current_stat.st_mode):
            raise RepositoryError(
                “Target became a symbolic link before replacement.”
            )

        if not stat.S_ISREG(current_stat.st_mode):
            raise RepositoryError(
                “Target changed type before replacement.”
            )

        os.replace(temporary, target)

    finally:
        try:
            temporary.unlink(missing_ok=True)
        except OSError:
            pass


def repair_json(
    root: Path,
    relative_path: str,
    apply: bool,
) -> bool:
    target = safe_target(root, relative_path)

    flags = os.O_RDONLY | getattr(os, “O_NOFOLLOW”, 0)
    fd = os.open(target, flags)

    try:
        opened_stat = os.fstat(fd)

        if not stat.S_ISREG(opened_stat.st_mode):
            raise RepositoryError(“Selected JSON target is not regular.”)

        if opened_stat.st_size > MAX_FILE_SIZE:
            raise RepositoryError(“Selected JSON file exceeds size limit.”)

        with os.fdopen(fd, “rb”, closefd=False) as handle:
            original = handle.read(MAX_FILE_SIZE + 1)
    finally:
        os.close(fd)

    if len(original) > MAX_FILE_SIZE:
        raise RepositoryError(“Selected JSON file exceeds size limit.”)

    try:
        text = original.decode(“utf-8-sig”)
        data = json.loads(text)
    except UnicodeDecodeError as exc:
        raise RepositoryError(
            f”JSON is not valid UTF-8: {exc}”
        ) from exc
    except json.JSONDecodeError as exc:
        raise RepositoryError(
            “JSON syntax is invalid. Formatting cannot repair invalid JSON: “
            f”line {exc.lineno}, column {exc.colno}: {exc.msg}”
        ) from exc

    repaired_text = (
        json.dumps(
            data,
            indent=2,
            ensure_ascii=False,
        )
        + “\n”
    )

    repaired = repaired_text.encode(“utf-8”)

    if repaired == original:
        print(f”UNCHANGED: {relative_path}”)
        print(“JSON is already formatted.”)
        return True

    print(f”CHANGE REQUIRED: {relative_path}”)

    if not apply:
        print(“Dry-run only. No file was modified.”)
        return True

    backup = backup_file(target, original)
    print(f”BACKUP: {backup.name}”)

    atomic_write(target, repaired)

    # Verify written file.
    try:
        verification = json.loads(
            target.read_text(encoding=“utf-8”)
        )
    except (OSError, json.JSONDecodeError) as exc:
        raise RepositoryError(
            f”Post-write JSON verification failed: {exc}”
        ) from exc

    if verification != data:
        raise RepositoryError(
            “Post-write JSON content differs from original data.”
        )

    print(f”REPAIRED: {relative_path}”)
    return True


def write_reports(
    auditor: RepositoryAuditor,
) -> tuple[Path, Path]:
    report_directory = auditor.root / “repository-reports”

    if report_directory.exists():
        info = report_directory.lstat()

        if stat.S_ISLNK(info.st_mode):
            raise RepositoryError(
                “repository-reports must not be a symbolic link.”
            )

        if not stat.S_ISDIR(info.st_mode):
            raise RepositoryError(
                “repository-reports exists but is not a directory.”
            )
    else:
        report_directory.mkdir(
            mode=0o700,
            parents=False,
            exist_ok=False,
        )

    timestamp = datetime.now(timezone.utc).strftime(
        “%Y%m%dT%H%M%SZ”
    )

    json_path = report_directory / f”audit-{timestamp}.json”
    csv_path = report_directory / f”audit-{timestamp}.csv”

    payload = json.dumps(
        auditor.summary(),
        indent=2,
        ensure_ascii=False,
    ) + “\n”

    json_path.write_text(
        payload,
        encoding=“utf-8”,
    )

    with csv_path.open(
        “w”,
        newline=“”,
        encoding=“utf-8”,
    ) as handle:
        writer = csv.DictWriter(
            handle,
            fieldnames=[
                “type”,
                “category”,
                “path”,
                “message”,
            ],
        )

        writer.writeheader()

        for issue in auditor.issues:
            writer.writerow(
                {
                    “type”: “issue”,
                    **issue,
                }
            )

        for warning in auditor.warnings:
            writer.writerow(
                {
                    “type”: “warning”,
                    **warning,
                }
            )

    return json_path, csv_path


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            “Audit a MedOrbits repository and perform explicitly “
            “authorized JSON formatting repairs.”
        )
    )

    parser.add_argument(
        “—root”,
        default=str(Path(__file__).resolve().parent.parent),
        help=“Repository root directory.”,
    )

    parser.add_argument(
        “—report”,
        action=“store_true”,
        help=“Write JSON and CSV audit reports.”,
    )

    parser.add_argument(
        “—fix-json”,
        metavar=“RELATIVE_PATH”,
        help=“Select one JSON file for formatting repair.”,
    )

    parser.add_argument(
        “—apply”,
        action=“store_true”,
        help=“Apply the selected repair. Requires —fix-json.”,
    )

    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Preview the selected repair without modifying files.”,
    )

    parser.add_argument(
        “—max-files”,
        type=int,
        default=MAX_FILES,
        help=f”Maximum number of files to inspect (default: {MAX_FILES}).”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=VERSION,
    )

    return parser


def main() -> int:
    parser = build_parser()
    args = parser.parse_args()

    if args.max_files < 1 or args.max_files > MAX_FILES:
        parser.error(
            f”—max-files must be between 1 and {MAX_FILES}.”
        )

    if args.apply and not args.fix_json:
        parser.error(“—apply requires —fix-json.”)

    if args.dry_run and args.apply:
        parser.error(“—dry-run and —apply cannot be combined.”)

    if args.fix_json and args.report:
        parser.error(
            “Run JSON repair and audit report generation separately.”
        )

    try:
        auditor = RepositoryAuditor(
            root=Path(args.root),
            max_files=args.max_files,
        )

        if args.fix_json:
            repair_json(
                root=auditor.root,
                relative_path=args.fix_json,
                apply=args.apply,
            )

            return 0

        auditor.run()
        auditor.print_report()

        if args.report:
            json_report, csv_report = write_reports(auditor)

            print(“\nREPORTS CREATED”)
            print(f”JSON: {json_report}”)
            print(f”CSV : {csv_report}”)

        if auditor.issues or auditor.truncated:
            return 1

        return 0

    except (RepositoryError, OSError, ValueError) as exc:
        print(
            f”[MedOrbits] ERROR: {exc}”,
            file=sys.stderr,
        )
        return 2


if __name__ == “__main__”:
    raise SystemExit(main())
