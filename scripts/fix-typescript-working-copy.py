#!/usr/bin/env python3
“””
MEDORBITS — TypeScript Working Copy Repair
Repairs Node.js typings and Playwright optional configuration.

Run from the repository root:
python scripts/fix-typescript-working-copy.py
“””

from __future__ import annotations

import json
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PACKAGE_JSON = ROOT / “package.json”
TSCONFIG = ROOT / “tsconfig.json”
PLAYWRIGHT_CONFIG = ROOT / “playwright.config.ts”


def run(command: list[str], description: str) -> None:
    print(f”\n[RUN] {description}”)
    print(“$”, “ “.join(command))

    subprocess.run(
        command,
        cwd=ROOT,
        check=True,
    )


def backup(path: Path) -> None:
    if not path.exists():
        return

    backup_path = path.with_name(path.name + “.before-ts-fix.bak”)

    if backup_path.exists():
        raise RuntimeError(
            f”Backup already exists; refusing to overwrite: {backup_path}”
        )

    shutil.copy2(path, backup_path)
    print(f”[BACKUP] {backup_path.relative_to(ROOT)}”)


def update_tsconfig() -> None:
    if not TSCONFIG.exists():
        raise FileNotFoundError(“Root tsconfig.json was not found.”)

    with TSCONFIG.open(“r”, encoding=“utf-8-sig”) as file:
        config = json.load(file)

    compiler_options = config.setdefault(“compilerOptions”, {})

    if not isinstance(compiler_options, dict):
        raise ValueError(“tsconfig compilerOptions must be an object.”)

    current_types = compiler_options.get(“types”, [])

    if not isinstance(current_types, list):
        raise ValueError(“tsconfig compilerOptions.types must be an array.”)

    if “node” not in current_types:
        backup(TSCONFIG)
        compiler_options[“types”] = [*current_types, “node”]

        TSCONFIG.write_text(
            json.dumps(config, indent=2, ensure_ascii=False) + “\n”,
            encoding=“utf-8”,
        )

        print(“[UPDATED] tsconfig.json: Node.js types enabled.”)
    else:
        print(“[OK] Node.js types already enabled.”)


def install_node_types() -> None:
    if not PACKAGE_JSON.exists():
        raise FileNotFoundError(“Root package.json was not found.”)

    run(
        [“npm”, “install”, “—save-dev”, “@types/node”],
        “Install Node.js TypeScript declarations”,
    )


def inspect_playwright_config() -> None:
    if not PLAYWRIGHT_CONFIG.exists():
        print(
            “[NOTICE] playwright.config.ts not found; “
            “skipping Playwright configuration inspection.”
        )
        return

    source = PLAYWRIGHT_CONFIG.read_text(encoding=“utf-8-sig”)

    optional_properties = (
        “globalTimeout”,
        “workers”,
        “maxFailures”,
    )

    print(“\n[INSPECT] Playwright optional configuration”)

    for property_name in optional_properties:
        if property_name in source:
            print(f”[FOUND] {property_name}”)
        else:
            print(f”[NOT FOUND] {property_name}”)

    print(
        “[NOTICE] The Playwright configuration was not rewritten. “
        “Its complete source must be inspected before making “
        “safe, syntax-aware changes.”
    )


def validate_typescript() -> None:
    run(
        [“npx”, “tsc”, “—noEmit”, “—project”, “tsconfig.json”],
        “Validate root TypeScript project”,
    )


def main() -> int:
    print(“=“ * 65)
    print(“MEDORBITS — TYPESCRIPT WORKING COPY REPAIR”)
    print(“=“ * 65)
    print(f”Repository: {ROOT}”)

    if not (ROOT / “.git”).exists():
        print(
            “[ERROR] Repository root not detected. “
            “Run this script from inside your MedOrbits repository.”
        )
        return 1

    try:
        install_node_types()
        update_tsconfig()
        inspect_playwright_config()

        print(“\n[INFO] Running TypeScript validation...”)
        validate_typescript()

    except subprocess.CalledProcessError as exc:
        print(
            f”\n[FAILED] Command exited with status {exc.returncode}.”
        )
        print(
            “Review the remaining TypeScript errors. “
            “No validation errors have been suppressed.”
        )
        return 1

    except (OSError, ValueError, RuntimeError) as exc:
        print(f”\n[ERROR] {exc}”)
        return 1

    print(“\n” + “=“ * 65)
    print(“NODE TYPES AND ROOT TSCONFIG UPDATED”)
    print(“Review Playwright optional properties separately.”)
    print(“=“ * 65)

    return 0


if __name__ == “__main__”:
    sys.exit(main())
