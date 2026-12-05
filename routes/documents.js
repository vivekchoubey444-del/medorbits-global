const express = require('express');
const fs = require('fs');
const path = require('path');

const router = express.Router();

const INDEX_PATH = path.join(__dirname, '..', 'data', 'document-index.json');
const DOCUMENTS_ROOT = path.join(__dirname, '..', 'assets', 'documents');
const DOCUMENTS_URL_PREFIX = '/assets/documents/';

let cache = { mtimeMs: 0, index: null, byId: new Map() };

function loadIndex() {
  const { mtimeMs } = fs.statSync(INDEX_PATH);
  if (cache.index && cache.mtimeMs === mtimeMs) return cache;

  const index = JSON.parse(fs.readFileSync(INDEX_PATH, 'utf8'));
  cache = {
    mtimeMs,
    index,
    byId: new Map(index.documents.map((document) => [document.id, document]))
  };
  return cache;
}

function resolveDocumentPath(document) {
  if (!document.url.startsWith(DOCUMENTS_URL_PREFIX)) return null;
  const relative = decodeURIComponent(document.url.slice(DOCUMENTS_URL_PREFIX.length));
  const resolved = path.resolve(DOCUMENTS_ROOT, relative);
  return resolved.startsWith(DOCUMENTS_ROOT + path.sep) ? resolved : null;
}

router.get('/documents', (req, res) => {
  let state;
  try {
    state = loadIndex();
  } catch (error) {
    return res.status(503).json({ success: false, error: 'Document index is unavailable.' });
  }

  const query = String(req.query.q || '').trim().toLowerCase().slice(0, 100);
  const category = String(req.query.category || '').trim().toLowerCase();
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 100, 1), 200);

  const documents = state.index.documents
    .filter((document) => !category || category === 'all' || document.category === category)
    .filter((document) => !query ||
      `${document.title} ${document.subcategory} ${document.keywords.join(' ')}`
        .toLowerCase()
        .includes(query))
    .slice(0, limit);

  res.set('Cache-Control', 'public, max-age=300');
  res.json({
    success: true,
    total: documents.length,
    disclaimer: state.index.disclaimer,
    categories: state.index.categories,
    documents,
    officialSources: state.index.officialSources
  });
});

router.get('/documents/:id/download', (req, res) => {
  let state;
  try {
    state = loadIndex();
  } catch (error) {
    return res.status(503).json({ success: false, error: 'Document index is unavailable.' });
  }

  const document = state.byId.get(req.params.id);
  const filePath = document ? resolveDocumentPath(document) : null;

  if (!document || !filePath || !fs.existsSync(filePath)) {
    return res.status(404).json({ success: false, error: 'Document not found.' });
  }

  res.set('X-Content-Type-Options', 'nosniff');
  res.download(filePath, path.basename(filePath), (error) => {
    if (error && !res.headersSent) {
      res.status(500).json({ success: false, error: 'The document could not be downloaded.' });
    }
  });
});

module.exports = router;
