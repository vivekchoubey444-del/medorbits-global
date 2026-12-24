#!/usr/bin/env python3
"""
MEDORBITS GLOBAL
Component : Controlled Automatic Publishing Manager
Directory : python/scripts/automation/
File      : publish_automatically.py
Version   : 1.0.0
Python    : 3.12+
Policy    : README-governed, explicit approval, non-force-push, auditable
Encoding  : UTF-8
Line ends : LF

PURPOSE
-------
Preflight and publish approved repository changes through Git.

The script:
- Reads explicit MEDORBITS-PUBLISH policy blocks from README.md files.
- Checks the current branch and configured upstream.
- Verifies that the Git remote is allowed by repository policy.
- Refuses dirty or staged changes outside the approved path scopes.
- Runs built-in Python/JSON/JavaScript syntax checks on changed files.
- Shows a dry-run publication plan by default.
- Stages only approved paths, creates a commit, and optionally pushes.
- Never force-pushes, changes branches, or executes shell commands from README.
- Can run a separately configured deployment command only with explicit
  --deploy approval and a trusted config entry. No deploy command is inferred.

IMPORTANT
---------
This script does not grant Git, GitHub, hosting or operating-system access.
It uses the credentials and permissions of the account running it.
A successful Git push is not proof that a hosting deployment succeeded.
Deployment is a separate, explicitly configured operation.

README POLICY FORMAT
-------------------
Add this block to the root README.md (or another README.md):

<!-- MEDORBITS-PUBLISH:BEGIN
{
  "version": 1,
  "allowed_branches": ["main"],
  "allowed_remotes": ["origin"],
  "allowed_paths": [
    "python/",
    "assets/",
    "config/",
    "schemas/",
    "scripts/"
  ],
  "protected_paths": [
    ".env",
    "*.pem",
    "*.key",
    "secrets/",
    "credentials/"
  ],
  "require_clean_worktree": true,
  "run_syntax_validation": true
}
MEDORBITS-PUBLISH:END -->

Multiple policy blocks are merged conservatively:
- allowed branches/remotes/paths are intersected where possible;
- protected paths are unioned;
- validation and clean-worktree requirements remain enabled if any policy
  requires them.
For clarity, maintain one authoritative publish policy block.

DEFAULT
-------
Dry-run only. No staging, commit, push, or deployment occurs without flags.
"""

from __future__ import annotations

import argparse
import ast
import fnmatch
import json
import logging
import os
import shutil
import subprocess
import sys

from dataclasses import dataclass
from pathlib import Path, PurePosixPath
from typing import Any

APP = "medorbits.publish"
VERSION = "1.0.0"
BEGIN = "<!-- MEDORBITS-PUBLISH:BEGIN"
END = "MEDORBITS-PUBLISH:END -->"
LOG = logging.getLogger(APP)

IGNORED_DIRS = {
    ".git", ".hg", ".svn", ".venv", "venv", "node_modules",
    "__pycache__", ".pytest_cache", ".mypy_cache", ".ruff_cache",
    "dist", "build", "coverage", ".next", ".cache",
}

DEFAULT_POLICY: dict[str, Any] = {
    "version": 1,
    "allowed_branches": [],
    "allowed_remotes": ["origin"],
    "allowed_paths": [],
    "protected_paths": [
        ".env", ".env.*", "*.pem", "*.key",
        "secrets/", "credentials/", "*.p12", "*.pfx",
    ],
    "require_clean_worktree": True,
    "run_syntax_validation": True,
}


@dataclass
class GitChange:
    status: str
    path: str
    allowed: bool
    reason: str


@dataclass
class Check:
    name: str
    status: str
    detail: str


def run(
    root: Path,
    args: list[str],
    *,
    check: bool = True,
    timeout: int = 120,
) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        ["git", "-C", str(root), *args],
        capture_output=True,
        text=True,
        check=check,
        timeout=timeout,
    )


def discover_readmes(root: Path) -> list[Path]:
    result: list[Path] = []
    for current, dirs, files in os.walk(root, topdown=True, followlinks=False):
        base = Path(current)
        dirs[:] = [
            name for name in dirs
            if name not in IGNORED_DIRS and not (base / name).is_symlink()
        ]
        if "README.md" in files:
            path = base / "README.md"
            if path.is_file() and not path.is_symlink():
                result.append(path)
    return sorted(result)


