  # MedOrbits Global — Data Archive

**Directory:** `/data/archive/`  
**Policy ID:** `MO-DATA-ARCHIVE-001`  
**Version:** `1.0.0`  
**Classification:** Data Governance and Historical Records  
**Status:** Active  
**Maintained by:** MedOrbits Global Data Governance

—

## 1. Purpose

The `/data/archive/` directory stores historical, superseded, withdrawn and preserved datasets used by MedOrbits Global.

Its purpose is to maintain an auditable historical record of education and admission information without allowing outdated information to be mistaken for current information.

Archived datasets may include:

- Previous academic-year admission information.
- Historical NEET UG and NEET PG counselling data.
- Previous college and university records.
- Historical course eligibility and duration information.
- Previous institutional fee structures.
- Superseded seat matrices and counselling schedules.
- Historical scholarship notifications.
- Withdrawn or corrected records.
- Previous versions of source and verification records.

## 2. Directory Structure

Recommended structure:

```text
data/
└── archive/
    ├── README.md
    │
    ├── admissions/
    │   ├── 2024-2025/
    │   ├── 2025-2026/
    │   └── 2026-2027/
    │
    ├── education/
    │   ├── 2024-2025/
    │   ├── 2025-2026/
    │   └── 2026-2027/
    │
    ├── fees/
    │   ├── 2024-2025/
    │   ├── 2025-2026/
    │   └── 2026-2027/
    │
    ├── colleges/
    ├── universities/
    ├── counselling/
    ├── scholarships/
    │
    ├── sources/
    │   ├── provenance/
    │   ├── registry/
    │   ├── verification/
    │   └── update-history/
    │
    └── manifests/
        ├── archive-index.json
        └── archive-integrity.json