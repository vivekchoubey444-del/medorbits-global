#!/usr/bin/env python3
“””
MedOrbits Structure Adapter
===========================

File:
    python/tools/structure_adapter.py

Version:
    1.2.0

Purpose:
    Analyze related repository files and recommend how they should align
    with a selected reference file’s architecture, imports, API conventions,
    naming patterns, and data contracts.

Features:
    - Safe repository-scoped file discovery.
    - Symlink and ignored-directory protection.
    - Python AST-based import and definition extraction.
    - JavaScript/TypeScript import and route heuristics.
    - Strict JSON structure comparison.
    - Conservative secret-pattern detection.
    - SHA-256 source fingerprints.
    - Machine-readable JSON reports.
    - Explicit adaptation plans without automatic source rewriting.
    - Atomic report writes and optional backups before replacement.
    - Deterministic output and meaningful exit codes.
    - No network access and no third-party dependencies.

Compatibility:
    Python 3.10+
    Standard library only.

Safety:
    - Never executes discovered source code.
    - Never automatically rewrites source files.
    - Does not print detected secret values.
    - Restricts scanned files and report destinations to the repository.
    - Refuses to overwrite existing reports unless —force is specified.
    - Creates a backup before replacing an existing report with —force.
    - Treats inferred conventions as recommendations, not requirements.
“””

from __future__ import annotations

import argparse
import ast
import hashlib
import json
import os
import re
import shutil
import sys
import tempfile

from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable


# =============================================================================
# APPLICATION CONSTANTS
# =============================================================================

TOOL_NAME = “MedOrbits Structure Adapter”
TOOL_VERSION = “1.2.0”
SCHEMA_VERSION = “1.2.0”

PROJECT_ROOT = Path(__file__).resolve().parents[2]

EXIT_SUCCESS = 0
EXIT_FAILURE = 1
EXIT_OPERATIONAL_ERROR = 2

IGNORED_DIRECTORIES = frozenset({
    “.git”,
    “.hg”,
    “.svn”,
    “.venv”,
    “venv”,
    “env”,
    “node_modules”,
    “__pycache__”,
    “.pytest_cache”,
    “.mypy_cache”,
    “.ruff_cache”,
    “.tox”,
    “.next”,
    “.turbo”,
    “.vercel”,
    “dist”,
    “build”,
    “coverage”,
    “out”,
    “vendor”,
    “site-packages”,
})

SUPPORTED_EXTENSIONS = frozenset({
    “.py”,
    “.js”,
    “.mjs”,
    “.cjs”,
    “.ts”,
    “.tsx”,
    “.jsx”,
    “.html”,
    “.css”,
    “.json”,
    “.yml”,
    “.yaml”,
    “.toml”,
})

MAX_SOURCE_BYTES = 5 * 1024 * 1024
MAX_JSON_DEPTH = 100

SECRET_PATTERNS = (
    (
        “POSSIBLE_API_KEY”,
        re.compile(
            r”””(?i)\b(?:api[_-]?key|access[_-]?token)\b”””
            r”””\s*[:=]\s*[“’][^”’\s]{8,}[“’]”””
        ),
    ),
    (
        “POSSIBLE_PASSWORD”,
        re.compile(
            r”””(?i)\b(?:password|passwd|client_secret)\b”””
            r”””\s*[:=]\s*[“’][^”’\r\n]{4,}[“’]”””
        ),
    ),
    (
        “POSSIBLE_PRIVATE_KEY”,
        re.compile(
            r”””——BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY——“””
        ),
    ),
)

