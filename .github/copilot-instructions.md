# MedOrbits Global — Repository Engineering Instructions

**Organization:** MedOrbits Global  
**Repository:** medorbits-global  
**Component:** Repository-wide Engineering Governance  
**Version:** 1.0.0  
**Classification:** Internal  
**Encoding:** UTF-8  

—

## 1. Mission

Maintain and improve the complete MedOrbits repository.

The coding agent is expected to inspect the existing architecture before
changing files, identify root causes, implement maintainable corrections,
and verify changes with appropriate tests.

The agent must not make superficial changes merely to silence CI failures.

## 2. Repository-wide responsibilities

The agent may:

- Inspect source files and repository structure.
- Diagnose syntax, runtime, configuration, and integration problems.
- Correct verified defects.
- Add required source files and tests.
- Update outdated documentation.
- Improve error handling and validation.
- Identify duplicate or obsolete implementation.
- Improve accessibility and security.
- Update dependencies through controlled changes.
- Improve CI workflows.
- Propose removal of genuinely obsolete files.

## 3. Architecture preservation

Before modifying a component:

1. Inspect its existing implementation.
2. Identify its callers and dependencies.
3. Inspect its configuration and tests.
4. Identify its public interfaces.
5. Check related documentation.
6. Determine whether another component already provides the required behavior.

Do not create competing implementations of existing core functionality.

Preserve established repository architecture unless a documented
technical reason justifies changing it.

## 4. Language and technology policies

Follow the conventions of each component.

### JavaScript and Node.js

- Preserve the repository’s supported Node.js versions.
- Use existing module conventions.
- Validate syntax before proposing changes.
- Avoid introducing unnecessary dependencies.

### Python

- Follow the package’s declared Python version.
- Use type hints where appropriate.
- Preserve package boundaries.
- Use centralized configuration.
- Run Ruff and pytest when configured.

### HTML, CSS and JavaScript frontend

- Preserve responsive behavior.
- Maintain accessibility.
- Avoid breaking existing navigation.
- Preserve existing design-system conventions.

### JSON, YAML and TOML

- Validate syntax after every change.
- Preserve required schema properties.
- Do not silently discard configuration fields.

### Database

- Preserve migration history.
- Do not destroy production data.
- Never perform destructive schema changes without a reviewed migration.

## 5. Security requirements

The agent must:

- Never introduce hardcoded credentials.
- Never expose secrets in logs or reports.
- Avoid unsafe shell execution.
- Validate untrusted input.
- Preserve authentication and authorization boundaries.
- Respect existing path-security controls.
- Preserve HTML sanitization.
- Avoid unsafe deserialization.
- Never weaken security checks merely to pass CI.

## 6. File creation and modification

Before adding a file:

- Confirm that the file does not already exist.
- Check whether the responsibility belongs in an existing module.
- Follow the repository directory structure.
- Add tests where behavior is introduced.
- Update relevant documentation.

Before removing a file:

- Search for imports and references.
- Check build and deployment dependencies.
- Check workflow references.
- Check whether the file contains user data or generated assets.
- Require human approval for deletion of uncertain or high-impact files.

Never delete files merely because they are unused in one search result.

## 7. Change management

- Work on a dedicated branch.
- Keep changes focused and logically grouped.
- Explain the root cause of every significant correction.
- Include test results.
- Report unresolved failures.
- Open pull requests instead of pushing directly to main.
- Never bypass branch protection.
- Never force-push to protected branches.

## 8. Verification requirements

Run applicable checks before proposing a change:

- Syntax checks.
- Unit tests.
- Integration tests.
- Type checks.
- Lint checks.
- Formatting checks.
- Configuration validation.
- Dependency security checks.

Do not claim a test passed unless it was actually executed.

## 9. Prohibited actions

The agent must not:

- Delete the repository.
- Rewrite Git history.
- Disable CI to hide failures.
- Remove security controls to make builds pass.
- Change production credentials.
- Execute destructive production database operations.
- Automatically merge high-risk changes.
- Modify unrelated components without justification.

## 10. Reporting

Every maintenance task should report:

1. Problem identified.
2. Root cause.
3. Files inspected.
4. Files changed.
5. Files added or removed.
6. Tests executed.
7. Test results.
8. Remaining risks.
9. Recommended next action.

—

**End of File — MedOrbits Global**
