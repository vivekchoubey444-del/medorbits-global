#!/usr/bin/env python3
“””
MedOrbits Python Tooling CLI
============================

File:
    python/main.py

Version:
    1.1.2

Commands:
    validate   Validate JSON datasets.
    report     Generate repository inventory reports.
    config     Display a safe configuration summary.
    check      Check expected repository structure.

Examples:
    python python/main.py —help
    python python/main.py —version
    python python/main.py validate data/colleges.json
    python python/main.py validate data/jobs.json —required id title
    python python/main.py validate data/ —recursive —strict
    python python/main.py report —root .
    python python/main.py report —format json —stdout
    python python/main.py config
    python python/main.py check

Security:
    - Does not print environment variable values or credentials.
    - Does not modify source datasets directly.
    - Report generation is delegated to the report utility.
    - Does not enable network access automatically.
    - Does not stage, commit, or merge repository changes.

Compatible with Python 3.10+.
“””

from __future__ import annotations

import argparse
import importlib.util
import json
import logging
import sys

from pathlib import Path
from types import ModuleType
from typing import Callable, Sequence


# =============================================================================
# APPLICATION CONSTANTS
# =============================================================================

APP_NAME = “MedOrbits”
APP_VERSION = “1.1.2”

PYTHON_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = PYTHON_DIR.parent

SCR_DIR = PYTHON_DIR / “scr”
SCRIPTS_DIR = SCR_DIR / “scripts”
TOOLS_PACKAGE_DIR = SCR_DIR / “medorbits_tools”

EXIT_SUCCESS = 0
EXIT_FAILURE = 1
EXIT_OPERATIONAL_ERROR = 2
EXIT_INTERRUPTED = 130

LOGGER = logging.getLogger(“medorbits”)


# =============================================================================
# PATH UTILITIES
# =============================================================================

def _relative_path(path: Path) -> str:
    “””Return a repository-relative path where possible.”””

    try:
        return path.resolve().relative_to(
            PROJECT_ROOT
        ).as_posix()

    except (ValueError, OSError, RuntimeError):
        return path.name


def _resolve_input_path(path: Path) -> Path:
    “””Resolve a user-supplied path relative to the current directory.”””

    try:
        return path.expanduser().resolve()

    except (OSError, RuntimeError) as exc:
        raise ValueError(
            f”Unable to resolve path: {path}”
        ) from exc


# =============================================================================
# ARGUMENT PARSER
# =============================================================================

