#!/usr/bin/env python3
“””
MEDORBITS MASTER REPOSITORY AUDITOR
===================================

File: tools/master_repository_repair.py
Version: 2.2.0
Python: >= 3.10

Purpose:
    Bounded, read-only repository auditing.

Features:
    - Safe repository inventory and SHA-256 hashing
    - Duplicate file detection
    - Python syntax validation
    - JavaScript and shell syntax validation
    - JSON, YAML and TOML validation
    - Package manifest inspection
    - HTML structural and local reference checks
    - JavaScript import discovery
    - API route candidate discovery
    - Git conflict marker detection
    - Sensitive filename review
    - Folder index mapping
    - Optional node_modules inspection
    - JSON and CSV reports

Safety:
    - No application execution
    - No npm install
    - No database connections
    - No deployment
    - No Git modifications
    - No automatic source repairs
    - Reports require —write-reports
    - Reports are written to a unique timestamped directory

Exit codes:
    0 = Completed without blocking failures
    1 = Completed with audit failures
    2 = Incomplete or unsafe execution
“””

from __future__ import annotations

import argparse
import ast
import csv
import hashlib
import html.parser
import io
import json
import os
import re
import shutil
import stat
import subprocess
import sys
import tempfile
import time
import tokenize

from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional
from urllib.parse import unquote, urlsplit


VERSION = “2.2.0”

DEFAULT_MAX_FILES = 20_000
DEFAULT_MAX_FILE_SIZE = 20 * 1024 * 1024
MAX_REPORT_SIZE = 50 * 1024 * 1024
DEFAULT_TIMEOUT = 30
READ_CHUNK_SIZE = 1024 * 1024

REPORT_DIRECTORY = “repository-reports”

PRUNED_DIRECTORIES = {
    “.git”, “.hg”, “.svn”, “node_modules”,
    “.venv”, “venv”, “__pycache__”, “.next”,
    “.nuxt”, “dist”, “build”, “coverage”,
    “.cache”, “.pytest_cache”, “.mypy_cache”,
    “.ruff_cache”, “.tox”, “.turbo”,
    REPORT_DIRECTORY,
}

TEXT_EXTENSIONS = {
    “.py”, “.js”, “.mjs”, “.cjs”, “.jsx”, “.ts”, “.tsx”,
    “.json”, “.jsonc”, “.yaml”, “.yml”, “.toml”,
    “.html”, “.htm”, “.css”, “.scss”, “.sass”, “.less”,
    “.md”, “.txt”, “.xml”, “.svg”, “.sql”,
    “.sh”, “.bash”, “.env”, “.ini”, “.cfg”,
    “.conf”, “.properties”, “.gitignore”, “.npmrc”,
    “.dockerignore”, “.editorconfig”,
}

SENSITIVE_NAMES = {
    “.env”,
    “id_rsa”,
    “id_ed25519”,
    “id_ecdsa”,
    “server.key”,
    “private.key”,
    “credentials.json”,
    “service-account.json”,
}

SAFE_ENV_TEMPLATES = {
    “.env.example”,
    “.env.sample”,
    “.env.template”,
    “.env.test.example”,
    “.env.development.example”,
}

CONFLICT_PATTERNS = [
    re.compile(r”^<<<<<<<(?: .*)?$”),
    re.compile(r”^=======$”),
    re.compile(r”^>>>>>>>(?: .*)?$”),
    re.compile(r”^\|\|\|\|\|\|\|(?: .*)?$”),
]

