"""Path security tests."""

import pytest

from markdown_html.exceptions import PathSecurityError
from markdown_html.paths import safe_relative_path


def test_safe_path(tmp_path):
    result = safe_relative_path("document.md", tmp_path)
    assert result == tmp_path / "document.md"


def test_path_traversal_rejected(tmp_path):
    with pytest.raises(PathSecurityError):
        safe_relative_path("../outside.md", tmp_path)
