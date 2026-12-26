"""Structured conversion reporting."""

import json
from datetime import datetime, timezone
from pathlib import Path


class ConversionReporter:
    def __init__(self):
        self.records = []

    def add(
        self,
        source: str,
        status: str,
        output: str | None = None,
        error: str | None = None
    ):
        self.records.append({
            "source": source,
            "status": status,
            "output": output,
            "error": error
        })

    def generate(self) -> dict:
        total = len(self.records)
        successful = sum(
            record["status"] == "success"
            for record in self.records
        )

        return {
            "application": "MedOrbits Markdown-to-HTML",
            "version": "1.0.0",
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "summary": {
                "total": total,
                "successful": successful,
                "failed": total - successful
            },
            "records": self.records
        }

    def save(self, destination: str | Path) -> Path:
        path = Path(destination).resolve()
        path.parent.mkdir(parents=True, exist_ok=True)

        payload = json.dumps(
            self.generate(),
            indent=2,
            ensure_ascii=False
        )

        path.write_text(payload + "\n", encoding="utf-8")
        return path
