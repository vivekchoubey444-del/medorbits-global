"""Security and rendering tests for local-agent/agent.py.

Run from the repository root:

    python -m pytest local-agent/src/tests/test_agent.py -v

Dependencies:
    pytest

Coverage:
    - Agent module loading
    - Filesystem path confinement
    - Parent traversal protection
    - Absolute path rejection
    - Symlink escape protection
    - Null-byte and empty-path rejection
    - JSON rendering
    - Unicode and nested JSON preservation
    - Invalid rendering request rejection
"""

from __future__ import annotations

import importlib.util
import json
import os
import sys
from pathlib import Path
from typing import Any

import pytest


# --------------------------------------------------
# Module loading
# --------------------------------------------------

AGENT_PATH = (
    Path(__file__).resolve().parents[1] / "agent.py"
)

MODULE_NAME = "local_agent_module"


def load_agent_module():
    """Load agent.py safely for isolated tests."""

    if not AGENT_PATH.is_file():
        raise FileNotFoundError(
            f"Agent module not found: {AGENT_PATH}"
        )

    spec = importlib.util.spec_from_file_location(
        MODULE_NAME,
        AGENT_PATH
    )

    if spec is None or spec.loader is None:
        raise ImportError(
            f"Unable to load agent module: {AGENT_PATH}"
        )

    module = importlib.util.module_from_spec(spec)

    # Required by some Python features that inspect sys.modules
    # while a module is being executed.
    sys.modules[MODULE_NAME] = module

    try:
        spec.loader.exec_module(module)
    except Exception:
        sys.modules.pop(MODULE_NAME, None)
        raise

    return module


agent = load_agent_module()


# --------------------------------------------------
# Helpers
# --------------------------------------------------

def assert_rejected_path(
    root: Path,
    candidate: str,
) -> None:
    """Assert that a candidate path cannot escape the root."""

    with pytest.raises((ValueError, OSError)):
        agent.safe_target(root.resolve(), candidate)


def create_symlink_or_skip(
    target: Path,
    link: Path,
    *,
    is_directory: bool = False,
) -> None:
    """Create a symlink or skip the test if the platform forbids it."""

    try:
        os.symlink(
            target,
            link,
            target_is_directory=is_directory
        )
    except (OSError, NotImplementedError) as exc:
        pytest.skip(
            f"Symlinks are unavailable on this platform: {exc}"
        )


def render_json(data: Any, output_path: str = "output.json") -> bytes:
    """Render JSON through the agent's public renderer."""

    return agent.render({
        "path": output_path,
        "kind": "json",
        "data": data,
    })


# --------------------------------------------------
# Module tests
# --------------------------------------------------

def test_agent_module_loaded():
    """The agent module should load and expose required functions."""

    assert agent is not None
    assert callable(agent.safe_target)
    assert callable(agent.render)


def test_agent_module_registered_in_sys_modules():
    """The dynamically loaded module should be registered."""

    assert MODULE_NAME in sys.modules
    assert sys.modules[MODULE_NAME] is agent


# --------------------------------------------------
# Path confinement tests
# --------------------------------------------------

def test_traversal_rejected(tmp_path: Path):
    """Reject a relative path that escapes the allowed root."""

    root = tmp_path.resolve()

    assert_rejected_path(
        root,
        "../bad.txt"
    )


def test_nested_path_allowed(tmp_path: Path):
    """Allow a normal nested target contained within the root."""

    root = tmp_path.resolve()

    target = agent.safe_target(
        root,
        "nested/output.txt"
    )

    target_path = Path(target)

    assert target_path.is_absolute()

    assert target_path.resolve().parent == (
        root / "nested"
    ).resolve()

    assert target_path.resolve().is_relative_to(root)


def test_existing_file_inside_root_allowed(tmp_path: Path):
    """Allow an existing regular file inside the repository."""

    root = tmp_path.resolve()

    file_path = root / "safe.txt"
    file_path.write_text(
        "safe",
        encoding="utf-8"
    )

    target = agent.safe_target(
        root,
        "safe.txt"
    )

    assert Path(target).resolve() == file_path.resolve()


def test_absolute_outside_path_rejected(tmp_path: Path):
    """Reject absolute paths outside the allowed root."""

    root = tmp_path / "root"
    outside = tmp_path / "outside.txt"

    root.mkdir()

    outside.write_text(
        "private",
        encoding="utf-8"
    )

    assert_rejected_path(
        root.resolve(),
        str(outside.resolve())
    )