def _build_parser() -> argparse.ArgumentParser:
    “””Create the command-line parser.”””

    parser = argparse.ArgumentParser(
        prog=“medorbits”,
        description=“MedOrbits Python repository utilities.”,
        formatter_class=argparse.ArgumentDefaultsHelpFormatter,
    )

    parser.add_argument(
        “—version”,
        action=“version”,
        version=f”{APP_NAME} {APP_VERSION}”,
    )

    commands = parser.add_subparsers(
        dest=“command”,
        required=True,
        title=“commands”,
        metavar=“{validate,report,config,check}”,
    )

    # -————————————————————————
    # VALIDATE COMMAND
    # -————————————————————————

    validate_parser = commands.add_parser(
        “validate”,
        help=“Validate JSON datasets.”,
        description=(
            “Validate JSON syntax, required fields, “
            “identifiers, and optional JSON schemas.”
        ),
    )

    validate_parser.add_argument(
        “input”,
        type=Path,
        help=“JSON file or directory containing JSON files.”,
    )

    validate_parser.add_argument(
        “—recursive”,
        action=“store_true”,
        help=“Recursively discover JSON files.”,
    )

    validate_parser.add_argument(
        “—required”,
        nargs=“*”,
        default=[],
        metavar=“FIELD”,
        help=“Required fields to check.”,
    )

    validate_parser.add_argument(
        “—id-field”,
        metavar=“FIELD”,
        help=“Field used to detect duplicate identifiers.”,
    )

    validate_parser.add_argument(
        “—schema”,
        type=Path,
        help=“JSON Schema file.”,
    )

    validate_parser.add_argument(
        “—report”,
        type=Path,
        help=“Optional JSON validation report destination.”,
    )

    validate_parser.add_argument(
        “—strict”,
        action=“store_true”,
        help=“Treat an empty input selection as a failure.”,
    )

    validate_parser.add_argument(
        “—quiet”,
        action=“store_true”,
        help=“Reduce console output.”,
    )

    # -————————————————————————
    # REPORT COMMAND
    # -————————————————————————

    report_parser = commands.add_parser(
        “report”,
        help=“Generate repository inventory reports.”,
    )

    report_parser.add_argument(
        “—root”,
        type=Path,
        default=PROJECT_ROOT,
        help=“Repository root to inspect.”,
    )

    report_parser.add_argument(
        “—output”,
        type=Path,
        default=PROJECT_ROOT / “reports”,
        help=“Directory for generated reports.”,
    )

    report_parser.add_argument(
        “—format”,
        choices=(“json”, “markdown”, “both”),
        default=“both”,
        help=“Output format.”,
    )

    report_parser.add_argument(
        “—include-git”,
        action=“store_true”,
        help=“Include Git branch and working-tree metadata.”,
    )

    report_parser.add_argument(
        “—validation-report”,
        type=Path,
        help=“Optional validation report to summarize.”,
    )

    report_parser.add_argument(
        “—stdout”,
        action=“store_true”,
        help=“Print report content instead of writing report files.”,
    )

    report_parser.add_argument(
        “—quiet”,
        action=“store_true”,
        help=“Suppress status messages.”,
    )

    # -————————————————————————
    # CONFIG COMMAND
    # -————————————————————————

    commands.add_parser(
        “config”,
        help=“Display validated, non-secret configuration.”,
    )

    # -————————————————————————
    # CHECK COMMAND
    # -————————————————————————

    commands.add_parser(
        “check”,
        help=“Check expected Python tooling paths.”,
    )

    return parser


# =============================================================================
# DYNAMIC MODULE LOADER
# =============================================================================

def _load_module_from_path(
    module_name: str,
    script_path: Path,
) -> ModuleType:
    “””
    Load a Python module from a known repository path.

    Register the module before execution so dataclasses, annotations,
    and other module-level features work correctly.
    “””

    script_path = script_path.resolve()

    if not script_path.is_file():
        raise FileNotFoundError(
            f”Required script is missing: “
            f”{_relative_path(script_path)}”
        )

    if script_path.suffix.lower() != “.py”:
        raise ImportError(
            “Only Python modules can be loaded.”
        )

    spec = importlib.util.spec_from_file_location(
        module_name,
        script_path,
    )

    if spec is None or spec.loader is None:
        raise ImportError(
            “Could not initialize the required module.”
        )

    module = importlib.util.module_from_spec(spec)

    previous_module = sys.modules.get(module_name)

    sys.modules[module_name] = module

    try:
        spec.loader.exec_module(module)

    except Exception:
        if previous_module is None:
            sys.modules.pop(module_name, None)
        else:
            sys.modules[module_name] = previous_module

        raise

    return module


def _load_entrypoint(
    script_path: Path,
    module_name: str,
) -> Callable[[Sequence[str] | None], int]:
    “””Load a utility and return its main entry point.”””

    module = _load_module_from_path(
        module_name,
        script_path,
    )

    entrypoint = getattr(
        module,
        “main”,
        None,
    )

    if not callable(entrypoint):
        raise ImportError(
            f”{_relative_path(script_path)} “
            “must expose a callable main(argv).”
        )

    return entrypoint


# =============================================================================
# EXIT CODE VALIDATION
# =============================================================================

def _validate_exit_code(
    result: object,
    utility_name: str,
) -> int:
    “””Validate an imported utility’s exit code.”””

    if (
        isinstance(result, bool)
        or not isinstance(result, int)
        or result < 0
        or result > 255
    ):
        LOGGER.error(
            “%s utility returned an invalid exit code.”,
            utility_name,
        )

        return EXIT_OPERATIONAL_ERROR

    return result


