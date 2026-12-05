
#!/usr/bin/env python3
“””
MEDORBITS MASTER REPOSITORY AUDITOR
===================================

File:
    tools/master_repository_repair.py

Version:
    2.0.0

Compatibility:
    Python >= 3.10
    Optional: PyYAML
    Optional on Python 3.10: tomli
    Optional syntax tools: Node.js, Bash

Purpose:
    Perform bounded, read-only repository auditing.

Capabilities:
    - Safe repository inventory
    - SHA-256 file hashing
    - Duplicate file detection
    - Python, JavaScript and shell syntax checks
    - JSON, YAML and TOML validation
    - Package manifest inspection
    - HTML structural checks
    - Local HTML reference checks
    - JavaScript import candidate checks
    - Conflict marker detection
    - Sensitive filename review
    - API route candidate discovery
    - Folder index mapping
    - Optional npm dependency directory inspection
    - JSON and CSV audit reports

Safety:
    - No application execution
    - No npm install
    - No database connections
    - No deployment
    - No Git modifications
    - No automatic source repairs
    - Report generation requires —write-reports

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
import json
import os
import re
import shlex
import shutil
import stat
import subprocess
import sys
import tempfile
import time

from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional
from urllib.parse import unquote, urlsplit


VERSION = “2.0.0”

DEFAULT_MAX_FILES = 20_000
DEFAULT_MAX_FILE_SIZE = 20 * 1024 * 1024
MAX_REPORT_SIZE = 50 * 1024 * 1024
DEFAULT_TIMEOUT = 30

REPORT_DIRECTORY = “repository-reports”

