#!/usr/bin/env python3
“””
MedOrbits GitHub Configuration Setup
====================================

File: tools/setup_github_files.py
Version: 2.2.0
Python: >= 3.10
Dependencies: Python standard library only

Creates or prepares:
    .github/SECURITY.md
    .github/dependabot.yml
    .github/workflows/repository-validation.yml

Safety:
    - Existing files are preserved by default.
    - —force backs up existing files before replacement.
    - —backup backs up existing files without replacing them.
    - —force —backup backs up and replaces existing files.
    - Symlinked targets and parent directories are rejected.
    - Writes use temporary files and atomic publication.
    - No files are intentionally deleted.
    - No dependencies are installed by this setup script.
    - No GitHub changes are pushed.
    - Generated configuration must be reviewed before use.

Usage:
    python tools/setup_github_files.py
    python tools/setup_github_files.py —dry-run
    python tools/setup_github_files.py —check
    python tools/setup_github_files.py —backup
    python tools/setup_github_files.py —force
    python tools/setup_github_files.py —force —backup
    python tools/setup_github_files.py —root /path/to/MedOrbits

Exit codes:
    0 = Setup or check completed successfully
    1 = One or more file operations or checks failed
    2 = Invalid arguments or repository configuration error
“””

from __future__ import annotations

import argparse
import os
import secrets
import stat
import sys
import tempfile

from datetime import datetime, timezone
from pathlib import Path, PurePosixPath


VERSION = “2.2.0”

SCRIPT_PATH = Path(__file__).absolute()
DEFAULT_ROOT = SCRIPT_PATH.parent.parent

MAX_BACKUP_BYTES = 50 * 1024 * 1024
CHUNK_SIZE = 1024 * 1024

