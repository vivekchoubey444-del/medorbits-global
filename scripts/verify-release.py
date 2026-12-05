#!/usr/bin/env python3
"""Release gate: checks required security and architecture files exist."""

from pathlib import Path
import sys

R = Path(__file__).resolve().parents[1]
required = [
    ".env.example",
    "api/.env.example",
    "api/package.json",
    "api/services/database.js",
    "api/routes/auth.js",
    "api/routes/payments.js",
    "database/postgresql/migrations/001_identity_payments.sql",
    "database/postgresql/migrations/002_password_reset_tokens.sql",
    "docs/SECURITY-BASELINE.md",
    "docs/DATABASE-DECISION.md",
]
missing = [x for x in required if not (R / x).is_file()]
if (R / ".env").exists():
    missing.append(".env must not exist in release archive")
if missing:
    print("Release verification failed:\n" + "\n".join("- " + x for x in missing))
    sys.exit(1)
print(
    "Release structure checks passed. This does not replace npm tests, staging tests, or a security assessment."
)
