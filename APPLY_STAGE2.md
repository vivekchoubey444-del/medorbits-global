# Apply MedOrbits Stage 2 Uniformity Patch

This is a repository-relative patch. It does not contain the full repository.

## Apply

1. Make a backup or commit your current working tree.
2. Copy `medorbits-stage2.patch` into the MedOrbits repository root.
3. Run:

   ```bash
   git apply --check medorbits-stage2.patch
   git apply medorbits-stage2.patch
   ```

4. Validate:

   ```bash
   python -m pytest --collect-only -q
   python -m pytest -q
   ```

5. Review and commit the changes:

   ```bash
   git status --short
   git diff --check
   git diff
   ```

## What it changes

- Root `pyproject.toml` becomes the sole root pytest configuration.
- Removes duplicate root `pytest.ini`.
- Fixes root TOML syntax and root Python import paths.
- Removes duplicate pytest settings from `python/pyproject.toml`.
- Fixes Python test root discovery and HTTP mock patch targets.
- Updates stale repository integrity tests to validate the actual data registry files.
- Adds `TESTING.md` and `REPOSITORY_UNIFORMITY_REVIEW.md`.
- Adds the missing `src` import path to the standalone Markdown–HTML component.

## Verified in the extracted working copy

Root suite: 370 passed, 1 skipped, 13 unittest subtests passed.

The skipped test reports that the production IntegrationRegistry was not found.
The standalone Markdown–HTML suite still requires its declared dependencies to be
installed before it can be validated.

This patch does not consolidate all GitHub Actions workflows or resolve the root
Python distribution packaging identity. Those require a separate architecture
approval and CI workflow ownership map.
