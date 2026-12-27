Automated Testing

Organization: MedOrbits Global
Component: Markdown-to-HTML Automation
Directory: .automation/markdown-html/tests/
Filename: README.md
Documentation Version: 2.0.0
Package Version: 1.1.0
Policy: MO-MDHTML-TEST-001
Classification: Internal Engineering Documentation
Encoding: UTF-8
Line Endings: LF

⸻

1. Purpose

This directory contains automated tests for the MedOrbits Markdown-to-HTML automation package.

The test suite verifies functional correctness, configuration handling, HTML rendering, filesystem security, sanitization, reporting, and error handling.

Tests must validate the documented behavior of the implementation and protect against regressions during development.

2. Test Coverage

The suite covers the following areas:

Area	Testing responsibility
Markdown conversion	Conversion output, supported formats, and content preservation
Configuration	Configuration structure, defaults, and validation
Path security	Traversal prevention, root containment, and symlink handling
Output handling	Existing-file protection, collision handling, and atomic output
HTML rendering	HTML5 structure, metadata, and Unicode support
HTML sanitization	Unsafe HTML, scripts, event handlers, and unsafe URLs
Reporting	Report generation, serialization, and schema compliance
Error handling	Invalid inputs, conversion failures, and validation exceptions
CLI integration	Command execution, argument handling, and exit status

3. Test Directory Structure

Expected test organization:

tests/
├── README.md
├── conftest.py
├── test_config.py
├── test_converter.py
├── test_paths.py
├── test_renderer.py
├── test_reporting.py
└── test_validator.py

Additional integration or CLI tests may be added as their corresponding modules are implemented.

4. Shared Fixtures

conftest.py provides reusable fixtures and test data.

Responsibilities include:

* Shared test configuration.
* Isolated temporary directories.
* Sample Markdown documents.
* Expected HTML documents.
* Unsafe HTML test inputs.
* Reusable test metadata.

Fixtures must not depend on production documents, production output directories, or user-specific filesystem state.

5. Test Isolation and Filesystem Safety

All filesystem tests must use pytest temporary directories, such as tmp_path or tmp_path_factory.

The following requirements apply:

1. Tests must not modify production documents.
2. Tests must not write generated files into production output directories.
3. Tests must not depend on files created by previous test runs.
4. Temporary files must be isolated between tests where practical.
5. Symlink tests must skip safely when the execution environment does not support symlink creation.
6. Tests must not require network access or external AI services.
7. Tests must clean up temporary resources automatically.

6. Security Testing Requirements

Security-sensitive functionality must have explicit regression tests.

Required checks include:

* Parent-directory traversal rejection.
* Absolute-path rejection.
* Root-directory containment.
* Symlink escape prevention.
* HTML script injection prevention.
* Event-handler attribute removal.
* JavaScript URL rejection.
* Metadata escaping.
* Output collision protection.
* Sensitive information exclusion from reports and logs.

Security tests must verify actual behavior rather than merely checking that a function executes without raising an exception.

7. Execution

Run the complete test suite:

python -m pytest tests -v

Run tests with short failure summaries:

python -m pytest tests -ra

Run a specific test module:

python -m pytest tests/test_converter.py -v
python -m pytest tests/test_renderer.py -v
python -m pytest tests/test_paths.py -v
python -m pytest tests/test_validator.py -v
python -m pytest tests/test_reporting.py -v

Run with coverage:

python -m pytest tests \
  —cov=markdown_html \
  —cov-branch \
  —cov-report=term-missing \
  —cov-report=html

Run lint and formatting checks:

python -m ruff check src scripts tests
python -m ruff format —check src scripts tests

8. Continuous Integration Requirements

The test suite must be included in the package verification workflow.

A successful verification should include:

* Python syntax validation.
* Configuration and schema validation.
* Dependency consistency checks.
* Ruff lint checks.
* Ruff formatting checks.
* Automated test execution.
* Coverage reporting where configured.

A failed security or functional test must result in a failed verification process.

9. Test Quality Policy

All tests must:

* Be deterministic and repeatable.
* Have clear names describing the expected behavior.
* Test one primary behavior at a time.
* Use assertions that verify meaningful outcomes.
* Avoid unnecessary external dependencies.
* Avoid relying on execution order.
* Cover both expected success and failure conditions.

Tests must reflect the actual public API and documented behavior of the implementation. They must not assume unsupported method signatures or undocumented behavior.

10. Change Management

Every significant processing, rendering, configuration, reporting, or security change must include appropriate tests.

When modifying an existing test:

1. Preserve relevant regression coverage.
2. Update assertions to match intentional API changes.
3. Add tests for newly introduced behavior.
4. Remove obsolete tests only when the corresponding functionality is intentionally retired.
5. Run the affected tests before running the complete suite.

11. Git and Repository Policy

* Keep test source files version-controlled.
* Do not commit temporary test output.
* Do not commit runtime reports or generated HTML unless explicitly required.
* Keep test fixtures free of production credentials and personal data.
* Store coverage artifacts outside production document directories.
* Keep test configuration consistent with pyproject.toml and the package manifest.

12. Implementation Responsibility

The test suite validates the behavior of modules under:

src/markdown_html/

The suite does not replace implementation-level validation, security review, dependency auditing, or integration testing.

A passing test suite demonstrates only the behaviors covered by the executed tests.

13. Change History

Version	Changes
1.0.0	Initial automated testing documentation
2.0.0	Expanded coverage, security requirements, isolation rules, execution commands, and CI policy

⸻

End of File — MedOrbits Global