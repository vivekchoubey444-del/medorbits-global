"""Conversion report tests."""

import json

from markdown_html.reporting import ConversionReporter


def test_report_summary(tmp_path):
    reporter = ConversionReporter()

    reporter.add("one.md", "success", "one.html")
    reporter.add("two.md", "failed", error="Invalid source")

    report = reporter.generate()

    assert report["summary"]["total"] == 2
    assert report["summary"]["successful"] == 1
    assert report["summary"]["failed"] == 1

    destination = reporter.save(tmp_path / "report.json")
    saved = json.loads(destination.read_text(encoding="utf-8"))

    assert saved["records"][0]["status"] == "success"
