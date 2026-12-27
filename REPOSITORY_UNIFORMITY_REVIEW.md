# MedOrbits Global — Repository Uniformity Review

## Scope

This review is based on the uploaded Git repository snapshot at commit
`9f2b9833`. It addresses Python test discovery and project-boundary consistency.
It is not a claim that the full repository test suite passes.

## Changes in this stage

1. Fixed invalid TOML syntax in the root `pyproject.toml`.
2. Made root `pyproject.toml` the single authority for root pytest settings.
3. Removed the duplicate root `pytest.ini`.
4. Limited root test discovery to the real shared suites: `tests/` and
   `python/tests/`.
5. Corrected the root pytest import path from the nonexistent `src/python`
   directory to `python/`.
6. Removed the nested pytest configuration from `python/pyproject.toml`;
   component-specific build and lint settings remain there.
7. Excluded standalone project directories from root test recursion.
8. Corrected root discovery in the Python test helpers so nested
   `python/package.json` files are not mistaken for the repository root.
9. Corrected HTTP-client tests to mock the imported `urlopen` symbol rather
   than patching the original `urllib.request` attribute after import.
10. Replaced stale integrity tests for nonexistent `data/document-index.json`
    and `data/global-directory.json` with checks against the actual canonical
    `data/manifest.json`, source registry, and verification-status registry.
11. Added `pythonpath = ["src"]` to the standalone Markdown–HTML project so its
    source package is discoverable when its dependencies are installed.
12. Added `TESTING.md` describing root and component test boundaries.

## Findings requiring a separate architecture decision

### 1. Root Python distribution layout is unresolved

The root package configuration still points setuptools, mypy, and Pyright at
`src/python/medorbits`, but the uploaded tree contains JavaScript application
code under `src/` and Python modules under `python/intigrations`,
`python/scripts`, and `python/tools`. The intended import package and distribution
boundary must be selected before changing package discovery or publishing a
wheel. The directory name `intigrations` may be a legacy spelling and must not
be renamed without checking imports and references.

### 2. Two projects currently claim the `medorbits` distribution name

The root project declares `medorbits` version `3.2.3`; `python/pyproject.toml`
declares `medorbits` version `2.0.0`. This is a packaging identity conflict.
Decide whether `python/` is a separately installable distribution. If yes, give
it a distinct distribution name and align its package discovery with the actual
source tree. If no, remove its duplicate project metadata after migrating any
needed settings. This stage does not guess that decision.

### 3. The hidden local-agent test is stale

`.medorbits-local-agent/tests/test_agent.py` documents and loads an `agent.py`
path that is not present at the documented location. The directory instead
contains `Local-agent.py` and source files under `src/integrations/`. Root pytest
discovery excludes this directory intentionally until the test is updated to
target the supported public entry point. Exclusion is not a passing result.

### 4. CI workflows overlap

The repository has several workflows that invoke pytest, including `ci.yml`,
`python-quality.yml`, `api-tests.yml`, `test-validation.yml`, and
`repository-maintenance.yml`, plus a reusable Python quality workflow. They have
different triggers and purposes. They should be mapped to one reusable test
workflow with explicit component inputs before any are deleted. This stage
does not remove them because doing so could remove required release, security,
or maintenance behavior.

### 5. Standalone component boundaries

`.automation/markdown-html/` has its own `pyproject.toml` and tests. It remains
a standalone test target. `local-agent/` also has its own project metadata.
Their tests should execute in component-specific CI jobs rather than being
collected accidentally by the root suite.

## Required next decisions

1. Confirm whether root Python distribution `medorbits` is intended to be
   installable, or whether root `pyproject.toml` is only a monorepo tool/dependency
   manifest.
2. Confirm whether `python/` is a standalone package or only a tooling directory.
3. Confirm the supported local-agent implementation directory and entry point.
4. Approve a CI workflow ownership map before consolidating workflows.

## Validation results in the extracted working copy

- Root and nested Python TOML files parse successfully.
- Root pytest collection: 371 tests collected.
- Root test suite: 370 passed, 1 skipped, 13 unittest subtests passed.
- Root test suite execution: completed successfully.
- Markdown–HTML component: source import path is corrected, but collection
  remains blocked in this environment because its declared runtime dependency
  `Markdown` is not installed. Install the component with `python -m pip install
  -e ".[dev]"` from `.automation/markdown-html/` before rerunning its tests.
- Full packaging, Ruff, MyPy, Pyright, Bandit, dependency audits, and all
  non-Python workflows have not been certified by this stage.

The skipped registry test explicitly reports that the production
`IntegrationRegistry` was not found and that its fallback implementation is
being tested. This skip must not be interpreted as production integration
coverage.