FILES: dict[str, str] = {
    “.github/SECURITY.md”: “””# MedOrbits Security Policy

> Maintainers: complete and verify this policy before relying on it.

## Supported Versions

Security fixes should prioritize versions that maintainers actively support.
Publish an explicit version-support policy before making claims about which
releases receive security updates.

## Reporting a Vulnerability

**Do not publish exploitable vulnerability details, credentials, API keys,
access tokens, private records, or sensitive production information in
public issues.**

Use the repository’s verified private vulnerability-reporting channel.

GitHub private vulnerability reporting may be used only if it is enabled and
available for this repository.

If no private reporting channel is available, do not publish sensitive
technical details while seeking clarification from a verified maintainer
contact.

When reporting privately, include relevant information such as the affected
component, affected version, potential impact, and safe reproduction details
needed to assess the report. Do not include real passwords or unrelated
personal information.

## Coordinated Disclosure

Coordinate remediation and disclosure with the maintainers. Do not assume
that a report has been received, accepted, or resolved until confirmation
is available.

## Maintainer Setup Checklist

- [ ] Enable and verify an appropriate private reporting channel.
- [ ] Define supported versions and the remediation policy.
- [ ] Define the process for acknowledging and triaging reports.
- [ ] Document a realistic response policy before publishing response-time
      commitments.
- [ ] Review repository permissions and access to sensitive evidence.
“””,

    “.github/dependabot.yml”: “””# MedOrbits Dependabot configuration.
# Confirm that each configured manifest exists in the repository.

version: 2

updates:
  - package-ecosystem: github-actions
    directory: /
    schedule:
      interval: weekly
    open-pull-requests-limit: 5
    labels:
      - dependencies
      - github-actions

  - package-ecosystem: npm
    directory: /
    schedule:
      interval: weekly
    open-pull-requests-limit: 5
    labels:
      - dependencies
      - javascript
“””,

    “.github/workflows/repository-validation.yml”: r”””name: MedOrbits Repository Validation

on:
  push:
    branches:
      - main
  pull_request:
  workflow_dispatch:

permissions:
  contents: read

concurrency:
  group: repository-validation-${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true

jobs:
  validate:
    name: Validate repository files
    runs-on: ubuntu-latest
    timeout-minutes: 20

    steps:
      - name: Check out repository
        uses: actions/checkout@v4
        with:
          persist-credentials: false

      - name: Set up Python
        uses: actions/setup-python@v5
        with:
          python-version: “3.12”
          cache: false

      - name: Set up Node.js
        uses: actions/setup-node@v4
        with:
          node-version: “22”

      - name: Install YAML validator
        run: python -m pip install —disable-pip-version-check “PyYAML>=6.0,<7”

      - name: Validate repository files
        shell: bash
        run: |
          python - <<‘PY’
          import ast
          import json
          import os
          import subprocess
          import sys
          import tomllib
          from pathlib import Path

          import yaml
          from yaml.constructor import ConstructorError
          from yaml.nodes import MappingNode

          MAX_FILES = 20000
          MAX_BYTES = 10 * 1024 * 1024

          IGNORED = {
              “.git”,
              “node_modules”,
              “.venv”,
              “venv”,
              “__pycache__”,
              “.pytest_cache”,
              “.mypy_cache”,
              “.ruff_cache”,
              “.tox”,
              “dist”,
              “build”,
              “.next”,
              “.nuxt”,
              “.turbo”,
              “.cache”,
              “coverage”,
              “.repair-backups”,
              “repository-reports”,
          }

          EXTENSIONS = {
              “.json”,
              “.yaml”,
              “.yml”,
              “.toml”,
              “.py”,
              “.js”,
              “.mjs”,
              “.cjs”,
              “.sh”,
              “.bash”,
          }

          root = Path(“.”).resolve()
          errors = []
          counts = {
              “json”: 0,
              “yaml”: 0,
              “toml”: 0,
              “python”: 0,
              “javascript”: 0,
              “shell”: 0,
          }

          files = []

          def scan_error(error):
              errors.append(f”Repository scan error: {error}”)

          def collect_files():
              for current, directories, filenames in os.walk(
                  root,
                  topdown=True,
                  followlinks=False,
                  onerror=scan_error,
              ):
                  current_path = Path(current)

                  directories[:] = sorted(
                      name
                      for name in directories
                      if name not in IGNORED
                      and not (current_path / name).is_symlink()
                  )

                  for filename in sorted(filenames):
                      path = current_path / filename

                      if path.is_symlink() or not path.is_file():
                          continue

                      if path.suffix.lower() not in EXTENSIONS:
                          continue

                      files.append(path)

                      if len(files) > MAX_FILES:
                          raise RuntimeError(
                              f”Repository scan exceeded {MAX_FILES} files.”
                          )

          try:
              collect_files()
          except (OSError, RuntimeError) as exc:
              print(f”SCAN ERROR: {exc}”, file=sys.stderr)
              sys.exit(2)

          if errors:
              for error in errors:
                  print(f”SCAN ERROR: {error}”, file=sys.stderr)
              sys.exit(2)

          class UniqueKeyLoader(yaml.SafeLoader):
              pass

          def construct_unique_mapping(loader, node, deep=False):
              if not isinstance(node, MappingNode):
                  raise ConstructorError(
                      None,
                      None,
                      “expected a mapping”,
                      node.start_mark,
                  )

              loader.flatten_mapping(node)
              result = {}

              for key_node, value_node in node.value:
                  key = loader.construct_object(key_node, deep=deep)

                  try:
                      duplicate = key in result
                  except TypeError as exc:
                      raise ConstructorError(
                          “while constructing a mapping”,
                          node.start_mark,
                          “unhashable mapping key”,
                          key_node.start_mark,
                      ) from exc

                  if duplicate:
                      raise ConstructorError(
                          “while constructing a mapping”,
                          node.start_mark,
                          f”duplicate key {key!r}”,
                          key_node.start_mark,
                      )

                  result[key] = loader.construct_object(
                      value_node,
                      deep=deep,
                  )

              return result

          UniqueKeyLoader.add_constructor(
              yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG,
              construct_unique_mapping,
          )

          def relative(path):
              return path.relative_to(root).as_posix()

          def check_file(path):
              if path.is_symlink():
                  raise ValueError(“symbolic links are not accepted”)

              info = path.stat()

              if not path.is_file():
                  raise ValueError(“not a regular file”)

              if info.st_size > MAX_BYTES:
                  raise ValueError(
                      f”file exceeds {MAX_BYTES} byte limit”
                  )

          def reject_duplicate_json_keys(pairs):
              result = {}

              for key, value in pairs:
                  if key in result:
                      raise ValueError(
                          f”duplicate JSON object key: {key!r}”
                      )
                  result[key] = value

              return result

          def reject_json_constant(value):
              raise ValueError(
                  f”non-standard JSON constant: {value}”
              )

          def validate_json(path):
              check_file(path)

              with path.open(
                  “r”,
                  encoding=“utf-8-sig”,
              ) as handle:
                  json.load(
                      handle,
                      object_pairs_hook=reject_duplicate_json_keys,
                      parse_constant=reject_json_constant,
                  )

          def validate_yaml(path):
              check_file(path)

              with path.open(
                  “r”,
                  encoding=“utf-8-sig”,
              ) as handle:
                  for _ in yaml.load_all(
                      handle,
                      Loader=UniqueKeyLoader,
                  ):
                      pass

          def validate_toml(path):
              check_file(path)

              with path.open(“rb”) as handle:
                  tomllib.load(handle)

          def validate_python(path):
              check_file(path)

              source = path.read_text(encoding=“utf-8-sig”)
              ast.parse(source, filename=relative(path))

          def validate_command(command, path):
              check_file(path)

              result = subprocess.run(
                  [*command, str(path)],
                  capture_output=True,
                  text=True,
                  check=False,
                  timeout=30,
              )

              if result.returncode != 0:
                  detail = (
                      result.stderr.strip()
                      or result.stdout.strip()
                  )
                  raise ValueError(
                      detail
                      or f”validator exited with {result.returncode}”
                  )

          for path in files:
              suffix = path.suffix.lower()
              name = relative(path)

              try:
                  if suffix == “.json”:
                      validate_json(path)
                      counts[“json”] += 1

                  elif suffix in {“.yaml”, “.yml”}:
                      validate_yaml(path)
                      counts[“yaml”] += 1

                  elif suffix == “.toml”:
                      validate_toml(path)
                      counts[“toml”] += 1

                  elif suffix == “.py”:
                      validate_python(path)
                      counts[“python”] += 1

                  elif suffix in {“.js”, “.mjs”, “.cjs”}:
                      validate_command([“node”, “—check”], path)
                      counts[“javascript”] += 1

                  elif suffix in {“.sh”, “.bash”}:
                      validate_command([“bash”, “-n”], path)
                      counts[“shell”] += 1

              except (
                  OSError,
                  UnicodeError,
                  ValueError,
                  SyntaxError,
                  yaml.YAMLError,
                  tomllib.TOMLDecodeError,
                  subprocess.SubprocessError,
              ) as exc:
                  errors.append(f”{name}: {exc}”)

          print(“MedOrbits repository validation”)
          print(“=“ * 36)

          for category, count in counts.items():
              print(f”{category.title():14} {count}”)

          print(f”{‘Total files’:14} {sum(counts.values())}”)

          if errors:
              print(“\nValidation failures:”)

              for error in errors:
                  print(f”ERROR: {error}”)

              sys.exit(1)

          print(“\nAll repository syntax checks passed.”)
          PY

      - name: Validation summary
        if: always()
        env:
          JOB_STATUS: ${{ job.status }}
        run: echo “Repository validation job status: $JOB_STATUS”
“””,
}


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=“Prepare MedOrbits GitHub configuration files.”,
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        “—root”,
        type=Path,
        default=DEFAULT_ROOT,
        help=“Repository root directory.”,
    )

    parser.add_argument(
        “—force”,
        action=“store_true”,
        help=“Back up and overwrite existing regular files.”,
    )

    parser.add_argument(
        “—backup”,
        action=“store_true”,
        help=(
            “Back up existing files without overwriting them. “
            “When combined with —force, backups are made before replacement.”
        ),
    )

    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Show planned actions without writing files or backups.”,
    )

    parser.add_argument(
        “—check”,
        action=“store_true”,
        help=“Check repository paths and existing target-file safety.”,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”%(prog)s {VERSION}”,
    )

    args = parser.parse_args()

    if args.check and (args.force or args.backup or args.dry_run):
        parser.error(“—check cannot be combined with —force, —backup or —dry-run”)

    return args


