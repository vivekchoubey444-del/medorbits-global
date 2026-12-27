# MedOrbits Global — Testing Policy

## Authority

- `/pytest.ini` is the single repository-wide pytest configuration.
- `/python/tests/conftest.py` owns shared fixtures for `python/tests/`.
- Component-specific `conftest.py` files may define local fixtures only; they must not redefine repository-wide pytest settings.
- Do not add pytest configuration to nested `pyproject.toml` files.

## Supported test roots

- `tests/` — repository integrity tests.
- `python/tests/` — Python utility and integration tests.
The standalone `.automation/markdown-html/` component has its own `pyproject.toml` and test fixtures. Run it as a separate component job using its own project configuration. The `.medorbits-local-agent/tests/` test currently expects `.medorbits-local-agent/agent.py`, which is absent from this archive; repair that target before adding it to central test execution.

Add a new root to `/pytest.ini` only after confirming that it contains executable pytest tests, uses the central runtime policy, and has dependencies included in the development dependency set.

## Runtime and isolation

- Python requirement: `>=3.12`, matching the root project metadata.
- Tests must not modify production data or tracked source files.
- External network and service access must be opt-in and explicitly marked.
- Unit tests should use temporary directories and in-memory or disposable databases.
- SQLite fixtures do not substitute for integration tests against the production database engine.
- Never require an external AI API key for the default test suite.

## Commands

```bash
python -m pip install -r requirements-dev.txt
python -m pytest --collect-only
python -m pytest
python -m pytest -m unit
python -m pytest --cov --cov-report=term-missing --cov-report=xml
```

## CI policy

The canonical Python quality workflow must install the declared development dependencies, run pytest once, preserve the actual exit code, and fail the job when required tests fail. Reporting steps may use `if: always()` but must not convert a failed test result into a successful workflow.

## Known repository blockers from the supplied archive

- `tests/test_repository_integrity.py` expects `data/document-index.json` and `data/global-directory.json`; neither file exists in the supplied tree. Restore authoritative source data or revise the test to match the current data model. Do not generate placeholder production records merely to make CI green.
- `.medorbits-local-agent/tests/test_agent.py` expects `.medorbits-local-agent/agent.py`, while the supplied tree contains `Local-agent.py` and a `src/` implementation. Reconcile the test target with the intended entry point before enabling that component test in the root suite.
- The root `pyproject.toml` and `python/pyproject.toml` both describe package layouts whose declared `src` directories are absent. Resolve the Python package ownership/layout before relying on editable installs or package builds.
