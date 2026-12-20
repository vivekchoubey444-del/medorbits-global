#!/usr/bin/env node
'use strict';

// =============================================================================
// MEDORBITS GLOBAL
// UGC UNIVERSITY DIRECTORY IMPORTER
// =============================================================================
//
// File:
//   scripts/import-ugc-universities.js
//
// PURPOSE
//   - Fetch university records from the University Grants Commission (UGC).
//   - Import Central, State, Private and Deemed University categories.
//   - Normalize university records into the MedOrbits dataset structure.
//   - Match university state names against locations.json.
//   - Validate imported records and detect duplicate institution IDs.
//   - Preserve manually curated university records.
//   - Refresh existing UGC records while retaining the dataset structure.
//   - Record source metadata and import timestamps.
//   - Support dry-run execution without modifying the dataset.
//   - Write validated JSON atomically to prevent partial dataset updates.
//
// DATA SOURCES
//   - UGC university directory API.
//   - UGC university directory.
//   - assets/data/locations.json
//
// OUTPUT
//   - assets/data/universities.json
//
// EXECUTION
//   node scripts/import-ugc-universities.js
//   node scripts/import-ugc-universities.js --dry-run
//   node scripts/import-ugc-universities.js --json
//
// DEPENDENCIES
//   - Node.js with native fetch support.
//   - Node.js built-in fs, path and crypto modules.
//
// DATA INTEGRITY
//   - All UGC categories must be fetched successfully before dataset changes.
//   - Invalid JSON, malformed records and duplicate IDs are rejected.
//   - Imported records remain pending review.
//   - Existing manually curated records are preserved.
//   - Dataset replacement uses a temporary file and atomic rename.
//
// VERIFICATION POLICY
//   UGC directory listing does not independently establish current recognition,
//   programme approval, admission availability or website ownership.
//   Imported records require independent verification before publication.
//
// =============================================================================