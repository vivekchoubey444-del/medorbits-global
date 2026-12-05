#!/usr/bin/env python3
"""Safe repair guard: reports known layout issues; never overwrites/deletes source."""

import argparse
import json
from pathlib import Path

R = Path(__file__).resolve().parents[1]
p = argparse.ArgumentParser()
p.add_argument("--plan", action="store_true")
p.add_argument("--apply", action="store_true")
args = p.parse_args()
if args.apply:
    print(
        "No automatic source mutations are enabled. Review the generated report and apply a dedicated patch with tests."
    )
    raise SystemExit(2)
checks = {
    "root_env_absent": not (R / ".env").exists(),
    "postgres_migrations_present": (
        R / "database/postgresql/migrations/001_identity_payments.sql"
    ).exists(),
    "legacy_mysql_quarantined": (R / "database/legacy/mysql-migrations").exists(),
    "api_middleware_spelling": (R / "api/middleware").is_dir()
    and not (R / "api/middlerware").exists(),
}
print(json.dumps(checks, indent=2))
raise SystemExit(0 if all(checks.values()) else 1)