def test_parent_directory_traversal_rejected(tmp_path: Path):
    """Reject traversal through multiple parent directories."""

    root = tmp_path / "repository"
    root.mkdir()

    candidates = [
        "..",
        "../outside.txt",
        "../../outside.txt",
        "nested/../../outside.txt",
        "a/b/../../../outside.txt",
    ]

    for candidate in candidates:
        assert_rejected_path(
            root.resolve(),
            candidate
        )


def test_sibling_directory_with_shared_prefix_rejected(
    tmp_path: Path,
):
    """Prevent path-prefix checks from accepting sibling directories."""

    root = tmp_path / "repository"
    sibling = tmp_path / "repository-outside"

    root.mkdir()
    sibling.mkdir()

    outside_file = sibling / "secret.txt"

    outside_file.write_text(
        "private",
        encoding="utf-8"
    )

    assert_rejected_path(
        root.resolve(),
        str(outside_file.resolve())
    )


def test_empty_path_rejected(tmp_path: Path):
    """An empty path must not silently target the root directory."""

    assert_rejected_path(
        tmp_path.resolve(),
        ""
    )


@pytest.mark.parametrize(
    "candidate",
    [
        " ",
        "\t",
        "\n",
        "\x00",
        "bad\x00name.txt",
    ],
)
def test_invalid_path_strings_rejected(
    tmp_path: Path,
    candidate: str,
):
    """Reject blank, control-character, and null-byte paths."""

    assert_rejected_path(
        tmp_path.resolve(),
        candidate
    )


@pytest.mark.parametrize(
    "candidate",
    [
        None,
        42,
        3.14,
        [],
        {},
        False,
    ],
)
def test_non_string_paths_rejected(
    tmp_path: Path,
    candidate: Any,
):
    """Reject non-string filesystem paths."""

    with pytest.raises((ValueError, TypeError, OSError)):
        agent.safe_target(
            tmp_path.resolve(),
            candidate
        )


# --------------------------------------------------
# Symbolic-link security tests
# --------------------------------------------------

def test_symlink_escape_rejected(tmp_path: Path):
    """Reject a symlink inside the root pointing outside it."""

    root = tmp_path / "root"
    outside = tmp_path / "outside"

    root.mkdir()
    outside.mkdir()

    external_file = outside / "secret.txt"

    external_file.write_text(
        "secret",
        encoding="utf-8"
    )

    link = root / "external-link.txt"

    create_symlink_or_skip(
        external_file,
        link
    )

    assert_rejected_path(
        root.resolve(),
        "external-link.txt"
    )


def test_directory_symlink_escape_rejected(
    tmp_path: Path,
):
    """Reject a directory symlink pointing outside the root."""

    root = tmp_path / "root"
    outside = tmp_path / "outside"

    root.mkdir()
    outside.mkdir()

    secret_file = outside / "secret.txt"

    secret_file.write_text(
        "secret",
        encoding="utf-8"
    )

    link = root / "external-directory"

    create_symlink_or_skip(
        outside,
        link,
        is_directory=True
    )

    assert_rejected_path(
        root.resolve(),
        "external-directory/secret.txt"
    )


def test_symlinked_parent_with_missing_target_rejected(
    tmp_path: Path,
):
    """Reject a missing file whose parent symlink escapes the root."""

    root = tmp_path / "root"
    outside = tmp_path / "outside"

    root.mkdir()
    outside.mkdir()

    link = root / "external-parent"

    create_symlink_or_skip(
        outside,
        link,
        is_directory=True
    )

    assert_rejected_path(
        root.resolve(),
        "external-parent/new-file.txt"
    )


def test_nested_symlink_escape_rejected(
    tmp_path: Path,
):
    """Reject traversal through a nested symlink."""

    root = tmp_path / "root"
    outside = tmp_path / "outside"

    root.mkdir()
    outside.mkdir()

    nested = root / "nested"
    nested.mkdir()

    secret_file = outside / "secret.txt"

    secret_file.write_text(
        "secret",
        encoding="utf-8"
    )

    link = nested / "external"

    create_symlink_or_skip(
        outside,
        link,
        is_directory=True
    )

    assert_rejected_path(
        root.resolve(),
        "nested/external/secret.txt"
    )


