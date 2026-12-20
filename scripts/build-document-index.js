#!/usr/bin/env node
'use strict';

/**
 * ============================================================================
 * MEDORBITS -- DOCUMENT INDEX BUILDER
 * ============================================================================
 *
 * File: scripts/build-document-index.js
 * Version: 4.0.0
 * Policy: MO-DATA-DOCUMENT-INDEX-001
 *
 * PURPOSE
 *   Automatically read document resources and generate document-index.json.
 *
 * CAPABILITIES
 *   - Index PDF, DOCX and XLSX documents.
 *   - Read category MANIFEST.json metadata.
 *   - Preserve draft and verification status.
 *   - Discover official third-party document resources.
 *   - Generate category counts and document metadata.
 *   - Detect duplicate document identifiers.
 *   - Automatically write and replace the index.
 *   - Watch document directories for changes.
 *   - Support custom input and output directories.
 *   - Generate JSON execution reports.
 *
 * RUNTIME
 *   Node.js >= 22.13.0
 *   ECMAScript Modules
 *
 * OUTPUT
 *   data/document-index.json
 *
 * ============================================================================
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

// ============================================================================
// 01. PATH CONFIGURATION
// ============================================================================

const SCRIPT_FILE = fileURLToPath(import.meta.url);
const SCRIPT_DIR = path.dirname(SCRIPT_FILE);

const ROOT = path.resolve(SCRIPT_DIR, '..');

const DEFAULT_DOCS_DIR = path.join(
  ROOT,
  'assets',
  'documents',
);

const DEFAULT_OUTPUT = path.join(
  ROOT,
  'data',
  'document-index.json',
);

const MAX_MANIFEST_BYTES = 2 * 1024 * 1024;

const OFFICIAL_RESOURCE_FILES = [
  'assets/data/official-document-resources.json',
  'assets/data/official-resources.json',
];

// ============================================================================
// 02. SUPPORTED FORMATS
// ============================================================================

const DOWNLOADABLE = new Set([
  '.pdf',
  '.docx',
  '.xlsx',
]);

const SKIPPED_DIRS = new Set([
  'archive',
  'metadata',
  'licences',
]);

const MIME = Object.freeze({
  '.pdf': 'application/pdf',

  '.docx':
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',

  '.xlsx':
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
});

// ============================================================================
// 03. CATEGORY METADATA
// ============================================================================

const CATEGORY_INFO = Object.freeze({
  checklists: {
    title: 'Checklists',
    description:
      'Printable planning checklists for admissions, applications, examinations, study abroad and careers.',
  },

  'admission-guides': {
    title: 'Admission guides',
    description:
      'Step-by-step planning guides for admissions, counselling, documents and eligibility.',
  },

  'fee-guides': {
    title: 'Fee guides',
    description:
      'Financial planning guides. Fees change; always confirm current figures with the institution.',
  },

  'study-abroad': {
    title: 'Study abroad',
    description:
      'Planning guides for international study, visas, insurance, travel and settling in.',
  },

  'career-resources': {
    title: 'Career resources',
    description:
      'Resume, cover letter, interview, internship and workplace-skills resources.',
  },

  guides: {
    title: 'Guides',
    description: 'General MedOrbits guides.',
  },

  forms: {
    title: 'Forms',
    description: 'Downloadable forms.',
  },

  templates: {
    title: 'Templates',
    description: 'Reusable document templates.',
  },

  brochures: {
    title: 'Brochures',
    description: 'MedOrbits brochures.',
  },

  policies: {
    title: 'Policies',
    description: 'Public policy documents.',
  },

  officials: {
    title: 'Official documents',
    description: 'Official document resources.',
  },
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
  'pdf',
]);

// ============================================================================
// 05. EXECUTION STATE
// ============================================================================

const REPORT = {
  version: '4.0.0',
  policy: 'MO-DATA-DOCUMENT-INDEX-001',
  startedAt: null,
  finishedAt: null,

  summary: {
    scannedFiles: 0,
    indexedDocuments: 0,
    categories: 0,
    manifests: 0,
    officialSources: 0,
    duplicateIdentifiers: 0,
    warnings: 0,
  },

  errors: [],
  warnings: [],
};

// ============================================================================
// 06. GENERAL HELPERS
// ============================================================================

function isPlainObject(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value)
  );
}

function normalizeString(value, fallback = '') {
  return (
    typeof value === 'string' && value.trim()
      ? value.trim()
      : fallback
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

function warn(message) {
  REPORT.warnings.push({
    message,
  });

  console.warn(
    `[MEDORBITS DOCUMENT INDEX] WARNING: ${message}`,
  );
}

function addError(message) {
  REPORT.errors.push({
    message,
  });

  console.error(
    `[MEDORBITS DOCUMENT INDEX] ERROR: ${message}`,
  );
}

// ============================================================================
// 07. ARGUMENT PARSING
// ============================================================================

function parseArguments(argv) {
  const options = {
    input: DEFAULT_DOCS_DIR,
    output: DEFAULT_OUTPUT,
    watch: false,
    json: false,
    help: false,
    interval: 1000,
  };

  const valueOptions = new Set([
    '--input',
    '--output',
    '--interval',
  ]);

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];

    if (argument === '--watch') {
      options.watch = true;
      continue;
    }

    if (argument === '--json') {
      options.json = true;
      continue;
    }

    if (argument === '--help' || argument === '-h') {
      options.help = true;
      continue;
    }

    if (valueOptions.has(argument)) {
      const value = argv[index + 1];

      if (!value || value.startsWith('--')) {
        throw new Error(`${argument} requires a value.`);
      }

      if (argument === '--input') {
        options.input = path.resolve(value);
      } else if (argument === '--output') {
        options.output = path.resolve(value);
      } else {
        const interval = Number(value);

        if (!Number.isFinite(interval) || interval < 100) {
          throw new Error(
            '--interval must be a number of at least 100 milliseconds.',
          );
        }

        options.interval = interval;
      }

      index += 1;
      continue;
    }

    throw new Error(`Unknown argument: ${argument}`);
  }

  return options;
}

// ============================================================================
// 08. HELP
// ============================================================================

function printHelp() {
  console.log(`
MEDORBITS DOCUMENT INDEX BUILDER
Version ${REPORT.version}

USAGE

  node scripts/build-document-index.js [options]

OPTIONS

  --input <directory>
      Document source directory.

  --output <file>
      Generated document index JSON file.

  --watch
      Automatically rebuild when source files change.

  --interval <milliseconds>
      Watch polling interval. Default: 1000.

  --json
      Print JSON execution report.

  --help
      Display this help.

EXAMPLES

  node scripts/build-document-index.js

  node scripts/build-document-index.js --watch

  node scripts/build-document-index.js --json

  node scripts/build-document-index.js \\
    --input assets/documents \\
    --output data/document-index.json

SUPPORTED FORMATS

  PDF
  DOCX
  XLSX

DEFAULT SOURCE

  ${DEFAULT_DOCS_DIR}

DEFAULT OUTPUT

  ${DEFAULT_OUTPUT}
`);
}

// ============================================================================
// 09. FILE SYSTEM SCANNING
// ============================================================================

function walk(directory) {
  const files = [];

  if (!fs.existsSync(directory)) {
    return files;
  }

  const entries = fs.readdirSync(directory, {
    withFileTypes: true,
  });

  entries.sort((a, b) =>
    a.name.localeCompare(b.name),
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
      entry.name,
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
        path.extname(entry.name).toLowerCase(),
      )
    ) {
      files.push(fullPath);
    }
  }

  return files;
}

// ============================================================================
// 10. MANIFEST DISCOVERY
// ============================================================================

function loadManifestEntries(inputDirectory) {
  const entries = new Map();

  function walkManifests(directory) {
    const directoryEntries = fs.readdirSync(directory, {
      withFileTypes: true,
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
        entry.name,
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
            `Manifest exceeds size limit: ${path.relative(ROOT, fullPath)}`,
          );

          continue;
        }

        manifest = JSON.parse(
          fs.readFileSync(fullPath, 'utf8'),
        );

        REPORT.summary.manifests += 1;
      } catch (error) {
        warn(
          `Cannot read manifest ${path.relative(ROOT, fullPath)}: ${error.message}`,
        );

        continue;
      }

      if (!isPlainObject(manifest)) {
        warn(
          `Invalid manifest structure: ${path.relative(ROOT, fullPath)}`,
        );

        continue;
      }

      if (!Array.isArray(manifest.resources)) {
        warn(
          `Manifest has no resources array: ${path.relative(ROOT, fullPath)}`,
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
            `Invalid resource entry in ${path.relative(ROOT, fullPath)}`,
          );

          continue;
        }

        const resourcePath = path.resolve(
          directory,
          resource.path,
        );

        if (
          !isInsideDirectory(inputDirectory, resourcePath)
        ) {
          warn(
            `Manifest resource escapes document directory: ${resource.path}`,
          );

          continue;
        }

        if (entries.has(resourcePath)) {
          warn(
            `Duplicate manifest entry: ${resource.path}. Later entry ignored.`,
          );

          continue;
        }

        entries.set(resourcePath, resource);
      }
    }
  }

  if (fs.existsSync(inputDirectory)) {
    walkManifests(inputDirectory);
  }

  return entries;
}

// ============================================================================
// 11. OFFICIAL SOURCE DISCOVERY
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

    const normalizedUrl = parsedUrl.href;

    const key = normalizedUrl
      .replace(/\/+$/, '')
      .toLowerCase();

    if (!sources.has(key)) {
      sources.set(key, {
        name: name.trim(),
        url: normalizedUrl,
        purpose: normalizeString(purpose),
      });
    }
  }

  function readJson(relativePath) {
    const fullPath = path.join(
      ROOT,
      relativePath,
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
        fs.readFileSync(fullPath, 'utf8'),
      );
    } catch (error) {
      warn(
        `Cannot read ${relativePath}: ${error.message}`,
      );

      return null;
    }
  }

  const resources = readJson(
    OFFICIAL_RESOURCE_FILES[0],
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
        item.purpose || item.description,
      );
    }
  }

  const official = readJson(
    OFFICIAL_RESOURCE_FILES[1],
  );

  if (Array.isArray(official)) {
    for (const item of official) {
      if (!isPlainObject(item)) continue;

      add(
        item.name,
        item.url,
        item.purpose,
      );
    }
  }

  return [...sources.values()].sort((a, b) =>
    a.name.localeCompare(b.name),
  );
}

// ============================================================================
// 12. DOCUMENT IDENTIFIER GENERATION
// ============================================================================

function createUniqueId(candidate, seenIds) {
  const base = normalizeString(candidate, 'document')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');

  let id = base || 'document';
  let suffix = 2;

  if (seenIds.has(id)) {
    REPORT.summary.duplicateIdentifiers += 1;

    warn(`Duplicate document identifier: ${id}`);
  }

  while (seenIds.has(id)) {
    id = `${base || 'document'}-${suffix}`;
    suffix += 1;
  }

  seenIds.add(id);

  return id;
}

// ============================================================================
// 13. DOCUMENT RECORD GENERATION
// ============================================================================

function buildDocuments(inputDirectory, manifestEntries) {
  const documents = [];
  const seenIds = new Set();

  const files = walk(inputDirectory).sort((a, b) =>
    a.localeCompare(b),
  );

  REPORT.summary.scannedFiles = files.length;

  for (const file of files) {
    const relativeSegments = path.relative(
      inputDirectory,
      file,
    ).split(path.sep);

    if (relativeSegments.length === 0) continue;

    const category = relativeSegments[0];

    const subcategory =
      relativeSegments.length > 2
        ? relativeSegments[1]
        : '';

    const extension = path.extname(file).toLowerCase();

    const manifest =
      manifestEntries.get(path.resolve(file)) || {};

    const defaultId = relativeSegments
      .join('-')
      .replace(/\.[^.]+$/, '')
      .toLowerCase();

    const id = createUniqueId(
      manifest.id || defaultId,
      seenIds,
    );

    const info =
      CATEGORY_INFO[category] || {
        title: titleFromFilename(category),
        description: '',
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
                    keyword.trim(),
                )
                .map((keyword) => keyword.trim()),
            ),
          ]
        : [
            ...new Set(
              [
                category,
                subcategory,
                ...titleFromFilename(file)
                  .toLowerCase()
                  .split(' '),
              ].filter(Boolean),
            ),
          ];

    documents.push({
      id,

      title: normalizeString(
        manifest.title,
        titleFromFilename(file),
      ),

      category,

      categoryTitle: info.title,

      subcategory,

      description: normalizeString(
        manifest.description,
        info.description,
      ),

      url:
        '/assets/documents/' +
        relativeSegments
          .map((segment) => encodeURIComponent(segment))
          .join('/'),

      format: MIME[extension],

      extension: extension.slice(1),

      sizeBytes: stat.size,

      status: normalizeString(
        manifest.status,
        'draft',
      ),

      verificationStatus: normalizeString(
        manifest.verificationStatus,
        'not_verified',
      ),

      keywords,
    });
  }

  return documents;
}

// ============================================================================
// 14. CATEGORY SUMMARY
// ============================================================================

function buildCategories(documents) {
  const counts = new Map();

  for (const document of documents) {
    counts.set(
      document.category,
      (counts.get(document.category) || 0) + 1,
    );
  }

  return [...counts.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, count]) => ({
      id,

      title:
        CATEGORY_INFO[id]?.title ||
        titleFromFilename(id),

      count,
    }));
}

// ============================================================================
// 15. INDEX GENERATION
// ============================================================================

function build(inputDirectory) {
  if (!fs.existsSync(inputDirectory)) {
    fs.mkdirSync(inputDirectory, {
      recursive: true,
    });
  }

  const manifestEntries = loadManifestEntries(
    inputDirectory,
  );

  const documents = buildDocuments(
    inputDirectory,
    manifestEntries,
  );

  const categories = buildCategories(documents);

  const officialSources = loadOfficialSources();

  REPORT.summary.indexedDocuments = documents.length;
  REPORT.summary.categories = categories.length;
  REPORT.summary.officialSources = officialSources.length;

  REPORT.summary.warnings = REPORT.warnings.length;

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

    officialSources,
  };
}

// ============================================================================
// 16. OUTPUT WRITING
// ============================================================================

function writeIndex(index, outputPath) {
  const outputDirectory = path.dirname(outputPath);

  fs.mkdirSync(outputDirectory, {
    recursive: true,
  });

  const temporaryOutput = `${outputPath}.tmp`;

  try {
    fs.writeFileSync(
      temporaryOutput,
      JSON.stringify(index, null, 2) + '\n',
      {
        encoding: 'utf8',
        flag: 'w',
      },
    );

    fs.renameSync(
      temporaryOutput,
      outputPath,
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
// 17. REPORT OUTPUT
// ============================================================================

function printReport(options, outputPath) {
  REPORT.finishedAt = new Date().toISOString();
  REPORT.summary.warnings = REPORT.warnings.length;

  if (options.json) {
    console.log(JSON.stringify({
      ok: REPORT.errors.length === 0,
      report: REPORT,
      output: path.relative(ROOT, outputPath),
    }, null, 2));

    return;
  }

  console.log('');
  console.log('============================================================');
  console.log(' MEDORBITS DOCUMENT INDEX BUILD');
  console.log('============================================================');

  console.log(` Documents scanned : ${REPORT.summary.scannedFiles}`);
  console.log(` Documents indexed : ${REPORT.summary.indexedDocuments}`);
  console.log(` Categories        : ${REPORT.summary.categories}`);
  console.log(` Manifests         : ${REPORT.summary.manifests}`);
  console.log(` Official sources  : ${REPORT.summary.officialSources}`);
  console.log(` Duplicate IDs     : ${REPORT.summary.duplicateIdentifiers}`);
  console.log(` Warnings          : ${REPORT.summary.warnings}`);
  console.log(` Errors            : ${REPORT.errors.length}`);

  console.log(
    ` Output            : ${path.relative(ROOT, outputPath)}`,
  );

  console.log('============================================================');

  console.log(
    REPORT.errors.length === 0
      ? ' Document index generated successfully.'
      : ' Document index generated with errors.',
  );

  console.log('============================================================');
  console.log('');
}

// ============================================================================
// 18. AUTOMATIC BUILD
// ============================================================================

function resetReport() {
  REPORT.startedAt = new Date().toISOString();
  REPORT.finishedAt = null;

  REPORT.summary = {
    scannedFiles: 0,
    indexedDocuments: 0,
    categories: 0,
    manifests: 0,
    officialSources: 0,
    duplicateIdentifiers: 0,
    warnings: 0,
  };

  REPORT.errors.length = 0;
  REPORT.warnings.length = 0;
}

function buildOnce(options) {
  resetReport();

  const index = build(options.input);

  writeIndex(index, options.output);

  printReport(options, options.output);

  return index;
}

// ============================================================================
// 19. WATCH MODE
// ============================================================================

function watchDirectory(directory, callback, interval) {
  let previousSnapshot = '';

  function createSnapshot() {
    if (!fs.existsSync(directory)) {
      return '';
    }

    const files = walk(directory);

    const manifests = [];

    function findManifests(current) {
      if (!fs.existsSync(current)) return;

      for (const entry of fs.readdirSync(current, {
        withFileTypes: true,
      })) {
        if (
          entry.name.startsWith('.') ||
          entry.isSymbolicLink()
        ) {
          continue;
        }

        const fullPath = path.join(current, entry.name);

        if (entry.isDirectory()) {
          if (!SKIPPED_DIRS.has(entry.name.toLowerCase())) {
            findManifests(fullPath);
          }
        } else if (
          entry.isFile() &&
          entry.name === 'MANIFEST.json'
        ) {
          manifests.push(fullPath);
        }
      }
    }

    findManifests(directory);

    const allFiles = [...files, ...manifests];

    return allFiles
      .sort()
      .map((file) => {
        const stat = fs.statSync(file);

        return `${file}:${stat.size}:${stat.mtimeMs}`;
      })
      .join('\n');
  }

  previousSnapshot = createSnapshot();

  log(
    `Watching document directory: ${directory}`,
    'cyan',
  );

  setInterval(() => {
    try {
      const nextSnapshot = createSnapshot();

      if (nextSnapshot === previousSnapshot) {
        return;
      }

      previousSnapshot = nextSnapshot;

      log('Document changes detected. Rebuilding index.', 'yellow');

      try {
        buildOnce({
          input: directory,
          output: CONFIG_OUTPUT,
          json: false,
        });
      } catch (error) {
        addError(messageOf(error));
        fail(messageOf(error));
      }
    } catch (error) {
      fail(`Watch error: ${messageOf(error)}`);
    }
  }, interval);
}

// ============================================================================
// 20. MAIN EXECUTION
// ============================================================================

let CONFIG_OUTPUT = DEFAULT_OUTPUT;

function main() {
  const options = parseArguments(
    process.argv.slice(2),
  );

  if (options.help) {
    printHelp();
    return;
  }

  CONFIG_OUTPUT = options.output;

  log('Starting document index builder.', 'cyan');
  log(`Version: ${REPORT.version}`);

  buildOnce(options);

  if (options.watch) {
    watchDirectory(
      options.input,
      () => {},
      options.interval,
    );
  }

  if (REPORT.errors.length > 0) {
    process.exitCode = 1;
  }
}

// ============================================================================
// 21. MODULE EXPORTS
// ============================================================================

export {
  CONFIG,
  REPORT,
  CATEGORY_INFO,
  DOWNLOADABLE,
  MIME,
  parseArguments,
  titleFromFilename,
  walk,
  loadManifestEntries,
  loadOfficialSources,
  createUniqueId,
  buildDocuments,
  buildCategories,
  build,
  writeIndex,
  buildOnce,
  watchDirectory,
  main,
};

// ============================================================================
// 22. PROCESS ENTRY POINT
// ============================================================================

const isMainModule =
  process.argv[1] &&
  import.meta.url === pathToFileURL(
    path.resolve(process.argv[1]),
  ).href;

if (isMainModule) {
  try {
    main();
  } catch (error) {
    addError(error.stack || error.message);

    console.error('');
    console.error('[MEDORBITS DOCUMENT INDEX] BUILD FAILED');
    console.error(error.stack || error.message);
    console.error('');

    process.exitCode = 1;
  }
}

// ============================================================================
// END OF MEDORBITS DOCUMENT INDEX BUILDER
// ============================================================================