def validate_root(root_input: Path) -> Path:
    “””Resolve the repository root without accepting a symlink as root.”””
    root_input = root_input.expanduser().absolute()

    try:
        root_stat = root_input.lstat()
    except OSError as exc:
        raise ValueError(
            f”Cannot inspect repository root: {exc}”
        ) from exc

    if stat.S_ISLNK(root_stat.st_mode):
        raise ValueError(“Repository root cannot be a symbolic link.”)

    if not stat.S_ISDIR(root_stat.st_mode):
        raise ValueError(“Repository root must be a directory.”)

    try:
        root = root_input.resolve(strict=True)
    except (OSError, RuntimeError) as exc:
        raise ValueError(
            f”Cannot resolve repository root: {exc}”
        ) from exc

    if not root.is_dir():
        raise ValueError(“Resolved repository root is not a directory.”)

    return root


def is_repository_root(root: Path) -> bool:
    “””Check for a Git entry or a real .github directory.”””
    git_entry = root / “.git”
    github_dir = root / “.github”

    for entry in (git_entry, github_dir):
        try:
            info = entry.lstat()
        except FileNotFoundError:
            continue
        except OSError:
            return False

        if stat.S_ISLNK(info.st_mode):
            return False

        if entry == github_dir and not stat.S_ISDIR(info.st_mode):
            return False

        return True

    return False


