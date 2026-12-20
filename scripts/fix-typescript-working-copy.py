#!/usr/bin/env python3
#
# MEDORBITS - TypeScript Working Copy Repair
# Version: 3.0.0
#
# Purpose:
#     Repair common TypeScript working-copy configuration issues by:
#       - Installing compatible Node.js type declarations.
#       - Enabling Node.js types in the root tsconfig.json.
#       - Inspecting Playwright configuration without rewriting it.
#       - Running the root TypeScript validation command.
#       - Creating backups before modifying existing files.
#
# Run from the repository root:
#     python scripts/fix-typescript-working-copy.py
#
# Options:
#     —dry-run          Preview changes without modifying files.
#     —skip-install     Do not install @types/node.
#     —skip-typecheck   Do not run TypeScript validation.
#     —help             Show command options.
#
# Requirements:
#     Python 3.10+
#     Node.js and npm
#     A valid MedOrbits repository
#

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Any


VERSION = “3.0.0”

ROOT = Path(__file__).resolve().parent.parent

PACKAGE_JSON = ROOT / “package.json”
TSCONFIG = ROOT / “tsconfig.json”

LOCKFILES = (
    ROOT / “package-lock.json”,
    ROOT / “npm-shrinkwrap.json”,
)

PLAYWRIGHT_CONFIGS = (
    ROOT / “playwright.config.ts”,
    ROOT / “playwright.config.mts”,
    ROOT / “playwright.config.cts”,
    ROOT / “playwright.config.js”,
    ROOT / “playwright.config.mjs”,
    ROOT / “playwright.config.cjs”,
)

NODE_TYPES_PACKAGE = “@types/node”
NODE_TYPES_VERSION = “^22”

OPTIONAL_PLAYWRIGHT_PROPERTIES = (
    “globalTimeout”,
    “workers”,
    “maxFailures”,
    “fullyParallel”,
    “forbidOnly”,
    “retries”,
    “timeout”,
    “expect”,
    “reporter”,
    “projects”,
    “webServer”,
)


@dataclass
class CommandResult:
    command: list[str]
    returncode: int


class RepairError(Exception):
    “””Raised when a safe repair cannot be completed.”””