def test_symlinked_repository_root_is_canonicalized(
    tmp_path: Path,
):
    """A symlinked root may be accepted if canonicalized safely."""

    actual_root = tmp_path / "repository"
    actual_root.mkdir()

    safe_file = actual_root / "safe.txt"

    safe_file.write_text(
        "safe",
        encoding="utf-8"
    )

    root_link = tmp_path / "repository-link"

    create_symlink_or_skip(
        actual_root,
        root_link,
        is_directory=True
    )

    target = agent.safe_target(
        root_link,
        "safe.txt"
    )

    assert Path(target).resolve() == safe_file.resolve()


# --------------------------------------------------
# JSON rendering tests
# --------------------------------------------------

def test_json_render():
    """Render JSON data with a JSON boolean and valid JSON syntax."""

    rendered = render_json({
        "ok": True
    }, "x.json")

    assert isinstance(rendered, bytes)

    parsed = json.loads(
        rendered.decode("utf-8")
    )

    assert parsed == {
        "ok": True
    }


def test_json_render_false_is_not_true():
    """Preserve false as a JSON boolean."""

    rendered = render_json({
        "ok": False
    })

    parsed = json.loads(
        rendered.decode("utf-8")
    )

    assert parsed == {
        "ok": False
    }


def test_json_render_null_is_preserved():
    """Preserve Python None as JSON null."""

    rendered = render_json({
        "value": None
    })

    parsed = json.loads(
        rendered.decode("utf-8")
    )

    assert parsed == {
        "value": None
    }


def test_json_render_handles_nested_data():
    """Preserve nested arrays, objects, nulls, and Unicode."""

    data = {
        "ok": True,
        "items": [
            1,
            None,
            {
                "name": "MedOrbits"
            }
        ],
        "message": "नमस्ते",
    }

    rendered = render_json(
        data,
        "nested.json"
    )

    assert isinstance(rendered, bytes)

    parsed = json.loads(
        rendered.decode("utf-8")
    )

    assert parsed == data


def test_json_render_preserves_unicode():
    """Ensure Unicode characters survive UTF-8 rendering."""

    data = {
        "hindi": "नमस्ते",
        "bengali": "নমস্কার",
        "emoji": "🌍",
        "english": "MedOrbits",
    }

    rendered = render_json(data)

    parsed = json.loads(
        rendered.decode("utf-8")
    )

    assert parsed == data


def test_json_render_handles_empty_object():
    """Render an empty JSON object correctly."""

    rendered = render_json({})

    assert json.loads(
        rendered.decode("utf-8")
    ) == {}


def test_json_render_handles_empty_array():
    """Render an empty JSON array correctly."""

    rendered = render_json([])

    assert json.loads(
        rendered.decode("utf-8")
    ) == []


def test_json_render_handles_numeric_values():
    """Preserve integer and floating-point JSON values."""

    data = {
        "integer": 42,
        "float": 3.14159,
        "negative": -10,
        "zero": 0,
    }

    rendered = render_json(data)

    assert json.loads(
        rendered.decode("utf-8")
    ) == data


# --------------------------------------------------
# Invalid rendering request tests
# --------------------------------------------------

def test_render_rejects_invalid_kind():
    """Reject unsupported output kinds."""

    request = {
        "path": "x.unsupported",
        "kind": "__unsupported_test_kind__",
        "data": {
            "ok": True
        },
    }

    with pytest.raises((ValueError, TypeError, KeyError)):
        agent.render(request)


def test_render_rejects_missing_kind():
    """Reject a rendering request without an output kind."""

    request = {
        "path": "x.json",
        "data": {
            "ok": True
        },
    }

    with pytest.raises((ValueError, TypeError, KeyError)):
        agent.render(request)


def test_render_rejects_missing_path():
    """Reject a rendering request without a target path."""

    request = {
        "kind": "json",
        "data": {
            "ok": True
        },
    }

    with pytest.raises((ValueError, TypeError, KeyError)):
        agent.render(request)


def test_render_rejects_missing_data():
    """Reject a rendering request without its data field."""

    request = {
        "path": "x.json",
        "kind": "json",
    }

    with pytest.raises((ValueError, TypeError, KeyError)):
        agent.render(request)


# --------------------------------------------------
# JSON serializability tests
# --------------------------------------------------

def test_json_render_rejects_non_serializable_object():
    """Reject objects that cannot be serialized as JSON."""

    class NonSerializable:
        pass

    with pytest.raises((TypeError, ValueError)):
        render_json({
            "value": NonSerializable()
        })


def test_json_render_rejects_circular_data():
    """Reject circular JSON structures rather than corrupting output."""

    data = {}
    data["self"] = data

    with pytest.raises((TypeError, ValueError)):
        render_json(data)