def validate_relative_path(relative: str) -> Path:
    “””Accept only safe repository-relative POSIX paths.”””
    if not isinstance(relative, str) or not relative:
        raise ValueError(“Target path must be a non-empty string.”)

    if “\x00” in relative:
        raise ValueError(“NUL byte is not allowed in target path.”)

    if “\\” in relative:
        raise ValueError(
            f”Backslash is not allowed in target path: {relative}”
        )

    pure = PurePosixPath(relative)

    if pure.is_absolute():
        raise ValueError(
            f”Absolute target path is forbidden: {relative}”
        )

    if not pure.parts or any(
        part in {“”, “.”, “..”} for part in pure.parts
    ):
        raise ValueError(f”Unsafe target path: {relative}”)

    return Path(*pure.parts)


def inspect_components(root: Path, target: Path) -> None:
    “””Reject symlinks in every existing component beneath the root.”””
    try:
        relative = target.relative_to(root)
    except ValueError as exc:
        raise ValueError(
            “Target escapes the repository root.”
        ) from exc

    try:
        root_info = root.lstat()
    except OSError as exc:
        raise ValueError(
            f”Cannot inspect repository root: {exc}”
        ) from exc

    if stat.S_ISLNK(root_info.st_mode):
        raise ValueError(“Repository root cannot be a symbolic link.”)

    if not stat.S_ISDIR(root_info.st_mode):
        raise ValueError(“Repository root is not a directory.”)

    current = root

    for component in relative.parts:
        current = current / component

        try:
            info = current.lstat()
        except FileNotFoundError:
            continue
        except OSError as exc:
            raise ValueError(
                f”Cannot inspect path component {current}: {exc}”
            ) from exc

        if stat.S_ISLNK(info.st_mode):
            raise ValueError(
                f”Symbolic link in target path is forbidden: {current}”
            )


def validate_target(root: Path, relative: str) -> Path:
    relative_path = validate_relative_path(relative)
    target = root / relative_path

    inspect_components(root, target)

    try:
        info = target.lstat()
    except FileNotFoundError:
        return target

    if stat.S_ISLNK(info.st_mode) or not stat.S_ISREG(info.st_mode):
        raise ValueError(
            f”Target is not a regular file: {relative}”
        )

    return target


def secure_mkdirs(root: Path, directory: Path) -> None:
    “””Create missing directories while rejecting symlink paths.”””
    inspect_components(root, directory)

    try:
        relative = directory.relative_to(root)
    except ValueError as exc:
        raise ValueError(
            “Directory escapes repository root.”
        ) from exc

    current = root

    for component in relative.parts:
        current = current / component

        try:
            current.mkdir()
        except FileExistsError:
            pass

        try:
            info = current.lstat()
        except OSError as exc:
            raise ValueError(
                f”Cannot inspect directory component {current}: {exc}”
            ) from exc

        if stat.S_ISLNK(info.st_mode) or not stat.S_ISDIR(info.st_mode):
            raise ValueError(
                f”Unsafe directory component: {current}”
            )


def open_regular_file_no_follow(path: Path):
    “””Open a regular file without following a final-component symlink.”””
    flags = os.O_RDONLY | getattr(os, “O_NOFOLLOW”, 0)
    descriptor = os.open(path, flags)

    try:
        info = os.fstat(descriptor)

        if not stat.S_ISREG(info.st_mode):
            raise ValueError(f”Not a regular file: {path}”)

        if info.st_size > MAX_BACKUP_BYTES:
            raise ValueError(
                f”File exceeds backup limit of “
                f”{MAX_BACKUP_BYTES} bytes: {path}”
            )

        return os.fdopen(descriptor, “rb”)

    except Exception:
        os.close(descriptor)
        raise


