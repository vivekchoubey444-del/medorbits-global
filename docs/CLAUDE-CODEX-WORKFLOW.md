# Claude Code / Codex maintenance protocol

1. Start with `git status`, `npm run audit:repo`, `npm run verify:release`, and inspect the affected module.
2. Do not rewrite the repository or regenerate folders wholesale.
3. Work on one feature branch and one bounded domain per task.
4. Before editing, list files to change, dependencies, migration impact, security impact and rollback plan.
5. Never modify production secrets, Git history, payment status, roles, or migration history automatically.
6. Keep the API CommonJS package boundary under `api/`; keep root website module configuration unchanged unless a tested migration is approved.
7. Database changes require a new forward-only PostgreSQL migration. Do not edit an applied migration.
8. Add unit and integration tests for every new endpoint; verify ownership and role authorization.
9. Claude Code implements. Codex independently reviews the diff, tests and security assumptions. GitHub Actions is the final repeatable gate.
10. Production deployment requires a human approval, backup confirmation, migration review and rollback readiness.

Suggested review prompt: "Review this pull request only. Do not edit files. Identify authentication bypasses, IDOR, privilege escalation, SQL injection, secret leakage, payment/webhook replay, race conditions, migration hazards, missing tests and deployment risks. Cite exact files and lines; distinguish confirmed defects from questions."
