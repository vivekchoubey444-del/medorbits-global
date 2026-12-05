
#!/usr/bin/env python3
"""
MEDORBITS -- Pre-Deployment Validation
-------------------------
Validates the project before deployment.

Checks:
  1. Project structure
  2. package.json and npm scripts
  3. Dependency lockfile
  4. Environment configuration
  5. JSON configuration files
  6. JavaScript syntax (Node.js)
  7. Python compilation
  8. Deployment configuration
  9. Secret and security configuration
 10. Git working tree information

Usage:
  python scripts/pre-deploy.py
  python scripts/pre-deploy.py --strict
  python scripts/pre-deploy.py --skip-dependencies
  python scripts/pre-deploy.py --report pre-deploy-report.json

Exit codes:
  0 = Validation passed
  1 = Validation failed
  2 = Invalid invocation or execution error
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import time

from datetime import datetime, timezone
from pathlib import Path
from typing import Any


APP_NAME = "MEDORBITS"
ROOT = Path(__file__).resolve().parent.parent

REQUIRED_FILES = [
    "package.json",
]

RECOMMENDED_FILES = [
    "package-lock.json",
    ".gitignore",
    ".env.example",
    "deployment/Dockerfile",
    "deployment/docker-compose.yml",
    "deployment/nginx.conf",
    "deployment/README.md",
]

REQUIRED_ENV_VARS = [
    "NODE_ENV",
    "SESSION_SECRET",
    "JWT_SECRET",
]

SECRET_ENV_VARS = [
    "SESSION_SECRET",
    "JWT_SECRET",
    "DB_PASSWORD",
    "DATABASE_URL",
    "AI_API_KEY",
    "SMTP_PASSWORD",
]

SENSITIVE_PATTERNS = [
    re.compile(r"----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY----"),
    re.compile(r"AKIA[0-9A-Z]{16}"),
]

IGNORED_DIRS = {
    ".git",
    ".next",
    ".nuxt",
    ".venv",
    "venv",
    "node_modules",
    "__pycache__",
    "dist",
    "build",
    "coverage",
    ".pytest_cache",
    ".mypy_cache",
}


class PreDeployValidator:
    def __init__(
        self,
        strict: bool = False,
        skip_dependencies: bool = False,
    ) -> None:
        self.strict = strict
        self.skip_dependencies = skip_dependencies
        self.results: list[dict[str, Any]] = []
        self.started_at = time.time()

    def add(
        self,
        name: str,
        status: str,
        message: str,
        details: dict[str, Any] | None = None,
    ) -> None:
        result: dict[str, Any] = {
            "name": name,
            "status": status,
            "message": message,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }

        if details:
            result["details"] = details

        self.results.append(result)

        symbol = {
            "PASS": "[PASS]",
            "FAIL": "[FAIL]",
            "WARN": "[WARN]",
            "SKIP": "[SKIP]",
        }.get(status, "[INFO]")

        print(f"{symbol} {name}: {message}")

    def run_command(
        self,
        command: list[str],
        timeout: int = 120,
    ) -> tuple[bool, str]:
        try:
            result = subprocess.run(
                command,
                cwd=ROOT,
                capture_output=True,
                text=True,
                timeout=timeout,
                check=False,
            )

            output = (
                result.stdout.strip()
                + "\n"
                + result.stderr.strip()
            ).strip()

            return result.returncode == 0, output[-5000:]

        except FileNotFoundError:
            return False, f"Command not found: {command[0]}"

        except subprocess.TimeoutExpired:
            return False, f"Command timed out after {timeout} seconds."

        except OSError as error:
            return False, str(error)

    def check_project_root(self) -> None:
        self.add(
            "Project root",
            "PASS",
            f"Project root resolved to {ROOT}",
        )

    def check_required_files(self) -> None:
        missing = []

        for filename in REQUIRED_FILES:
            if not (ROOT / filename).is_file():
                missing.append(filename)

        if missing:
            self.add(
                "Required files",
                "FAIL",
                "Required project files are missing.",
                {"missing": missing},
            )
        else:
            self.add(
                "Required files",
                "PASS",
                "All required project files exist.",
            )

        missing_recommended = [
            filename
            for filename in RECOMMENDED_FILES
            if not (ROOT / filename).is_file()
        ]

        if missing_recommended:
            self.add(
                "Recommended files",
                "WARN",
                "Some recommended files are missing.",
                {"missing": missing_recommended},
            )
        else:
            self.add(
                "Recommended files",
                "PASS",
                "All recommended files exist.",
            )

    def load_package_json(self) -> dict[str, Any] | None:
        package_file = ROOT / "package.json"

        if not package_file.is_file():
            return None

        try:
            package = json.loads(
                package_file.read_text(encoding="utf-8")
            )

            if not isinstance(package, dict):
                raise ValueError("package.json must contain a JSON object.")

            return package

        except (json.JSONDecodeError, OSError, ValueError) as error:
            self.add(
                "package.json",
                "FAIL",
                f"Invalid package configuration: {error}",
            )
            return None

    def check_package(self) -> None:
        package = self.load_package_json()

        if package is None:
            if not any(r["name"] == "package.json" for r in self.results):
                self.add(
                    "package.json",
                    "FAIL",
                    "package.json could not be loaded.",
                )
            return

        scripts = package.get("scripts", {})
        dependencies = package.get("dependencies", {})
        dev_dependencies = package.get("devDependencies", {})

        if not isinstance(scripts, dict):
            scripts = {}

        if not isinstance(dependencies, dict):
            dependencies = {}

        if not isinstance(dev_dependencies, dict):
            dev_dependencies = {}

        required_scripts = ["start"]

        missing_scripts = [
            script
            for script in required_scripts
            if not scripts.get(script)
        ]

        if missing_scripts:
            self.add(
                "NPM scripts",
                "FAIL",
                "Required npm scripts are missing.",
                {"missing": missing_scripts},
            )
        else:
            self.add(
                "NPM scripts",
                "PASS",
                "Production start script is configured.",
            )

        node_engine = package.get("engines", {}).get("node")

        if node_engine:
            self.add(
                "Node.js engine",
                "PASS",
                f"Configured Node.js engine: {node_engine}",
            )
        else:
            self.add(
                "Node.js engine",
                "WARN",
                "No Node.js version constraint is declared.",
            )

        if dependencies or dev_dependencies:
            self.add(
                "Dependencies",
                "PASS",
                f"{len(dependencies)} production and "
                f"{len(dev_dependencies)} development dependencies declared.",
            )
        else:
            self.add(
                "Dependencies",
                "WARN",
                "No npm dependencies are declared.",
            )

    def check_runtime(self) -> None:
        node = shutil.which("node")
        npm = shutil.which("npm")

        if node:
            success, output = self.run_command(["node", "--version"])

            self.add(
                "Node.js",
                "PASS" if success else "FAIL",
                output or "Node.js detected.",
            )
        else:
            self.add(
                "Node.js",
                "FAIL",
                "Node.js is not installed or not available in PATH.",
            )

        if npm:
            success, output = self.run_command(["npm", "--version"])

            self.add(
                "NPM",
                "PASS" if success else "FAIL",
                output or "NPM detected.",
            )
        else:
            self.add(
                "NPM",
                "FAIL",
                "NPM is not installed or not available in PATH.",
            )

    def check_lockfile(self) -> None:
        lockfile = ROOT / "package-lock.json"

        if not lockfile.is_file():
            self.add(
                "Dependency lockfile",
                "WARN",
                "package-lock.json is missing; reproducible npm ci installs are unavailable.",
            )
            return

        try:
            data = json.loads(lockfile.read_text(encoding="utf-8"))

            if not isinstance(data, dict):
                raise ValueError("Lockfile must contain a JSON object.")

            if data.get("lockfileVersion") not in (1, 2, 3):
                self.add(
                    "Dependency lockfile",
                    "WARN",
                    "Lockfile version is missing or unfamiliar.",
                )
            else:
                self.add(
                    "Dependency lockfile",
                    "PASS",
                    f"Lockfile version {data['lockfileVersion']} detected.",
                )

        except (json.JSONDecodeError, OSError, ValueError) as error:
            self.add(
                "Dependency lockfile",
                "FAIL",
                f"Invalid package-lock.json: {error}",
            )

    def check_dependencies(self) -> None:
        if self.skip_dependencies:
            self.add(
                "Dependency installation",
                "SKIP",
                "Dependency checks disabled.",
            )
            return

        if not shutil.which("npm"):
            self.add(
                "Dependency installation",
                "SKIP",
                "NPM unavailable; dependency installation skipped.",
            )
            return

        if not (ROOT / "package-lock.json").is_file():
            self.add(
                "Dependency installation",
                "WARN",
                "package-lock.json missing; npm ci cannot be used.",
            )
            return

        success, output = self.run_command(
            ["npm", "ci", "--ignore-scripts"],
            timeout=300,
        )

        self.add(
            "Dependency installation",
            "PASS" if success else "FAIL",
            "npm ci completed successfully."
            if success else "npm ci failed.",
            {"output": output},
        )

    def check_environment(self) -> None:
        example_file = ROOT / ".env.example"

        if not example_file.is_file():
            self.add(
                "Environment template",
                "WARN",
                ".env.example is missing.",
            )
            return

        try:
            content = example_file.read_text(encoding="utf-8")
            declared = set(
                re.findall(
                    r"^\s*([A-Z][A-Z0-9_]*)\s*=",
                    content,
                    re.MULTILINE,
                )
            )

            missing = [
                name
                for name in REQUIRED_ENV_VARS
                if name not in declared
            ]

            if missing:
                self.add(
                    "Environment template",
                    "WARN",
                    "Some recommended environment variables are not declared.",
                    {"missing": missing},
                )
            else:
                self.add(
                    "Environment template",
                    "PASS",
                    "Required environment variable names are declared.",
                )

        except OSError as error:
            self.add(
                "Environment template",
                "FAIL",
                f"Could not read .env.example: {error}",
            )

        # Do not require production secrets on a developer's local machine
        # or in a generic CI validation job.
        missing_runtime = [
            name
            for name in REQUIRED_ENV_VARS
            if not os.getenv(name)
        ]

        if missing_runtime:
            self.add(
                "Runtime environment",
                "WARN",
                "Some production environment variables are not set in this validation environment.",
                {"missing": missing_runtime},
            )
        else:
            self.add(
                "Runtime environment",
                "PASS",
                "Required runtime environment variables are present.",
            )

    def check_json_files(self) -> None:
        json_files = []

        for path in ROOT.rglob("*.json"):
            if any(part in IGNORED_DIRS for part in path.parts):
                continue

            json_files.append(path)

        invalid = []

        for path in json_files:
            try:
                json.loads(path.read_text(encoding="utf-8"))
            except (json.JSONDecodeError, OSError) as error:
                invalid.append({
                    "file": str(path.relative_to(ROOT)),
                    "error": str(error),
                })

        if invalid:
            self.add(
                "JSON validation",
                "FAIL",
                f"{len(invalid)} invalid JSON file(s) detected.",
                {"invalid_files": invalid},
            )
        else:
            self.add(
                "JSON validation",
                "PASS",
                f"Validated {len(json_files)} JSON file(s).",
            )

    def check_javascript(self) -> None:
        node = shutil.which("node")

        if not node:
            self.add(
                "JavaScript syntax",
                "SKIP",
                "Node.js unavailable.",
            )
            return

        files = []

        for extension in ("*.js", "*.cjs", "*.mjs"):
            for path in ROOT.rglob(extension):
                if any(part in IGNORED_DIRS for part in path.parts):
                    continue

                files.append(path)

        if not files:
            self.add(
                "JavaScript syntax",
                "WARN",
                "No JavaScript files found.",
            )
            return

        failures = []

        for path in files:
            success, output = self.run_command(
                ["node", "--check", str(path)],
                timeout=30,
            )

            if not success:
                failures.append({
                    "file": str(path.relative_to(ROOT)),
                    "error": output,
                })

        if failures:
            self.add(
                "JavaScript syntax",
                "FAIL",
                f"{len(failures)} JavaScript file(s) failed syntax checks.",
                {"failures": failures},
            )
        else:
            self.add(
                "JavaScript syntax",
                "PASS",
                f"Validated {len(files)} JavaScript file(s).",
            )

    def check_python(self) -> None:
        files = []

        for path in ROOT.rglob("*.py"):
            if any(part in IGNORED_DIRS for part in path.parts):
                continue

            files.append(path)

        if not files:
            self.add(
                "Python syntax",
                "PASS",
                "No Python files found; nothing to compile.",
            )
            return

        failures = []

        for path in files:
            try:
                source = path.read_bytes()
                compile(
                    source,
                    str(path),
                    "exec",
                )
            except (SyntaxError, UnicodeDecodeError, OSError) as error:
                failures.append({
                    "file": str(path.relative_to(ROOT)),
                    "error": str(error),
                })

        if failures:
            self.add(
                "Python syntax",
                "FAIL",
                f"{len(failures)} Python file(s) failed compilation.",
                {"failures": failures},
            )
        else:
            self.add(
                "Python syntax",
                "PASS",
                f"Validated {len(files)} Python file(s).",
            )

    def check_security(self) -> None:
        env_file = ROOT / ".env"

        if env_file.exists():
            gitignore = ROOT / ".gitignore"

            if gitignore.exists():
                ignored = gitignore.read_text(
                    encoding="utf-8",
                    errors="replace",
                )

                if re.search(
                    r"(?m)^\s*\.env(?:\s|$|/)",
                    ignored,
                ):
                    self.add(
                        "Environment file protection",
                        "PASS",
                        ".env is listed in .gitignore.",
                    )
                else:
                    self.add(
                        "Environment file protection",
                        "FAIL",
                        ".env exists but is not clearly excluded by .gitignore.",
                    )
            else:
                self.add(
                    "Environment file protection",
                    "FAIL",
                    ".env exists and .gitignore is missing.",
                )
        else:
            self.add(
                "Environment file protection",
                "PASS",
                "No local .env file detected.",
            )

        exposed = []

        scan_roots = [
            ROOT / "scripts",
            ROOT / "config",
            ROOT / "controllers",
            ROOT / "routes",
            ROOT / "services",
            ROOT / "src",
        ]

        for directory in scan_roots:
            if not directory.exists():
                continue

            for path in directory.rglob("*"):
                if not path.is_file():
                    continue

                if path.suffix.lower() not in {
                    ".js", ".cjs", ".mjs", ".py", ".json", ".yml", ".yaml"
                }:
                    continue

                if any(part in IGNORED_DIRS for part in path.parts):
                    continue

                try:
                    content = path.read_text(
                        encoding="utf-8",
                        errors="ignore",
                    )
                except OSError:
                    continue

                for pattern in SENSITIVE_PATTERNS:
                    if pattern.search(content):
                        exposed.append(
                            str(path.relative_to(ROOT))
                        )
                        break

        if exposed:
            self.add(
                "Secret exposure scan",
                "FAIL",
                "Potential private key or access-key material detected.",
                {"files": sorted(set(exposed))},
            )
        else:
            self.add(
                "Secret exposure scan",
                "PASS",
                "No matching private-key or AWS access-key patterns detected.",
            )

    def check_deployment_files(self) -> None:
        dockerfile = ROOT / "deployment" / "Dockerfile"

        if dockerfile.is_file():
            content = dockerfile.read_text(
                encoding="utf-8",
                errors="replace",
            )

            if re.search(r"(?m)^\s*FROM\s+", content):
                self.add(
                    "Dockerfile",
                    "PASS",
                    "Dockerfile contains a valid FROM instruction.",
                )
            else:
                self.add(
                    "Dockerfile",
                    "FAIL",
                    "Dockerfile does not contain a FROM instruction.",
                )
        else:
            self.add(
                "Dockerfile",
                "WARN",
                "deployment/Dockerfile is missing.",
            )

        compose = ROOT / "deployment" / "docker-compose.yml"

        if compose.is_file():
            self.add(
                "Docker Compose",
                "PASS",
                "docker-compose.yml exists.",
            )
        else:
            self.add(
                "Docker Compose",
                "WARN",
                "docker-compose.yml is missing.",
            )

        render = ROOT / "render.yaml"

        if render.is_file():
            self.add(
                "Render Blueprint",
                "PASS",
                "Root render.yaml exists.",
            )
        else:
            self.add(
                "Render Blueprint",
                "WARN",
                "Root render.yaml is missing; Render Blueprint deployment may require manual configuration.",
            )

    def check_git(self) -> None:
        if not shutil.which("git"):
            self.add(
                "Git",
                "SKIP",
                "Git is unavailable.",
            )
            return

        success, branch = self.run_command(
            ["git", "branch", "--show-current"]
        )

        if success:
            self.add(
                "Git branch",
                "PASS",
                f"Current branch: {branch or 'detached HEAD'}",
            )
        else:
            self.add(
                "Git branch",
                "WARN",
                "Could not determine the current Git branch.",
            )

        success, commit = self.run_command(
            ["git", "rev-parse", "HEAD"]
        )

        if success:
            self.add(
                "Git commit",
                "PASS",
                f"Commit: {commit[:12]}",
            )
        else:
            self.add(
                "Git commit",
                "WARN",
                "Could not determine the current commit.",
            )

        success, changes = self.run_command(
            ["git", "status", "--porcelain"]
        )

        if success:
            if changes:
                self.add(
                    "Git working tree",
                    "WARN",
                    "Uncommitted changes detected.",
                    {"changes": changes.splitlines()[:50]},
                )
            else:
                self.add(
                    "Git working tree",
                    "PASS",
                    "Working tree is clean.",
                )

    def check_tests(self) -> None:
        package = self.load_package_json()

        if not package:
            self.add(
                "Automated tests",
                "SKIP",
                "package.json unavailable.",
            )
            return

        scripts = package.get("scripts", {})

        if not isinstance(scripts, dict) or not scripts.get("test"):
            self.add(
                "Automated tests",
                "WARN",
                "No npm test script is configured.",
            )
            return

        if not shutil.which("npm"):
            self.add(
                "Automated tests",
                "SKIP",
                "NPM unavailable.",
            )
            return

        environment = os.environ.copy()
        environment["NODE_ENV"] = "test"

        try:
            result = subprocess.run(
                ["npm", "test", "--", "--runInBand"],
                cwd=ROOT,
                capture_output=True,
                text=True,
                timeout=300,
                check=False,
                env=environment,
            )

            output = (
                result.stdout.strip()
                + "\n"
                + result.stderr.strip()
            ).strip()

            self.add(
                "Automated tests",
                "PASS" if result.returncode == 0 else "FAIL",
                "Test suite completed successfully."
                if result.returncode == 0 else "Test suite failed.",
                {"output": output[-5000:]},
            )

        except subprocess.TimeoutExpired:
            self.add(
                "Automated tests",
                "FAIL",
                "Test suite timed out after 300 seconds.",
            )

        except OSError as error:
            self.add(
                "Automated tests",
                "FAIL",
                f"Could not execute test suite: {error}",
            )

    def build_report(self) -> dict[str, Any]:
        passed = sum(r["status"] == "PASS" for r in self.results)
        failed = sum(r["status"] == "FAIL" for r in self.results)
        warnings = sum(r["status"] == "WARN" for r in self.results)
        skipped = sum(r["status"] == "SKIP" for r in self.results)

        blocking_warnings = warnings if self.strict else 0

        return {
            "application": APP_NAME,
            "verification": "pre-deployment",
            "project_root": str(ROOT),
            "started_at": datetime.fromtimestamp(
                self.started_at,
                timezone.utc,
            ).isoformat(),
            "completed_at": datetime.now(timezone.utc).isoformat(),
            "duration_seconds": round(
                time.time() - self.started_at,
                3,
            ),
            "summary": {
                "total": len(self.results),
                "passed": passed,
                "failed": failed,
                "warnings": warnings,
                "skipped": skipped,
            },
            "overall_status": (
                "FAILED"
                if failed or blocking_warnings
                else "SUCCESS"
            ),
            "strict_mode": self.strict,
            "results": self.results,
        }

    def run(self) -> dict[str, Any]:
        print("\n" + "=" * 65)
        print(f"{APP_NAME} -- PRE-DEPLOYMENT VALIDATION")
        print("=" * 65)
        print(f"Root: {ROOT}\n")

        self.check_project_root()
        self.check_required_files()
        self.check_runtime()
        self.check_package()
        self.check_lockfile()
        self.check_dependencies()
        self.check_environment()
        self.check_json_files()
        self.check_javascript()
        self.check_python()
        self.check_security()
        self.check_deployment_files()
        self.check_git()
        self.check_tests()

        return self.build_report()


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="MEDORBITS pre-deployment validation."
    )

    parser.add_argument(
        "--strict",
        action="store_true",
        help="Treat warnings as deployment-blocking failures.",
    )

    parser.add_argument(
        "--skip-dependencies",
        action="store_true",
        help="Skip npm ci dependency installation.",
    )

    parser.add_argument(
        "--report",
        default="pre-deploy-report.json",
        help="Path to the JSON validation report.",
    )

    return parser.parse_args()


def main() -> int:
    args = parse_args()

    validator = PreDeployValidator(
        strict=args.strict,
        skip_dependencies=args.skip_dependencies,
    )

    try:
        report = validator.run()

        report_path = Path(args.report)

        if not report_path.is_absolute():
            report_path = ROOT / report_path

        report_path.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        report_path.write_text(
            json.dumps(report, indent=2),
            encoding="utf-8",
        )

        print(f"\nReport saved: {report_path}")

        summary = report["summary"]

        print("\n" + "=" * 65)
        print("PRE-DEPLOYMENT SUMMARY")
        print("=" * 65)
        print(f"Passed:   {summary['passed']}")
        print(f"Failed:   {summary['failed']}")
        print(f"Warnings: {summary['warnings']}")
        print(f"Skipped:  {summary['skipped']}")
        print(f"Status:   {report['overall_status']}")
        print("=" * 65)

        if report["overall_status"] == "FAILED":
            print("\nDeployment blocked. Resolve the reported issues.")
            return 1

        print("\nPre-deployment validation completed.")
        return 0

    except KeyboardInterrupt:
        print("\n[ERROR] Validation interrupted.", file=sys.stderr)
        return 2

    except Exception as error:
        print(
            f"\n[ERROR] Unexpected validation error: {error}",
            file=sys.stderr,
        )
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