def read_policy_blocks(readme: Path) -> list[dict[str, Any]]:
    text = readme.read_text(encoding="utf-8")
    policies: list[dict[str, Any]] = []
    cursor = 0

    while True:
        start = text.find(BEGIN, cursor)
        if start < 0:
            break
        body_start = start + len(BEGIN)
        end = text.find(END, body_start)
        if end < 0:
            raise ValueError(f"Unclosed publish policy block: {readme}")

        policy = json.loads(text[body_start:end].strip())
        if not isinstance(policy, dict) or policy.get("version") != 1:
            raise ValueError(f"Unsupported publish policy in {readme}")
        policies.append(policy)
        cursor = end + len(END)

    return policies


def merge_policies(policies: list[dict[str, Any]]) -> dict[str, Any]:
    if not policies:
        raise ValueError(
            "No MEDORBITS-PUBLISH policy block found. "
            "Add an explicit policy to README.md before publishing."
        )

    merged = dict(DEFAULT_POLICY)

    # All policies must agree to authorize a branch or remote.
    branch_sets = [
        set(p.get("allowed_branches", []))
        for p in policies
    ]
    remote_sets = [
        set(p.get("allowed_remotes", []))
        for p in policies
    ]

    merged["allowed_branches"] = sorted(set.intersection(*branch_sets)) if branch_sets else []
    merged["allowed_remotes"] = sorted(set.intersection(*remote_sets)) if remote_sets else []

    # Path scopes are also intersected conservatively. Empty scope denies all.
    path_sets = [set(p.get("allowed_paths", [])) for p in policies]
    merged["allowed_paths"] = sorted(set.intersection(*path_sets)) if path_sets else []

    protected: set[str] = set(DEFAULT_POLICY["protected_paths"])
    for policy in policies:
        protected.update(policy.get("protected_paths", []))
    merged["protected_paths"] = sorted(protected)

    merged["require_clean_worktree"] = any(
        p.get("require_clean_worktree", True) for p in policies
    )
    merged["run_syntax_validation"] = any(
        p.get("run_syntax_validation", True) for p in policies
    )

    for key in ("allowed_branches", "allowed_remotes", "allowed_paths", "protected_paths"):
        if not isinstance(merged[key], list) or not all(
            isinstance(item, str) and item.strip() for item in merged[key]
        ):
            raise ValueError(f"Invalid policy list: {key}")

    return merged


def load_policy(root: Path) -> tuple[dict[str, Any], list[Path]]:
    readmes = discover_readmes(root)
    policies: list[dict[str, Any]] = []
    for readme in readmes:
        policies.extend(read_policy_blocks(readme))
    return merge_policies(policies), readmes


def path_matches(path: str, patterns: list[str]) -> bool:
    normalized = path.replace("\\", "/").lstrip("./")
    for pattern in patterns:
        pattern = pattern.replace("\\", "/").lstrip("./")
        if pattern.endswith("/"):
            if normalized == pattern[:-1] or normalized.startswith(pattern):
                return True
        elif fnmatch.fnmatch(normalized, pattern):
            return True
    return False


def is_allowed_path(path: str, policy: dict[str, Any]) -> tuple[bool, str]:
    if not policy["allowed_paths"]:
        return False, "No allowed_paths configured."

    if any(path_matches(path, [pattern]) for pattern in policy["protected_paths"]):
        return False, "Path matches protected-path policy."

    if not path_matches(path, policy["allowed_paths"]):
        return False, "Path is outside allowed_paths."

    return True, "Path is within approved publish scope."


def current_branch(root: Path) -> str:
    return run(root, ["branch", "--show-current"]).stdout.strip()


def current_remote(root: Path) -> str:
    upstream = run(
        root,
        ["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{upstream}"],
        check=False,
    )
    if upstream.returncode != 0:
        raise RuntimeError(
            "Current branch has no configured upstream. Set an upstream explicitly."
        )

    # Example upstream: origin/main
    value = upstream.stdout.strip()
    if "/" not in value:
        raise RuntimeError(f"Unrecognized upstream reference: {value}")

    return value.split("/", 1)[0]