API_PATH_PATTERN = re.compile(
    r”””(?P<quote>[“’`])”””
    r”””(?P<path>/(?:api/)?[a-zA-Z0-9_./:{}?=&-]+)”””
    r”””(?P=quote)”””
)

JS_HTTP_METHOD_PATTERN = re.compile(
    r”””\.\s*(get|post|put|patch|delete|options|head)\s*”””
    r”””\(\s*[“’`](?P<path>[^”’`\r\n]+)[“’`]”””,
    re.IGNORECASE,
)

NEXT_ROUTE_EXPORT_PATTERN = re.compile(
    r”””^\s*export\s+(?:async\s+)?function\s+”””
    r”””(GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD)\s*\(“””,
    re.MULTILINE,
)

JS_IMPORT_PATTERN = re.compile(
    r”””^\s*import\s+(?:type\s+)?”””
    r”””(?:(?:[\w*\s{},]+?)\s+from\s+)?”””
    r”””[“’]([^”’\r\n]+)[“’]”””,
    re.MULTILINE,
)

JS_REQUIRE_PATTERN = re.compile(
    r”””\brequire\s*\(\s*[“’]([^”’\r\n]+)[“’]\s*\)”””
)

JS_DYNAMIC_IMPORT_PATTERN = re.compile(
    r”””\bimport\s*\(\s*[“’]([^”’\r\n]+)[“’]\s*\)”””
)

JS_DEFINITION_PATTERN = re.compile(
    r”””(?:^|\n)\s*”””
    r”””(?:(?:export|default|async)\s+)*”””
    r”””(?:function|class)\s+([A-Za-z_$][\w$]*)”””,
    re.MULTILINE,
)


# =============================================================================
# DATA MODELS
# =============================================================================

@dataclass(frozen=True)
class Issue:
    “””A static-analysis finding.”””

    severity: str
    code: str
    file: str
    message: str
    line: int | None = None
    reference_file: str | None = None
    suggestion: str | None = None


@dataclass(frozen=True)
class FileProfile:
    “””Static profile of a repository file.”””

    path: str
    extension: str
    sha256: str
    size_bytes: int
    line_count: int
    imports: list[str]
    definitions: list[str]
    api_paths: list[str]
    http_routes: list[dict[str, str]]
    json_top_level_type: str | None = None
    json_top_level_keys: list[str] | None = None


# =============================================================================
# STRICT JSON PARSING
# =============================================================================

def _reject_json_constant(value: str) -> None:
    raise ValueError(
        f”Non-standard JSON constant: {value}”
    )


def _unique_json_object(
    pairs: list[tuple[str, Any]],
) -> dict[str, Any]:
    “””Reject duplicate JSON object keys.”””

    result: dict[str, Any] = {}

    for key, value in pairs:
        if key in result:
            raise ValueError(
                f”Duplicate JSON object key: {key}”
            )

        result[key] = value

    return result


def _parse_json(source: str) -> Any:
    “””Parse strict JSON and reject duplicate keys and NaN/Infinity.”””

    return json.loads(
        source,
        object_pairs_hook=_unique_json_object,
        parse_constant=_reject_json_constant,
    )


# =============================================================================
# STRUCTURE ADAPTER
# =============================================================================

class StructureAdapter:
    “””Analyze repository structure without executing or rewriting source.”””

    def __init__(
        self,
        root: Path,
        reference: Path | None = None,
        target: Path | None = None,
        check_secrets: bool = False,
    ) -> None:

        try:
            self.root = root.expanduser().resolve(strict=True)
        except (OSError, RuntimeError) as exc:
            raise ValueError(
                “Unable to resolve repository root.”
            ) from exc

        if not self.root.is_dir():
            raise ValueError(
                f”Repository root is not a directory: {root}”
            )

        self.reference = (
            self._resolve_path(reference)
            if reference is not None
            else None
        )

        self.target = (
            self._resolve_path(target)
            if target is not None
            else None
        )

        self.check_secrets = check_secrets

        self.issues: list[Issue] = []
        self.profiles: dict[str, FileProfile] = {}

        self._issue_keys: set[tuple[Any, ...]] = set()
        self._source_hashes: dict[str, str] = {}

    # =========================================================================
    # PATH SAFETY
    # =========================================================================

    def _resolve_path(self, path: Path) -> Path:
        candidate = (
            path
            if path.is_absolute()
            else self.root / path
        )

        try:
            candidate = candidate.resolve(strict=False)
            candidate.relative_to(self.root)

        except (ValueError, OSError, RuntimeError) as exc:
            raise ValueError(
                f”Path must remain inside the repository: {path}”
            ) from exc

        return candidate

    def _relative(self, path: Path | None) -> str | None:
        if path is None:
            return None

        try:
            return path.relative_to(self.root).as_posix()
        except ValueError:
            return None

    @staticmethod
    def _contains_ignored_directory(path: Path) -> bool:
        return any(
            part in IGNORED_DIRECTORIES
            for part in path.parts
        )

    def _safe_existing_file(self, path: Path) -> bool:
        try:
            if path.is_symlink():
                return False

            resolved = path.resolve(strict=True)
            resolved.relative_to(self.root)

            if self._contains_ignored_directory(
                resolved.relative_to(self.root)
            ):
                return False

            return resolved.is_file()

        except (OSError, ValueError, RuntimeError):
            return False

    def _validate_selected_file(
        self,
        path: Path,
        label: str,
    ) -> bool:
        if not path.exists():
            self._add_issue(
                Issue(
                    severity=“ERROR”,
                    code=f”{label.upper()}_MISSING”,
                    file=self._relative(path) or “<invalid-path>”,
                    message=f”Selected {label} file does not exist.”,
                )
            )
            return False

        if not self._safe_existing_file(path):
            self._add_issue(
                Issue(
                    severity=“ERROR”,
                    code=f”{label.upper()}_UNSAFE”,
                    file=self._relative(path) or “<invalid-path>”,
                    message=(
                        “Selected file is a symlink, outside the repository, “
                        “inside an ignored directory, or not a regular file.”
                    ),
                )
            )
            return False

        if path.suffix.lower() not in SUPPORTED_EXTENSIONS:
            self._add_issue(
                Issue(
                    severity=“ERROR”,
                    code=f”{label.upper()}_UNSUPPORTED_EXTENSION”,
                    file=self._relative(path) or “<invalid-path>”,
                    message=“Selected file has an unsupported extension.”,
                )
            )
            return False

        return True

    # =========================================================================
    # ISSUE MANAGEMENT
    # =========================================================================

    def _add_issue(self, issue: Issue) -> None:
        key = (
            issue.severity,
            issue.code,
            issue.file,
            issue.line,
            issue.message,
        )

        if key not in self._issue_keys:
            self._issue_keys.add(key)
            self.issues.append(issue)

    # =========================================================================
    # SOURCE READING
    # =========================================================================

    def _read_source(
        self,
        path: Path,
    ) -> tuple[str, bytes] | None:
        relative = self._relative(path) or “<outside-repository>”

        if not self._safe_existing_file(path):
            self._add_issue(
                Issue(
                    severity=“ERROR”,
                    code=“UNSAFE_OR_MISSING_FILE”,
                    file=relative,
                    message=(
                        “File is missing, unsafe, or outside the repository.”
                    ),
                )
            )
            return None

        try:
            raw = path.read_bytes()

            if len(raw) > MAX_SOURCE_BYTES:
                self._add_issue(
                    Issue(
                        severity=“WARNING”,
                        code=“FILE_TOO_LARGE”,
                        file=relative,
                        message=(
                            f”File exceeds the {MAX_SOURCE_BYTES}-byte “
                            “analysis limit.”
                        ),
                    )
                )
                return None

            source = raw.decode(“utf-8-sig”)

            # Verify the path still resolves inside the repository.
            if not self._safe_existing_file(path):
                self._add_issue(
                    Issue(
                        severity=“ERROR”,
                        code=“FILE_CHANGED_DURING_READ”,
                        file=relative,
                        message=(
                            “File safety changed during analysis.”
                        ),
                    )
                )
                return None

            return source, raw

        except UnicodeDecodeError:
            self._add_issue(
                Issue(
                    severity=“WARNING”,
                    code=“UNSUPPORTED_ENCODING”,
                    file=relative,
                    message=“File is not valid UTF-8 text.”,
                )
            )

        except OSError:
            self._add_issue(
                Issue(
                    severity=“ERROR”,
                    code=“FILE_READ_FAILED”,
                    file=relative,
                    message=“Unable to read the file.”,
                )
            )

        return None

    # =========================================================================
    # DISCOVERY
    # =========================================================================

    def discover_files(self) -> list[Path]:
        “””Discover supported files without following directory symlinks.”””

        results: list[Path] = []

        def on_walk_error(_error: OSError) -> None:
            self._add_issue(
                Issue(
                    severity=“WARNING”,
                    code=“DISCOVERY_DIRECTORY_UNREADABLE”,
                    file=“.”,
                    message=(
                        “One or more directories could not be scanned.”
                    ),
                )
            )

        for current, directories, filenames in os.walk(
            self.root,
            topdown=True,
            followlinks=False,
            onerror=on_walk_error,
        ):
            current_path = Path(current)

            directories[:] = sorted(
                directory
                for directory in directories
                if directory not in IGNORED_DIRECTORIES
                and not directory.startswith(“.”)
                and not (current_path / directory).is_symlink()
            )

            for filename in sorted(filenames):
                path = current_path / filename

                if filename.startswith(“.”):
                    continue

                if path.is_symlink():
                    continue

                if path.suffix.lower() not in SUPPORTED_EXTENSIONS:
                    continue

                if not self._safe_existing_file(path):
                    continue

                results.append(path)

        return sorted(
            results,
            key=lambda item: self._relative(item) or “”,
        )

    # =========================================================================
    # PYTHON ANALYSIS
    # =========================================================================

    def _analyze_python(
        self,
        source: str,
        relative: str,
    ) -> tuple[list[str], list[str], list[dict[str, str]]]:

        imports: list[str] = []
        definitions: list[str] = []
        routes: list[dict[str, str]] = []

        try:
            tree = ast.parse(
                source,
                filename=relative,
            )

        except SyntaxError as exc:
            self._add_issue(
                Issue(
                    severity=“ERROR”,
                    code=“PYTHON_SYNTAX”,
                    file=relative,
                    message=exc.msg,
                    line=exc.lineno,
                    suggestion=(
                        “Fix Python syntax errors before adapting this file.”
                    ),
                )
            )

            return imports, definitions, routes

        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                imports.extend(
                    alias.name
                    for alias in node.names
                )

            elif isinstance(node, ast.ImportFrom):
                module = (
                    “.” * node.level
                    + (node.module or “”)
                )
                imports.append(module)

            elif isinstance(
                node,
                (
                    ast.FunctionDef,
                    ast.AsyncFunctionDef,
                    ast.ClassDef,
                ),
            ):
                definitions.append(node.name)

            elif isinstance(node, ast.Call):
                if not isinstance(node.func, ast.Attribute):
                    continue

                method_name = node.func.attr.lower()

                if method_name not in {
                    “get”,
                    “post”,
                    “put”,
                    “patch”,
                    “delete”,
                    “options”,
                    “head”,
                }:
                    continue

                if not node.args:
                    continue

                first_argument = node.args[0]

                if (
                    isinstance(first_argument, ast.Constant)
                    and isinstance(first_argument.value, str)
                ):
                    routes.append({
                        “method”: method_name.upper(),
                        “path”: first_argument.value,
                    })

        return imports, definitions, routes

    # =========================================================================
    # JAVASCRIPT / TYPESCRIPT ANALYSIS
    # =========================================================================

    def _analyze_javascript(
        self,
        source: str,
    ) -> tuple[list[str], list[str], list[dict[str, str]]]:

        imports: list[str] = []
        definitions: list[str] = []
        routes: list[dict[str, str]] = []

        imports.extend(
            JS_IMPORT_PATTERN.findall(source)
        )

        imports.extend(
            JS_REQUIRE_PATTERN.findall(source)
        )

        imports.extend(
            JS_DYNAMIC_IMPORT_PATTERN.findall(source)
        )

        for match in NEXT_ROUTE_EXPORT_PATTERN.finditer(source):
            routes.append({
                “method”: match.group(1).upper(),
                “path”: “<Next.js route-handler>”,
            })

        for match in JS_HTTP_METHOD_PATTERN.finditer(source):
            routes.append({
                “method”: match.group(1).upper(),
                “path”: match.group(“path”),
            })

        definitions.extend(
            JS_DEFINITION_PATTERN.findall(source)
        )

        return (
            sorted(set(imports)),
            sorted(set(definitions)),
            routes,
        )

    # =========================================================================
    # JSON ANALYSIS
    # =========================================================================

    def _check_json_depth(self, payload: Any) -> bool:
        “””Check JSON nesting depth iteratively.”””

        stack: list[tuple[Any, int]] = [
            (payload, 1)
        ]

        while stack:
            current, depth = stack.pop()

            if depth > MAX_JSON_DEPTH:
                return False

            if isinstance(current, dict):
                stack.extend(
                    (value, depth + 1)
                    for value in current.values()
                )

            elif isinstance(current, list):
                stack.extend(
                    (value, depth + 1)
                    for value in current
                )

        return True

    def _analyze_json(
        self,
        source: str,
        relative: str,
    ) -> tuple[str | None, list[str] | None]:

        try:
            payload = _parse_json(source)

        except json.JSONDecodeError as exc:
            self._add_issue(
                Issue(
                    severity=“ERROR”,
                    code=“INVALID_JSON”,
                    file=relative,
                    message=exc.msg,
                    line=exc.lineno,
                    suggestion=(
                        “Correct the JSON syntax before comparing contracts.”
                    ),
                )
            )
            return None, None

        except ValueError as exc:
            self._add_issue(
                Issue(
                    severity=“ERROR”,
                    code=“INVALID_JSON_VALUE”,
                    file=relative,
                    message=str(exc),
                    suggestion=(
                        “Remove duplicate keys and non-standard JSON constants.”
                    ),
                )
            )
            return None, None

        if not self._check_json_depth(payload):
            self._add_issue(
                Issue(
                    severity=“ERROR”,
                    code=“JSON_NESTING_LIMIT”,
                    file=relative,
                    message=“JSON exceeds the supported nesting depth.”,
                )
            )
            return None, None

        top_level_type = type(payload).__name__

        keys = (
            sorted(payload.keys())
            if isinstance(payload, dict)
            else []
        )

        return top_level_type, keys

    # =========================================================================
    # SECRET SCANNING
    # =========================================================================

    def _scan_secrets(
        self,
        source: str,
        relative: str,
    ) -> None:
        “””
        Report possible hard-coded secrets without exposing their values.

        This is heuristic detection, not a complete credential scanner.
        “””

        for line_number, line in enumerate(
            source.splitlines(),
            start=1,
        ):
            for code, pattern in SECRET_PATTERNS:
                if pattern.search(line):
                    self._add_issue(
                        Issue(
                            severity=“WARNING”,
                            code=code,
                            file=relative,
                            line=line_number,
                            message=(
                                “Possible hard-coded credential detected. “
                                “The matching value was not included.”
                            ),
                            suggestion=(
                                “Verify the finding. Move actual credentials “
                                “to a secret manager or server-side environment variable.”
                            ),
                        )
                    )

    # =========================================================================
    # FILE PROFILING
    # =========================================================================

    def profile_file(
        self,
        path: Path,
    ) -> FileProfile | None:

        result = self._read_source(path)

        if result is None:
            return None

        source, raw = result

        relative = self._relative(path)

        if relative is None:
            return None

        extension = path.suffix.lower()

        imports: list[str] = []
        definitions: list[str] = []
        routes: list[dict[str, str]] = []
        api_paths: list[str] = []

        json_type: str | None = None
        json_keys: list[str] | None = None

        if extension == “.py”:
            (
                imports,
                definitions,
                routes,
            ) = self._analyze_python(
                source,
                relative,
            )

        elif extension in {
            “.js”,
            “.mjs”,
            “.cjs”,
            “.ts”,
            “.tsx”,
            “.jsx”,
        }:
            (
                imports,
                definitions,
                routes,
            ) = self._analyze_javascript(source)

        elif extension == “.json”:
            json_type, json_keys = self._analyze_json(
                source,
                relative,
            )

        if extension != “.py”:
            api_paths.extend(
                match.group(“path”)
                for match in API_PATH_PATTERN.finditer(source)
            )

        for route in routes:
            if route[“path”].startswith(“/“):
                api_paths.append(route[“path”])

        if self.check_secrets:
            self._scan_secrets(
                source,
                relative,
            )

        digest = hashlib.sha256(raw).hexdigest()

        profile = FileProfile(
            path=relative,
            extension=extension,
            sha256=digest,
            size_bytes=len(raw),
            line_count=len(source.splitlines()),
            imports=sorted(set(imports)),
            definitions=sorted(set(definitions)),
            api_paths=sorted(set(api_paths)),
            http_routes=sorted(
                routes,
                key=lambda route: (
                    route[“method”],
                    route[“path”],
                ),
            ),
            json_top_level_type=json_type,
            json_top_level_keys=json_keys,
        )

        self.profiles[relative] = profile
        self._source_hashes[relative] = digest

        return profile

    # =========================================================================
    # RELATED FILE GROUPS
    # =========================================================================

    def _group_related_files(
        self,
        files: Iterable[Path],
    ) -> dict[str, list[str]]:

        groups: dict[str, list[str]] = {}

        for path in files:
            relative = self._relative(path)

            if relative is None:
                continue

            parent = path.parent.relative_to(
                self.root
            ).as_posix()

            key = f”{parent}::{path.stem.lower()}”

            groups.setdefault(key, []).append(relative)

        return {
            key: sorted(items)
            for key, items in sorted(groups.items())
            if len(items) > 1
        }

    # =========================================================================
    # FILE COMPARISON
    # =========================================================================

    def compare_files(
        self,
        reference: Path,
        target: Path,
    ) -> dict[str, Any]:

        reference_name = self._relative(reference)
        target_name = self._relative(target)

        if (
            reference_name is None
            or target_name is None
        ):
            return {
                “status”: “incomplete”,
                “message”: (
                    “Reference or target is outside the repository.”
                ),
            }

        reference_profile = self.profiles.get(reference_name)
        target_profile = self.profiles.get(target_name)

        if (
            reference_profile is None
            or target_profile is None
        ):
            return {
                “status”: “incomplete”,
                “message”: (
                    “Could not build both file profiles.”
                ),
            }

        recommendations: list[str] = []

        if (
            reference_profile.extension
            != target_profile.extension
        ):
            recommendations.append(
                “The files use different extensions. Compare architectural “
                “responsibilities rather than copying syntax directly.”
            )

        reference_imports = set(reference_profile.imports)
        target_imports = set(target_profile.imports)

        shared_imports = sorted(
            reference_imports & target_imports
        )

        reference_only_imports = sorted(
            reference_imports - target_imports
        )

        target_only_imports = sorted(
            target_imports - reference_imports
        )

        if reference_only_imports:
            recommendations.append(
                “Reference-only imports require review. They are not “
                “automatically required by the target.”
            )

        reference_paths = set(reference_profile.api_paths)
        target_paths = set(target_profile.api_paths)

        reference_only_paths = sorted(
            reference_paths - target_paths
        )

        target_only_paths = sorted(
            target_paths - reference_paths
        )

        if reference_only_paths or target_only_paths:
            recommendations.append(
                “API-path differences require semantic review. Different “
                “modules may legitimately expose different routes.”
            )

        reference_definitions = set(
            reference_profile.definitions
        )

        target_definitions = set(
            target_profile.definitions
        )

        definition_comparison = {
            “shared”: sorted(
                reference_definitions & target_definitions
            ),
            “reference_only”: sorted(
                reference_definitions - target_definitions
            ),
            “target_only”: sorted(
                target_definitions - reference_definitions
            ),
        }

        json_comparison: dict[str, Any] | None = None

        if (
            reference_profile.json_top_level_type is not None
            and target_profile.json_top_level_type is not None
        ):
            reference_type = (
                reference_profile.json_top_level_type
            )

            target_type = (
                target_profile.json_top_level_type
            )

            reference_keys = set(
                reference_profile.json_top_level_keys or []
            )

            target_keys = set(
                target_profile.json_top_level_keys or []
            )

            json_comparison = {
                “reference_type”: reference_type,
                “target_type”: target_type,
                “types_match”: reference_type == target_type,
                “reference_only_keys”: sorted(
                    reference_keys - target_keys
                ),
                “target_only_keys”: sorted(
                    target_keys - reference_keys
                ),
                “shared_keys”: sorted(
                    reference_keys & target_keys
                ),
            }

            if reference_type != target_type:
                recommendations.append(
                    “JSON top-level types differ. Verify whether both “
                    “files should implement the same data contract.”
                )

            if reference_keys != target_keys:
                recommendations.append(
                    “JSON key differences require schema or business-rule “
                    “review before fields are added or removed.”
                )

        if not recommendations:
            recommendations.append(
                “No obvious structural differences were detected by “
                “the supported heuristics. This does not prove compatibility.”
            )

        return {
            “status”: “analyzed”,
            “reference_file”: reference_name,
            “target_file”: target_name,
            “reference_sha256”: reference_profile.sha256,
            “target_sha256”: target_profile.sha256,
            “imports”: {
                “shared”: shared_imports,
                “reference_only”: reference_only_imports,
                “target_only”: target_only_imports,
            },
            “definitions”: definition_comparison,
            “api_paths”: {
                “shared”: sorted(
                    reference_paths & target_paths
                ),
                “reference_only”: reference_only_paths,
                “target_only”: target_only_paths,
            },
            “json_contract”: json_comparison,
            “recommendations”: recommendations,
        }

    # =========================================================================
    # SOURCE CHANGE DETECTION
    # =========================================================================

    def _verify_source_fingerprints(self) -> None:
        “””Detect source changes between profiling and report generation.”””

        for relative, original_digest in self._source_hashes.items():
            path = self.root / relative

            if not self._safe_existing_file(path):
                self._add_issue(
                    Issue(
                        severity=“ERROR”,
                        code=“SOURCE_CHANGED_DURING_ANALYSIS”,
                        file=relative,
                        message=(
                            “Source file became unavailable or unsafe “
                            “during analysis.”
                        ),
                    )
                )
                continue

            try:
                current_digest = hashlib.sha256(
                    path.read_bytes()
                ).hexdigest()

            except OSError:
                self._add_issue(
                    Issue(
                        severity=“ERROR”,
                        code=“SOURCE_RECHECK_FAILED”,
                        file=relative,
                        message=“Unable to verify source fingerprint.”,
                    )
                )
                continue

            if current_digest != original_digest:
                self._add_issue(
                    Issue(
                        severity=“ERROR”,
                        code=“SOURCE_CHANGED_DURING_ANALYSIS”,
                        file=relative,
                        message=(
                            “Source file changed after profiling. “
                            “Run the analysis again.”
                        ),
                    )
                )

    # =========================================================================
    # ANALYSIS ORCHESTRATION
    # =========================================================================

    def analyze(self) -> dict[str, Any]:

        all_files = self.discover_files()

        for path in all_files:
            self.profile_file(path)

        selected_files = (
            (“reference”, self.reference),
            (“target”, self.target),
        )

        for label, selected in selected_files:
            if selected is None:
                continue

            if not self._validate_selected_file(
                selected,
                label,
            ):
                continue

            relative = self._relative(selected)

            if (
                relative is not None
                and relative not in self.profiles
            ):
                self.profile_file(selected)

        comparison = None

        reference_name = self._relative(self.reference)
        target_name = self._relative(self.target)

        if (
            self.reference is not None
            and self.target is not None
            and reference_name in self.profiles
            and target_name in self.profiles
        ):
            comparison = self.compare_files(
                self.reference,
                self.target,
            )

        self._verify_source_fingerprints()

        severity_counts = {
            severity: sum(
                issue.severity == severity
                for issue in self.issues
            )
            for severity in (
                “ERROR”,
                “WARNING”,
                “INFO”,
            )
        }

        return {
            “schema_version”: SCHEMA_VERSION,
            “tool”: TOOL_NAME,
            “tool_version”: TOOL_VERSION,
            “generated_at”: datetime.now(
                timezone.utc
            ).isoformat(),
            “repository_root”: str(self.root),
            “reference”: reference_name,
            “target”: target_name,
            “files_discovered”: len(all_files),
            “files_profiled”: len(self.profiles),
            “profiles”: {
                name: asdict(profile)
                for name, profile in sorted(
                    self.profiles.items()
                )
            },
            “related_file_groups”: self._group_related_files(
                all_files
            ),
            “comparison”: comparison,
            “issues”: [
                asdict(issue)
                for issue in sorted(
                    self.issues,
                    key=lambda item: (
                        item.severity,
                        item.file,
                        item.line or 0,
                        item.code,
                    ),
                )
            ],
            “summary”: {
                “errors”: severity_counts[“ERROR”],
                “warnings”: severity_counts[“WARNING”],
                “info”: severity_counts[“INFO”],
            },
            “apply_policy”: {
                “automatic_source_rewrites”: False,
                “review_required”: True,
                “reason”: (
                    “Static file similarities cannot establish business “
                    “requirements, route ownership, or data-contract intent.”
                ),
            },
        }

    # =========================================================================
    # REPORT PATH VALIDATION
    # =========================================================================

    def _resolve_output_path(
        self,
        output: Path,
    ) -> Path:

        resolved = self._resolve_path(output)

        if self._contains_ignored_directory(
            resolved.relative_to(self.root)
        ):
            raise ValueError(
                “Report destination cannot be inside a dependency “
                “or build directory.”
            )

        if resolved.suffix.lower() != “.json”:
            raise ValueError(
                “Report output must use the .json extension.”
            )

        if resolved == self.root:
            raise ValueError(
                “Report destination cannot be the repository root.”
            )

        return resolved

    # =========================================================================
    # REPORT BACKUP
    # =========================================================================

    def _create_backup(
        self,
        path: Path,
    ) -> Path:

        if path.is_symlink() or not path.is_file():
            raise ValueError(
                “Refusing to back up a symlink or non-file.”
            )

        backup_dir = self.root / “reports” / “backups”

        backup_dir.mkdir(
            parents=True,
            exist_ok=True,
        )

        if backup_dir.is_symlink():
            raise ValueError(
                “Backup directory must not be a symbolic link.”
            )

        backup_dir = backup_dir.resolve()
        backup_dir.relative_to(self.root)

        raw = path.read_bytes()
        digest = hashlib.sha256(raw).hexdigest()[:12]

        timestamp = datetime.now(
            timezone.utc
        ).strftime(“%Y%m%dT%H%M%S%fZ”)

        backup_path = backup_dir / (
            f”{path.name}.{timestamp}.{digest}.bak”
        )

        with backup_path.open(“xb”) as handle:
            handle.write(raw)
            handle.flush()
            os.fsync(handle.fileno())

        return backup_path

    # =========================================================================
    # ATOMIC REPORT WRITING
    # =========================================================================

    def write_report(
        self,
        output: Path,
        payload: dict[str, Any],
        *,
        force: bool = False,
    ) -> Path:

        destination = self._resolve_output_path(output)

        if destination.is_symlink():
            raise ValueError(
                “Refusing to write through a symbolic link.”
            )

        destination.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        if destination.parent.is_symlink():
            raise ValueError(
                “Report parent directory must not be a symbolic link.”
            )

        resolved_parent = destination.parent.resolve()
        resolved_parent.relative_to(self.root)

        if destination.exists():
            if not force:
                raise FileExistsError(
                    f”Report already exists: “
                    f”{self._relative(destination)}. “
                    “Use —force to replace it with a backup.”
                )

            if not destination.is_file():
                raise ValueError(
                    “Existing report destination is not a regular file.”
                )

            backup_path = self._create_backup(destination)

            print(
                “Previous report backup: “
                f”{self._relative(backup_path)}”,
                file=sys.stderr,
            )

        content = (
            json.dumps(
                payload,
                indent=2,
                ensure_ascii=False,
                sort_keys=True,
                allow_nan=False,
            )
            + “\n”
        )

        temporary_path: Path | None = None

        try:
            with tempfile.NamedTemporaryFile(
                mode=“w”,
                encoding=“utf-8”,
                newline=“\n”,
                dir=destination.parent,
                prefix=“.structure-adapter-“,
                suffix=“.tmp”,
                delete=False,
            ) as handle:

                temporary_path = Path(handle.name)

                handle.write(content)
                handle.flush()
                os.fsync(handle.fileno())

            if destination.is_symlink():
                raise ValueError(
                    “Report destination became a symbolic link.”
                )

            if destination.exists() and not force:
                raise FileExistsError(
                    “Report appeared during execution; “
                    “refusing to overwrite.”
                )

            os.replace(
                temporary_path,
                destination,
            )

            temporary_path = None

        finally:
            if temporary_path is not None:
                try:
                    temporary_path.unlink(missing_ok=True)
                except OSError:
                    pass

        return destination

    # =========================================================================
    # ADAPTATION PLAN
    # =========================================================================

    def apply_safe(
        self,
        payload: dict[str, Any],
        *,
        force: bool = False,
    ) -> Path:
        “””
        Write a review-required adaptation plan.

        Does not modify source files.
        “””

        comparison = payload.get(“comparison”) or {}

        plan = {
            “schema_version”: SCHEMA_VERSION,
            “tool”: TOOL_NAME,
            “tool_version”: TOOL_VERSION,
            “generated_at”: datetime.now(
                timezone.utc
            ).isoformat(),
            “status”: “review_required”,
            “repository_root”: str(self.root),
            “reference”: payload.get(“reference”),
            “target”: payload.get(“target”),
            “source_hashes”: {
                name: profile[“sha256”]
                for name, profile in payload.get(
                    “profiles”,
                    {},
                ).items()
            },
            “recommendations”: comparison.get(
                “recommendations”,
                [],
            ),
            “issues”: payload.get(“issues”, []),
            “changes_applied”: [],
            “source_files_modified”: False,
            “message”: (
                “No source files were modified. Review the findings, “
                “confirm the intended contract, and implement approved “
                “changes separately.”
            ),
        }

        plan_path = (
            self.root
            / “reports”
            / “adaptation-plan.json”
        )

        return self.write_report(
            plan_path,
            plan,
            force=force,
        )


# =============================================================================
# ARGUMENT PARSER
# =============================================================================

def parse_args(
    argv: list[str] | None = None,
) -> argparse.Namespace:

    parser = argparse.ArgumentParser(
        description=(
            “Analyze related MedOrbits files and compare their “
            “structural conventions without rewriting source code.”
        ),
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”{TOOL_NAME} {TOOL_VERSION}”,
    )

    parser.add_argument(
        “—root”,
        type=Path,
        default=PROJECT_ROOT,
        help=“Repository root.”,
    )

    parser.add_argument(
        “—reference”,
        type=Path,
        help=“Reference file whose conventions should be reviewed.”,
    )

    parser.add_argument(
        “—target”,
        type=Path,
        help=“Target file to compare against the reference.”,
    )

    parser.add_argument(
        “—output”,
        type=Path,
        help=(
            “JSON report destination, relative to the repository root “
            “or an absolute path inside it.”
        ),
    )

    parser.add_argument(
        “—apply-safe”,
        action=“store_true”,
        help=(
            “Write a review-required adaptation plan. “
            “Does not rewrite source files.”
        ),
    )

    parser.add_argument(
        “—check-secrets”,
        action=“store_true”,
        help=“Enable heuristic scanning for likely hard-coded credentials.”,
    )

    parser.add_argument(
        “—force”,
        action=“store_true”,
        help=“Replace existing reports after creating backups.”,
    )

    return parser.parse_args(argv)


# =============================================================================
# APPLICATION ENTRY POINT
# =============================================================================

def main(
    argv: list[str] | None = None,
) -> int:

    try:
        args = parse_args(argv)

        root = args.root.expanduser().resolve(strict=True)

        adapter = StructureAdapter(
            root=root,
            reference=args.reference,
            target=args.target,
            check_secrets=args.check_secrets,
        )

        payload = adapter.analyze()

        default_output = (
            root
            / “reports”
            / “structure-adaptation.json”
        )

        requested_output = (
            args.output
            if args.output is not None
            else default_output
        )

        output = adapter.write_report(
            requested_output,
            payload,
            force=args.force,
        )

        plan_path: Path | None = None

        if args.apply_safe:
            plan_path = adapter.apply_safe(
                payload,
                force=args.force,
            )

        errors = payload[“summary”][“errors”]
        warnings = payload[“summary”][“warnings”]

        print(TOOL_NAME)
        print(“=“ * len(TOOL_NAME))

        print(f”Repository:       {root}”)
        print(f”Files discovered: {payload[‘files_discovered’]}”)
        print(f”Files profiled:   {payload[‘files_profiled’]}”)
        print(f”Errors:           {errors}”)
        print(f”Warnings:         {warnings}”)
        print(
            “Report:           “
            f”{output.relative_to(root).as_posix()}”
        )

        if payload[“comparison”]:
            print(
                “Comparison:       “
                f”{payload[‘comparison’][‘status’]}”
            )

        if plan_path is not None:
            print(
                “Adaptation plan:  “
                f”{plan_path.relative_to(root).as_posix()}”
            )
            print(“Source modified:  no”)

        return (
            EXIT_FAILURE
            if errors
            else EXIT_SUCCESS
        )

    except KeyboardInterrupt:
        print(
            “Operation interrupted.”,
            file=sys.stderr,
        )
        return 130

    except (
        OSError,
        ValueError,
        RuntimeError,
    ) as exc:
        print(
            f”Structure adaptation failed: {exc}”,
            file=sys.stderr,
        )
        return EXIT_OPERATIONAL_ERROR

    except Exception as exc:
        print(
            “Unexpected structure adapter failure: “
            f”{type(exc).__name__}”,
            file=sys.stderr,
        )
        return EXIT_OPERATIONAL_ERROR


# =============================================================================
# MAIN
# =============================================================================

if __name__ == “__main__”:
    raise SystemExit(main())


# =============================================================================
# END OF MEDORBITS STRUCTURE ADAPTER
# =============================================================================
