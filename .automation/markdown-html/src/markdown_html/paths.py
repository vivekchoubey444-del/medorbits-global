"""Filesystem containment and safe path handling."""

from pathlib import Path

from markdown_html.exceptions import PathSecurityError


def safe_relative_path(
    candidate: str | Path,
    root: str | Path
) -> Path:
    root_path = Path(root).resolve()
    candidate_path = Path(candidate)

    if candidate_path.is_absolute():
        resolved = candidate_path.resolve()
    else:
        resolved = (root_path / candidate_path).resolve()

    try:
        resolved.relative_to(root_path)
    except ValueError as exc:
        raise PathSecurityError(
            f"Path escapes approved directory: {candidate}"
        ) from exc

    return resolved


def validate_source(
    source: str | Path,
    root: str | Path,
    extensions: tuple[str, ...] = (".md", ".markdown")
) -> Path:
    source_path = safe_relative_path(source, root)

    if source_path.is_symlink():
        raise PathSecurityError("Symbolic-link source is not permitted.")

    if not source_path.is_file():
        raise PathSecurityError("Source is not a regular file.")

    if source_path.suffix.lower() not in extensions:
        raise PathSecurityError("Unsupported Markdown extension.")

    return source_path


def validate_destination(
    destination: str | Path,
    root: str | Path
) -> Path:
    destination_path = safe_relative_path(destination, root)

    current = destination_path
    while current != Path(root).resolve():
        if current.is_symlink():
            raise PathSecurityError(
                "Symbolic links in destination path are prohibited."
            )
        current = current.parent

    return destination_path