PRUNED_DIRECTORIES = {
    “.git”,
    “.hg”,
    “.svn”,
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
    re.compile(r”^>>>>>>>?(?: .*)?$”),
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


class Audit:
    def __init__(self, root: Path, args: argparse.Namespace):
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

    def relative(self, path: Path) -> str:
        try:
            return path.relative_to(self.root).as_posix()
        except ValueError:
            return str(path)

    def secure_read(
        self,
        path: Path,
        max_size: Optional[int] = None,
    ) -> bytes:
        “””
        Read a regular file without following its final symlink.

        This is a best-effort protection against symlink substitution.
        It does not provide a complete race-free filesystem sandbox.
        “””
        limit = max_size or self.args.max_file_size

        flags = os.O_RDONLY
        if hasattr(os, “O_NOFOLLOW”):
            flags |= os.O_NOFOLLOW

        fd = os.open(path, flags)

        try:
            info = os.fstat(fd)

            if not stat.S_ISREG(info.st_mode):
                raise AuditError(“Not a regular file”)

            if info.st_size > limit:
                raise AuditError(
                    f”File exceeds size limit ({info.st_size} bytes)”
                )

            chunks = []
            total = 0

            while True:
                chunk = os.read(fd, min(1024 * 1024, limit + 1 - total))
                if not chunk:
                    break

                total += len(chunk)

                if total > limit:
                    raise AuditError(“File exceeded read limit”)

                chunks.append(chunk)

            return b””.join(chunks)

        finally:
            os.close(fd)

    def read_text(self, path: Path) -> str:
        data = self.secure_read(path)

        if data.startswith(b”\xef\xbb\xbf”):
            data = data[3:]

        return data.decode(“utf-8”)

    def safe_relative_path(self, value: str) -> Optional[Path]:
        “””
        Resolve a repository-relative path without accepting traversal
        or symbolic-link components.
        “””
        try:
            candidate = self.root / value
            resolved = candidate.resolve(strict=False)

            if not resolved.is_relative_to(self.root):
                return None

            current = self.root

            for part in Path(value).parts:
                if part in {“”, “.”, “..”}:
                    if part == “..”:
                        return None
                    continue

                current = current / part

                try:
                    if current.is_symlink():
                        return None
                except OSError:
                    return None

            return resolved

        except (OSError, RuntimeError, ValueError):
            return None

    def inventory(self) -> None:
        print(“[1/10] Inventory and hashing...”)

        count = 0
        traversal_errors: list[str] = []

        def on_error(error: OSError) -> None:
            traversal_errors.append(str(error))
            self.incomplete = True

        for current, dirs, filenames in os.walk(
            self.root,
            topdown=True,
            followlinks=False,
            onerror=on_error,
        ):
            current_path = Path(current)

            safe_dirs = []

            for dirname in dirs:
                directory = current_path / dirname

                if dirname in PRUNED_DIRECTORIES:
                    continue

                if directory.is_symlink():
                    self.add(
                        “filesystem”,
                        “WARN”,
                        self.relative(directory),
                        “Symbolic-link directory skipped”,
                    )
                    continue

                safe_dirs.append(dirname)

            dirs[:] = safe_dirs

            for filename in filenames:
                path = current_path / filename

                if path.is_symlink():
                    self.add(
                        “filesystem”,
                        “WARN”,
                        self.relative(path),
                        “Symbolic-link file skipped”,
                    )
                    continue

                try:
                    info = path.lstat()
                except OSError as exc:
                    self.add(
                        “filesystem”,
                        “WARN”,
                        self.relative(path),
                        f”Cannot inspect file: {exc}”,
                    )
                    continue

                if not stat.S_ISREG(info.st_mode):
                    continue

                count += 1

                if count > self.args.max_files:
                    self.incomplete = True
                    self.add(
                        “inventory”,
                        “WARN”,
                        “.”,
                        f”File limit reached: {self.args.max_files}”,
                    )
                    break

                relative = self.relative(path)

                entry = {
                    “path”: relative,
                    “size”: info.st_size,
                    “extension”: path.suffix.lower(),
                    “sha256”: None,
                    “status”: “INVENTORIED”,
                }

                if info.st_size > self.args.max_file_size:
                    entry[“status”] = “SKIPPED_SIZE_LIMIT”
                    self.add(
                        “inventory”,
                        “SKIP”,
                        relative,
                        “File exceeds configured maximum size”,
                        size=info.st_size,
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

            if count > self.args.max_files:
                break

        for error in traversal_errors:
            self.add(
                “inventory”,
                “WARN”,
                “.”,
                f”Directory traversal error: {error[:300]}”,
            )

        if self.incomplete:
            self.add(
                “inventory”,
                “WARN”,
                “.”,
                “Inventory may be incomplete”,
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

    def check_sensitive_names(self) -> None:
        print(“[2/10] Sensitive filename review...”)

        for entry in self.files:
            name = Path(entry[“path”]).name.lower()

            if name in SAFE_ENV_TEMPLATES:
                continue

            flagged = (
                name in SENSITIVE_NAMES
                or name == “.env”
                or name.startswith(“.env.”)
                and not name.endswith((“.example”, “.sample”, “.template”))
                or name.endswith((“.pem”, “.p12”, “.pfx”))
                or name.endswith((“.key”, “.keystore”))
            )

            if flagged:
                item = {
                    “path”: entry[“path”],
                    “reason”: “Sensitive-looking filename”,
                }

                self.sensitive_files.append(item)

                self.add(
                    “security”,
                    “REVIEW”,
                    entry[“path”],
                    “Review file for secrets or private material”,
                )

    def check_conflicts(self) -> None:
        print(“[3/10] Conflict marker scan...”)

        for entry in self.files:
            path = self.root / entry[“path”]

            if entry[“extension”] not in TEXT_EXTENSIONS:
                continue

            try:
                text = self.read_text(path)
            except (OSError, UnicodeDecodeError, AuditError):
                continue

            for line_number, line in enumerate(
                text.splitlines(),
                start=1,
            ):
                stripped = line.strip()

                if any(pattern.fullmatch(stripped)
                       for pattern in CONFLICT_PATTERNS):
                    item = {
                        “path”: entry[“path”],
                        “line”: line_number,
                        “content”: stripped[:120],
                    }

                    self.conflicts.append(item)

                    self.add(
                        “conflicts”,
                        “FAIL”,
                        entry[“path”],
                        f”Possible conflict marker at line {line_number}”,
                    )

    def check_python(self) -> None:
        print(“[4/10] Python syntax checks...”)

        for entry in self.files:
            if entry[“extension”] != “.py”:
                continue

            path = self.root / entry[“path”]

            try:
                source = self.read_text(path)
                ast.parse(source, filename=entry[“path”])

                self.add(
                    “python”,
                    “PASS”,
                    entry[“path”],
                    “Python AST parsing succeeded”,
                )

            except (SyntaxError, UnicodeDecodeError, OSError, AuditError) as exc:
                self.add(
                    “python”,
                    “FAIL”,
                    entry[“path”],
                    str(exc)[:500],
                )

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
                f”{command[0]} is not installed”,
            )
            return

        command[0] = executable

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

            output = (process.stdout or “”).strip()
            output = output[:1500]

            if process.returncode == 0:
                self.add(
                    category,
                    “PASS”,
                    relative,
                    “Syntax check passed”,
                )
            else:
                self.add(
                    category,
                    “FAIL”,
                    relative,
                    output or f”Exit code {process.returncode}”,
                )

        except subprocess.TimeoutExpired:
            self.add(
                category,
                “WARN”,
                relative,
                “Syntax check timed out”,
            )

        except OSError as exc:
            self.add(
                category,
                “WARN”,
                relative,
                f”Could not start syntax checker: {exc}”,
            )

    def check_shell_and_javascript(self) -> None:
        print(“[5/10] JavaScript and shell syntax checks...”)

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
                    “Native Node syntax checking is not sufficient for this file type”,
                )

    @staticmethod
    def duplicate_json_keys(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
        result = {}

        for key, value in pairs:
            if key in result:
                raise ValueError(f”Duplicate JSON key: {key}”)
            result[key] = value

        return result

    def check_json(self) -> None:
        print(“[6/10] JSON, YAML and TOML validation...”)

        for entry in self.files:
            extension = entry[“extension”]
            relative = entry[“path”]
            path = self.root / relative

            if extension == “.json”:
                try:
                    raw = self.read_text(path)

                    json.loads(
                        raw,
                        object_pairs_hook=self.duplicate_json_keys,
                    )

                    self.add(
                        “json”,
                        “PASS”,
                        relative,
                        “Valid JSON”,
                    )

                except (ValueError, UnicodeDecodeError, OSError, AuditError) as exc:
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
                    “JSONC requires a JSONC-aware parser; not validated as strict JSON”,
                )

            elif extension in {“.yaml”, “.yml”}:
                self.check_yaml(path, relative)

            elif extension == “.toml”:
                self.check_toml(path, relative)

    def check_yaml(self, path: Path, relative: str) -> None:
        try:
            import yaml
        except ImportError:
            self.add(
                “yaml”,
                “SKIP”,
                relative,
                “PyYAML is not installed”,
            )
            return

        try:
            class UniqueKeyLoader(yaml.SafeLoader):
                pass

            # Use YAML 1.2-like boolean resolution:
            # only true/false are booleans.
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

            def construct_mapping(loader, node, deep=False):
                mapping = {}

                for key_node, value_node in node.value:
                    key = loader.construct_object(key_node, deep=deep)

                    if key in mapping:
                        raise ValueError(
                            f”Duplicate YAML key: {key}”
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

            text = self.read_text(path)

            list(yaml.load_all(
                text,
                Loader=UniqueKeyLoader,
            ))

            self.add(
                “yaml”,
                “PASS”,
                relative,
                “YAML parsing succeeded”,
            )

        except Exception as exc:
            self.add(
                “yaml”,
                “FAIL”,
                relative,
                str(exc)[:500],
            )

    def check_toml(self, path: Path, relative: str) -> None:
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
                    “Install tomli to validate TOML on Python 3.10”,
                )
                return

        try:
            tomllib.loads(self.read_text(path))

            self.add(
                “toml”,
                “PASS”,
                relative,
                “Valid TOML”,
            )

        except Exception as exc:
            self.add(
                “toml”,
                “FAIL”,
                relative,
                str(exc)[:500],
            )

    def check_package(self) -> None:
        print(“[7/10] Package manifest inspection...”)

        path = self.root / “package.json”

        if not path.exists():
            self.add(
                “package”,
                “SKIP”,
                “package.json”,
                “No root package.json found”,
            )
            return

        try:
            package = json.loads(
                self.read_text(path),
                object_pairs_hook=self.duplicate_json_keys,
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
                “Package manifest must be a JSON object”,
            )
            return

        self.package_report = {
            “name”: package.get(“name”),
            “version”: package.get(“version”),
            “type”: package.get(“type”),
            “private”: package.get(“private”),
            “engines”: package.get(“engines”, {}),
            “scripts”: sorted(
                package.get(“scripts”, {}).keys()
            ) if isinstance(package.get(“scripts”), dict) else [],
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
                    f”{field} must be an object”,
                )

        if not package.get(“name”):
            self.add(
                “package”,
                “WARN”,
                “package.json”,
                “Package name is missing”,
            )

        if not package.get(“version”):
            self.add(
                “package”,
                “WARN”,
                “package.json”,
                “Package version is missing”,
            )

        if package.get(“type”) not in {None, “module”, “commonjs”}:
            self.add(
                “package”,
                “WARN”,
                “package.json”,
                “Unrecognized package type”,
            )

        engines = package.get(“engines”, {})

        if isinstance(engines, dict):
            node_version = engines.get(“node”)
            npm_version = engines.get(“npm”)

            if node_version:
                self.add(
                    “package”,
                    “PASS”,
                    “package.json”,
                    f”Node engine declared: {node_version}”,
                )
            else:
                self.add(
                    “package”,
                    “WARN”,
                    “package.json”,
                    “Node engine requirement is not declared”,
                )

            if npm_version:
                self.add(
                    “package”,
                    “PASS”,
                    “package.json”,
                    f”npm engine declared: {npm_version}”,
                )

        self.add(
            “package”,
            “PASS”,
            “package.json”,
            “Package manifest parsed successfully”,
        )

    def inspect_dependencies(self) -> None:
        if not self.args.dependencies:
            return

        print(“[8/10] Optional dependency directory inspection...”)

        package_path = self.root / “package.json”

        if not package_path.exists():
            self.add(
                “dependencies”,
                “SKIP”,
                “package.json”,
                “Cannot inspect dependencies without package.json”,
            )
            return

        try:
            package = json.loads(
                self.read_text(package_path),
                object_pairs_hook=self.duplicate_json_keys,
            )
        except Exception as exc:
            self.add(
                “dependencies”,
                “FAIL”,
                “package.json”,
                str(exc)[:500],
            )
            return

        names = set()

        for group in (
            “dependencies”,
            “devDependencies”,
            “optionalDependencies”,
            “peerDependencies”,
        ):
            values = package.get(group, {})

            if isinstance(values, dict):
                names.update(values.keys())

        node_modules = self.root / “node_modules”

        for name in sorted(names):
            if not isinstance(name, str) or not name:
                continue

            if name.startswith(“/“) or “\\” in name:
                continue

            parts = Path(name).parts

            if any(part in {“”, “.”, “..”} for part in parts):
                continue

            candidate = node_modules.joinpath(*parts)

            try:
                if not candidate.resolve(strict=False).is_relative_to(
                    node_modules.resolve()
                ):
                    continue

                if any(
                    component.is_symlink()
                    for component in [
                        node_modules,
                        *[
                            node_modules.joinpath(*parts[:i])
                            for i in range(1, len(parts) + 1)
                        ],
                    ]
                ):
                    status = “SYMLINK_OR_UNSAFE”
                elif candidate.is_dir():
                    status = “DIRECTORY_PRESENT”
                else:
                    status = “NOT_FOUND”

            except OSError:
                status = “INSPECTION_ERROR”

            item = {
                “name”: name,
                “status”: status,
            }

            self.dependency_report.append(item)

            self.add(
                “dependencies”,
                “PASS” if status == “DIRECTORY_PRESENT” else “WARN”,
                f”node_modules/{name}”,
                status,
            )

    class HTMLInspector(html.parser.HTMLParser):
        def __init__(self):
            super().__init__(convert_charrefs=True)
            self.ids = set()
            self.references = []
            self.findings = []
            self.base_href = None

        def handle_starttag(self, tag, attrs):
            values = dict(attrs)

            element_id = values.get(“id”)

            if element_id:
                if element_id in self.ids:
                    self.findings.append({
                        “type”: “duplicate_id”,
                        “id”: element_id,
                    })
                self.ids.add(element_id)

            if tag.lower() == “img” and not values.get(“alt”):
                self.findings.append({
                    “type”: “missing_alt”,
                })

            if tag.lower() == “base” and values.get(“href”):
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

            if values.get(“srcset”):
                for candidate in values[“srcset”].split(“,”):
                    candidate = candidate.strip().split()

                    if candidate:
                        self.references.append({
                            “tag”: tag,
                            “attribute”: “srcset”,
                            “value”: candidate[0],
                        })

    def resolve_reference(
        self,
        source: Path,
        reference: str,
    ) -> Optional[Path]:
        reference = reference.strip()

        if not reference:
            return None

        if reference.startswith(“//“):
            return None

        parsed = urlsplit(reference)

        if parsed.scheme:
            return None

        if reference.startswith(“#”):
            return None

        raw_path = unquote(parsed.path)

        if not raw_path:
            return None

        if raw_path.startswith(“/“):
            relative = raw_path.lstrip(“/“)
            candidate = self.safe_relative_path(relative)
        else:
            relative = (
                source.parent.relative_to(self.root)
                / raw_path
            ).as_posix()

            candidate = self.safe_relative_path(relative)

        return candidate

    def check_html(self) -> None:
        print(“[9/10] HTML structural and reference checks...”)

        for entry in self.files:
            if entry[“extension”] not in {“.html”, “.htm”}:
                continue

            relative = entry[“path”]
            path = self.root / relative

            try:
                text = self.read_text(path)
                parser = self.HTMLInspector()
                parser.feed(text)
                parser.close()

            except Exception as exc:
                self.add(
                    “html”,
                    “FAIL”,
                    relative,
                    f”HTML parser error: {exc}”,
                )
                continue

            for finding in parser.findings:
                item = {
                    “path”: relative,
                    **finding,
                }

                self.html_findings.append(item)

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
                        “Image element has no alt attribute”,
                    )

            if parser.base_href:
                self.add(
                    “html”,
                    “REVIEW”,
                    relative,
                    “HTML base href found; relative reference checks may need manual review”,
                )

            for reference in parser.references:
                value = reference[“value”]

                candidate = self.resolve_reference(
                    path,
                    value,
                )

                if candidate is None:
                    continue

                if not candidate.exists():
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
                “HTML structural parsing completed”,
            )

    def check_imports_and_routes(self) -> None:
        print(“[10/10] JavaScript imports and API route candidates...”)

        for entry in self.files:
            if entry[“extension”] not in {
                “.js”, “.mjs”, “.cjs”,
            }:
                continue

            relative = entry[“path”]
            path = self.root / relative

            try:
                source = self.read_text(path)
            except (OSError, UnicodeDecodeError, AuditError):
                continue

            for match in JS_IMPORT_PATTERN.finditer(source):
                module = match.group(1)

                if module.startswith((“.”, “/“)):
                    if module.startswith(“/“):
                        candidate = self.safe_relative_path(
                            module.lstrip(“/“)
                        )
                    else:
                        target = (
                            path.parent / module
                        ).resolve(strict=False)

                        try:
                            if not target.is_relative_to(self.root):
                                continue
                        except ValueError:
                            continue

                        candidate = target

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
                                “.js”, “.mjs”, “.cjs”,
                                “.json”,
                            )
                        ],
                    ]

                    if not any(item.is_file() for item in possibilities):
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
                “INCOMPLETE” if self.incomplete
                else “FAILED” if self.errors
                else “COMPLETED”
            ),
            “counts”: {
                “files”: len(self.files),
                “errors”: self.errors,
                “warnings”: self.warnings,
                “skipped”: self.skipped,
                “duplicate_groups”: len(self.duplicates),
                “broken_reference_candidates”: len(self.broken_references),
                “conflict_markers”: len(self.conflicts),
                “sensitive_filename_reviews”: len(self.sensitive_files),
                “api_route_candidates”: len(self.api_routes),
            },
            “limits”: {
                “max_files”: self.args.max_files,
                “max_file_size”: self.args.max_file_size,
                “timeout_seconds”: self.args.timeout,
            },
            “reports_written”: bool(self.args.write_reports),
        }

    def write_report(self, name: str, data: Any) -> None:
        report_dir = self.root / REPORT_DIRECTORY

        if report_dir.is_symlink():
            raise AuditError(
                “Report directory must not be a symbolic link”
            )

        if report_dir.exists() and not report_dir.is_dir():
            raise AuditError(
                “Report destination is not a directory”
            )

        report_dir.mkdir(
            parents=True,
            exist_ok=True,
        )

        destination = report_dir / name

        if destination.is_symlink():
            raise AuditError(
                f”Refusing symbolic-link report destination: {name}”
            )

        if destination.exists() and not destination.is_file():
            raise AuditError(
                f”Report destination is not a regular file: {name}”
            )

        if name.endswith(“.json”):
            content = json.dumps(
                data,
                indent=2,
                ensure_ascii=False,
                default=str,
            ) + “\n”
        else:
            raise AuditError(
                f”Unsupported report format: {name}”
            )

        encoded = content.encode(“utf-8”)

        if len(encoded) > MAX_REPORT_SIZE:
            raise AuditError(
                f”Report exceeds maximum size: {name}”
            )

        fd, temporary_name = tempfile.mkstemp(
            prefix=“.medorbits-audit-“,
            suffix=“.tmp”,
            dir=report_dir,
        )

        try:
            try:
                os.fchmod(fd, 0o600)
            except OSError:
                pass

            with os.fdopen(fd, “wb”) as handle:
                handle.write(encoded)
                handle.flush()
                os.fsync(handle.fileno())

            os.replace(
                temporary_name,
                destination,
            )

        except Exception:
            try:
                os.unlink(temporary_name)
            except OSError:
                pass
            raise

    def write_csv(self, name: str, rows: list[dict[str, Any]]) -> None:
        report_dir = self.root / REPORT_DIRECTORY

        if report_dir.is_symlink():
            raise AuditError(“Report directory is a symbolic link”)

        report_dir.mkdir(parents=True, exist_ok=True)

        destination = report_dir / name

        if destination.is_symlink():
            raise AuditError(“Refusing symbolic-link CSV destination”)

        fd, temporary_name = tempfile.mkstemp(
            prefix=“.medorbits-audit-“,
            suffix=“.tmp”,
            dir=report_dir,
        )

        try:
            with os.fdopen(fd, “w”, encoding=“utf-8”, newline=“”) as handle:
                if rows:
                    writer = csv.DictWriter(
                        handle,
                        fieldnames=list(rows[0].keys()),
                        extrasaction=“ignore”,
                    )
                    writer.writeheader()
                    writer.writerows(rows)
                handle.flush()
                os.fsync(handle.fileno())

            if os.path.getsize(temporary_name) > MAX_REPORT_SIZE:
                raise AuditError(“CSV report exceeds maximum size”)

            os.replace(temporary_name, destination)

        except Exception:
            try:
                os.unlink(temporary_name)
            except OSError:
                pass
            raise

    def write_reports(self) -> None:
        if not self.args.write_reports:
            print(“\nReport generation disabled.”)
            return

        print(“\nWriting audit reports...”)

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

        self.write_csv(
            “file-inventory.csv”,
            self.files,
        )

        self.write_csv(
            “validation-results.csv”,
            self.results,
        )

        self.write_csv(
            “broken-references.csv”,
            self.broken_references,
        )

        print(“Reports written to repository-reports/“)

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
        print(f”Files:                 {summary[‘counts’][‘files’]}”)
        print(f”Failures:              {self.errors}”)
        print(f”Warnings/reviews:      {self.warnings}”)
        print(f”Skipped checks:        {self.skipped}”)
        print(f”Duplicate groups:      {len(self.duplicates)}”)
        print(f”Broken references:     {len(self.broken_references)}”)
        print(f”Conflict markers:      {len(self.conflicts)}”)
        print(f”Sensitive filename reviews: {len(self.sensitive_files)}”)
        print(f”API route candidates:  {len(self.api_routes)}”)
        print(f”Duration:              {time.monotonic() - started:.2f}s”)
        print(f”Status:                {summary[‘status’]}”)

        try:
            self.write_reports()
        except (OSError, AuditError) as exc:
            print(f”\nREPORT ERROR: {exc}”)
            return 2

        if self.incomplete:
            return 2

        if self.errors:
            return 1

        if self.args.strict and self.warnings:
            return 1

        return 0


