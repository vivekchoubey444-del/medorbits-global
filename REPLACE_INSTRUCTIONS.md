# MedOrbits Global — Full Replacement Files (Stage 2)

This package contains the complete contents of every file changed or added by
Stage 2. It is intended to be copied into the root of the existing repository,
preserving the directory structure.

## Before replacing

1. Commit or back up your current repository.
2. Extract this ZIP.
3. Copy the extracted contents into the MedOrbits repository root, allowing
   replacement of files with the same relative paths.
4. Delete the old root `pytest.ini`. It is intentionally removed because the
   root `pyproject.toml` is now the single authority for root pytest settings.

## Files included

- `.automation/markdown-html/pyproject.toml`
- `pyproject.toml`
- `python/pyproject.toml`
- `python/tests/conftest.py`
- `python/tests/test_base.py`
- `python/tests/test_config.py`
- `python/tests/test_http_client.py`
- `python/tests/test_suite_runner.py`
- `tests/test_repository_integrity.py`
- `TESTING.md` (new)
- `REPOSITORY_UNIFORMITY_REVIEW.md` (new)

## Validate after copying

```bash
git diff --check
python -m pytest --collect-only -q
python -m pytest -q
```

The Stage 2 validation on the extracted working copy reported 370 passed,
1 skipped, and 13 unittest subtests passed. The skip is documented in
`REPOSITORY_UNIFORMITY_REVIEW.md`. This does not certify standalone component
suites or the complete JavaScript/production application.

## Important

This is a set of complete replacement files, not a complete repository backup.
It does not include deletions of unrelated files or any unmodified files.