def parse_porcelain(root: Path) -> list[tuple[str, str]]:
    output = run(root, ["status", "--porcelain=v1", "--untracked-files=all"]).stdout
    changes: list[tuple[str, str]] = []

    for line in output.splitlines():
        if len(line) < 4:
            continue
        status = line[:2]
        path = line[3:]

        # Git quotes unusual path names in porcelain output. Reject rather
        # than guess how to decode them.
        if path.startswith('"'):
            raise ValueError(f"Quoted/unusual Git path requires manual review: {line}")

        # Rename/copy records can contain "old -> new"; reject ambiguity.
        if " -> " in path:
            raise ValueError(f"Rename/copy requires manual review: {line}")

        changes.append((status, path))

    return changes


def inspect_changes(
    changes: list[tuple[str, str]],
    policy: dict[str, Any],
) -> list[GitChange]:
    inspected: list[GitChange] = []
    for status, path in changes:
        allowed, reason = is_allowed_path(path, policy)
        inspected.append(GitChange(status, path, allowed, reason))
    return inspected


def changed_existing_files(root: Path, changes: list[GitChange]) -> list[Path]:
    paths: list[Path] = []
    for change in changes:
        candidate = root / change.path
        if candidate.exists() and candidate.is_file() and not candidate.is_symlink():
            paths.append(candidate)
    return paths


def validate_changed_files(root: Path, changes: list[GitChange]) -> list[Check]:
    checks: list[Check] = []

    for path in changed_existing_files(root, changes):
        rel = path.relative_to(root).as_posix()
        suffix = path.suffix.lower()

        try:
            if path.stat().st_size > 10_000_000:
                checks.append(Check(rel, "skipped", "File exceeds 10 MB validation limit."))
                continue

            if suffix == ".py":
                ast.parse(path.read_text(encoding="utf-8"), filename=rel)
                checks.append(Check(rel, "passed", "Python syntax valid."))

            elif suffix == ".json":
                json.loads(path.read_text(encoding="utf-8"))
                checks.append(Check(rel, "passed", "JSON syntax valid."))

            elif suffix in {".js", ".mjs", ".cjs"}:
                node = shutil.which("node")
                if not node:
                    checks.append(Check(rel, "skipped", "Node.js unavailable; syntax not checked."))
                    continue
                result = subprocess.run(
                    [node, "--check", str(path)],
                    cwd=root,
                    capture_output=True,
                    text=True,
                    timeout=30,
                    check=False,
                )
                detail = (result.stderr or result.stdout).strip()
                checks.append(Check(
                    rel,
                    "passed" if result.returncode == 0 else "failed",
                    detail or "Node.js syntax valid.",
                ))

        except Exception as exc:
            checks.append(Check(rel, "failed", str(exc)))

    return checks


def ensure_git_repo(root: Path) -> None:
    result = run(root, ["rev-parse", "--show-toplevel"], check=False)
    if result.returncode != 0:
        raise RuntimeError(f"Not a Git repository: {root}")

    top = Path(result.stdout.strip()).resolve()
    if top != root.resolve():
        raise RuntimeError(
            f"--root must be the Git repository root. Detected: {top}"
        )


def preflight(root: Path, policy: dict[str, Any]) -> tuple[str, str, list[GitChange]]:
    ensure_git_repo(root)

    branch = current_branch(root)
    if not branch:
        raise RuntimeError("Detached HEAD is not supported.")

    allowed_branches = policy["allowed_branches"]
    if not allowed_branches or branch not in allowed_branches:
        raise RuntimeError(
            f"Branch {branch!r} is not explicitly allowed. "
            f"Allowed branches: {allowed_branches}"
        )

    remote = current_remote(root)
    if remote not in policy["allowed_remotes"]:
        raise RuntimeError(
            f"Upstream remote {remote!r} is not allowed by README policy."
        )

    changes = inspect_changes(parse_porcelain(root), policy)

    if not changes:
        raise RuntimeError("No repository changes found to publish.")

    denied = [item for item in changes if not item.allowed]
    if denied:
        detail = "; ".join(f"{item.path}: {item.reason}" for item in denied)
        raise RuntimeError(f"Publish scope check failed: {detail}")

    if policy["require_clean_worktree"]:
        staged = run(root, ["diff", "--cached", "--name-only"]).stdout.splitlines()
        unstaged = run(root, ["diff", "--name-only"]).stdout.splitlines()
        untracked = run(root, ["ls-files", "--others", "--exclude-standard"]).stdout.splitlines()

        # All changes must be in approved scope; pre-staged changes are allowed
        # only when they are among the same approved paths.
        for path in staged + unstaged + untracked:
            allowed, _ = is_allowed_path(path, policy)
            if not allowed:
                raise RuntimeError(f"Dirty worktree includes out-of-scope path: {path}")

    return branch, remote, changes


