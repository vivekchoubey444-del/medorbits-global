"""Markdown conversion orchestration."""

import os
import tempfile
from pathlib import Path

from markdown_html.exceptions import (
    ConversionError,
    OutputExistsError,
)
from markdown_html.metadata import extract_metadata
from markdown_html.paths import validate_destination, validate_source
from markdown_html.renderer import HTMLRenderer
from markdown_html.validator import validate_html, validate_markdown


class MarkdownConverter:
    def __init__(
        self,
        config: dict,
        template_path: Path | None = None
    ):
        self.config = config
        self.renderer = HTMLRenderer(config, template_path)

    def convert(
        self,
        source: str | Path,
        input_root: str | Path,
        output_root: str | Path,
        overwrite: bool | None = None
    ) -> Path:
        settings = self.config
        input_settings = settings["input"]
        output_settings = settings["output"]

        source_path = validate_source(
            source,
            input_root,
            tuple(input_settings["extensions"])
        )

        content = validate_markdown(
            source_path,
            input_settings["maximum_file_size_mb"]
        )

        relative = source_path.relative_to(Path(input_root).resolve())

        destination = (
            Path(output_root).resolve()
            / relative.with_suffix(output_settings["extension"])
        )

        destination = validate_destination(destination, output_root)

        allow_overwrite = (
            output_settings["overwrite"]
            if overwrite is None
            else overwrite
        )

        if destination.exists() and not allow_overwrite:
            raise OutputExistsError(
                f"Output already exists: {destination}"
            )

        metadata = extract_metadata(content)

        try:
            html_content = self.renderer.render(content, metadata)
            validate_html(html_content)

            destination.parent.mkdir(parents=True, exist_ok=True)

            if destination.exists() and not allow_overwrite:
                raise OutputExistsError(
                    f"Output already exists: {destination}"
                )

            if output_settings["atomic_write"]:
                fd, temporary_name = tempfile.mkstemp(
                    prefix=".medorbits-",
                    suffix=".tmp",
                    dir=destination.parent
                )

                try:
                    with os.fdopen(fd, "w", encoding="utf-8") as handle:
                        handle.write(html_content)
                        handle.flush()
                        os.fsync(handle.fileno())

                    if destination.exists() and not allow_overwrite:
                        raise OutputExistsError(
                            f"Output already exists: {destination}"
                        )

                    os.replace(temporary_name, destination)

                except Exception:
                    Path(temporary_name).unlink(missing_ok=True)
                    raise
            else:
                if destination.exists() and not allow_overwrite:
                    raise OutputExistsError(
                        f"Output already exists: {destination}"
                    )
                destination.write_text(html_content, encoding="utf-8")

            return destination

        except OutputExistsError:
            raise
        except Exception as exc:
            raise ConversionError(
                f"Conversion failed for {source_path}: {exc}"
            ) from exc