def backup_file(source: Path, root: Path) -> Path:
    “””Create an exclusive timestamped backup.”””
    relative = source.relative_to(root)

    timestamp = datetime.now(timezone.utc).strftime(
        “%Y%m%dT%H%M%S%fZ”
    )

    backup_root = (
        root
        / “.repair-backups”
        / f”{timestamp}-{secrets.token_hex(4)}”
    )

    destination = backup_root / relative

    secure_mkdirs(root, destination.parent)
    inspect_components(root, source)

    with open_regular_file_no_follow(source) as src:
        flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL
        flags |= getattr(os, “O_NOFOLLOW”, 0)

        descriptor = os.open(destination, flags, 0o600)

        try:
            with os.fdopen(descriptor, “wb”) as dst:
                total = 0

                while True:
                    chunk = src.read(CHUNK_SIZE)

                    if not chunk:
                        break

                    total += len(chunk)

                    if total > MAX_BACKUP_BYTES:
                        raise ValueError(
                            “Source exceeded the backup size limit while reading.”
                        )

                    dst.write(chunk)

                dst.flush()
                os.fsync(dst.fileno())

        except Exception:
            try:
                destination.unlink(missing_ok=True)
            except OSError:
                pass
            raise

    return destination


def atomic_write(
    root: Path,
    target: Path,
    content: str,
    overwrite: bool,
    expected_identity: tuple[int, int] | None = None,
) -> None:
    “””
    Write a same-directory temporary file and publish atomically.

    New files use exclusive hard-link publication so an existing target
    cannot be overwritten by a race.

    Existing files are replaced only if their identity has not changed
    since the original inspection.
    “””
    inspect_components(root, target)
    secure_mkdirs(root, target.parent)

    descriptor, temporary_name = tempfile.mkstemp(
        prefix=f”.{target.name}.setup-“,
        suffix=“.tmp”,
        dir=target.parent,
    )

    temporary = Path(temporary_name)

    try:
        with os.fdopen(
            descriptor,
            “w”,
            encoding=“utf-8”,
            newline=“\n”,
        ) as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())

        inspect_components(root, target)

        if overwrite:
            info = target.lstat()

            if stat.S_ISLNK(info.st_mode) or not stat.S_ISREG(info.st_mode):
                raise ValueError(
                    f”Refusing to replace unsafe target: {target}”
                )

            if expected_identity is not None:
                actual_identity = (info.st_dev, info.st_ino)

                if actual_identity != expected_identity:
                    raise ValueError(
                        f”Target changed during setup; replacement cancelled: {target}”
                    )

            os.replace(temporary, target)

        else:
            # Hard-link publication is exclusive: it fails if target exists.
            os.link(temporary, target)
            temporary.unlink()

    finally:
        try:
            temporary.unlink(missing_ok=True)
        except OSError:
            pass


def write_file(
    root: Path,
    relative: str,
    content: str,
    force: bool,
    backup_only: bool,
    dry_run: bool,
    created: list[str],
    updated: list[str],
    backed_up: list[str],
    preserved: list[str],
    errors: list[str],
) -> None:
    try:
        target = validate_target(root, relative)

        try:
            original_stat = target.lstat()
            exists = True
        except FileNotFoundError:
            original_stat = None
            exists = False

        if exists and original_stat is not None:
            if backup_only:
                if dry_run:
                    print(f”DRY-RUN: Would back up {relative}”)
                    return

                backup = backup_file(target, root)
                backed_up.append(relative)

                print(
                    “BACKUP: “
                    f”{backup.relative_to(root).as_posix()}”
                )
                return

            if not force:
                preserved.append(relative)
                print(f”PRESERVED: {relative}”)
                return

        if dry_run:
            action = “update” if exists else “create”
            print(f”DRY-RUN: Would {action} {relative}”)
            return

        if exists:
            assert original_stat is not None

            backup = backup_file(target, root)

            print(
                “BACKUP: “
                f”{backup.relative_to(root).as_posix()}”
            )

            target = validate_target(root, relative)

            atomic_write(
                root=root,
                target=target,
                content=content,
                overwrite=True,
                expected_identity=(
                    original_stat.st_dev,
                    original_stat.st_ino,
                ),
            )

            updated.append(relative)

        else:
            atomic_write(
                root=root,
                target=target,
                content=content,
                overwrite=False,
            )

            created.append(relative)

    except FileExistsError:
        preserved.append(relative)
        print(
            f”NOTICE: Target appeared during setup; preserved {relative}”
        )

    except (OSError, ValueError, RuntimeError) as exc:
        errors.append(f”{relative}: {exc}”)


