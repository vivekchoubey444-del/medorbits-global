"""Repository data integrity checks that run in the Python CI job."""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ALLOWED_VERIFICATION = {"verified", "content_reviewed", "not_verified"}


def load(relative):
    return json.loads((ROOT / relative).read_text(encoding="utf-8"))


def test_document_index_matches_files_on_disk():
    index = load("data/document-index.json")
    assert index["total"] == len(index["documents"]) > 0
    for document in index["documents"]:
        assert (ROOT / document["url"].lstrip("/")).is_file(), document["url"]


def test_documents_are_never_overstated_as_verified():
    index = load("data/document-index.json")
    for document in index["documents"]:
        assert document["verificationStatus"] in ALLOWED_VERIFICATION


def test_global_directory_records_link_to_https_sources():
    directory = load("data/global-directory.json")
    for group in ("colleges", "courses", "jobs"):
        assert directory[group], group
        for record in directory[group]:
            assert record["source"].startswith("https://"), record


def test_no_enquiry_data_in_publicly_served_folders():
    for folder in ("data", "public", "assets", "pages"):
        leaked = [
            path
            for path in (ROOT / folder).rglob("*")
            if "enquir" in path.name.lower() and path.suffix in {".json", ".jsonl", ".csv"}
        ]
        assert not leaked, leaked
