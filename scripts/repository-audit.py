#!/usr/bin/env python3
#
# Read-only MedOrbits repository audit.
# Never edits or deletes project files.
#

import argparse
import hashlib
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
SECRET_PATTERNS = [
    re.compile(
        r"""(?i)(?:api[_-]?key|client[_-]?secret|private[_-]?key|access[_-]?token|refresh[_-]?token|smtp[_-]?password|database[_-]?password)\s*[:=]\s*['\"]([A-Za-z0-9_./+=-]{24,})['\"]"""
    )
]
IGNORES = {"node_modules", ".git", ".pytest_cache", "__pycache__", ".venv"}


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--fail-on-secrets", action="store_true")
    a = p.parse_args()
    files = []
    findings = []
    for f in ROOT.rglob("*"):
        if not f.is_file() or any(x in IGNORES for x in f.parts):
            continue
        rel = f.relative_to(ROOT).as_posix()
        files.append(rel)
        if f.name == ".env" or (
            f.name.startswith(".env.") and f.name not in {".env.example", ".env.test.example"}
        ):
            findings.append(
                {
                    "severity": "critical",
                    "file": rel,
                    "issue": "Environment file must not be committed.",
                }
            )
        if (
            f.suffix in {".js", ".mjs", ".cjs", ".py", ".json", ".yml", ".yaml", ".toml"}
            and f.stat().st_size < 2_000_000
            and not any(
                part in {"tests", "test", "fixtures", "docs", "node_modules"} for part in f.parts
            )
        ):
            try:
                data = f.read_text(errors="ignore")
            except OSError:
                continue
            data = "\n".join(
                line for line in data.splitlines() if not line.lstrip().startswith(("//", "#", "*"))
            )
            for pattern in SECRET_PATTERNS:
                match = pattern.search(data)
                if match and not any(
                    x in match.group(1).lower()
                    for x in (
                        "example",
                        "placeholder",
                        "replace",
                        "changeme",
                        "your_",
                        "dummy",
                        "test_",
                    )
                ):
                    findings.append(
                        {
                            "severity": "high",
                            "file": rel,
                            "issue": "Possible hard-coded credential; review manually.",
                        }
                    )
                    break
    report = {
        "files_scanned": len(files),
        "sha256_manifest": {
            x: hashlib.sha256((ROOT / x).read_bytes()).hexdigest()
            for x in files
            if x != "reports/repository-audit.json" and (ROOT / x).stat().st_size < 5_000_000
        },
        "findings": findings,
    }
    out = ROOT / "reports/repository-audit.json"
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(report, indent=2) + "\n")
    print(
        json.dumps(
            {
                "files_scanned": len(files),
                "findings": findings,
                "report": "reports/repository-audit.json",
            },
            indent=2,
        )
    )
    return 1 if a.fail_on_secrets and findings else 0


if __name__ == "__main__":
    sys.exit(main())
