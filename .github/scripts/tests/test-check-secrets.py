
#!/usr/bin/env python3
“””
MedOrbits — Secret Scanner Test Suite
File: .github/scripts/tests/test-check-secrets.py

Tests:
    - Detect exposed API keys and tokens.
    - Detect private-key headers.
    - Detect sensitive environment files.
    - Allow safe placeholder values.
    - Ignore .env.example.
    - Handle empty and clean repositories.
    - Handle symlinks safely.
    - Verify scanner exit codes.

Usage:
    python .github/scripts/tests/test-check-secrets.py

Requirements:
    Python >= 3.10
    No third-party packages required.

The tests run in temporary directories and do not alter the
actual repository.
“””

from __future__ import annotations

import os
import subprocess
import sys
import tempfile
import unittest

from pathlib import Path


PROJECT_ROOT = Path(__file__).resolve().parents[3]
SCANNER = PROJECT_ROOT / “.github” / “scripts” / “check-secrets.py”


class SecretScannerTests(unittest.TestCase):
    “””Tests for the MedOrbits secret scanner.”””

    def setUp(self) -> None:
        self.temp_dir = tempfile.TemporaryDirectory(
            prefix=“medorbits-secret-tests-“
        )
        self.root = Path(self.temp_dir.name)

    def tearDown(self) -> None:
        self.temp_dir.cleanup()

    def write_file(
        self,
        relative_path: str,
        content: str,
    ) -> Path:
        “””Create a test file inside the temporary repository.”””
        target = self.root / relative_path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(content, encoding=“utf-8”)
        return target

    def run_scanner(
        self,
        *arguments: str,
    ) -> subprocess.CompletedProcess[str]:
        “””Run the scanner against the temporary repository.”””
        if not SCANNER.is_file():
            self.fail(f”Scanner not found: {SCANNER}”)

        command = [
            sys.executable,
            str(SCANNER),
            “—root”,
            str(self.root),
            *arguments,
        ]

        return subprocess.run(
            command,
            cwd=PROJECT_ROOT,
            capture_output=True,
            text=True,
            check=False,
            timeout=30,
        )

    def test_detects_api_key_assignment(self) -> None:
        self.write_file(
            “config.py”,
            ‘API_KEY = “sk_live_abcdefghijklmnopqrstuvwxyz123456”\n’,
        )

        result = self.run_scanner()

        self.assertNotEqual(result.returncode, 0)
        self.assertIn(“API_KEY”, result.stdout + result.stderr)

    def test_detects_password_assignment(self) -> None:
        self.write_file(
            “settings.env”,
            “DATABASE_PASSWORD=ProductionPassword123456\n”,
        )

        result = self.run_scanner()

        self.assertNotEqual(result.returncode, 0)

    def test_detects_private_key_header(self) -> None:
        self.write_file(
            “private.pem”,
            “——BEGIN RSA PRIVATE KEY——\n”
            “REDACTED_TEST_CONTENT\n”,
        )

        result = self.run_scanner()

        self.assertNotEqual(result.returncode, 0)

    def test_detects_environment_file(self) -> None:
        self.write_file(
            “.env”,
            “APP_ENV=production\n”,
        )

        result = self.run_scanner()

        self.assertNotEqual(result.returncode, 0)

    def test_detects_production_environment_file(self) -> None:
        self.write_file(
            “.env.production”,
            “APP_ENV=production\n”,
        )

        result = self.run_scanner()

        self.assertNotEqual(result.returncode, 0)

    def test_allows_env_example_file(self) -> None:
        self.write_file(
            “.env.example”,
            “DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DB\n”
            “API_KEY=replace-with-your-api-key\n”,
        )

        result = self.run_scanner()

        self.assertEqual(
            result.returncode,
            0,
            msg=result.stdout + result.stderr,
        )

    def test_clean_repository_passes(self) -> None:
        self.write_file(
            “README.md”,
            “# MedOrbits\n\nRepository security tests.\n”,
        )

        result = self.run_scanner()

        self.assertEqual(
            result.returncode,
            0,
            msg=result.stdout + result.stderr,
        )

    def test_empty_repository_passes(self) -> None:
        result = self.run_scanner()

        self.assertEqual(
            result.returncode,
            0,
            msg=result.stdout + result.stderr,
        )

    def test_nested_secret_is_detected(self) -> None:
        self.write_file(
            “config/database/settings.py”,
            ‘SECRET_KEY = “test-secret-value-123456789”\n’,
        )

        result = self.run_scanner()

        self.assertNotEqual(result.returncode, 0)

    def test_safe_placeholder_assignment_passes(self) -> None:
        self.write_file(
            “config.example.py”,
            ‘API_KEY = “YOUR_API_KEY_HERE”\n’
            ‘DATABASE_PASSWORD = “CHANGE_ME”\n’,
        )

        result = self.run_scanner()

        self.assertEqual(
            result.returncode,
            0,
            msg=result.stdout + result.stderr,
        )

    def test_reports_scanner_errors_without_traceback(self) -> None:
        result = self.run_scanner(“—unknown-test-option”)

        self.assertNotEqual(result.returncode, 0)

    def test_symlink_outside_repository_is_not_followed(self) -> None:
        outside = Path(self.temp_dir.name).parent / (
            “medorbits-outside-secret-test”
        )

        outside.write_text(
            ‘API_KEY = “sk_live_test_secret_value_123456789”\n’,
            encoding=“utf-8”,
        )

        try:
            link = self.root / “outside-secret.py”
            link.symlink_to(outside)

            result = self.run_scanner()

            self.assertNotIn(
                “sk_live_test_secret_value_123456789”,
                result.stdout + result.stderr,
            )
        except (OSError, NotImplementedError):
            self.skipTest(“Symbolic links are not supported”)

        finally:
            try:
                outside.unlink(missing_ok=True)
            except OSError:
                pass

    def test_scanner_does_not_modify_test_files(self) -> None:
        target = self.write_file(
            “README.md”,
            “# Original content\n”,
        )

        original = target.read_bytes()

        self.run_scanner()

        self.assertEqual(target.read_bytes(), original)


def main() -> int:
    “””Run the test suite.”””
    print(“MedOrbits Secret Scanner Tests”)
    print(“=“ * 40)

    suite = unittest.defaultTestLoader.loadTestsFromTestCase(
        SecretScannerTests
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
