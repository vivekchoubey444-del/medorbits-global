#!/usr/bin/env node

/**
 * ============================================================================
 * MEDORBITS -- DOCUMENT INDEX BUILDER
 * ============================================================================
 *
 * File: scripts/build-document-index.js
 * Version: 3.1.0
 * Policy: MO-DATA-DOCUMENT-INDEX-001
 *
 * PURPOSE
 *   Generate data/document-index.json from assets/documents.
 *
 * CAPABILITIES
 *   - Index PDF, DOCX and XLSX documents.
 *   - Merge category MANIFEST.json metadata.
 *   - Preserve draft and verification status.
 *   - Discover official third-party document resources.
 *   - Generate category counts and document metadata.
 *   - Prevent manifest paths escaping the document directory.
 *   - Ignore symbolic links and hidden directories.
 *   - Detect duplicate document identifiers.
 *
 * SECURITY
 *   - Read-only source scanning.
 *   - No network requests.
 *   - No document execution.
 *   - No external dependency requirements.
 *   - No claims of verification without manifest metadata.
 *
 * RUNTIME
 *   Node.js >= 22
 *   ECMAScript Modules
 *
 * OUTPUT
 *   data/document-index.json
 *
 * ============================================================================
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// ============================================================================
// 01. PATH CONFIGURATION
// ============================================================================

const SCRIPT_FILE = fileURLToPath(import.meta.url);
const SCRIPT_DIR = path.dirname(SCRIPT_FILE);

const ROOT = path.resolve(SCRIPT_DIR, '..');

const DOCS_DIR = path.join(
  ROOT,
  'assets',
  'documents'
);

const OUTPUT = path.join(
  ROOT,
  'data',
  'document-index.json'
);

const MAX_MANIFEST_BYTES = 2 * 1024 * 1024;

// ============================================================================
// 02. SUPPORTED FORMATS
// ============================================================================

const DOWNLOADABLE = new Set([
  '.pdf',
  '.docx',
  '.xlsx'
]);

const SKIPPED_DIRS = new Set([
  'archive',
  'metadata',
  'licences'
]);

const MIME = Object.freeze({
  '.pdf': 'application/pdf',

  '.docx':
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',

  '.xlsx':
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
});

// ============================================================================
// 03. CATEGORY METADATA
// ============================================================================

const CATEGORY_INFO = Object.freeze({
  checklists: {
    title: 'Checklists',
    description:
      'Printable planning checklists for admissions, applications, examinations, study abroad and careers.'
  },

  'admission-guides': {
    title: 'Admission guides',
    description:
      'Step-by-step planning guides for admissions, counselling, documents and eligibility.'
  },

  'fee-guides': {
    title: 'Fee guides',
    description:
      'Financial planning guides. Fees change; always confirm current figures with the institution.'
  },

  'study-abroad': {
    title: 'Study abroad',
    description:
      'Planning guides for international study, visas, insurance, travel and settling in.'
  },

  'career-resources': {
    title: 'Career resources',
    description:
      'Resume, cover letter, interview, internship and workplace-skills resources.'
  },

  guides: {
    title: 'Guides',
    description: 'General MedOrbits guides.'
  },

  forms: {
    title: 'Forms',
    description: 'Downloadable forms.'
  },

  templates: {
    title: 'Templates',
    description: 'Reusable document templates.'
  },

  brochures: {
    title: 'Brochures',
    description: 'MedOrbits brochures.'
  },

  policies: {
    title: 'Policies',
    description: 'Public policy documents.'
  },

  officials: {
    title: 'Official documents',
    description: 'Official document resources.'
  }
});

// ============================================================================
// 04. ACRONYM NORMALIZATION
// ============================================================================

const ACRONYMS = new Set([
  'mbbs',
  'bds',
  'bams',
  'bhms',
  'ayush',
  'neet',
  'ug',
  'pg',
  'cv',
  'id',
  'uk',
  'usa',
  'ielts',
  'toefl',
  'gre',
  'gmat',
  'sat',
  'faq',
  'mcc',
  'nmc',
  'nta',
  'pdf'
]);

// ============================================================================
// 05. GENERAL HELPERS
// ============================================================================

function isPlainObject(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value)
  );
}

function isInsideDirectory(parent, target) {
  const relative = path.relative(parent, target);

  return (
    relative === '' ||
    (
      relative !== '..' &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative)
    )
  );
}

function titleFromFilename(file) {
  return path
    .basename(file, path.extname(file))
    .split(/[-_]+/)
    .filter(Boolean)
    .map((word) => {
      const normalized = word.toLowerCase();

      if (ACRONYMS.has(normalized)) {
        return normalized.toUpperCase();
      }

      return (
        word.charAt(0).toUpperCase() +
        word.slice(1)
      );
    })
    .join(' ');
}

function normalizeString(value, fallback = '') {
  return (
    typeof value === 'string' && value.trim()
      ? value.trim()
      : fallback
  );
}

function warn(message) {
  console.warn(`[MEDORBITS DOCUMENT INDEX] WARNING: ${message}`);
}

function fail(message) {
  throw new Error(message);
}

// ============================================================================
// 06. FILE SYSTEM SCANNING
// ============================================================================

function walk(directory) {
  const files = [];

  if (!fs.existsSync(directory)) {
    return files;
  }

  const entries = fs.readdirSync(directory, {
    withFileTypes: true
  });

  entries.sort((a, b) =>
    a.name.localeCompare(b.name)
  );

  for (const entry of entries) {
    if (
      entry.name.startsWith('.') ||
      entry.isSymbolicLink()
    ) {
      continue;
    }

    const fullPath = path.join(
      directory,
      entry.name
    );

    if (entry.isDirectory()) {
      if (SKIPPED_DIRS.has(entry.name.toLowerCase())) {
        continue;
      }

      files.push(...walk(fullPath));

      continue;
    }

    if (
      entry.isFile() &&
      DOWNLOADABLE.has(
        path.extname(entry.name).toLowerCase()
      )
    ) {
      files.push(fullPath);
    }
  }

  return files;
}

// ============================================================================
// 07. MANIFEST DISCOVERY
// ============================================================================

function loadManifestEntries() {
  const entries = new Map();

  function walkManifests(directory) {
    const directoryEntries = fs.readdirSync(directory, {
      withFileTypes: true
    });

    for (const entry of directoryEntries) {
      if (
        entry.name.startsWith('.') ||
        entry.isSymbolicLink()
      ) {
        continue;
      }

      const fullPath = path.join(
        directory,
        entry.name
      );

      if (entry.isDirectory()) {
        if (!SKIPPED_DIRS.has(entry.name.toLowerCase())) {
          walkManifests(fullPath);
        }

        continue;
      }

      if (
        !entry.isFile() ||
        entry.name !== 'MANIFEST.json'
      ) {
        continue;
      }

      let manifest;

      try {
        const stat = fs.statSync(fullPath);

        if (stat.size > MAX_MANIFEST_BYTES) {
          warn(
            `Manifest exceeds size limit: ${path.relative(ROOT, fullPath)}`
          );

          continue;
        }

        manifest = JSON.parse(
          fs.readFileSync(fullPath, 'utf8')
        );
      } catch (error) {
        warn(
          `Cannot read manifest ${path.relative(ROOT, fullPath)}: ${error.message}`
        );

        continue;
      }

      if (!isPlainObject(manifest)) {
        warn(
          `Invalid manifest structure: ${path.relative(ROOT, fullPath)}`
        );

        continue;
      }

      if (!Array.isArray(manifest.resources)) {
        warn(
          `Manifest has no resources array: ${path.relative(ROOT, fullPath)}`
        );

        continue;
      }

      for (const resource of manifest.resources) {
        if (
          !isPlainObject(resource) ||
          typeof resource.path !== 'string' ||
          !resource.path.trim()
        ) {
          warn(
            `Invalid resource entry in ${path.relative(ROOT, fullPath)}`
          );

          continue;
        }

        const resourcePath = path.resolve(
          directory,
          resource.path
        );

        // Prevent manifest path traversal.
        if (!isInsideDirectory(DOCS_DIR, resourcePath)) {
          warn(
            `Manifest resource escapes document directory: ${resource.path}`
          );

          continue;
        }

        const existing = entries.get(resourcePath);

        if (existing) {
          warn(
            `Duplicate manifest entry: ${resource.path}. Later entry ignored.`
          );

          continue;
        }

        entries.set(resourcePath, resource);
      }
    }
  }

  walkManifests(DOCS_DIR);

  return entries;
}

// ============================================================================
// 08. OFFICIAL SOURCE DISCOVERY
// ============================================================================

function loadOfficialSources() {
  const sources = new Map();

  function add(name, url, purpose) {
    if (
      typeof name !== 'string' ||
      !name.trim() ||
      typeof url !== 'string'
    ) {
      return;
    }

    let parsedUrl;

    try {
      parsedUrl = new URL(url);
    } catch {
      warn(`Invalid official source URL: ${url}`);

      return;
    }

    if (parsedUrl.protocol !== 'https:') {
      warn(`Non-HTTPS official source rejected: ${url}`);

      return;
    }

    const normalizedUrl = parsedUrl.href;

    const key = normalizedUrl
      .replace(/\/+$/, '')
      .toLowerCase();

    if (!sources.has(key)) {
      sources.set(key, {
        name: name.trim(),
        url: normalizedUrl,
        purpose: normalizeString(purpose)
      });
    }
  }

  function readJson(relativePath) {
    const fullPath = path.join(
      ROOT,
      relativePath
    );

    if (!fs.existsSync(fullPath)) {
      return null;
    }

    try {
      const stat = fs.statSync(fullPath);

      if (stat.size > MAX_MANIFEST_BYTES) {
        warn(`Source file exceeds size limit: ${relativePath}`);

        return null;
      }

      return JSON.parse(
        fs.readFileSync(fullPath, 'utf8')
      );
    } catch (error) {
      warn(
        `Cannot read ${relativePath}: ${error.message}`
      );

      return null;
    }
  }

  const resources = readJson(
    'assets/data/official-document-resources.json'
  );

  if (
    isPlainObject(resources) &&
    Array.isArray(resources.resources)
  ) {
    for (const item of resources.resources) {
      if (!isPlainObject(item)) continue;

      add(
        item.name || item.title,
        item.url || item.officialUrl,
        item.purpose || item.description
      );
    }
  }

  const official = readJson(
    'assets/data/official-resources.json'
  );

  if (Array.isArray(official)) {
    for (const item of official) {
      if (!isPlainObject(item)) continue;

      add(
        item.name,
        item.url,
        item.purpose
      );
    }
  }

  return [...sources.values()].sort((a, b) =>
    a.name.localeCompare(b.name)
  );
}

// ============================================================================
// 09. DOCUMENT IDENTIFIER GENERATION
// ============================================================================

function createUniqueId(candidate, seenIds) {
  const base = normalizeString(candidate, 'document')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');

  let id = base || 'document';
  let suffix = 2;

  while (seenIds.has(id)) {
    id = `${base || 'document'}-${suffix}`;
    suffix += 1;
  }

  seenIds.add(id);

  return id;
}

// ============================================================================
// 10. DOCUMENT RECORD GENERATION
// ============================================================================

function buildDocuments(manifestEntries) {
  const documents = [];
  const seenIds = new Set();

  const files = walk(DOCS_DIR).sort((a, b) =>
    a.localeCompare(b)
  );

  for (const file of files) {
    const relative = path.relative(
      DOCS_DIR,
      file
    ).split(path.sep);

    if (relative.length === 0) continue;

    const category = relative[0];

    const subcategory =
      relative.length > 2
        ? relative[1]
        : '';

    const extension = path.extname(file).toLowerCase();

    const manifest =
      manifestEntries.get(path.resolve(file)) || {};

    const defaultId = relative
      .join('-')
      .replace(/\.[^.]+$/, '')
      .toLowerCase();

    const id = createUniqueId(
      manifest.id || defaultId,
      seenIds
    );

    const info =
      CATEGORY_INFO[category] || {
        title: titleFromFilename(category),
        description: ''
      };

    const stat = fs.statSync(file);

    const keywords =
      Array.isArray(manifest.keywords) &&
      manifest.keywords.length > 0
        ? [
            ...new Set(
              manifest.keywords
                .filter(
                  (keyword) =>
                    typeof keyword === 'string' &&
                    keyword.trim()
                )
                .map((keyword) => keyword.trim())
            )
          ]
        : [
            ...new Set(
              [
                category,
                subcategory,
                ...titleFromFilename(file)
                  .toLowerCase()
                  .split(' ')
              ].filter(Boolean)
            )
          ];

    const document = {
      id,

      title: normalizeString(
        manifest.title,
        titleFromFilename(file)
      ),

      category,

      categoryTitle: info.title,

      subcategory,

      description: normalizeString(
        manifest.description,
        info.description
      ),

      url:
        '/assets/documents/' +
        relative
          .map((segment) => encodeURIComponent(segment))
          .join('/'),

      format: MIME[extension],

      extension: extension.slice(1),

      sizeBytes: stat.size,

      status: normalizeString(
        manifest.status,
        'draft'
      ),

      verificationStatus: normalizeString(
        manifest.verificationStatus,
        'not_verified'
      ),

      keywords
    };

    documents.push(document);
  }

  return documents;
}

// ============================================================================
// 11. CATEGORY SUMMARY
// ============================================================================

function buildCategories(documents) {
  const counts = new Map();

  for (const document of documents) {
    counts.set(
      document.category,
      (counts.get(document.category) || 0) + 1
    );
  }

  return [...counts.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, count]) => ({
      id,

      title:
        CATEGORY_INFO[id]?.title ||
        titleFromFilename(id),

      count
    }));
}

// ============================================================================
// 12. INDEX GENERATION
// ============================================================================

function build() {
  if (!fs.existsSync(DOCS_DIR)) {
    fail(
      `Document directory does not exist: ${path.relative(ROOT, DOCS_DIR)}`
    );
  }

  if (!fs.statSync(DOCS_DIR).isDirectory()) {
    fail(
      `Document source path is not a directory: ${DOCS_DIR}`
    );
  }

  const manifestEntries = loadManifestEntries();

  const documents = buildDocuments(
    manifestEntries
  );

  const categories = buildCategories(
    documents
  );

  const officialSources = loadOfficialSources();

  return {
    schemaVersion: '1.0.0',

    generatedOn: new Date()
      .toISOString()
      .slice(0, 10),

    disclaimer:
      'MedOrbits documents are informational planning resources and are provided as drafts unless marked otherwise. ' +
      'Confirm eligibility, fees, deadlines and procedures with the relevant official authority before acting.',

    total: documents.length,

    categories,

    documents,

    officialSources
  };
}

// ============================================================================
// 13. OUTPUT WRITING
// ============================================================================

function writeIndex(index) {
  const outputDirectory = path.dirname(OUTPUT);

  fs.mkdirSync(outputDirectory, {
    recursive: true
  });

  const temporaryOutput = `${OUTPUT}.tmp`;

  try {
    fs.writeFileSync(
      temporaryOutput,
      JSON.stringify(index, null, 2) + '\n',
      {
        encoding: 'utf8',
        flag: 'w'
      }
    );

    // Atomic replacement on the same filesystem.
    fs.renameSync(
      temporaryOutput,
      OUTPUT
    );
  } catch (error) {
    try {
      if (fs.existsSync(temporaryOutput)) {
        fs.unlinkSync(temporaryOutput);
      }
    } catch {
      // Preserve the original error.
    }

    throw error;
  }
}

// ============================================================================
// 14. EXECUTION
// ============================================================================

function main() {
  const index = build();

  writeIndex(index);

  const reviewed = index.documents.filter(
    (document) =>
      document.verificationStatus !== 'not_verified'
  ).length;

  const draft = index.documents.filter(
    (document) =>
      document.status === 'draft'
  ).length;

  console.log('');
  console.log('============================================================');
  console.log(' MEDORBITS DOCUMENT INDEX BUILD');
  console.log('============================================================');

  console.log(` Documents indexed : ${index.total}`);
  console.log(` Categories        : ${index.categories.length}`);
  console.log(` Reviewed entries  : ${reviewed}`);
  console.log(` Draft entries     : ${draft}`);
  console.log(` Official sources  : ${index.officialSources.length}`);

  console.log(
    ` Output            : ${path.relative(ROOT, OUTPUT)}`
  );

  console.log('============================================================');
  console.log(' Document index generated successfully.');
  console.log('============================================================');
  console.log('');
}

try {
  main();
} catch (error) {
  console.error('');
  console.error('[MEDORBITS DOCUMENT INDEX] BUILD FAILED');
  console.error(error.stack || error.message);
  console.error('');

  process.exitCode = 1;
}