# =============================================================================
# VALIDATION COMMAND
# =============================================================================

def _run_validation(
    args: argparse.Namespace,
) -> int:
    “””Run the repository validation utility.”””

    script = SCRIPTS_DIR / “validation_data.py”

    try:
        entrypoint = _load_entrypoint(
            script,
            “_medorbits_validation_data”,
        )

        input_path = _resolve_input_path(args.input)

        cli_args = [
            str(input_path),
        ]

        if args.recursive:
            cli_args.append(“—recursive”)

        if args.required:
            cli_args.extend([
                “—required”,
                *args.required,
            ])

        if args.id_field:
            cli_args.extend([
                “—id-field”,
                args.id_field,
            ])

        if args.schema:
            cli_args.extend([
                “—schema”,
                str(_resolve_input_path(args.schema)),
            ])

        if args.report:
            cli_args.extend([
                “—report”,
                str(_resolve_input_path(args.report)),
            ])

        if args.strict:
            cli_args.append(“—strict”)

        if args.quiet:
            cli_args.append(“—quiet”)

        result = entrypoint(cli_args)

        return _validate_exit_code(
            result,
            “Validation”,
        )

    except KeyboardInterrupt:
        raise

    except Exception as exc:
        LOGGER.error(
            “Validation command failed (%s).”,
            type(exc).__name__,
        )

        LOGGER.debug(
            “Validation exception details.”,
            exc_info=True,
        )

        return EXIT_OPERATIONAL_ERROR


# =============================================================================
# REPORT COMMAND
# =============================================================================

def _run_report(
    args: argparse.Namespace,
) -> int:
    “””Run the repository report utility.”””

    script = SCRIPTS_DIR / “generate_report.py”

    try:
        entrypoint = _load_entrypoint(
            script,
            “_medorbits_generate_report”,
        )

        root = _resolve_input_path(args.root)
        output = _resolve_input_path(args.output)

        cli_args = [
            “—root”,
            str(root),
            “—output”,
            str(output),
            “—format”,
            args.format,
        ]

        if args.include_git:
            cli_args.append(“—include-git”)

        if args.validation_report:
            cli_args.extend([
                “—validation-report”,
                str(
                    _resolve_input_path(
                        args.validation_report
                    )
                ),
            ])

        if args.stdout:
            cli_args.append(“—stdout”)

        if args.quiet:
            cli_args.append(“—quiet”)

        result = entrypoint(cli_args)

        return _validate_exit_code(
            result,
            “Report”,
        )

    except KeyboardInterrupt:
        raise

    except Exception as exc:
        LOGGER.error(
            “Report command failed (%s).”,
            type(exc).__name__,
        )

        LOGGER.debug(
            “Report exception details.”,
            exc_info=True,
        )

        return EXIT_OPERATIONAL_ERROR


# =============================================================================
# CONFIGURATION COMMAND
# =============================================================================

def _run_config() -> int:
    “””Print a safe configuration summary.”””

    try:
        package_init = TOOLS_PACKAGE_DIR / “__init__.py”
        config_file = TOOLS_PACKAGE_DIR / “config.py”

        if not package_init.is_file():
            LOGGER.error(
                “Configuration package __init__.py is missing.”
            )

            return EXIT_OPERATIONAL_ERROR

        if not config_file.is_file():
            LOGGER.error(
                “Configuration module config.py is missing.”
            )

            return EXIT_OPERATIONAL_ERROR

        from medorbits_tools.config import get_config

        config = get_config()

        safe_summary_method = getattr(
            config,
            “safe_summary”,
            None,
        )

        if not callable(safe_summary_method):
            LOGGER.error(
                “Configuration object does not expose safe_summary().”
            )

            return EXIT_OPERATIONAL_ERROR

        safe_summary = safe_summary_method()

        if not isinstance(safe_summary, dict):
            LOGGER.error(
                “safe_summary() must return a dictionary.”
            )

            return EXIT_OPERATIONAL_ERROR

        output = json.dumps(
            safe_summary,
            ensure_ascii=False,
            indent=2,
            allow_nan=False,
        )

        print(output)

        return EXIT_SUCCESS

    except KeyboardInterrupt:
        raise

    except Exception as exc:
        LOGGER.error(
            “Configuration command failed (%s).”,
            type(exc).__name__,
        )

        LOGGER.debug(
            “Configuration exception details.”,
            exc_info=True,
        )

        return EXIT_OPERATIONAL_ERROR


