# MedOrbits Global — Repository consistency audit

Audit basis: uploaded Git archive, commit `9f2b983304dc78893e339ca0cae8de8e8fb13643` (2026-12-27).

## Confirmed findings

1. Root `pyproject.toml` was invalid TOML: multiline inline table at `tool.setuptools.package-dir`. Corrected to a valid single-line inline table.
2. Pytest configuration was duplicated between root `pytest.ini`, root `pyproject.toml`, and `python/pyproject.toml`. Root `pytest.ini` is now the sole active pytest configuration; nested pytest sections were removed.
3. `python/tests/conftest.py` exposed `pytest_session_info` as a fixture name. Pytest treated it as an unknown hook and failed collection. Renamed to `session_info`.
4. The fixture manager declared Python >=3.10 while root project metadata requires >=3.12. Aligned the test suite policy to >=3.12.
5. Shared fixture discovery created `python/tests/fixtures/` as a side effect. Removed that directory-creation side effect.
6. `test_base.py` and `test_config.py` selected the nested `python/` component as project root because it contains its own `pyproject.toml` and `package.json`. Updated root discovery to prefer the monorepo `.github/workflows` marker.
7. Root test inventory was incomplete: root `pytest.ini` originally discovered only `python/tests`, omitting `tests/test_repository_integrity.py`. Root test discovery now includes both root `tests/` and `python/tests/`.
8. The Python quality workflow originally treated pytest as non-blocking, swallowed its exit code, and could report a successful workflow after test failure. The centralized pytest step now preserves failure status and writes reports.

## Validation performed

- Both root and nested `pyproject.toml` parse as valid TOML after the syntax correction.
- `python -m pytest --collect-only -q` discovers 371 tests without collection errors in the central root test paths.
- `python -m pytest -q python/tests/test_base.py python/tests/test_config.py` passes: 24 passed.
- Full suite is not certified. The root integrity suite fails because `data/document-index.json` is missing.
- The full `python/tests` run did not complete within the execution window; additional test failures/timeouts remain to be isolated.

## Required architecture decisions

### P0 — Python package ownership

The root project declares setuptools package discovery under `src/python`, but that directory and the declared `medorbits` package are absent. The nested `python/pyproject.toml` declares `python/src`, which is also absent. Do not keep two competing package definitions. Decide whether `python/` is a separately installable component or whether the repository root owns the Python distribution; then align one build manifest to the actual package tree.

### P0 — Test data contract

Restore the authoritative `data/document-index.json` and `data/global-directory.json` files, or update the integrity test to the current authoritative data files and schemas. Do not weaken the integrity check by silently skipping missing files.

### P1 — Local agent test target

The hidden local-agent test imports `.medorbits-local-agent/agent.py`, which is absent. The repository has `Local-agent.py` and `src/agent/`. Update the test to target the supported entry point and add it to the central test suite only after it collects cleanly.

### P1 — Workflow consolidation

There are 50 workflow YAML files. This is not itself proof of duplication, but Python tests are invoked by several workflows (`python-quality.yml`, `ci.yml`, `test-validation.yml`, and `api-tests.yml`). Keep one canonical Python quality workflow and call it from broader CI workflows as a reusable workflow. Preserve separate component workflows where they own independent runtimes, dependencies, or release gates.

### P1 — Dependency authority

Testing dependencies are declared in root `pyproject.toml`, root `requirements-dev.txt`, and nested `python/pyproject.toml`. Choose one authoritative development dependency manifest and generate/validate the others from it, or explicitly document that the nested component is independently versioned. Avoid manually maintaining overlapping ranges.

### P2 — Test organization

Keep the current test files until their ownership is understood. Then group the Python tests by responsibility (`unit/`, `integration/`, `contract/`, `security/`, `regression/`) and update test discovery and imports in the same change. Do not move tests solely for appearance.

## Files changed in this normalization pack

- `pytest.ini`
- `pyproject.toml`
- `python/pyproject.toml`
- `python/tests/conftest.py`
- `python/tests/test_base.py`
- `python/tests/test_config.py`
- `.github/workflows/python-quality.yml`
- `TESTING.md`
