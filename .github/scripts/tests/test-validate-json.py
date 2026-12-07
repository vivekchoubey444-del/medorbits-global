
#!/usr/bin/env python3
“””
MedOrbits — JSON Validator Test Suite
File: .github/scripts/tests/test-validate-json.py

Tests:
    - Valid JSON documents.
    - Invalid and malformed JSON.
    - Duplicate JSON keys.
    - Invalid JSON constants (NaN, Infinity).
    - Nested JSON files.
    - Empty JSON files.
    - Unicode and escaped characters.
    - JSON arrays and primitive values.
    - Repository path isolation.
    - Preservation of existing files.

Run:
    python .github/scripts/tests/test-validate-json.py

Requirements:
    Python >= 3.10
    No third-party packages required.

Note:
    The validator is executed against isolated temporary repositories.
    The actual MedOrbits repository is not modified.
“””

from __future__ import annotations

import json
import subprocess
import sys
import tempfile
import unittest

from pathlib import Path


PROJECT_ROOT = Path(__file__).resolve().parents[3]

VALIDATOR = (
    PROJECT_ROOT
    / “.github”
    / “scripts”
    / “validate-json.py”
)

TIMEOUT_SECONDS = 30


class ValidateJsonTests(unittest.TestCase):
    “””Tests for the MedOrbits JSON validation script.”””

    def setUp(self) -> None:
        self.temp_dir = tempfile.TemporaryDirectory(
            prefix=“medorbits-json-tests-“
        )
        self.root = Path(self.temp_dir.name)

    def tearDown(self) -> None:
        self.temp_dir.cleanup()

    def write_file(
        self,
        relative_path: str,
        content: str,
    ) -> Path:
        “””Create a file inside the temporary test repository.”””
        target = self.root / relative_path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(content, encoding=“utf-8”)
        return target

    def run_validator(
        self,
        *arguments: str,
    ) -> subprocess.CompletedProcess[str]:
        “””Execute the validator against the temporary repository.”””
        if not VALIDATOR.is_file():
            self.fail(f”Validator not found: {VALIDATOR}”)

        command = [
            sys.executable,
            str(VALIDATOR),
            “—root”,
            str(self.root),
            *arguments,
        ]

        return subprocess.run(
            command,
            cwd=PROJECT_ROOT,
            capture_output=True,
            text=True,
            timeout=TIMEOUT_SECONDS,
            check=False,
        )

    def assert_passes(
        self,
        result: subprocess.CompletedProcess[str],
    ) -> None:
        self.assertEqual(
            result.returncode,
            0,
            msg=(
                f”Expected validation to pass.\n”
                f”Exit code: {result.returncode}\n”
                f”STDOUT:\n{result.stdout}\n”
                f”STDERR:\n{result.stderr}”
            ),
        )

    def assert_fails(
        self,
        result: subprocess.CompletedProcess[str],
    ) -> None:
        self.assertNotEqual(
            result.returncode,
            0,
            msg=(
                “Expected validation to fail, but it passed.\n”
                f”STDOUT:\n{result.stdout}\n”
                f”STDERR:\n{result.stderr}”
            ),
        )

    def test_valid_json_object(self) -> None:
        self.write_file(
            “data/example.json”,
            ‘{“name”:”MedOrbits”,”version”:”3.0.1”}’,
        )

        self.assert_passes(self.run_validator())

    def test_valid_json_array(self) -> None:
        self.write_file(
            “data/courses.json”,
            ‘[“MBBS”,”BDS”,”BAMS”,”BUMS”]’,
        )

        self.assert_passes(self.run_validator())

    def test_valid_nested_json(self) -> None:
        self.write_file(
            “assets/data/admissions/colleges.json”,
            json.dumps(
                {
                    “colleges”: [
                        {
                            “name”: “Example Medical College”,
                            “courses”: [“MBBS”],
                        }
                    ]
                },
                ensure_ascii=False,
            ),
        )

        self.assert_passes(self.run_validator())

    def test_rejects_malformed_json(self) -> None:
        self.write_file(
            “data/broken.json”,
            ‘{“name”: “MedOrbits”, “version”: }’,
        )

        self.assert_fails(self.run_validator())

    def test_rejects_trailing_comma(self) -> None:
        self.write_file(
            “data/trailing-comma.json”,
            ‘{“name”: “MedOrbits”,}’,
        )

        self.assert_fails(self.run_validator())

    def test_rejects_duplicate_keys(self) -> None:
        self.write_file(
            “data/duplicate.json”,
            ‘{“name”: “MedOrbits”, “name”: “Another Value”}’,
        )

        self.assert_fails(self.run_validator())

    def test_rejects_nan_constant(self) -> None:
        self.write_file(
            “data/nan.json”,
            ‘{“score”: NaN}’,
        )

        self.assert_fails(self.run_validator())

    def test_rejects_infinity_constant(self) -> None:
        self.write_file(
            “data/infinity.json”,
            ‘{“score”: Infinity}’,
        )

        self.assert_fails(self.run_validator())

    def test_rejects_negative_infinity_constant(self) -> None:
        self.write_file(
            “data/negative-infinity.json”,
            ‘{“score”: -Infinity}’,
        )

        self.assert_fails(self.run_validator())

    def test_rejects_empty_json_file(self) -> None:
        self.write_file(
            “data/empty.json”,
            “”,
        )

        self.assert_fails(self.run_validator())

    def test_accepts_unicode_json(self) -> None:
        self.write_file(
            “data/unicode.json”,
            json.dumps(
                {
                    “english”: “Medical Education”,
                    “hindi”: “चिकित्सा शिक्षा”,
                    “bengali”: “চিকিৎসা শিক্ষা”,
                    “assamese”: “চিকিৎসা শিক্ষা”,
                },
                ensure_ascii=False,
            ),
        )

        self.assert_passes(self.run_validator())

    def test_accepts_escaped_characters(self) -> None:
        self.write_file(
            “data/escaped.json”,
            json.dumps(
                {
                    “line”: “First line\nSecond line”,
                    “quote”: ‘A “quoted” value’,
                    “slash”: “folder/subfolder/file.json”,
                }
            ),
        )

        self.assert_passes(self.run_validator())

    def test_accepts_null_boolean_and_numbers(self) -> None:
        self.write_file(
            “data/types.json”,
            “””
            {
                “enabled”: true,
                “disabled”: false,
                “empty”: null,
                “integer”: 100,
                “decimal”: 99.5
            }
            “””,
        )

        self.assert_passes(self.run_validator())

    def test_accepts_json_string_primitive(self) -> None:
        self.write_file(
            “data/string.json”,
            ‘”MedOrbits”’,
        )

        self.assert_passes(self.run_validator())

    def test_accepts_json_number_primitive(self) -> None:
        self.write_file(
            “data/number.json”,
            “2026”,
        )

        self.assert_passes(self.run_validator())

    def test_ignores_non_json_files(self) -> None:
        self.write_file(
            “README.md”,
            “# MedOrbits\n”,
        )

        self.write_file(
            “data/example.txt”,
            “This is not a JSON file.”,
        )

        self.assert_passes(self.run_validator())

    def test_multiple_json_files_report_invalid_file(self) -> None:
        self.write_file(
            “data/valid.json”,
            ‘{“status”: “valid”}’,
        )

        self.write_file(
            “data/invalid.json”,
            ‘{“status”: }’,
        )

        result = self.run_validator()

        self.assert_fails(result)
        self.assertIn(
            “invalid.json”,
            result.stdout + result.stderr,
        )

    def test_does_not_modify_existing_files(self) -> None:
        target = self.write_file(
            “data/preserved.json”,
            ‘{“status”: “unchanged”}’,
        )

        original_content = target.read_bytes()

        self.run_validator()

        self.assertEqual(
            target.read_bytes(),
            original_content,
        )

    def test_does_not_follow_external_symlink(self) -> None:
        outside = Path(self.temp_dir.name).parent / (
            “medorbits-external-json-test.json”
        )

        outside.write_text(
            ‘{“external”: true}’,
            encoding=“utf-8”,
        )

        try:
            link = self.root / “external.json”
            link.symlink_to(outside)

            result = self.run_validator()

            self.assertNotIn(
                str(outside),
                result.stdout + result.stderr,
            )

        except (OSError, NotImplementedError):
            self.skipTest(
                “Symbolic links are unavailable on this platform”
            )

        finally:
            outside.unlink(missing_ok=True)

    def test_rejects_unknown_argument(self) -> None:
        result = self.run_validator(
            “—unknown-test-option”
        )

        self.assertNotEqual(result.returncode, 0)


def main() -> int:
    “””Run all JSON validator tests.”””
    print(“MedOrbits JSON Validator Tests”)
    print(“=“ * 40)

    suite = unittest.defaultTestLoader.loadTestsFromTestCase(
        ValidateJsonTests
    )

    result = unittest.TextTestRunner(
        verbosity=2,
    ).run(suite)

    print(“\nTest summary”)
    print(“-“ * 40)
    print(f”Tests run: {result.testsRun}”)
    print(f”Failures: {len(result.failures)}”)
    print(f”Errors: {len(result.errors)}”)
    print(f”Skipped: {len(result.skipped)}”)

    return 0 if result.wasSuccessful() else 1


if __name__ == “__main__”:
    raise SystemExit(main())