# =============================================================================
# REPOSITORY STRUCTURE CHECK
# =============================================================================

def _run_check() -> int:
    “””
    Check required paths without creating or modifying files.
    “””

    expected_paths = (
        (PYTHON_DIR, True),
        (SCR_DIR, True),
        (SCRIPTS_DIR, True),
        (TOOLS_PACKAGE_DIR, True),
        (TOOLS_PACKAGE_DIR / “__init__.py”, False),
        (TOOLS_PACKAGE_DIR / “config.py”, False),
        (TOOLS_PACKAGE_DIR / “logging_config.py”, False),
        (SCRIPTS_DIR / “validation_data.py”, False),
        (SCRIPTS_DIR / “generate_report.py”, False),
        (SCR_DIR / “tests”, True),
    )

    failures = 0

    for path, expect_directory in expected_paths:
        try:
            if expect_directory:
                exists = path.is_dir()
            else:
                exists = path.is_file()

        except OSError:
            exists = False

        status = “OK” if exists else “MISSING”

        print(
            f”[{status}] {_relative_path(path)}”
        )

        if not exists:
            failures += 1

    total = len(expected_paths)
    passed = total - failures

    print(
        f”Structure check: {passed}/{total} paths present.”
    )

    if failures:
        print(
            f”Missing paths: {failures}”,
            file=sys.stderr,
        )

        return EXIT_FAILURE

    return EXIT_SUCCESS


# =============================================================================
# LOGGING INITIALIZATION
# =============================================================================

def _configure_logging() -> None:
    “””Initialize package logging with a safe fallback.”””

    try:
        from medorbits_tools.logging_config import (
            configure_from_environment,
        )

        configure_from_environment()

    except ImportError:
        logging.basicConfig(
            level=logging.INFO,
            format=“%(levelname)s %(name)s %(message)s”,
        )

    except Exception:
        logging.basicConfig(
            level=logging.INFO,
            format=“%(levelname)s %(name)s %(message)s”,
        )

        LOGGER.warning(
            “Package logging initialization failed; “
            “using standard logging.”
        )


# =============================================================================
# COMMAND DISPATCHER
# =============================================================================

def main(
    argv: Sequence[str] | None = None,
) -> int:
    “””Run a MedOrbits CLI command.”””

    parser = _build_parser()

    args = parser.parse_args(argv)

    try:
        scr_path = str(SCR_DIR.resolve())

        if scr_path not in sys.path:
            sys.path.insert(0, scr_path)

        _configure_logging()

        command_handlers = {
            “validate”: _run_validation,
            “report”: _run_report,
        }

        if args.command in command_handlers:
            return command_handlers[args.command](args)

        if args.command == “config”:
            return _run_config()

        if args.command == “check”:
            return _run_check()

        LOGGER.error(
            “Unsupported command: %s”,
            args.command,
        )

        return EXIT_OPERATIONAL_ERROR

    except KeyboardInterrupt:
        print(
            “Interrupted.”,
            file=sys.stderr,
        )

        return EXIT_INTERRUPTED

    except BrokenPipeError:
        return EXIT_SUCCESS

    except Exception as exc:
        LOGGER.error(
            “Command failed (%s).”,
            type(exc).__name__,
        )

        LOGGER.debug(
            “Unexpected exception details.”,
            exc_info=True,
        )

        return EXIT_OPERATIONAL_ERROR


# =============================================================================
# MAIN
# =============================================================================

if __name__ == “__main__”:
    raise SystemExit(main())


# =============================================================================
# END OF MEDORBITS PYTHON TOOLING CLI
# =============================================================================
