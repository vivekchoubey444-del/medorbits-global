"""Conversion report generation, validation, and persistence tests."""

import json
from pathlib import Path

import pytest
from jsonschema import Draft202012Validator, FormatChecker

from markdown_html.reporting import ConversionReporter


SCHEMA_PATH = (
    Path(__file__).resolve().parents[1]
    / "schemas"
    / "conversion-report.schema.json"
)


@pytest.fixture
def report_schema() -> dict:
    """Load and validate the conversion report JSON Schema."""

    with SCHEMA_PATH.open(encoding="utf-8") as file:
        schema = json.load(file)

    Draft202012Validator.check_schema(schema)
    return schema


@pytest.fixture
def reporter() -> ConversionReporter:
    """Create a fresh conversion reporter."""

    return ConversionReporter()


def validate_report(report: dict, schema: dict) -> None:
    """Validate a generated report against its JSON Schema."""

    validator = Draft202012Validator(
        schema,
        format_checker=FormatChecker(),
    )

    errors = sorted(
        validator.iter_errors(report),
        key=lambda error: list(error.path),
    )

    if errors:
        messages = [
            f"{list(error.path)}: {error.message}"
            for error in errors
        ]
        pytest.fail("Invalid conversion report:\n" + "\n".join(messages))


def test_report_summary(reporter: ConversionReporter) -> None:
    """Report summary must accurately reflect conversion records."""

    reporter.add("one.md", "success", "one.html")
    reporter.add("two.md", "failed", error="Invalid source")

    report = reporter.generate()

    assert report["summary"]["total"] == 2
    assert report["summary"]["successful"] == 1
    assert report["summary"]["failed"] == 1


def test_report_records(reporter: ConversionReporter) -> None:
    """Generated reports must preserve individual conversion records."""

    reporter.add("one.md", "success", "one.html")
    reporter.add("two.md", "failed", error="Invalid source")

    report = reporter.generate()

    assert len(report["records"]) == 2

    assert report["records"][0]["source"] == "one.md"
    assert report["records"][0]["status"] == "success"
    assert report["records"][0]["output"] == "one.html"
    assert report["records"][0]["error"] is None

    assert report["records"][1]["source"] == "two.md"
    assert report["records"][1]["status"] == "failed"
    assert report["records"][1]["output"] is None
    assert report["records"][1]["error"] == "Invalid source"


def test_report_schema_compliance(
    reporter: ConversionReporter,
    report_schema: dict,
) -> None:
    """Generated reports must satisfy the published report contract."""

    reporter.add("one.md", "success", "one.html")
    reporter.add("two.md", "failed", error="Invalid source")

    report = reporter.generate()

    validate_report(report, report_schema)


def test_report_save(
    reporter: ConversionReporter,
    tmp_path: Path,
) -> None:
    """Saved reports must contain valid JSON and preserve their records."""

    reporter.add("one.md", "success", "one.html")

    destination = reporter.save(tmp_path / "report.json")

    assert destination.exists()
    assert destination.is_file()

    saved = json.loads(
        destination.read_text(encoding="utf-8")
    )

    assert saved["records"][0]["status"] == "success"
    assert saved["records"][0]["source"] == "one.md"


def test_empty_report_summary(reporter: ConversionReporter) -> None:
    """An empty report must have zero summary counts."""

    report = reporter.generate()

    assert report["summary"]["total"] == 0
    assert report["summary"]["successful"] == 0
    assert report["summary"]["failed"] == 0


def test_report_summary_matches_record_count(
    reporter: ConversionReporter,
) -> None:
    """Summary total must equal the number of generated records."""

    reporter.add("one.md", "success", "one.html")
    reporter.add("two.md", "failed", error="Invalid source")

    report = reporter.generate()

    assert report["summary"]["total"] == len(report["records"])


def test_report_generation_is_json_serializable(
    reporter: ConversionReporter,
) -> None:
    """Generated reports must be JSON serializable."""

    reporter.add("one.md", "success", "one.html")

    report = reporter.generate()

    serialized = json.dumps(report, ensure_ascii=False)
    restored = json.loads(serialized)

    assert restored == report


def test_invalid_report_schema_rejected(
    reporter: ConversionReporter,
    report_schema: dict,
) -> None:
    """Reports with unsupported properties must fail schema validation."""

    reporter.add("one.md", "success", "one.html")

    report = reporter.generate()
    report["unexpected_property"] = "not permitted"

    validator = Draft202012Validator(
        report_schema,
        format_checker=FormatChecker(),
    )

    assert not validator.is_valid(report)


def test_saved_report_uses_utf8(
    reporter: ConversionReporter,
    tmp_path: Path,
) -> None:
    """Saved reports must preserve UTF-8 content."""

    reporter.add("document.md", "success", "document.html")

    destination = reporter.save(tmp_path / "report.json")

    content = destination.read_text(encoding="utf-8")

    assert json.loads(content)["records"][0]["source"] == "document.md"