def check_configuration(root: Path) -> int:
    print(“MedOrbits GitHub Configuration Check”)
    print(“=“ * 39)
    print(f”Repository: {root}”)

    errors = []
    missing = []

    try:
        inspect_components(root, root / “.github”)
    except ValueError as exc:
        print(f”ERROR: .github: {exc}”, file=sys.stderr)
        return 1

    for relative in FILES:
        try:
            target = validate_target(root, relative)

            try:
                target.lstat()
                exists = True
            except FileNotFoundError:
                exists = False

            if exists:
                print(f”EXISTS: {relative}”)
            else:
                print(f”MISSING: {relative}”)
                missing.append(relative)

        except (OSError, ValueError, RuntimeError) as exc:
            errors.append(f”{relative}: {exc}”)

    if errors:
        for error in errors:
            print(f”ERROR: {error}”, file=sys.stderr)

        return 1

    print(“\nPath-safety check passed.”)

    if missing:
        print(f”Missing configuration files: {len(missing)}”)
        return 1

    print(“All expected configuration files exist.”)
    return 0


def main() -> int:
    args = parse_args()

    try:
        root = validate_root(args.root)
    except ValueError as exc:
        print(f”ERROR: {exc}”, file=sys.stderr)
        return 2

    if not is_repository_root(root):
        print(
            “ERROR: The selected directory does not appear to be a “
            “repository root. Expected a .git entry or a real .github “
            “directory.”,
            file=sys.stderr,
        )
        return 2

    if args.check:
        return check_configuration(root)

    created: list[str] = []
    updated: list[str] = []
    backed_up: list[str] = []
    preserved: list[str] = []
    errors: list[str] = []

    backup_only = args.backup and not args.force

    for relative, content in FILES.items():
        write_file(
            root=root,
            relative=relative,
            content=content,
            force=args.force,
            backup_only=backup_only,
            dry_run=args.dry_run,
            created=created,
            updated=updated,
            backed_up=backed_up,
            preserved=preserved,
            errors=errors,
        )

    print(“\nMedOrbits GitHub Configuration Setup”)
    print(“=“ * 39)
    print(f”Version:    {VERSION}”)
    print(f”Repository: {root}”)
    print(f”Created:    {len(created)}”)
    print(f”Updated:    {len(updated)}”)
    print(f”Backed up:  {len(backed_up)}”)
    print(f”Preserved:  {len(preserved)}”)
    print(f”Errors:     {len(errors)}”)

    for path in created:
        print(f”CREATED   {path}”)

    for path in updated:
        print(f”UPDATED   {path}”)

    for path in backed_up:
        print(f”BACKED UP {path}”)

    for path in preserved:
        print(f”PRESERVED {path}”)

    for error in errors:
        print(f”ERROR     {error}”, file=sys.stderr)

    if args.dry_run:
        print(“\nDRY-RUN: No files or backups were written.”)

    if errors:
        print(“\nRESULT: FAILED - review the errors above.”)
        return 1

    print(“\nReview generated configuration before committing.”)

    print(“\nSuggested checks:”)
    print(“  git status —short”)
    print(“  git diff — .github”)
    print(“  git diff —check”)

    print(
        “\nSECURITY NOTICE: SECURITY.md is a starter policy. “
        “Verify the private vulnerability-reporting channel.”
    )

    print(
        “\nWORKFLOW NOTICE: The generated workflow validates syntax. “
        “It does not establish application correctness, security, “
        “or deployment readiness.”
    )

    print(
        “\nDEPENDABOT NOTICE: Confirm that package.json and “
        “package-lock.json exist at the repository root.”
    )

    return 0


if __name__ == “__main__”:
    raise SystemExit(main())