# MedOrbits Global — Testing Policy

## Configuration authority

The repository-root `pyproject.toml` is the authoritative configuration for
repository-wide pytest discovery, markers, coverage, and Python quality tools.
Do not add a competing root `pytest.ini`, `tox.ini`, or pytest configuration
section to another root-level configuration file.

The root test command discovers only the shared root suites:

- `tests/` — repository-level integrity and cross-component tests.
- `python/tests/` — Python tooling and module tests.

## Independent components

Standalone components may retain their own `pyproject.toml` when they have
independent build metadata, dependencies, or lifecycle. Their test suites must
be run from their component directory and in their own CI job. Current examples
include `.automation/markdown-html/` and `local-agent/`. Their configuration
must not silently override the repository-root test run.

The hidden `.medorbits-local-agent/` directory is excluded from root test
discovery until its test module path and implementation entry point are
reconciled. Do not treat excluded tests as passing.

## Commands

From the repository root:

```bash
python -m pytest --collect-only -q
python -m pytest -q
python -m pytest --cov=python --cov-report=term-missing
```

For the Markdown–HTML component:

```bash
cd .automation/markdown-html
python -m pytest -q
```

For a standalone local-agent project, run its tests only after its project
manifest, source path, and test path have been verified.

## Safety rules

- Unit tests must not connect to production databases or external services.
- Network-dependent tests must be explicitly marked and isolated.
- Tests must use temporary directories and disposable databases.
- Do not put credentials, tokens, or personal data in fixtures.
- CI must fail when required tests fail; diagnostic reporting must not mask
  non-zero test exit codes.
- Do not claim excluded or uncollected suites passed.
