
#!/usr/bin/env python3
“””
MedOrbits — Link Checker Test Suite
File: .github/scripts/tests/test-check-links.py

Tests:
    - Valid internal Markdown links.
    - Broken internal links.
    - Relative paths and nested directories.
    - Markdown heading anchors.
    - HTML href and src references.
    - Missing local assets.
    - Path traversal protection.
    - External links without network access.
    - Repository file preservation.

Run:
    python .github/scripts/tests/test-check-links.py

Requirements:
    Python >= 3.10
    No third-party packages required.

The test suite runs against temporary repositories.
It does not modify the actual MedOrbits repository.
“””

from __future__ import annotations

import subprocess
import sys
import tempfile
import unittest

from pathlib import Path


PROJECT_ROOT = Path(__file__).resolve().parents[3]

CHECKER = (
    PROJECT_ROOT
    / “.github”
    / “scripts”
    / “check-links.py”
)

TIMEOUT_SECONDS = 30


class CheckLinksTests(unittest.TestCase):
    “””Tests for the MedOrbits link checker.”””

    def setUp(self) -> None:
        self.temp_dir = tempfile.TemporaryDirectory(
            prefix=“medorbits-link-tests-“
        )
        self.root = Path(self.temp_dir.name)

    def tearDown(self) -> None:
        self.temp_dir.cleanup()

    def write_file(
        self,
        relative_path: str,
        content: str,
    ) -> Path:
        “””Create a file inside the temporary repository.”””
        target = self.root / relative_path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(content, encoding=“utf-8”)
        return target

    def run_checker(
        self,
        *arguments: str,
    ) -> subprocess.CompletedProcess[str]:
        “””Run the link checker against the temporary repository.”””
        if not CHECKER.is_file():
            self.fail(f”Link checker not found: {CHECKER}”)

        command = [
            sys.executable,
            str(CHECKER),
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
                “Expected link validation to pass.\n”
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
                “Expected link validation to fail.\n”
                f”STDOUT:\n{result.stdout}\n”
                f”STDERR:\n{result.stderr}”
            ),
        )

    def test_valid_relative_markdown_link(self) -> None:
        self.write_file(
            “README.md”,
            “[About](about.md)\n”,
        )
        self.write_file(
            “about.md”,
            “# About MedOrbits\n”,
        )

        self.assert_passes(self.run_checker())

    def test_valid_nested_relative_link(self) -> None:
        self.write_file(
            “README.md”,
            “[Courses](pages/courses.html)\n”,
        )
        self.write_file(
            “pages/courses.html”,
            “<h1>Courses</h1>\n”,
        )

        self.assert_passes(self.run_checker())

    def test_detects_missing_markdown_target(self) -> None:
        self.write_file(
            “README.md”,
            “[Missing page](pages/missing.html)\n”,
        )

        result = self.run_checker()

        self.assert_fails(result)
        self.assertIn(
            “missing.html”,
            result.stdout + result.stderr,
        )

    def test_detects_missing_image(self) -> None:
        self.write_file(
            “README.md”,
            “![Logo](assets/images/missing-logo.png)\n”,
        )

        result = self.run_checker()

        self.assert_fails(result)

    def test_valid_local_image_reference(self) -> None:
        self.write_file(
            “README.md”,
            “![Logo](assets/images/logo.png)\n”,
        )
        self.write_file(
            “assets/images/logo.png”,
            “test-image-placeholder”,
        )

        self.assert_passes(self.run_checker())

    def test_valid_html_href_reference(self) -> None:
        self.write_file(
            “index.html”,
            ‘<a href=“about.html”>About</a>\n’,
        )
        self.write_file(
            “about.html”,
            “<h1>About</h1>\n”,
        )

        self.assert_passes(self.run_checker())

    def test_detects_missing_html_href(self) -> None:
        self.write_file(
            “index.html”,
            ‘<a href=“missing.html”>Missing</a>\n’,
        )

        result = self.run_checker()

        self.assert_fails(result)

    def test_valid_html_src_reference(self) -> None:
        self.write_file(
            “index.html”,
            ‘<script src=“assets/js/app.js”></script>\n’,
        )
        self.write_file(
            “assets/js/app.js”,
            “console.log(‘MedOrbits’);\n”,
        )

        self.assert_passes(self.run_checker())

    def test_detects_missing_html_src(self) -> None:
        self.write_file(
            “index.html”,
            ‘<script src=“assets/js/missing.js”></script>\n’,
        )

        result = self.run_checker()

        self.assert_fails(result)

    def test_accepts_external_https_link_without_network(self) -> None:
        self.write_file(
            “README.md”,
            “[MedOrbits](https://medorbits.in)\n”,
        )

        result = self.run_checker()

        self.assert_passes(result)

    def test_accepts_mailto_link(self) -> None:
        self.write_file(
            “README.md”,
            “[Contact](mailto:support@example.com)\n”,
        )

        self.assert_passes(self.run_checker())

    def test_accepts_fragment_only_link(self) -> None:
        self.write_file(
            “README.md”,
            “# Admissions\n\n[Back to top](#admissions)\n”,
        )

        self.assert_passes(self.run_checker())

    def test_accepts_valid_heading_anchor(self) -> None:
        self.write_file(
            “README.md”,
            “# Admission Guide\n\n”
            “[Read more](#admission-guide)\n”,
        )

        self.assert_passes(self.run_checker())

    def test_detects_missing_heading_anchor(self) -> None:
        self.write_file(
            “README.md”,
            “# Admission Guide\n\n”
            “[Read more](#nonexistent-section)\n”,
        )

        result = self.run_checker()

        # This assertion is valid only if the existing checker
        # implements Markdown fragment validation.
        self.assert_fails(result)

    def test_accepts_url_with_query_string(self) -> None:
        self.write_file(
            “README.md”,
            “[Search](search.html?q=mbbs)\n”,
        )
        self.write_file(
            “search.html”,
            “<h1>Search</h1>\n”,
        )

        self.assert_passes(self.run_checker())

    def test_accepts_url_encoded_filename(self) -> None:
        self.write_file(
            “README.md”,
            “[Admissions](admission%20guide.html)\n”,
        )
        self.write_file(
            “admission guide.html”,
            “<h1>Admissions</h1>\n”,
        )

        self.assert_passes(self.run_checker())

    def test_detects_path_traversal_outside_repository(self) -> None:
        self.write_file(
            “README.md”,
            “[Outside](../../outside-file.txt)\n”,
        )

        result = self.run_checker()

        self.assert_fails(result)

    def test_ignores_non_link_text(self) -> None:
        self.write_file(
            “README.md”,
            “MedOrbits provides medical education guidance.\n”,
        )

        self.assert_passes(self.run_checker())

    def test_handles_multiple_valid_links(self) -> None:
        self.write_file(
            “README.md”,
            “[About](about.html)\n”
            “[Courses](courses.html)\n”
            “[Contact](contact.html)\n”,
        )

        self.write_file(“about.html”, “<h1>About</h1>”)
        self.write_file(“courses.html”, “<h1>Courses</h1>”)
        self.write_file(“contact.html”, “<h1>Contact</h1>”)

        self.assert_passes(self.run_checker())

    def test_reports_broken_link_among_valid_links(self) -> None:
        self.write_file(
            “README.md”,
            “[About](about.html)\n”
            “[Missing](missing.html)\n”,
        )

        self.write_file(
            “about.html”,
            “<h1>About</h1>”,
        )

        result = self.run_checker()

        self.assert_fails(result)

    def test_does_not_modify_repository_files(self) -> None:
        target = self.write_file(
            “README.md”,
            “[About](about.html)\n”,
        )
        self.write_file(
            “about.html”,
            “<h1>About</h1>”,
        )

        original = target.read_bytes()

        self.run_checker()

        self.assertEqual(
            target.read_bytes(),
            original,
        )

    def test_rejects_unknown_argument(self) -> None:
        result = self.run_checker(
            “—unknown-test-option”
        )

        self.assertNotEqual(result.returncode, 0)


def main() -> int:
    “””Run all link checker tests.”””
    print(“MedOrbits Link Checker Tests”)
    print(“=“ * 40)

    suite = unittest.defaultTestLoader.loadTestsFromTestCase(
        CheckLinksTests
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