def publish(
    root: Path,
    changes: list[GitChange],
    message: str,
    do_commit: bool,
    do_push: bool,
) -> None:
    paths = sorted({item.path for item in changes if item.allowed})
    if not paths:
        raise RuntimeError("No approved paths to stage.")

    pre_staged = set(
        run(root, ["diff", "--cached", "--name-only"]).stdout.splitlines()
    )
    if pre_staged - set(paths):
        raise RuntimeError(
            "Pre-staged files are outside the publish plan: "
            + ", ".join(sorted(pre_staged - set(paths)))
        )

    if do_commit:
        run(root, ["add", "--", *paths])
        staged = run(root, ["diff", "--cached", "--name-only"]).stdout.splitlines()
        if not staged:
            raise RuntimeError("No staged changes after git add.")
        run(root, ["commit", "-m", message])
        LOG.info("Commit created.")

    if do_push:
        # Normal push only. No --force, --force-with-lease or refspec override.
        run(root, ["push"])
        LOG.info("Push completed to configured upstream.")


def print_report(
    root: Path,
    readmes: list[Path],
    branch: str,
    remote: str,
    changes: list[GitChange],
    checks: list[Check],
) -> None:
    print("\nMEDORBITS PUBLISH PREFLIGHT")
    print(f"Repository : {root}")
    print(f"README files inspected: {len(readmes)}")
    print(f"Branch     : {branch}")
    print(f"Remote     : {remote}")
    print("\nCHANGES")
    for item in changes:
        print(
            f"[{'ALLOWED' if item.allowed else 'BLOCKED'}] "
            f"{item.status} {item.path} -- {item.reason}"
        )

    if checks:
        print("\nVALIDATION")
        for item in checks:
            print(f"[{item.status.upper()}] {item.name}: {item.detail}")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="README-governed MedOrbits Git publishing automation."
    )
    parser.add_argument("--root", type=Path, default=Path.cwd())
    parser.add_argument("--commit", action="store_true", help="Create a Git commit.")
    parser.add_argument("--push", action="store_true", help="Push to configured upstream.")
    parser.add_argument("--deploy", action="store_true",
                        help="Run a deployment command only if separately configured.")
    parser.add_argument("--message", default="chore(publish): automated MedOrbits publish")
    parser.add_argument("--verbose", action="store_true")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    logging.basicConfig(
        level=logging.DEBUG if args.verbose else logging.INFO,
        format="%(asctime)s | %(levelname)s | %(message)s",
    )

    try:
        root = args.root.expanduser().resolve(strict=True)
        if args.push and not args.commit:
            raise ValueError("--push requires --commit.")

        policy, readmes = load_policy(root)
        branch, remote, changes = preflight(root, policy)

        checks: list[Check] = []
        if policy["run_syntax_validation"]:
            checks = validate_changed_files(root, changes)
            failed = [item for item in checks if item.status == "failed"]
            if failed:
                print_report(root, readmes, branch, remote, changes, checks)
                raise RuntimeError("Syntax validation failed; publish refused.")

        print_report(root, readmes, branch, remote, changes, checks)

        if args.deploy:
            raise RuntimeError(
                "Deployment is not configured. Add a reviewed deployment integration "
                "instead of executing an arbitrary README command."
            )

        if not args.commit and not args.push:
            print("\nDRY RUN: no files staged, no commit created, no push performed.")
            return 0

        publish(
            root,
            changes,
            message=args.message,
            do_commit=args.commit,
            do_push=args.push,
        )
        print("\nGit publishing operation completed.")
        print("Check your hosting provider separately for deployment status.")
        return 0

    except KeyboardInterrupt:
        LOG.error("Interrupted.")
        return 130
    except Exception:
        LOG.exception("Publishing failed closed.")
        return 1


if __name__ == "__main__":
    sys.exit(main())


# END OF FILE