JS_IMPORT_PATTERN = re.compile(
    r”””(?:\bimport\s+(?:[^;]*?\s+from\s+)?|”””
    r”””\bexport\s+[^;]*?\s+from\s+|”””
    r”””\brequire\s*\(\s*)”””
    r”””[‘”]([^’”]+)[‘”]”””,
    re.MULTILINE,
)

ROUTE_PATTERN = re.compile(
    r”””(?:app|router|apiRouter)\s*\.\s*”””
    r”””(get|post|put|patch|delete|options|head|all)\s*”””
    r”””\(\s*[‘”`]([^’”`]+)[‘”`]”””,
    re.IGNORECASE,
)


class AuditError(Exception):
    “””Raised for unsafe or incomplete audit operations.”””


class DuplicateJSONKeyError(ValueError):
    “””Raised when JSON contains duplicate object keys.”””


def log(message: str, level: str = “INFO”) -> None:
    print(f”[{level}] {message}”)


# =============================================================================
# PATH VALIDATION
# =============================================================================

def lexical_absolute(path: Path | str) -> Path:
    “””Return an absolute path without resolving symbolic links.”””
    return Path(
        os.path.abspath(
            os.path.expanduser(os.fspath(path))
        )
    )


def has_symlink_component(path: Path) -> bool:
    “””Detect symbolic links in existing path components.”””
    path = lexical_absolute(path)
    current = Path(path.anchor)

    for component in path.parts[1:]:
        current = current / component

        try:
            metadata = current.lstat()
        except FileNotFoundError:
            return False
        except OSError:
            return True

        if stat.S_ISLNK(metadata.st_mode):
            return True

    return False


def is_inside(root: Path, target: Path) -> bool:
    “””Check lexical containment.”””
    try:
        target.relative_to(root)
        return True
    except ValueError:
        return False


def safe_path(root: Path, target: Path) -> bool:
    “””Check lexical containment and reject symlink components.”””
    root = lexical_absolute(root)
    target = lexical_absolute(target)

    if not is_inside(root, target):
        return False

    if has_symlink_component(root):
        return False

    if has_symlink_component(target):
        return False

    try:
        return stat.S_ISDIR(root.lstat().st_mode)
    except OSError:
        return False


def validate_root(raw_root: str) -> Path:
    “””Validate repository root without following root symlinks.”””
    original = lexical_absolute(raw_root)

    if has_symlink_component(original):
        raise AuditError(
            “Repository root contains a symbolic link.”
        )

    try:
        metadata = original.lstat()
    except OSError as exc:
        raise AuditError(
            f”Cannot inspect repository root: {exc}”
        ) from exc

    if not stat.S_ISDIR(metadata.st_mode):
        raise AuditError(
            “Repository root must be a directory.”
        )

    try:
        root = original.resolve(strict=True)
    except (OSError, RuntimeError, ValueError) as exc:
        raise AuditError(
            f”Cannot resolve repository root: {exc}”
        ) from exc

    git_marker = root / “.git”
    github_marker = root / “.github”

    if not (
        git_marker.exists()
        or (
            github_marker.exists()
            and github_marker.is_dir()
            and not github_marker.is_symlink()
        )
    ):
        raise AuditError(
            “Repository not detected. Expected .git or .github.”
        )

    return root


def duplicate_json_keys(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    “””Reject duplicate JSON object keys.”””
    result: dict[str, Any] = {}

    for key, value in pairs:
        if key in result:
            raise DuplicateJSONKeyError(
                f”Duplicate JSON key: {key!r}”
            )
        result[key] = value

    return result


def reject_json_constant(value: str) -> None:
    “””Reject non-standard JSON constants.”””
    raise ValueError(
        f”Non-standard JSON constant: {value}”
    )


# =============================================================================
# HTML INSPECTION
# =============================================================================

class HTMLInspector(html.parser.HTMLParser):
    “””Collect HTML identifiers, references and basic findings.”””

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.ids: set[str] = set()
        self.references: list[dict[str, str]] = []
        self.findings: list[dict[str, str]] = []
        self.base_href: Optional[str] = None

    def handle_starttag(
        self,
        tag: str,
        attrs: list[tuple[str, Optional[str]]],
    ) -> None:
        values = dict(attrs)
        tag = tag.lower()

        element_id = values.get(“id”)

        if element_id:
            if element_id in self.ids:
                self.findings.append({
                    “type”: “duplicate_id”,
                    “id”: element_id,
                })
            self.ids.add(element_id)

        if tag == “img”:
            if “alt” not in values:
                self.findings.append({
                    “type”: “missing_alt”,
                })

        if tag == “base” and values.get(“href”):
            self.base_href = values[“href”]

        for attribute in (
            “href”,
            “src”,
            “poster”,
            “action”,
            “data-src”,
            “data-href”,
            “xlink:href”,
        ):
            value = values.get(attribute)

            if value:
                self.references.append({
                    “tag”: tag,
                    “attribute”: attribute,
                    “value”: value,
                })

        srcset = values.get(“srcset”)

        if srcset:
            for candidate in srcset.split(“,”):
                parts = candidate.strip().split()
                if parts:
                    self.references.append({
                        “tag”: tag,
                        “attribute”: “srcset”,
                        “value”: parts[0],
                    })


# =============================================================================
# AUDIT ENGINE
# =============================================================================

class Audit:

    def __init__(
        self,
        root: Path,
        args: argparse.Namespace,
    ) -> None:
        self.root = root
        self.args = args

        self.files: list[dict[str, Any]] = []
        self.results: list[dict[str, Any]] = []

        self.duplicates: list[dict[str, Any]] = []
        self.broken_references: list[dict[str, Any]] = []
        self.conflicts: list[dict[str, Any]] = []
        self.sensitive_files: list[dict[str, Any]] = []
        self.api_routes: list[dict[str, Any]] = []
        self.folder_indexes: list[str] = []
        self.html_findings: list[dict[str, Any]] = []
        self.import_findings: list[dict[str, Any]] = []

        self.package_report: dict[str, Any] = {}
        self.dependency_report: list[dict[str, Any]] = []

        self.hash_groups: dict[str, list[str]] = defaultdict(list)
        self.file_map: dict[str, dict[str, Any]] = {}

        self.errors = 0
        self.warnings = 0
        self.skipped = 0
        self.incomplete = False

        self.report_dir: Optional[Path] = None

    def relative(self, path: Path) -> str:
        try:
            return path.relative_to(self.root).as_posix()
        except ValueError:
            return str(path)

    def add(
        self,
        category: str,
        status: str,
        path: str,
        message: str,
        **extra: Any,
    ) -> None:
        item = {
            “category”: category,
            “status”: status,
            “path”: path,
            “message”: message,
        }
        item.update(extra)
        self.results.append(item)

        if status == “FAIL”:
            self.errors += 1
        elif status in {“WARN”, “REVIEW”}:
            self.warnings += 1
        elif status in {“SKIP”, “NOT_CHECKED”}:
            self.skipped += 1

    def secure_read(
        self,
        path: Path,
        max_size: Optional[int] = None,
    ) -> bytes:
        “””Read a bounded regular repository file.”””
        if not safe_path(self.root, path):
            raise AuditError(
                “Unsafe path or symbolic-link component.”
            )

        limit = (
            self.args.max_file_size
            if max_size is None
            else max_size
        )

        flags = os.O_RDONLY | getattr(os, “O_NOFOLLOW”, 0)
        descriptor: Optional[int] = None

        try:
            descriptor = os.open(path, flags)
            metadata = os.fstat(descriptor)

            if not stat.S_ISREG(metadata.st_mode):
                raise AuditError(“Not a regular file.”)

            if metadata.st_size > limit:
                raise AuditError(
                    f”File exceeds size limit: {metadata.st_size} bytes”
                )

            chunks: list[bytes] = []
            total = 0

            while True:
                chunk = os.read(
                    descriptor,
                    min(READ_CHUNK_SIZE, limit + 1 - total),
                )

                if not chunk:
                    break

                total += len(chunk)

                if total > limit:
                    raise AuditError(
                        “File exceeded configured read limit.”
                    )

                chunks.append(chunk)

            return b””.join(chunks)

        except OSError as exc:
            raise AuditError(
                f”Safe file read failed: {exc}”
            ) from exc

        finally:
            if descriptor is not None:
                os.close(descriptor)

    def read_text(self, path: Path) -> str:
        data = self.secure_read(path)

        if data.startswith(b”\xef\xbb\xbf”):
            data = data[3:]

        return data.decode(“utf-8”)

    def safe_relative_path(
        self,
        value: str,
    ) -> Optional[Path]:
        “””Reject traversal and symlinks in local repository paths.”””
        try:
            relative = Path(value)

            if relative.is_absolute():
                return None

            if “..” in relative.parts:
                return None

            candidate = self.root / relative

            if not safe_path(self.root, candidate):
                return None

            return candidate

        except (OSError, RuntimeError, ValueError):
            return None

    # -————————————————————————
    # 1. INVENTORY AND HASHING
    # -————————————————————————

    def inventory(self) -> None:
        print(“[1/10] Inventory and SHA-256 hashing...”)

        count = 0
        traversal_errors: list[str] = []
        limit_reached = False

        def on_error(exc: OSError) -> None:
            traversal_errors.append(str(exc))
            self.incomplete = True

        for current, directories, filenames in os.walk(
            self.root,
            topdown=True,
            followlinks=False,
            onerror=on_error,
        ):
            current_path = Path(current)

            if not safe_path(self.root, current_path):
                self.incomplete = True
                traversal_errors.append(
                    f”Unsafe directory: {current_path}”
                )
                directories[:] = []
                continue

            safe_directories: list[str] = []

            for dirname in sorted(directories):
                directory = current_path / dirname

                if dirname in PRUNED_DIRECTORIES:
                    continue

                if not safe_path(self.root, directory):
                    self.add(
                        “filesystem”,
                        “WARN”,
                        self.relative(directory),
                        “Unsafe or symbolic-link directory skipped.”,
                    )
                    continue

                try:
                    mode = directory.lstat().st_mode
                except OSError as exc:
                    self.incomplete = True
                    traversal_errors.append(str(exc))
                    continue

                if stat.S_ISDIR(mode):
                    safe_directories.append(dirname)

            directories[:] = safe_directories

            for filename in sorted(filenames):
                path = current_path / filename

                if not safe_path(self.root, path):
                    self.add(
                        “filesystem”,
                        “WARN”,
                        self.relative(path),
                        “Unsafe or symbolic-link file skipped.”,
                    )
                    continue

                try:
                    metadata = path.lstat()
                except OSError as exc:
                    self.incomplete = True
                    self.add(
                        “filesystem”,
                        “WARN”,
                        self.relative(path),
                        f”Cannot inspect file: {exc}”,
                    )
                    continue

                if not stat.S_ISREG(metadata.st_mode):
                    continue

                if count >= self.args.max_files:
                    limit_reached = True
                    self.incomplete = True
                    break

                count += 1
                relative = self.relative(path)

                entry = {
                    “path”: relative,
                    “size”: metadata.st_size,
                    “extension”: path.suffix.lower(),
                    “sha256”: None,
                    “status”: “INVENTORIED”,
                }

                if metadata.st_size > self.args.max_file_size:
                    entry[“status”] = “SKIPPED_SIZE_LIMIT”
                    self.add(
                        “inventory”,
                        “SKIP”,
                        relative,
                        “File exceeds configured maximum size.”,
                        size=metadata.st_size,
                    )
                else:
                    try:
                        digest = hashlib.sha256(
                            self.secure_read(path)
                        ).hexdigest()

                        entry[“sha256”] = digest
                        self.hash_groups[digest].append(relative)

                    except (OSError, AuditError) as exc:
                        entry[“status”] = “READ_ERROR”
                        self.add(
                            “inventory”,
                            “WARN”,
                            relative,
                            f”Could not hash file: {exc}”,
                        )

                self.files.append(entry)
                self.file_map[relative] = entry

            if limit_reached:
                break

        for message in traversal_errors:
            self.add(
                “inventory”,
                “WARN”,
                “.”,
                f”Directory traversal error: {message[:300]}”,
            )

        if limit_reached:
            self.add(
                “inventory”,
                “WARN”,
                “.”,
                f”Maximum inventory limit reached: {self.args.max_files}”,
            )

        for digest, paths in self.hash_groups.items():
            if len(paths) > 1:
                self.duplicates.append({
                    “sha256”: digest,
                    “files”: paths,
                    “count”: len(paths),
                })

        print(f”      Files inventoried: {len(self.files)}”)
        print(f”      Duplicate groups: {len(self.duplicates)}”)

    # -————————————————————————
    # 2. SENSITIVE FILENAMES
    # -————————————————————————

    def check_sensitive_names(self) -> None:
        print(“[2/10] Sensitive filename review...”)

        for entry in self.files:
            name = Path(entry[“path”]).name.lower()

            if name in SAFE_ENV_TEMPLATES:
                continue

            flagged = (
                name in SENSITIVE_NAMES
                or name == “.env”
                or (
                    name.startswith(“.env.”)
                    and not name.endswith(
                        (“.example”, “.sample”, “.template”)
                    )
                )
                or name.endswith(
                    (“.pem”, “.p12”, “.pfx”, “.key”, “.keystore”)
                )
            )

            if flagged:
                self.sensitive_files.append({
                    “path”: entry[“path”],
                    “reason”: “Sensitive-looking filename”,
                })

                self.add(
                    “security”,
                    “REVIEW”,
                    entry[“path”],
                    “Review file for secrets or private material.”,
                )

    # -————————————————————————
    # 3. CONFLICT MARKERS
    # -————————————————————————

    def check_conflicts(self) -> None:
        print(“[3/10] Git conflict marker scan...”)

        for entry in self.files:
            if entry[“extension”] not in TEXT_EXTENSIONS:
                continue

            path = self.root / entry[“path”]

            try:
                source = self.read_text(path)
            except (OSError, UnicodeError, AuditError):
                continue

            for line_number, line in enumerate(
                source.splitlines(),
                start=1,
            ):
                stripped = line.strip()

                if any(
                    pattern.fullmatch(stripped)
                    for pattern in CONFLICT_PATTERNS
                ):
                    self.conflicts.append({
                        “path”: entry[“path”],
                        “line”: line_number,
                        “content”: stripped[:120],
                    })

                    self.add(
                        “conflicts”,
                        “FAIL”,
                        entry[“path”],
                        f”Possible conflict marker at line {line_number}.”,
                    )

    # -————————————————————————
    # 4. PYTHON SYNTAX
    # -————————————————————————

    def check_python(self) -> None:
        print(“[4/10] Python syntax validation...”)

        for entry in self.files:
            if entry[“extension”] != “.py”:
                continue

            path = self.root / entry[“path”]

            try:
                raw = self.secure_read(path)

                encoding, _ = tokenize.detect_encoding(
                    io.BytesIO(raw).readline
                )

                source = raw.decode(encoding)

                ast.parse(
                    source,
                    filename=entry[“path”],
                )

                self.add(
                    “python”,
                    “PASS”,
                    entry[“path”],
                    “Python AST parsing succeeded.”,
                )

            except SyntaxError as exc:
                self.add(
                    “python”,
                    “FAIL”,
                    entry[“path”],
                    (
                        f”Line {exc.lineno}, “
                        f”column {exc.offset}: {exc.msg}”
                    ),
                )

            except (
                OSError,
                UnicodeError,
                ValueError,
                LookupError,
                RecursionError,
                AuditError,
            ) as exc:
                self.add(
                    “python”,
                    “FAIL”,
                    entry[“path”],
                    str(exc)[:500],
                )

    # -————————————————————————
    # 5. JAVASCRIPT AND SHELL
    # -————————————————————————

    def run_syntax_command(
        self,
        command: list[str],
        relative: str,
        category: str,
    ) -> None:
        executable = shutil.which(command[0])

        if not executable:
            self.add(
                category,
                “SKIP”,
                relative,
                f”{command[0]} is not installed.”,
            )
            return

        command = [executable, *command[1:]]

        try:
            process = subprocess.run(
                command,
                cwd=self.root,
                stdin=subprocess.DEVNULL,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                errors=“replace”,
                timeout=self.args.timeout,
                check=False,
                shell=False,
                env={
                    “PATH”: os.environ.get(“PATH”, “”),
                    “LANG”: “C.UTF-8”,
                    “LC_ALL”: “C.UTF-8”,
                },
            )

            output = (process.stdout or “”).strip()[:1500]

            if process.returncode == 0:
                self.add(
                    category,
                    “PASS”,
                    relative,
                    “Syntax check passed.”,
                )
            else:
                self.add(
                    category,
                    “FAIL”,
                    relative,
                    output or f”Exit code {process.returncode}.”,
                )

        except subprocess.TimeoutExpired:
            self.add(
                category,
                “WARN”,
                relative,
                “Syntax check timed out.”,
            )

        except OSError as exc:
            self.add(
                category,
                “WARN”,
                relative,
                f”Could not start syntax checker: {exc}”,
            )

    def check_shell_and_javascript(self) -> None:
        print(“[5/10] JavaScript and shell syntax validation...”)

        for entry in self.files:
            extension = entry[“extension”]
            relative = entry[“path”]
            path = self.root / relative

            if extension in {“.js”, “.mjs”, “.cjs”}:
                self.run_syntax_command(
                    [“node”, “—check”, str(path)],
                    relative,
                    “javascript”,
                )

            elif extension in {“.sh”, “.bash”}:
                self.run_syntax_command(
                    [“bash”, “-n”, str(path)],
                    relative,
                    “shell”,
                )

            elif extension in {“.jsx”, “.ts”, “.tsx”}:
                self.add(
                    “javascript”,
                    “REVIEW”,
                    relative,
                    “Requires a TypeScript or JSX-aware syntax checker.”,
                )

    # -————————————————————————
    # 6. JSON, YAML AND TOML
    # -————————————————————————

    def check_json(self) -> None:
        print(“[6/10] JSON, YAML and TOML validation...”)

        for entry in self.files:
            extension = entry[“extension”]
            relative = entry[“path”]
            path = self.root / relative

            if extension == “.json”:
                try:
                    raw = self.secure_read(path)

                    if raw.startswith(b”\xef\xbb\xbf”):
                        raise ValueError(
                            “UTF-8 BOM is not permitted in JSON.”
                        )

                    json.loads(
                        raw.decode(“utf-8”),
                        object_pairs_hook=duplicate_json_keys,
                        parse_constant=reject_json_constant,
                    )

                    self.add(
                        “json”,
                        “PASS”,
                        relative,
                        “Valid standard JSON.”,
                    )

                except (
                    ValueError,
                    UnicodeError,
                    OSError,
                    RecursionError,
                    AuditError,
                ) as exc:
                    self.add(
                        “json”,
                        “FAIL”,
                        relative,
                        str(exc)[:500],
                    )

            elif extension == “.jsonc”:
                self.add(
                    “jsonc”,
                    “REVIEW”,
                    relative,
                    “JSONC requires a JSONC-aware parser.”,
                )

            elif extension in {“.yaml”, “.yml”}:
                self.check_yaml(path, relative)

            elif extension == “.toml”:
                self.check_toml(path, relative)

    def check_yaml(
        self,
        path: Path,
        relative: str,
    ) -> None:
        try:
            import yaml
        except ImportError:
            self.add(
                “yaml”,
                “SKIP”,
                relative,
                “PyYAML is not installed. Install with pip install PyYAML.”,
            )
            return

        try:
            class UniqueKeyLoader(yaml.SafeLoader):
                pass

            # Copy resolver tables before modifying them.
            UniqueKeyLoader.yaml_implicit_resolvers = {
                key: list(value)
                for key, value in
                yaml.SafeLoader.yaml_implicit_resolvers.items()
            }

            for first_char, resolvers in list(
                UniqueKeyLoader.yaml_implicit_resolvers.items()
            ):
                UniqueKeyLoader.yaml_implicit_resolvers[first_char] = [
                    item for item in resolvers
                    if item[0] != “tag:yaml.org,2002:bool”
                ]

            UniqueKeyLoader.add_implicit_resolver(
                “tag:yaml.org,2002:bool”,
                re.compile(r”^(?:true|false)$”, re.IGNORECASE),
                list(“tTfF”),
            )

            def construct_mapping(
                loader: Any,
                node: Any,
                deep: bool = False,
            ) -> dict[Any, Any]:
                mapping: dict[Any, Any] = {}

                for key_node, value_node in node.value:
                    key = loader.construct_object(
                        key_node,
                        deep=deep,
                    )

                    try:
                        duplicate = key in mapping
                    except TypeError as exc:
                        raise ValueError(
                            “Unhashable YAML mapping key.”
                        ) from exc

                    if duplicate:
                        raise ValueError(
                            f”Duplicate YAML key: {key!r}”
                        )

                    mapping[key] = loader.construct_object(
                        value_node,
                        deep=deep,
                    )

                return mapping

            UniqueKeyLoader.add_constructor(
                yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG,
                construct_mapping,
            )

            source = self.read_text(path)

            list(
                yaml.load_all(
                    source,
                    Loader=UniqueKeyLoader,
                )
            )

            self.add(
                “yaml”,
                “PASS”,
                relative,
                “YAML parsing succeeded.”,
            )

        except Exception as exc:
            self.add(
                “yaml”,
                “FAIL”,
                relative,
                str(exc)[:500],
            )

    def check_toml(
        self,
        path: Path,
        relative: str,
    ) -> None:
        try:
            import tomllib
        except ImportError:
            try:
                import tomli as tomllib
            except ImportError:
                self.add(
                    “toml”,
                    “SKIP”,
                    relative,
                    “Install tomli to validate TOML on Python 3.10.”,
                )
                return

        try:
            tomllib.loads(self.read_text(path))
            self.add(
                “toml”,
                “PASS”,
                relative,
                “Valid TOML.”,
            )
        except Exception as exc:
            self.add(
                “toml”,
                “FAIL”,
                relative,
                str(exc)[:500],
            )

    # -————————————————————————
    # 7. PACKAGE MANIFEST
    # -————————————————————————

    def check_package(self) -> None:
        print(“[7/10] Package manifest inspection...”)

        path = self.root / “package.json”

        if not path.exists() and not path.is_symlink():
            self.add(
                “package”,
                “SKIP”,
                “package.json”,
                “No root package.json found.”,
            )
            return

        try:
            package = json.loads(
                self.read_text(path),
                object_pairs_hook=duplicate_json_keys,
                parse_constant=reject_json_constant,
            )
        except Exception as exc:
            self.add(
                “package”,
                “FAIL”,
                “package.json”,
                f”Cannot parse package manifest: {exc}”,
            )
            return

        if not isinstance(package, dict):
            self.add(
                “package”,
                “FAIL”,
                “package.json”,
                “Package manifest must be a JSON object.”,
            )
            return

        scripts = package.get(“scripts”, {})

        self.package_report = {
            “name”: package.get(“name”),
            “version”: package.get(“version”),
            “type”: package.get(“type”),
            “private”: package.get(“private”),
            “engines”: package.get(“engines”, {}),
            “scripts”: (
                sorted(scripts.keys())
                if isinstance(scripts, dict)
                else []
            ),
        }

        for field in (
            “scripts”,
            “dependencies”,
            “devDependencies”,
            “optionalDependencies”,
            “peerDependencies”,
            “engines”,
        ):
            value = package.get(field)

            if value is not None and not isinstance(value, dict):
                self.add(
                    “package”,
                    “FAIL”,
                    “package.json”,
                    f”{field} must be an object.”,
                )

        if not package.get(“name”):
            self.add(
                “package”,
                “WARN”,
                “package.json”,
                “Package name is missing.”,
            )

        if not package.get(“version”):
            self.add(
                “package”,
                “WARN”,
                “package.json”,
                “Package version is missing.”,
            )

        if package.get(“type”) not in {
            None,
            “module”,
            “commonjs”,
        }:
            self.add(
                “package”,
                “WARN”,
                “package.json”,
                “Unrecognized package type.”,
            )

        engines = package.get(“engines”, {})

        if isinstance(engines, dict):
            for engine in (“node”, “npm”):
                if engines.get(engine):
                    self.add(
                        “package”,
                        “PASS”,
                        “package.json”,
                        f”{engine} engine declared: {engines[engine]}”,
                    )
                elif engine == “node”:
                    self.add(
                        “package”,
                        “WARN”,
                        “package.json”,
                        “Node.js engine requirement is not declared.”,
                    )

        self.add(
            “package”,
            “PASS”,
            “package.json”,
            “Package manifest parsed successfully.”,
        )

    # -————————————————————————
    # 8. OPTIONAL DEPENDENCY DIRECTORY INSPECTION
    # -————————————————————————

    def inspect_dependencies(self) -> None:
        if not self.args.dependencies:
            return

        print(“[8/10] Optional dependency directory inspection...”)

        package_path = self.root / “package.json”

        try:
            package = json.loads(
                self.read_text(package_path),
                object_pairs_hook=duplicate_json_keys,
            )
        except Exception as exc:
            self.add(
                “dependencies”,
                “FAIL”,
                “package.json”,
                str(exc)[:500],
            )
            return

        if not isinstance(package, dict):
            return

        names: set[str] = set()

        for group in (
            “dependencies”,
            “devDependencies”,
            “optionalDependencies”,
            “peerDependencies”,
        ):
            values = package.get(group, {})

            if isinstance(values, dict):
                names.update(
                    name for name in values
                    if isinstance(name, str)
                )

        node_modules = self.root / “node_modules”

        if not safe_path(self.root, node_modules):
            self.add(
                “dependencies”,
                “SKIP”,
                “node_modules”,
                “Dependency directory is absent or unsafe.”,
            )
            return

        for name in sorted(names):
            # Validate npm package names as path components.
            parts = name.split(“/“)

            if (
                not name
                or “\\” in name
                or name.startswith(“/“)
                or any(part in {“”, “.”, “..”} for part in parts)
            ):
                self.add(
                    “dependencies”,
                    “WARN”,
                    f”node_modules/{name}”,
                    “Invalid dependency name; skipped.”,
                )
                continue

            candidate = node_modules.joinpath(*parts)

            if not safe_path(self.root, candidate):
                status = “SYMLINK_OR_UNSAFE”
            else:
                try:
                    metadata = candidate.lstat()
                    status = (
                        “DIRECTORY_PRESENT”
                        if stat.S_ISDIR(metadata.st_mode)
                        else “NOT_FOUND”
                    )
                except FileNotFoundError:
                    status = “NOT_FOUND”
                except OSError:
                    status = “INSPECTION_ERROR”

            self.dependency_report.append({
                “name”: name,
                “status”: status,
            })

            self.add(
                “dependencies”,
                “PASS” if status == “DIRECTORY_PRESENT” else “WARN”,
                f”node_modules/{name}”,
                status,
            )

    # -————————————————————————
    # 9. HTML STRUCTURE AND REFERENCES
    # -————————————————————————

    def resolve_reference(
        self,
        source: Path,
        reference: str,
    ) -> Optional[Path]:
        reference = reference.strip()

        if not reference or reference.startswith(“//“):
            return None

        try:
            parsed = urlsplit(reference)
        except ValueError:
            return None

        if parsed.scheme or reference.startswith(“#”):
            return None

        raw_path = unquote(parsed.path)

        if not raw_path:
            return None

        if raw_path.startswith(“/“):
            relative = raw_path.lstrip(“/“)
        else:
            try:
                relative = (
                    source.parent.relative_to(self.root) / raw_path
                ).as_posix()
            except ValueError:
                return None

        return self.safe_relative_path(relative)

    def check_html(self) -> None:
        print(“[9/10] HTML structure and reference checks...”)

        for entry in self.files:
            if entry[“extension”] not in {“.html”, “.htm”}:
                continue

            relative = entry[“path”]
            path = self.root / relative

            try:
                source = self.read_text(path)
                parser = HTMLInspector()
                parser.feed(source)
                parser.close()

            except Exception as exc:
                self.add(
                    “html”,
                    “FAIL”,
                    relative,
                    f”HTML parsing error: {exc}”,
                )
                continue

            for finding in parser.findings:
                self.html_findings.append({
                    “path”: relative,
                    **finding,
                })

                if finding[“type”] == “duplicate_id”:
                    self.add(
                        “html”,
                        “WARN”,
                        relative,
                        f”Duplicate HTML id: {finding[‘id’]}”,
                    )

                elif finding[“type”] == “missing_alt”:
                    self.add(
                        “accessibility”,
                        “WARN”,
                        relative,
                        “Image element has no alt attribute.”,
                    )

            if parser.base_href:
                self.add(
                    “html”,
                    “REVIEW”,
                    relative,
                    “HTML base href found; relative references need manual review.”,
                )

            for reference in parser.references:
                value = reference[“value”]
                candidate = self.resolve_reference(path, value)

                if candidate is None:
                    continue

                try:
                    exists = candidate.exists()
                except OSError:
                    exists = False

                if not exists:
                    item = {
                        “source”: relative,
                        “reference”: value,
                        “tag”: reference[“tag”],
                        “attribute”: reference[“attribute”],
                    }
                    self.broken_references.append(item)

                    self.add(
                        “references”,
                        “WARN”,
                        relative,
                        f”Missing local reference: {value[:250]}”,
                    )

            self.add(
                “html”,
                “PASS”,
                relative,
                “HTML structural parsing completed.”,
            )

    # -————————————————————————
    # 10. JAVASCRIPT IMPORTS, ROUTES AND INDEXES
    # -————————————————————————

    def check_imports_and_routes(self) -> None:
        print(“[10/10] JavaScript imports and API routes...”)

        for entry in self.files:
            if entry[“extension”] not in {
                “.js”,
                “.mjs”,
                “.cjs”,
            }:
                continue

            relative = entry[“path”]
            path = self.root / relative

            try:
                source = self.read_text(path)
            except (OSError, UnicodeError, AuditError):
                continue

            for match in JS_IMPORT_PATTERN.finditer(source):
                module = match.group(1)

                if not module.startswith((“.”, “/“)):
                    continue

                if module.startswith(“/“):
                    candidate = self.safe_relative_path(
                        module.lstrip(“/“)
                    )
                else:
                    candidate = self.safe_relative_path(
                        (
                            path.parent.relative_to(self.root) / module
                        ).as_posix()
                    )

                if candidate is None:
                    continue

                possibilities = [
                    candidate,
                    *[
                        candidate.with_suffix(extension)
                        for extension in (
                            “.js”, “.mjs”, “.cjs”,
                            “.json”, “.css”, “.node”,
                        )
                    ],
                    *[
                        candidate / f”index{extension}”
                        for extension in (
                            “.js”, “.mjs”, “.cjs”, “.json”,
                        )
                    ],
                ]

                found = False

                for possibility in possibilities:
                    if not safe_path(self.root, possibility):
                        continue

                    try:
                        if possibility.is_file():
                            found = True
                            break
                    except OSError:
                        continue

                if not found:
                    finding = {
                        “source”: relative,
                        “module”: module,
                    }
                    self.import_findings.append(finding)

                    self.add(
                        “imports”,
                        “REVIEW”,
                        relative,
                        f”Possible unresolved import: {module}”,
                    )

            for match in ROUTE_PATTERN.finditer(source):
                self.api_routes.append({
                    “file”: relative,
                    “method”: match.group(1).upper(),
                    “path”: match.group(2),
                })

        for entry in self.files:
            if Path(entry[“path”]).name.lower() == “index.html”:
                self.folder_indexes.append(entry[“path”])

    # -————————————————————————
    # SUMMARY AND REPORTS
    # -————————————————————————

    def summary(self) -> dict[str, Any]:
        return {
            “tool”: “MedOrbits Master Repository Auditor”,
            “version”: VERSION,
            “generated_at”: datetime.now(
                timezone.utc
            ).isoformat(),
            “repository”: str(self.root),
            “python_version”: sys.version.split()[0],
            “status”: (
                “INCOMPLETE”
                if self.incomplete
                else “FAILED”
                if self.errors
                else “COMPLETED”
            ),
            “counts”: {
                “files”: len(self.files),
                “errors”: self.errors,
                “warnings”: self.warnings,
                “skipped”: self.skipped,
                “duplicate_groups”: len(self.duplicates),
                “broken_reference_candidates”: len(
                    self.broken_references
                ),
                “conflict_markers”: len(self.conflicts),
                “sensitive_filename_reviews”: len(
                    self.sensitive_files
                ),
                “api_route_candidates”: len(self.api_routes),
            },
            “limits”: {
                “max_files”: self.args.max_files,
                “max_file_size”: self.args.max_file_size,
                “timeout_seconds”: self.args.timeout,
            },
            “reports_written”: bool(self.args.write_reports),
            “report_directory”: (
                str(self.report_dir)
                if self.report_dir is not None
                else None
            ),
        }

    def ensure_report_directory(self) -> Path:
        “””Create a unique report directory without replacing old reports.”””
        parent = self.root / REPORT_DIRECTORY

        if not safe_path(self.root, parent):
            raise AuditError(
                “Unsafe report directory path.”
            )

        if parent.exists():
            metadata = parent.lstat()
            if not stat.S_ISDIR(metadata.st_mode):
                raise AuditError(
                    “Report destination is not a directory.”
                )
        else:
            parent.mkdir(mode=0o700)

        if not safe_path(self.root, parent):
            raise AuditError(
                “Report directory became unsafe.”
            )

        stamp = datetime.now(
            timezone.utc
        ).strftime(“%Y%m%dT%H%M%S%fZ”)

        for counter in range(100):
            suffix = f”-{counter}” if counter else “”
            candidate = parent / f”audit-{stamp}{suffix}”

            try:
                candidate.mkdir(mode=0o700)
                self.report_dir = candidate
                return candidate
            except FileExistsError:
                continue

        raise AuditError(
            “Could not allocate a unique report directory.”
        )

    def atomic_write(
        self,
        destination: Path,
        content: bytes,
    ) -> None:
        “””Write a new report file without overwriting an existing one.”””
        if len(content) > MAX_REPORT_SIZE:
            raise AuditError(
                f”Report exceeds maximum size: {destination.name}”
            )

        if not safe_path(self.root, destination):
            raise AuditError(
                f”Unsafe report destination: {destination.name}”
            )

        if destination.exists() or destination.is_symlink():
            raise AuditError(
                f”Refusing to overwrite report: {destination.name}”
            )

        descriptor: Optional[int] = None
        temporary_name: Optional[str] = None

        try:
            descriptor, temporary_name = tempfile.mkstemp(
                prefix=“.medorbits-audit-“,
                suffix=“.tmp”,
                dir=destination.parent,
            )

            os.fchmod(descriptor, 0o600)

            with os.fdopen(descriptor, “wb”) as handle:
                descriptor = None
                handle.write(content)
                handle.flush()
                os.fsync(handle.fileno())

            if not safe_path(self.root, destination):
                raise AuditError(
                    “Report destination became unsafe.”
                )

            # Exclusive destination creation is implemented by hard-linking
            # the completed temporary file, then removing the temporary name.
            os.link(
                temporary_name,
                destination,
                follow_symlinks=False,
            )
            os.unlink(temporary_name)
            temporary_name = None

        finally:
            if descriptor is not None:
                os.close(descriptor)

            if temporary_name:
                try:
                    os.unlink(temporary_name)
                except OSError:
                    pass

    def write_report(
        self,
        name: str,
        data: Any,
    ) -> None:
        if self.report_dir is None:
            raise AuditError(
                “Report directory has not been initialized.”
            )

        destination = self.report_dir / name

        content = (
            json.dumps(
                data,
                indent=2,
                ensure_ascii=False,
                allow_nan=False,
                default=str,
            ) + “\n”
        ).encode(“utf-8”)

        self.atomic_write(destination, content)

    def write_csv(
        self,
        name: str,
        rows: list[dict[str, Any]],
    ) -> None:
        if self.report_dir is None:
            raise AuditError(
                “Report directory has not been initialized.”
            )

        buffer = io.StringIO(newline=“”)

        if rows:
            fieldnames = list(rows[0].keys())
            writer = csv.DictWriter(
                buffer,
                fieldnames=fieldnames,
                extrasaction=“ignore”,
            )
            writer.writeheader()
            writer.writerows(rows)

        self.atomic_write(
            self.report_dir / name,
            buffer.getvalue().encode(“utf-8”),
        )

    def write_reports(self) -> None:
        if not self.args.write_reports:
            print(“\nReport generation disabled.”)
            return

        print(“\nWriting audit reports...”)

        self.ensure_report_directory()

        reports = {
            “summary.json”: self.summary(),
            “file-inventory.json”: self.files,
            “validation-results.json”: self.results,
            “duplicate-files.json”: self.duplicates,
            “broken-references.json”: self.broken_references,
            “conflict-markers.json”: self.conflicts,
            “sensitive-file-review.json”: self.sensitive_files,
            “api-routes.json”: self.api_routes,
            “folder-index-map.json”: self.folder_indexes,
            “html-findings.json”: self.html_findings,
            “import-findings.json”: self.import_findings,
            “package-review.json”: self.package_report,
            “dependency-review.json”: self.dependency_report,
        }

        for filename, data in reports.items():
            self.write_report(filename, data)

        self.write_csv(“file-inventory.csv”, self.files)
        self.write_csv(“validation-results.csv”, self.results)
        self.write_csv(“broken-references.csv”, self.broken_references)

        print(f”Reports written to: {self.report_dir}”)

    # -————————————————————————
    # AUDIT ENGINE
    # -————————————————————————

    def run(self) -> int:
        started = time.monotonic()

        print(“=“ * 68)
        print(“MEDORBITS MASTER REPOSITORY AUDITOR”)
        print(f”Version: {VERSION}”)
        print(f”Root: {self.root}”)
        print(“=“ * 68)

        self.inventory()
        self.check_sensitive_names()
        self.check_conflicts()
        self.check_python()
        self.check_shell_and_javascript()
        self.check_json()
        self.check_package()
        self.inspect_dependencies()
        self.check_html()
        self.check_imports_and_routes()

        summary = self.summary()

        print(“\n” + “=“ * 68)
        print(“AUDIT SUMMARY”)
        print(“=“ * 68)

        print(f”Files:                      {len(self.files)}”)
        print(f”Failures:                   {self.errors}”)
        print(f”Warnings/reviews:           {self.warnings}”)
        print(f”Skipped checks:             {self.skipped}”)
        print(f”Duplicate groups:           {len(self.duplicates)}”)
        print(f”Broken references:          {len(self.broken_references)}”)
        print(f”Conflict markers:            {len(self.conflicts)}”)
        print(f”Sensitive filename reviews: {len(self.sensitive_files)}”)
        print(f”API route candidates:       {len(self.api_routes)}”)
        print(
            f”Duration:                   “
            f”{time.monotonic() - started:.2f}s”
        )
        print(f”Status:                     {summary[‘status’]}”)

        try:
            self.write_reports()
        except (OSError, AuditError, ValueError) as exc:
            print(f”\nREPORT ERROR: {exc}”)
            return 2

        if self.incomplete:
            return 2

        if self.errors:
            return 1

        if self.args.strict and self.warnings:
            return 1

        return 0


# =============================================================================
# ARGUMENT PARSER
# =============================================================================

def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            “Read-only MedOrbits repository auditor. “
            “No automatic source repairs are performed.”
        ),
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        “—root”,
        default=“.”,
        help=“Repository root directory.”,
    )

    parser.add_argument(
        “—check-only”,
        action=“store_true”,
        help=“Run without writing reports.”,
    )

    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Alias for —check-only.”,
    )

    parser.add_argument(
        “—write-reports”,
        action=“store_true”,
        help=“Explicitly enable report generation.”,
    )

    parser.add_argument(
        “—dependencies”,
        action=“store_true”,
        help=“Inspect node_modules without running npm.”,
    )

    parser.add_argument(
        “—max-files”,
        type=int,
        default=DEFAULT_MAX_FILES,
        help=“Maximum number of files to inventory.”,
    )

    parser.add_argument(
        “—max-file-size”,
        type=int,
        default=DEFAULT_MAX_FILE_SIZE,
        help=“Maximum file size in bytes.”,
    )

    parser.add_argument(
        “—timeout”,
        type=int,
        default=DEFAULT_TIMEOUT,
        help=“External syntax checker timeout in seconds.”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Return failure when warnings or reviews exist.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”%(prog)s {VERSION}”,
    )

    args = parser.parse_args()

    if args.max_files < 1:
        parser.error(“—max-files must be at least 1”)

    if args.max_file_size < 1024:
        parser.error(“—max-file-size must be at least 1024”)

    if not 1 <= args.timeout <= 600:
        parser.error(“—timeout must be between 1 and 600”)

    if args.check_only or args.dry_run:
        args.write_reports = False

    return args


# =============================================================================
# MAIN
# =============================================================================

def main() -> int:
    args = parse_args()

    try:
        root = validate_root(args.root)
        audit = Audit(root, args)
        return audit.run()

    except AuditError as exc:
        print(f”FATAL: {exc}”, file=sys.stderr)
        return 2

    except KeyboardInterrupt:
        print(“\nAudit interrupted.”, file=sys.stderr)
        return 2

    except Exception as exc:
        print(
            f”UNEXPECTED ERROR: {type(exc).__name__}: {exc}”,
            file=sys.stderr,
        )
        return 2


if __name__ == “__main__”:
    sys.exit(main())