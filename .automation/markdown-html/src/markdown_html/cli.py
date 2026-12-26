"""Command-line interface for Markdown conversion."""

import argparse
import logging
import sys
from pathlib import Path

from markdown_html.config import load_config
from markdown_html.converter import MarkdownConverter
from markdown_html.exceptions import MarkdownHTMLError
from markdown_html.reporting import ConversionReporter


def build_parser():
    parser = argparse.ArgumentParser(
        prog="medorbits-mdhtml",
        description="Convert Markdown documents into HTML."
    )

    parser.add_argument("--config", default="config/markdown-html.json")
    parser.add_argument("--source", help="Individual Markdown file.")
    parser.add_argument("--input", help="Input directory.")
    parser.add_argument("--output", help="Output directory.")
    parser.add_argument("--overwrite", action="store_true")
    parser.add_argument("--report", help="Custom JSON report path.")

    return parser


def main():
    args = build_parser().parse_args()

    try:
        config = load_config(args.config)

        base = Path.cwd()
        input_root = Path(args.input or config["input"]["directory"])
        output_root = Path(args.output or config["output"]["directory"])

        if not input_root.is_absolute():
            input_root = base / input_root

        if not output_root.is_absolute():
            output_root = base / output_root

        log_settings = config["logging"]

        if log_settings["enabled"]:
            log_directory = Path(log_settings["directory"])
            if not log_directory.is_absolute():
                log_directory = base / log_directory

            log_directory.mkdir(parents=True, exist_ok=True)

            logging.basicConfig(
                filename=log_directory / "markdown-html.log",
                level=getattr(logging, log_settings["level"]),
                format="%(asctime)s %(levelname)s %(message)s"
            )

        converter = MarkdownConverter(config)
        reporter = ConversionReporter()

        if args.source:
            sources = [Path(args.source)]
        else:
            pattern = "**/*" if config["input"]["recursive"] else "*"
            sources = sorted(
                path for path in input_root.glob(pattern)
                if path.is_file()
                and path.suffix.lower() in config["input"]["extensions"]
            )

        if not sources:
            print("No Markdown documents found.")
            return 1

        for source in sources:
            try:
                result = converter.convert(
                    source,
                    input_root,
                    output_root,
                    overwrite=True if args.overwrite else None
                )

                reporter.add(
                    str(source),
                    "success",
                    str(result)
                )

                print(f"SUCCESS: {source} -> {result}")

            except (MarkdownHTMLError, OSError) as exc:
                reporter.add(
                    str(source),
                    "failed",
                    error=str(exc)
                )

                logging.exception("Conversion failed: %s", source)
                print(f"FAILED: {source}: {exc}", file=sys.stderr)

        report_settings = config["reporting"]

        if report_settings["enabled"]:
            report_path = Path(
                args.report
                or (
                    Path(report_settings["directory"])
                    / report_settings["filename"]
                )
            )

            if not report_path.is_absolute():
                report_path = base / report_path

            reporter.save(report_path)
            print(f"REPORT: {report_path}")

        summary = reporter.generate()["summary"]
        print(
            f"Total: {summary['total']} | "
            f"Successful: {summary['successful']} | "
            f"Failed: {summary['failed']}"
        )

        return 0 if summary["failed"] == 0 else 1

    except (MarkdownHTMLError, OSError) as exc:
        print(f"FATAL: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