class Repair:
    def __init__(self, args: argparse.Namespace) -> None:
        self.args = args
        self.changed_files: list[str] = []
        self.backups: list[str] = []
        self.warnings: list[str] = []

    def log(self, message: str) -> None:
        print(message, flush=True)

    def relative(self, path: Path) -> str:
        try:
            return str(path.relative_to(ROOT))
        except ValueError:
            return str(path)

    def run(
        self,
        command: list[str],
        description: str,
        *,
        check: bool = True,
    ) -> CommandResult:
        self.log(f”\n[RUN] {description}”)
        self.log(“$ “ + “ “.join(command))

        if self.args.dry_run:
            self.log(“[DRY-RUN] Command not executed.”)
            return CommandResult(command, 0)

        try:
            result = subprocess.run(
                command,
                cwd=ROOT,
                check=False,
                text=True,
            )
        except FileNotFoundError as exc:
            raise RepairError(
                f”Required executable was not found: {command[0]}”
            ) from exc
        except OSError as exc:
            raise RepairError(
                f”Could not execute command: {exc}”
            ) from exc

        if check and result.returncode != 0:
            raise RepairError(
                f”{description} failed with exit code “
                f”{result.returncode}.”
            )

        return CommandResult(command, result.returncode)

    def validate_repository(self) -> None:
        self.log(“\n[CHECK] Repository structure”)

        if not ROOT.is_dir():
            raise RepairError(“Repository root directory does not exist.”)

        git_path = ROOT / “.git”

        if not git_path.exists():
            raise RepairError(
                “Git repository not detected. “
                “Run this script from inside the MedOrbits repository.”
            )

        if not PACKAGE_JSON.is_file():
            raise RepairError(“Root package.json was not found.”)

        if not TSCONFIG.is_file():
            raise RepairError(“Root tsconfig.json was not found.”)

        self.log(f”[OK] Repository: {ROOT}”)
        self.log(“[OK] package.json found”)
        self.log(“[OK] tsconfig.json found”)

    def load_json(self, path: Path) -> dict[str, Any]:
        try:
            with path.open(“r”, encoding=“utf-8-sig”) as file:
                data = json.load(file)
        except json.JSONDecodeError as exc:
            raise RepairError(
                f”Invalid JSON in {self.relative(path)}: “
                f”line {exc.lineno}, column {exc.colno}: {exc.msg}”
            ) from exc
        except OSError as exc:
            raise RepairError(
                f”Could not read {self.relative(path)}: {exc}”
            ) from exc

        if not isinstance(data, dict):
            raise RepairError(
                f”{self.relative(path)} must contain a JSON object.”
            )

        return data

    def backup_path(self, path: Path) -> Path:
        return path.with_name(path.name + “.before-ts-fix.bak”)

    def preflight_backups(self, paths: list[Path]) -> None:
        “””
        Verify that every required backup can be created before
        performing any mutation.
        “””
        for path in paths:
            if not path.exists():
                continue

            destination = self.backup_path(path)

            if destination.exists():
                raise RepairError(
                    “Backup already exists; refusing to overwrite it: “
                    f”{self.relative(destination)}”
                )

    def backup(self, path: Path) -> None:
        if not path.exists():
            return

        destination = self.backup_path(path)

        if destination.exists():
            raise RepairError(
                f”Refusing to overwrite existing backup: {destination}”
            )

        if self.args.dry_run:
            self.log(
                f”[DRY-RUN] Would back up {self.relative(path)}”
            )
            return

        shutil.copy2(path, destination)

        self.backups.append(self.relative(destination))
        self.log(f”[BACKUP] {self.relative(destination)}”)

    def atomic_write(self, path: Path, content: str) -> None:
        if self.args.dry_run:
            self.log(
                f”[DRY-RUN] Would update {self.relative(path)}”
            )
            return

        temporary_path: Path | None = None

        try:
            with tempfile.NamedTemporaryFile(
                mode=“w”,
                encoding=“utf-8”,
                newline=“\n”,
                dir=path.parent,
                prefix=f”.{path.name}.”,
                suffix=“.tmp”,
                delete=False,
            ) as temporary_file:
                temporary_path = Path(temporary_file.name)
                temporary_file.write(content)
                temporary_file.flush()
                os.fsync(temporary_file.fileno())

            os.replace(temporary_path, path)

        except OSError as exc:
            if temporary_path is not None:
                temporary_path.unlink(missing_ok=True)

            raise RepairError(
                f”Could not safely write {self.relative(path)}: {exc}”
            ) from exc

        self.changed_files.append(self.relative(path))
        self.log(f”[UPDATED] {self.relative(path)}”)

    def validate_tsconfig(self) -> tuple[dict[str, Any], dict[str, Any]]:
        config = self.load_json(TSCONFIG)

        compiler_options = config.get(“compilerOptions”, {})

        if not isinstance(compiler_options, dict):
            raise RepairError(
                “tsconfig.json compilerOptions must be an object.”
            )

        current_types = compiler_options.get(“types”, [])

        if not isinstance(current_types, list):
            raise RepairError(
                “tsconfig.json compilerOptions.types must be an array.”
            )

        if not all(isinstance(item, str) for item in current_types):
            raise RepairError(
                “Every compilerOptions.types entry must be a string.”
            )

        return config, compiler_options

    def update_tsconfig(self) -> None:
        self.log(“\n[CHECK] TypeScript configuration”)

        config, compiler_options = self.validate_tsconfig()

        current_types = compiler_options.get(“types”, [])

        if “node” in current_types:
            self.log(“[OK] Node.js types are already enabled.”)
            return

        self.log(“[CHANGE] Add ‘node’ to compilerOptions.types.”)

        updated_types = list(current_types)
        updated_types.append(“node”)

        compiler_options[“types”] = updated_types

        self.backup(TSCONFIG)

        self.atomic_write(
            TSCONFIG,
            json.dumps(
                config,
                indent=2,
                ensure_ascii=False,
            ) + “\n”,
        )

    def inspect_package(self) -> dict[str, Any]:
        package = self.load_json(PACKAGE_JSON)

        dev_dependencies = package.get(“devDependencies”, {})
        dependencies = package.get(“dependencies”, {})

        if not isinstance(dev_dependencies, dict):
            raise RepairError(
                “package.json devDependencies must be an object.”
            )

        if not isinstance(dependencies, dict):
            raise RepairError(
                “package.json dependencies must be an object.”
            )

        engines = package.get(“engines”, {})

        if engines and not isinstance(engines, dict):
            raise RepairError(
                “package.json engines must be an object.”
            )

        return package

    def install_node_types(self) -> None:
        self.log(“\n[CHECK] Node.js TypeScript declarations”)

        package = self.inspect_package()

        dev_dependencies = package.get(“devDependencies”, {})
        dependencies = package.get(“dependencies”, {})

        installed_declaration = (
            dev_dependencies.get(NODE_TYPES_PACKAGE)
            or dependencies.get(NODE_TYPES_PACKAGE)
        )

        if installed_declaration:
            self.log(
                f”[OK] {NODE_TYPES_PACKAGE} is already declared: “
                f”{installed_declaration}”
            )
            return

        if self.args.skip_install:
            self.warnings.append(
                “@types/node installation was skipped.”
            )
            self.log(“[SKIP] Node.js typings installation.”)
            return

        backup_targets = [PACKAGE_JSON, *LOCKFILES]
        self.preflight_backups(backup_targets)

        for path in backup_targets:
            if path.exists():
                self.backup(path)

        npm = shutil.which(“npm”)

        if npm is None:
            raise RepairError(
                “npm was not found. Install Node.js and npm, “
                “then run the repair again.”
            )

        self.run(
            [
                npm,
                “install”,
                “—save-dev”,
                f”{NODE_TYPES_PACKAGE}@{NODE_TYPES_VERSION}”,
            ],
            “Install Node.js TypeScript declarations”,
        )

        if not self.args.dry_run:
            updated_package = self.inspect_package()

            updated_dev_dependencies = updated_package.get(
                “devDependencies”,
                {},
            )

            if NODE_TYPES_PACKAGE not in updated_dev_dependencies:
                raise RepairError(
                    “npm completed, but @types/node was not added “
                    “to devDependencies.”
                )

            self.log(
                “[OK] Node.js typings declared in devDependencies.”
            )

    def inspect_playwright_config(self) -> None:
        self.log(“\n[INSPECT] Playwright configuration”)

        found = [
            path
            for path in PLAYWRIGHT_CONFIGS
            if path.is_file()
        ]

        if not found:
            self.log(
                “[NOTICE] No root Playwright configuration file found.”
            )
            return

        for path in found:
            self.log(f”\n[FILE] {self.relative(path)}”)

            try:
                source = path.read_text(encoding=“utf-8-sig”)
            except OSError as exc:
                self.warnings.append(
                    f”Could not read {self.relative(path)}: {exc}”
                )
                continue

            for property_name in OPTIONAL_PLAYWRIGHT_PROPERTIES:
                if property_name in source:
                    self.log(f”[FOUND] {property_name}”)

            self.log(
                “[NOTICE] Configuration inspected only. “
                “No Playwright settings were rewritten.”
            )

        if len(found) > 1:
            self.warnings.append(
                “Multiple root Playwright configuration files exist. “
                “Confirm which configuration your test scripts use.”
            )

    def validate_typescript(self) -> None:
        self.log(“\n[CHECK] TypeScript compiler”)

        if self.args.skip_typecheck:
            self.log(“[SKIP] TypeScript validation.”)
            return

        package = self.inspect_package()
        scripts = package.get(“scripts”, {})

        if not isinstance(scripts, dict):
            raise RepairError(
                “package.json scripts must be an object.”
            )

        if “typecheck” in scripts:
            npm = shutil.which(“npm”)

            if npm is None:
                raise RepairError(“npm was not found.”)

            command = [npm, “run”, “typecheck”]

        elif “check:typescript” in scripts:
            npm = shutil.which(“npm”)

            if npm is None:
                raise RepairError(“npm was not found.”)

            command = [npm, “run”, “check:typescript”]

        else:
            local_tsc = ROOT / “node_modules” / “.bin” / “tsc”

            if local_tsc.exists():
                command = [str(local_tsc)]
            else:
                npx = shutil.which(“npx”)

                if npx is None:
                    raise RepairError(
                        “TypeScript compiler was not found. “
                        “Install project dependencies first.”
                    )

                command = [
                    npx,
                    “—no-install”,
                    “tsc”,
                ]

            command.extend(
                [
                    “—noEmit”,
                    “—project”,
                    str(TSCONFIG),
                ]
            )

        self.run(
            command,
            “Validate root TypeScript project”,
        )

    def print_summary(self, success: bool) -> None:
        self.log(“\n” + “=“ * 68)
        self.log(“MEDORBITS — TYPESCRIPT WORKING COPY REPAIR”)
        self.log(“=“ * 68)

        self.log(f”Version: {VERSION}”)
        self.log(f”Repository: {ROOT}”)

        if self.args.dry_run:
            self.log(“Mode: DRY RUN”)

        self.log(
            f”Backups created: {len(self.backups)}”
        )

        for path in self.backups:
            self.log(f”  - {path}”)

        self.log(
            f”Files updated: {len(self.changed_files)}”
        )

        for path in self.changed_files:
            self.log(f”  - {path}”)

        if self.warnings:
            self.log(“\nWarnings:”)

            for warning in self.warnings:
                self.log(f”  - {warning}”)

        self.log(“\n” + “=“ * 68)

        if success:
            self.log(“[SUCCESS] Repair workflow completed.”)
        else:
            self.log(“[FAILED] Repair workflow did not complete.”)

        self.log(“=“ * 68)

    def execute(self) -> int:
        try:
            self.validate_repository()

            # Validate configuration before installing dependencies.
            self.validate_tsconfig()
            self.inspect_package()

            self.install_node_types()
            self.update_tsconfig()
            self.inspect_playwright_config()
            self.validate_typescript()

            self.print_summary(success=True)

            if self.warnings:
                return 2

            return 0

        except RepairError as exc:
            self.log(f”\n[ERROR] {exc}”)
            self.print_summary(success=False)
            return 1

        except KeyboardInterrupt:
            self.log(“\n[INTERRUPTED] Operation cancelled.”)
            self.print_summary(success=False)
            return 130

        except OSError as exc:
            self.log(f”\n[OS ERROR] {exc}”)
            self.print_summary(success=False)
            return 1


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            “Repair MedOrbits TypeScript working-copy “
            “configuration safely.”
        ),
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        “—dry-run”,
        action=“store_true”,
        help=“Preview the repair without modifying files.”,
    )

    parser.add_argument(
        “—skip-install”,
        action=“store_true”,
        help=“Skip installation of @types/node.”,
    )

    parser.add_argument(
        “—skip-typecheck”,
        action=“store_true”,
        help=“Skip TypeScript compiler validation.”,
    )

    return parser.parse_args()


def main() -> int:
    print(“=“ * 68)
    print(“MEDORBITS — TYPESCRIPT WORKING COPY REPAIR”)
    print(f”Version {VERSION}”)
    print(“=“ * 68)

    args = parse_args()
    repair = Repair(args)

    return repair.execute()


if __name__ == “__main__”:
    sys.exit(main())
