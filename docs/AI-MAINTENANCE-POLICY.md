# AI-assisted repository maintenance policy

Claude Code, Codex or another coding agent must follow this policy.

1. Start with read-only discovery. Never edit files before producing a file inventory and baseline test report.
2. Work on a dedicated branch. Never work directly on `main` or production branches.
3. Make one bounded change per pull request. Preserve existing features unless a migration plan explicitly replaces them.
4. Never read, print, copy, commit or regenerate real `.env` files. Use `.env.example` templates only.
5. Never modify production credentials, payment secrets, database contents or hosting settings. Ask the operator to rotate or configure secrets through the hosting dashboard.
6. Never delete files, migrations, routes, tests or workflows based only on duplicate names. Prove there are no imports, links, runtime consumers or historical data dependencies.
7. Never rewrite applied database migrations. Add a new forward migration and test both fresh-install and upgrade paths.
8. Never change payment amounts, service catalogue entries, refund states or entitlements without explicit business approval.
9. Do not disable, skip, weaken or rewrite failing tests merely to obtain a green build. Report failures and their causes.
10. Before applying a repair, create a backup and show the exact diff. For risky changes, require explicit human approval.
11. Run syntax, lint, unit, integration, security and build checks relevant to the changed area. Record commands and results.
12. Production deployment requires a reviewed pull request, successful CI, a tested migration plan, backup confirmation and human approval.
13. After deployment, run health/readiness and smoke tests. If they fail, stop rollout and follow the documented rollback plan.
14. Never claim that an unexecuted test, migration, deployment or external provider integration has succeeded.

## Required PR summary

Every AI-generated PR must list: purpose, files changed, database impact, security impact, tests run, tests not run, rollback procedure and remaining risks.
