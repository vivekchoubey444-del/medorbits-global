#!/usr/bin/env python3
# MEDORBIT GLOBAL
# Local AI Code Generator
# Version: 1.0.0
#
# Uses Ollama locally.
# No API key or paid API required.

from __future__ import annotations

import argparse
import ast
import json
import os
import re
import subprocess
import sys
import urllib.error
import urllib.request

from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parents[1]
OLLAMA_URL = os.getenv(
    “OLLAMA_URL”,
    “http://127.0.0.1:11434/api/generate”,
)
MODEL = os.getenv(“OLLAMA_MODEL”, “qwen2.5-coder:7b”)

MAX_FILE_SIZE = 1_000_000
MAX_CONTEXT_SIZE = 30_000

IGNORED_DIRS = {
    “.git”,
    “node_modules”,
    “.venv”,
    “venv”,
    “__pycache__”,
    “dist”,
    “build”,
    “.next”,
    “coverage”,
}

SENSITIVE_NAMES = {
    “.env”,
    “.env.local”,
    “.env.production”,
    “id_rsa”,
    “id_ed25519”,
    “credentials.json”,
}

ALLOWED_EXTENSIONS = {
    “.py”, “.js”, “.cjs”, “.mjs”,
    “.ts”, “.tsx”, “.jsx”,
    “.json”, “.yaml”, “.yml”,
    “.html”, “.css”, “.scss”,
    “.sql”, “.sh”, “.md”,
    “.toml”, “.xml”,
}


class GeneratorError(Exception):
    pass


def safe_path(relative_path: str) -> Path:
    “””Resolve a requested path inside the repository.”””

    candidate = (ROOT / relative_path).resolve()

    if candidate != ROOT and ROOT not in candidate.parents:
        raise GeneratorError(“Path is outside the repository.”)

    if candidate.is_symlink():
        raise GeneratorError(“Symbolic-link targets are not supported.”)

    if candidate.name in SENSITIVE_NAMES:
        raise GeneratorError(“Sensitive files cannot be accessed.”)

    if any(part in IGNORED_DIRS for part in candidate.parts):
        raise GeneratorError(“Ignored directories cannot be accessed.”)

    return candidate


def read_project_context(target: Path) -> str:
    “””Read relevant existing project files.”””

    if not target.exists():
        return “”

    files = [target] if target.is_file() else sorted(
        p for p in target.rglob(“*”)
        if p.is_file()
        and p.suffix.lower() in ALLOWED_EXTENSIONS
        and p.name not in SENSITIVE_NAMES
        and not any(part in IGNORED_DIRS for part in p.parts)
        and not p.is_symlink()
    )

    chunks = []
    total = 0

    for file in files:
        try:
            if file.stat().st_size > MAX_FILE_SIZE:
                continue

            content = file.read_text(
                encoding=“utf-8”,
                errors=“replace”,
            )

            relative = file.relative_to(ROOT)
            chunk = f”\n— FILE: {relative} —\n{content}\n”

            if total + len(chunk) > MAX_CONTEXT_SIZE:
                break

            chunks.append(chunk)
            total += len(chunk)

        except (OSError, ValueError):
            continue

    return “”.join(chunks)


def ask_model(prompt: str) -> str:
    “””Generate code using the local Ollama model.”””

    payload = {
        “model”: MODEL,
        “prompt”: prompt,
        “stream”: False,
        “options”: {
            “temperature”: 0.15,
            “num_ctx”: 16384,
        },
    }

    request = urllib.request.Request(
        OLLAMA_URL,
        data=json.dumps(payload).encode(“utf-8”),
        headers={“Content-Type”: “application/json”},
        method=“POST”,
    )

    try:
        with urllib.request.urlopen(request, timeout=600) as response:
            result = json.loads(response.read().decode(“utf-8”))

    except urllib.error.URLError as exc:
        raise GeneratorError(
            “Cannot connect to Ollama. Start it with: ollama serve”
        ) from exc

    except TimeoutError as exc:
        raise GeneratorError(“Local model request timed out.”) from exc

    output = result.get(“response”, “”).strip()

    if not output:
        raise GeneratorError(“The model returned an empty response.”)

    return output


def extract_code(response: str) -> str:
    “””Remove Markdown code fences from generated source.”””

    match = re.search(
        r”```(?:[a-zA-Z0-9_+-]+)?\s*\n(.*?)```”,
        response,
        re.DOTALL,
    )

    return match.group(1).strip() if match else response.strip()


