"""Path security tests for MedOrbits Markdown-to-HTML automation."""

from pathlib import Path

import pytest

from markdown_html.exceptions import PathSecurityError
from markdown_html.paths import safe_relative_path


# =============================================================================
# SAFE PATH RESOLUTION
# =============================================================================


def test_safe_path(tmp_path):
    """A normal relative path must resolve inside the approved root."""

    result = safe_relative_path("document.md", tmp_path)

    assert result == tmp_path / "document.md"


def test_nested_safe_path(tmp_path):
    """Nested relative paths must remain inside the approved root."""

    result = safe_relative_path("guides/admission/document.md", tmp_path)

    assert result == tmp_path / "guides" / "admission" / "document.md"


def test_safe_path_with_path_object(tmp_path):
    """Path objects should be accepted as relative path inputs."""

    result = safe_relative_path(Path("document.md"), tmp_path)

    assert result == tmp_path / "document.md"


def test_safe_path_does_not_create_file_or_directory(tmp_path):
    """Path resolution must not create filesystem entries."""

    result = safe_relative_path("new-folder/document.md", tmp_path)

    assert result == tmp_path / "new-folder" / "document.md"
    assert not result.exists()
    assert not (tmp_path / "new-folder").exists()


# =============================================================================
# PATH TRAVERSAL PROTECTION
# =============================================================================


@pytest.mark.parametrize(
    "unsafe_path",
    [
        "../outside.md",
        "../../outside.md",
        "folder/../../../outside.md",
        "guides/../../outside.md",
        "../",
        "..",
    ],
)
def test_path_traversal_rejected(tmp_path, unsafe_path):
    """Parent-directory traversal must be rejected."""

    with pytest.raises(PathSecurityError):
        safe_relative_path(unsafe_path, tmp_path)


def test_absolute_path_rejected(tmp_path):
    """Absolute paths must not be accepted as relative input paths."""

    absolute_path = tmp_path.parent / "outside.md"

    with pytest.raises(PathSecurityError):
        safe_relative_path(absolute_path, tmp_path)


def test_absolute_posix_path_rejected(tmp_path):
    """POSIX absolute paths must be rejected."""

    with pytest.raises(PathSecurityError):
        safe_relative_path("/etc/passwd", tmp_path)


@pytest.mark.parametrize(
    "unsafe_path",
    [
        "",
        " ",
        ".",
        "./",
    ],
)
def test_empty_or_root_only_path_rejected(tmp_path, unsafe_path):
    """Empty or root-only paths must not resolve as file targets."""

    with pytest.raises(PathSecurityError):
        safe_relative_path(unsafe_path, tmp_path)


# =============================================================================
# INVALID INPUT PROTECTION
# =============================================================================


@pytest.mark.parametrize(
    "invalid_path",
    [
        None,
        123,
        1.5,
        [],
        {},
    ],
)
def test_invalid_path_input_rejected(tmp_path, invalid_path):
    """Unsupported path input types must raise PathSecurityError."""

    with pytest.raises(PathSecurityError):
        safe_relative_path(invalid_path, tmp_path)


# =============================================================================
# ROOT BOUNDARY PROTECTION
# =============================================================================


def test_resolved_path_remains_inside_root(tmp_path):
    """Resolved paths must remain within the configured root."""

    result = safe_relative_path("documents/guide.md", tmp_path)

    assert result.is_relative_to(tmp_path.resolve())


def test_symlink_escape_rejected(tmp_path):
    """A symlink pointing outside the root must not bypass path validation."""

    root = tmp_path / "root"
    outside = tmp_path / "outside"

    root.mkdir()
    outside.mkdir()

    outside_file = outside / "secret.md"
    outside_file.write_text("private content", encoding="utf-8")

    link = root / "external"

    try:
        link.symlink_to(outside, target_is_directory=True)
    except (NotImplementedError, OSError):
        pytest.skip("Symlink creation is not supported in this environment.")

    with pytest.raises(PathSecurityError):
        safe_relative_path("external/secret.md", root)


def test_symlink_inside_root_is_handled_consistently(tmp_path):
    """An internal symlink must follow the documented symlink policy."""

    root = tmp_path / "root"
    target = root / "documents"
    root.mkdir()
    target.mkdir()

    link = root / "docs"

    try:
        link.symlink_to(target, target_is_directory=True)
    except (NotImplementedError, OSError):
        pytest.skip("Symlink creation is not supported in this environment.")

    result = safe_relative_path("docs/guide.md", root)

    assert result.resolve().is_relative_to(root.resolve())


# =============================================================================
# ROOT VALIDATION
# =============================================================================


def test_missing_root_rejected(tmp_path):
    """A nonexistent root must be rejected if the API requires an existing root."""

    missing_root = tmp_path / "missing"

    with pytest.raises(PathSecurityError):
        safe_relative_path("document.md", missing_root)


def test_file_used_as_root_rejected(tmp_path):
    """A regular file must not be accepted as the path root."""

    root_file = tmp_path / "root.txt"
    root_file.write_text("not a directory", encoding="utf-8")

    with pytest.raises(PathSecurityError):
        safe_relative_path("document.md", root_file)
