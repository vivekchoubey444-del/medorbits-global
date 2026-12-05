#!/usr/bin/env node
'use strict';

/**
 * Builds data/document-index.json from assets/documents.
 *
 * - Lists every downloadable file (pdf, docx, xlsx) that exists on disk.
 * - Merges metadata from category MANIFEST.json files when an entry exists.
 * - Never claims verification that the manifests do not state; files without a
 *   manifest entry are reported as draft / not_verified.
 * - Official third-party documents are linked to their source, not copied.
 */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const DOCS_DIR = path.join(ROOT, 'assets', 'documents');
const OUTPUT = path.join(ROOT, 'data', 'document-index.json');

const DOWNLOADABLE = new Set(['.pdf', '.docx', '.xlsx']);
const SKIPPED_DIRS = new Set(['archive', 'metadata', 'licences']);
const MIME = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
};

const CATEGORY_INFO = {
  checklists: {
    title: 'Checklists',
    description: 'Printable planning checklists for admissions, applications, examinations, study abroad and careers.'
  },
  'admission-guides': {
    title: 'Admission guides',
    description: 'Step-by-step planning guides for admissions, counselling, documents and eligibility.'
  },
  'fee-guides': {
    title: 'Fee guides',
    description: 'Financial planning guides. Fees change; always confirm current figures with the institution.'
  },
  'study-abroad': {
    title: 'Study abroad',
    description: 'Planning guides for international study, visas, insurance, travel and settling in.'
  },
  'career-resources': {
    title: 'Career resources',
    description: 'Resume, cover letter, interview, internship and workplace-skills resources.'
  },
  guides: { title: 'Guides', description: 'General MedOrbits guides.' },
  forms: { title: 'Forms', description: 'Downloadable forms.' },
  templates: { title: 'Templates', description: 'Reusable document templates.' },
  brochures: { title: 'Brochures', description: 'MedOrbits brochures.' },
  policies: { title: 'Policies', description: 'Public policy documents.' },
  officials: { title: 'Official documents', description: 'Official document resources.' }
};

const ACRONYMS = new Set([
  'mbbs', 'bds', 'bams', 'bhms', 'ayush', 'neet', 'ug', 'pg', 'cv', 'id', 'uk', 'usa',
  'ielts', 'toefl', 'gre', 'gmat', 'sat', 'faq', 'mcc', 'nmc', 'nta', 'pdf'
]);

function titleFromFilename(file) {
  return path
    .basename(file, path.extname(file))
    .split(/[-_]+/)
    .filter(Boolean)
    .map((word) => (ACRONYMS.has(word.toLowerCase())
      ? word.toUpperCase()
      : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(' ');
}

function walk(directory) {
  const files = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.isSymbolicLink()) continue;
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (!SKIPPED_DIRS.has(entry.name)) files.push(...walk(full));
    } else if (entry.isFile() && DOWNLOADABLE.has(path.extname(entry.name).toLowerCase())) {
      files.push(full);
    }
  }
  return files;
}

function loadManifestEntries() {
  const entries = new Map();
  const walkManifests = (directory) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const full = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        if (!SKIPPED_DIRS.has(entry.name)) walkManifests(full);
      } else if (entry.name === 'MANIFEST.json') {
        let data;
        try {
          data = JSON.parse(fs.readFileSync(full, 'utf8'));
        } catch (error) {
          console.warn(`Skipping unreadable manifest ${path.relative(ROOT, full)}: ${error.message}`);
          continue;
        }
        for (const resource of data.resources || []) {
          if (resource && typeof resource.path === 'string') {
            entries.set(path.normalize(path.join(directory, resource.path)), resource);
          }
        }
      }
    }
  };
  walkManifests(DOCS_DIR);
  return entries;
}

function loadOfficialSources() {
  const sources = new Map();
  const add = (name, url, purpose) => {
    if (!name || typeof url !== 'string' || !/^https:\/\//.test(url)) return;
    const key = url.replace(/\/+$/, '').toLowerCase();
    if (!sources.has(key)) sources.set(key, { name, url, purpose: purpose || '' });
  };

  const readJson = (relative) => {
    try {
      return JSON.parse(fs.readFileSync(path.join(ROOT, relative), 'utf8'));
    } catch (_) {
      return null;
    }
  };

  const resources = readJson('assets/data/official-document-resources.json');
  for (const item of (resources && resources.resources) || []) {
    add(item.name || item.title, item.url || item.officialUrl, item.purpose || item.description);
  }
  const official = readJson('assets/data/official-resources.json');
  for (const item of Array.isArray(official) ? official : []) {
    add(item.name, item.url, item.purpose);
  }
  return [...sources.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function build() {
  const manifestEntries = loadManifestEntries();
  const documents = [];
  const seenIds = new Set();

  for (const file of walk(DOCS_DIR).sort()) {
    const relative = path.relative(DOCS_DIR, file).split(path.sep);
    const category = relative[0];
    const subcategory = relative.length > 2 ? relative[1] : '';
    const extension = path.extname(file).toLowerCase();
    const manifest = manifestEntries.get(path.normalize(file)) || {};

    let id = manifest.id || relative.join('-').replace(/\.[^.]+$/, '').toLowerCase();
    if (seenIds.has(id)) id = `${category}-${id}`;
    seenIds.add(id);

    const info = CATEGORY_INFO[category] || { title: titleFromFilename(category), description: '' };

    documents.push({
      id,
      title: manifest.title || titleFromFilename(file),
      category,
      categoryTitle: info.title,
      subcategory,
      description: manifest.description || info.description,
      url: '/assets/documents/' + relative.map(encodeURIComponent).join('/'),
      format: MIME[extension],
      extension: extension.slice(1),
      sizeBytes: fs.statSync(file).size,
      status: manifest.status || 'draft',
      verificationStatus: manifest.verificationStatus || 'not_verified',
      keywords: Array.isArray(manifest.keywords) && manifest.keywords.length
        ? manifest.keywords
        : [...new Set([category, subcategory, ...titleFromFilename(file).toLowerCase().split(' ')].filter(Boolean))]
    });
  }

  const categories = Object.entries(
    documents.reduce((accumulator, document) => {
      accumulator[document.category] = (accumulator[document.category] || 0) + 1;
      return accumulator;
    }, {})
  ).map(([id, count]) => ({
    id,
    title: (CATEGORY_INFO[id] || { title: titleFromFilename(id) }).title,
    count
  }));

  return {
    schemaVersion: '1.0.0',
    generatedOn: new Date().toISOString().slice(0, 10),
    disclaimer:
      'MedOrbits documents are informational planning resources and are provided as drafts unless marked otherwise. ' +
      'Confirm eligibility, fees, deadlines and procedures with the relevant official authority before acting.',
    total: documents.length,
    categories,
    documents,
    officialSources: loadOfficialSources()
  };
}

const index = build();
fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
fs.writeFileSync(OUTPUT, JSON.stringify(index, null, 2) + '\n');

const verified = index.documents.filter((doc) => doc.verificationStatus !== 'not_verified').length;
console.log(
  `Document index: ${index.total} files, ${index.categories.length} categories, ` +
  `${verified} reviewed, ${index.officialSources.length} official sources -> ${path.relative(ROOT, OUTPUT)}`
);