def validate_generated_code(path: Path, code: str) -> None:
    “””Perform basic syntax validation.”””

    suffix = path.suffix.lower()

    if suffix == “.py”:
        try:
            ast.parse(code)
        except SyntaxError as exc:
            raise GeneratorError(
                f”Generated Python syntax error: {exc}”
            ) from exc

    elif suffix in {“.json”}:
        try:
            json.loads(code)
        except json.JSONDecodeError as exc:
            raise GeneratorError(
                f”Generated JSON syntax error: {exc}”
            ) from exc

    elif suffix in {“.js”, “.cjs”, “.mjs”}:
        result = subprocess.run(
            [“node”, “—check”, str(path)],
            input=code,
            text=True,
            capture_output=True,
            check=False,
        )

        if result.returncode != 0:
            raise GeneratorError(
                result.stderr or “JavaScript syntax validation failed.”
            )


def generate(
    instruction: str,
    target_file: str,
    mode: str,
) -> None:

    destination = safe_path(target_file)

    if destination.suffix.lower() not in ALLOWED_EXTENSIONS:
        raise GeneratorError(“Unsupported file extension.”)

    if mode == “create” and destination.exists():
        raise GeneratorError(
            “File already exists. Use —mode edit to replace it.”
        )

    if mode == “edit” and not destination.is_file():
        raise GeneratorError(“Edit mode requires an existing file.”)

    context = read_project_context(
        destination if mode == “edit” else destination.parent
    )

    prompt = f”””
You are the senior software engineer for MedOrbits Global.

TASK:
{instruction}

TARGET FILE:
{target_file}

MODE:
{mode}

EXISTING PROJECT CONTEXT:
{context}

REQUIREMENTS:
1. Generate complete, runnable source code.
2. Follow the existing project architecture.
3. Preserve compatible existing functionality.
4. Do not invent API keys, credentials, database schemas,
   or external endpoints.
5. Do not expose secrets or personal data.
6. Use secure coding practices.
7. Include required imports and implementations.
8. Do not use placeholder implementations.
9. Return only the complete source code.
10. Do not wrap the answer in Markdown explanations.
“””

    print(f”\nGenerating: {target_file}”)
    print(f”Model: {MODEL}”)

    generated = extract_code(ask_model(prompt))

    if not generated:
        raise GeneratorError(“Generated source is empty.”)

    validate_generated_code(destination, generated)

    destination.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    temporary = destination.with_name(
        destination.name + “.ai-tmp”
    )

    try:
        temporary.write_text(
            generated + “\n”,
            encoding=“utf-8”,
        )

        temporary.replace(destination)

    finally:
        if temporary.exists():
            temporary.unlink()

    print(f”\nSUCCESS: Generated {target_file}”)
    print(f”Size: {destination.stat().st_size} bytes”)


def repair(target_file: str) -> None:
    “””Ask the model to repair an existing source file.”””

    destination = safe_path(target_file)

    if not destination.is_file():
        raise GeneratorError(“Repair requires an existing file.”)

    original = destination.read_text(
        encoding=“utf-8”,
        errors=“replace”,
    )

    prompt = f”””
You are repairing a MedOrbits Global source file.

Find and correct syntax errors, runtime errors,
incorrect imports, incomplete implementations,
and obvious logical defects.

FILE:
{target_file}

ORIGINAL SOURCE:
{original}

Return the complete corrected source code only.
Preserve existing working functionality.
Do not invent credentials, endpoints, or schemas.
“””

    corrected = extract_code(ask_model(prompt))

    validate_generated_code(destination, corrected)

    backup = destination.with_suffix(
        destination.suffix + “.bak”
    )

    if backup.exists():
        raise GeneratorError(
            f”Backup already exists: {backup.name}”
        )

    backup.write_text(original, encoding=“utf-8”)

    temporary = destination.with_name(
        destination.name + “.ai-tmp”
    )

    try:
        temporary.write_text(
            corrected + “\n”,
            encoding=“utf-8”,
        )
        temporary.replace(destination)

    finally:
        if temporary.exists():
            temporary.unlink()

    print(f”REPAIRED: {target_file}”)
    print(f”BACKUP: {backup.relative_to(ROOT)}”)


def main() -> int:
    parser = argparse.ArgumentParser(
        description=“MedOrbits Local AI Code Generator”
    )

    parser.add_argument(
        “—task”,
        required=True,
        help=“Describe the code generation or repair task.”,
    )

    parser.add_argument(
        “—file”,
        required=True,
        help=“Repository-relative target file.”,
    )

    parser.add_argument(
        “—mode”,
        choices=[“create”, “edit”, “repair”],
        default=“create”,
    )

    args = parser.parse_args()

    try:
        if args.mode == “repair”:
            repair(args.file)
        else:
            generate(
                instruction=args.task,
                target_file=args.file,
                mode=args.mode,
            )

        return 0

    except (GeneratorError, OSError, ValueError) as exc:
        print(f”ERROR: {exc}”, file=sys.stderr)
        return 1


if __name__ == “__main__”:
    raise SystemExit(main())