def validate_root(raw_root: str) -> Path:
    original = Path(raw_root).expanduser().absolute()

    try:
        info = original.lstat()
    except OSError as exc:
        raise AuditError(
            f”Cannot inspect repository root: {exc}”
        ) from exc

    if stat.S_ISLNK(info.st_mode):
        raise AuditError(
            “Repository root must not be a symbolic link”
        )

    if not stat.S_ISDIR(info.st_mode):
        raise AuditError(
            “Repository root must be a directory”
        )

    resolved = original.resolve(strict=True)

    if not resolved.is_dir():
        raise AuditError(“Resolved repository root is not a directory”)

    return resolved


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            “Read-only MedOrbits repository auditor. “
            “No automatic source repairs are performed.”
        )
    )

    parser.add_argument(
        “—root”,
        default=“.”,
        help=“Repository root directory (default: current directory)”,
    )

    parser.add_argument(
        “—check-only”,
        action=“store_true”,
        help=“Run audit without writing reports”,
    )

    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Alias for —check-only”,
    )

    parser.add_argument(
        “—write-reports”,
        action=“store_true”,
        help=“Explicitly write audit reports”,
    )

    parser.add_argument(
        “—dependencies”,
        action=“store_true”,
        help=“Inspect node_modules directories without running npm”,
    )

    parser.add_argument(
        “—max-files”,
        type=int,
        default=DEFAULT_MAX_FILES,
        help=f”Maximum files to inventory (default: {DEFAULT_MAX_FILES})”,
    )

    parser.add_argument(
        “—max-file-size”,
        type=int,
        default=DEFAULT_MAX_FILE_SIZE,
        help=“Maximum file size in bytes”,
    )

    parser.add_argument(
        “—timeout”,
        type=int,
        default=DEFAULT_TIMEOUT,
        help=“External syntax-check timeout in seconds”,
    )

    parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Return failure when warnings or review findings exist”,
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

    if args.timeout < 1 or args.timeout > 600:
        parser.error(“—timeout must be between 1 and 600”)

    if args.check_only or args.dry_run:
        args.write_reports = False

    return args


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
