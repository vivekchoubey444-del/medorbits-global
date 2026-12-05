
# Applying the MedOrbits Repair Patch

This archive contains **changed files only**. It is not a complete MedOrbits repository and must be applied to an existing working copy.

## 1. Prepare the repository

Before applying the patch:

1. Open the correct MedOrbits repository.
2. Confirm that you are on the intended Git branch.
3. Check the current working-tree status.
4. Create a backup or a dedicated repair branch.

Run:

```bash
git rev-parse —show-toplevel
git branch —show-current
git status —short —branch
```

To create a dedicated branch:

```bash
git switch -c repair/medorbits-patch
```

If you have uncommitted work, preserve it before switching branches.

## 2. Extract the repair archive

Extract the ZIP into the repository root, preserving its directory structure.

Before extraction:

- Inspect the archive’s file list.
- Confirm that its paths are relative to the repository root.
- Check for unexpected absolute paths or `..` path traversal entries.
- Identify files that already exist and may be overwritten.

Do not extract the archive into a nested directory unless its structure specifically requires it.

**Important:** This is a changed-files-only archive. Files not included in the archive must remain untouched.

## 3. Protect environment configuration

The `.env` file is intentionally excluded.

- Do not replace or delete your existing `.env`.
- Do not commit secrets or credentials.
- Keep production and staging credentials separate.
- Confirm that `.env` remains excluded by `.gitignore`.
- Review tracked files for accidentally committed secrets.

Check:

```bash
git check-ignore .env
git status —short
```

If `.env` is already tracked, `.gitignore` alone will not remove it from Git tracking. Investigate before changing repository history.

## 4. Review the patch

After extraction, inspect the complete change set:

```bash
git status —short
git diff —stat
git diff —check
git diff
```

Review newly added files separately:

```bash
git ls-files —others —exclude-standard
```

Check for:

- Unexpected file deletions or replacements.
- Changes to package scripts and dependencies.
- Changes to application entry points.
- Changes to database configuration or migrations.
- Changes to authentication and authorization.
- Changes to payment processing.
- Changes to document upload and storage.
- Changes to GitHub Actions workflows.
- Unexpected credentials, tokens or private configuration.
- Files that should have been included but are missing.

Do not commit until the changes are understood and approved.

## 5. Install declared development dependencies

Use the repository’s declared dependency configuration.

If a valid `package-lock.json` is present and synchronized with `package.json`:

```bash
npm ci
```

Otherwise, review the dependency changes before using:

```bash
npm install
```

Do not use `npm audit fix —force` as an automatic repair step. Review breaking dependency changes separately.

## 6. Run strict validation

Run:

```bash
npm run check:strict
```

If the command fails:

1. Read the complete error output.
2. Identify the failing validation stage.
3. Correct the underlying issue.
4. Rerun the relevant checks.
5. Rerun the complete strict gate.

Do not mark the patch as fully validated while required checks remain blocked.

If Ruff is required by the strict gate, make sure it is installed in the approved development environment before running the gate.

## 7. Review and commit

When all required checks have passed and the diff is approved:

```bash
git diff —check
git status —short
git diff
```

Stage only reviewed files:

```bash
git add path/to/reviewed-file
```

Repeat for each approved file, then inspect the staged changes:

```bash
git diff —cached —check
git diff —cached —stat
git diff —cached
```

Commit only after final review:

```bash
git commit -m “fix: apply MedOrbits repository repair patch”
```

## 8. Post-application verification

After committing:

```bash
git status —short —branch
git log -1 —oneline
npm run check:strict
```

Confirm that:

- The working tree is clean, except for intentionally retained local files.
- The expected repair changes are present.
- No environment secrets were added.
- The strict quality gate passes.
- The commit is on the intended branch.

## 9. Important limitations

- This archive is not a complete repository.
- It does not include `.env`.
- It does not include Git metadata or repository history.
- Applying the archive does not automatically install dependencies.
- Applying the archive does not automatically run migrations.
- Applying the archive does not deploy the application.
- Validation results from an extracted copy do not automatically validate the current working branch.

**Final instruction:** Preserve your existing repository, inspect every change, complete the strict validation gate and commit only the reviewed repair files.
