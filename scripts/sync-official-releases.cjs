#!/usr/bin/env node
'use strict';

// =============================================================================
// MEDORBITS -- OFFICIAL RELEASE FEED SYNCHRONIZER
// =============================================================================
//
// File: scripts/sync-official-releases.cjs
// Version: 2.0.0
//
// Runtime:
//   Node.js 20+
//
// Dependencies:
//   rss-parser
//
// REQUIRED FILES:
//   assets/data/release-sources.json
//   assets/data/news.json
//
// FEATURES:
//   - HTTPS-only official feed fetching.
//   - Exact hostname/subdomain allowlisting.
//   - Redirect validation on every redirect.
//   - Bounded response size and request timeout.
//   - Retry with exponential backoff.
//   - Controlled parallel feed processing.
//   - Conditional HTTP requests using ETag/Last-Modified.
//   - Persistent feed state and diagnostics.
//   - Deterministic candidate IDs.
//   - Duplicate detection.
//   - Strict draft-only record generation.
//   - Existing dataset validation.
//   - Atomic JSON writes.
//   - Dry-run, JSON, verbose and report modes.
//   - Per-feed failure reporting.
//
// SAFETY:
//   - Never automatically publishes news.
//   - Never executes feed content.
//   - Never modifies database records.
//   - Never follows unapproved hosts.
//   - Never overwrites invalid news.json.
//   - Feed content remains untrusted.
//
// =============================================================================

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const Parser = require('rss-parser');

const ROOT = path.resolve(__dirname, '..');

const DATA_DIR = path.join(ROOT, 'assets', 'data');

const SOURCES_FILE = path.join(
  DATA_DIR,
  'release-sources.json'
);

const NEWS_FILE = path.join(
  DATA_DIR,
  'news.json'
);

const REPORT_DIR = path.join(
  ROOT,
  'reports',
  'official-releases'
);

const STATE_FILE = path.join(
  REPORT_DIR,
  'feed-state.json'
);

const LATEST_REPORT = path.join(
  REPORT_DIR,
  'latest-sync-report.json'
);

const VERSION = '2.0.0';

const LIMITS = Object.freeze({
  feedBytes: 2 * 1024 * 1024,
  timeoutMs: 15000,
  redirects: 3,
  itemsPerFeed: 2000,
  title: 160,
  summary: 500,
  sourceId: 100,
  sourceName: 250,
  retries: 2,
  retryDelayMs: 1000,
  maxRetryDelayMs: 10000,
  concurrency: 3,
  maxSources: 100,
  maxCandidatesPerRun: 5000,
});

const ACCEPT_HEADER = [
  'application/rss+xml',
  'application/atom+xml',
  'application/xml',
  'text/xml',
  'application/rdf+xml',
].join(', ');

const REDIRECT_STATUSES = new Set([
  301, 302, 303, 307, 308,
]);

const parser = new Parser({
  timeout: LIMITS.timeoutMs,
  maxRedirects: 0,
  maxItems: LIMITS.itemsPerFeed,
});

function isPlainObject(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value)
  );
}

function messageOf(error) {
  return error instanceof Error
    ? error.message
    : String(error);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function hash(value, length = 24) {
  return crypto
    .createHash('sha256')
    .update(value)
    .digest('hex')
    .slice(0, length);
}

function safeString(value, maxLength = 500) {
  if (typeof value !== 'string') return '';

  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

function assertRepositoryPath(file, label) {
  const resolved = path.resolve(file);
  const relative = path.relative(ROOT, resolved);

  if (
    relative === '..' ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  ) {
    throw new Error(`${label} must remain inside the repository.`);
  }

  return resolved;
}

function validateSourceId(id) {
  return (
    typeof id === 'string' &&
    id.length > 0 &&
    id.length <= LIMITS.sourceId &&
    /^[a-zA-Z0-9_-]+$/.test(id)
  );
}

function hostnameMatchesAllowlist(hostname, allowedHost) {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  const allowed = allowedHost.toLowerCase().trim().replace(/\.$/, '');

  return host === allowed || host.endsWith(`.${allowed}`);
}

function validateAllowedHost(allowedHost) {
  if (
    typeof allowedHost !== 'string' ||
    !allowedHost.trim()
  ) {
    return false;
  }

  const host = allowedHost.trim();

  if (
    host.includes('/') ||
    host.includes(':') ||
    host.includes('*') ||
    /\s/.test(host)
  ) {
    return false;
  }

  try {
    const parsed = new URL(`https://${host}`);

    return (
      parsed.hostname.toLowerCase() === host.toLowerCase() &&
      !parsed.username &&
      !parsed.password
    );
  } catch {
    return false;
  }
}

function isAllowedHttpsUrl(value, allowedHost) {
  if (
    typeof value !== 'string' ||
    !validateAllowedHost(allowedHost)
  ) {
    return false;
  }

  try {
    const url = new URL(value);

    return (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      (!url.port || url.port === '443') &&
      hostnameMatchesAllowlist(
        url.hostname,
        allowedHost
      )
    );
  } catch {
    return false;
  }
}

function validateSource(source) {
  if (!isPlainObject(source)) {
    throw new Error('Feed source must be an object.');
  }

  if (!validateSourceId(source.id)) {
    throw new Error('Invalid feed source ID.');
  }

  if (
    typeof source.name !== 'string' ||
    !source.name.trim() ||
    source.name.length > LIMITS.sourceName
  ) {
    throw new Error(`${source.id}: invalid source name.`);
  }

  if (!validateAllowedHost(source.allowedHost)) {
    throw new Error(`${source.id}: invalid allowedHost.`);
  }

  if (!isAllowedHttpsUrl(source.feedUrl, source.allowedHost)) {
    throw new Error(
      `${source.id}: feedUrl violates the HTTPS hostname allowlist.`
    );
  }

  if (
    source.keywords !== undefined &&
    (
      !Array.isArray(source.keywords) ||
      source.keywords.length > 100 ||
      source.keywords.some(
        (keyword) =>
          typeof keyword !== 'string' ||
          keyword.length > 150
      )
    )
  ) {
    throw new Error(`${source.id}: invalid keywords.`);
  }

  if (
    source.language !== undefined &&
    (
      typeof source.language !== 'string' ||
      source.language.length > 35
    )
  ) {
    throw new Error(`${source.id}: invalid language.`);
  }

  if (
    source.sourceType !== undefined &&
    (
      typeof source.sourceType !== 'string' ||
      source.sourceType.length > 100
    )
  ) {
    throw new Error(`${source.id}: invalid sourceType.`);
  }

  if (
    source.enabled !== undefined &&
    typeof source.enabled !== 'boolean'
  ) {
    throw new Error(`${source.id}: enabled must be boolean.`);
  }

  if (
    source.priority !== undefined &&
    !['low', 'normal', 'high'].includes(source.priority)
  ) {
    throw new Error(`${source.id}: invalid priority.`);
  }
}

function validateSourceConfiguration(data) {
  if (!isPlainObject(data) || !Array.isArray(data.sources)) {
    throw new Error(
      'release-sources.json must contain a sources array.'
    );
  }

  if (data.sources.length > LIMITS.maxSources) {
    throw new Error('Too many configured feed sources.');
  }

  const seen = new Set();

  for (const source of data.sources) {
    if (!isPlainObject(source)) {
      throw new Error('Invalid feed source entry.');
    }

    if (!validateSourceId(source.id)) {
      throw new Error('Invalid feed source ID.');
    }

    if (seen.has(source.id)) {
      throw new Error(`Duplicate feed source ID: ${source.id}`);
    }

    seen.add(source.id);

    if (source.enabled === true) {
      validateSource(source);
    }
  }

  return data.sources.filter(
    (source) => source.enabled === true
  );
}

function validateNewsDataset(dataset) {
  if (!isPlainObject(dataset) || !Array.isArray(dataset.news)) {
    throw new Error('news.json must contain a news array.');
  }

  const ids = new Set();

  for (const [index, item] of dataset.news.entries()) {
    if (
      !isPlainObject(item) ||
      typeof item.id !== 'string' ||
      !item.id.trim()
    ) {
      throw new Error(`Invalid news record at index ${index}.`);
    }

    if (ids.has(item.id)) {
      throw new Error(`Duplicate news ID: ${item.id}`);
    }

    ids.add(item.id);
  }

  return ids;
}

function matchesKeywords(title, keywords) {
  if (!Array.isArray(keywords) || keywords.length === 0) {
    return true;
  }

  const normalized = title.toLocaleLowerCase('en');

  return keywords.some((keyword) => (
    typeof keyword === 'string' &&
    keyword.trim() &&
    normalized.includes(keyword.trim().toLocaleLowerCase('en'))
  ));
}

function getCategory(title) {
  if (/exam|neet|cuet|nta|परीक्षा|नीट|सीयूईटी|एनटीए/i.test(title)) {
    return 'exams';
  }

  if (/scholarship|छात्रवृत्ति/i.test(title)) {
    return 'scholarships';
  }

  if (/admission|प्रवेश/i.test(title)) {
    return 'admissions';
  }

  if (/recruitment|employment|भर्ती|नियुक्ति|रोजगार/i.test(title)) {
    return 'jobs';
  }

  if (/university|college|ugc|विश्वविद्यालय|महाविद्यालय|यूजीसी/i.test(title)) {
    return 'institutions';
  }

  return 'general';
}

function parsePublishedDate(item) {
  const value = item.isoDate || item.pubDate;

  if (
    typeof value !== 'string' ||
    !Number.isFinite(Date.parse(value))
  ) {
    return null;
  }

  return new Date(value).toISOString();
}

function safeResourceUrl(value, allowedHost) {
  if (typeof value !== 'string' || !value.trim()) {
    return null;
  }

  try {
    const url = new URL(value);

    if (!isAllowedHttpsUrl(url.href, allowedHost)) {
      return null;
    }

    url.hash = '';

    return url.href;
  } catch {
    return null;
  }
}

function createReleaseCandidate(item, source, createdAt) {
  if (!isPlainObject(item) || !isPlainObject(source)) {
    return null;
  }

  const title = safeString(item.title, LIMITS.title);

  const link = safeResourceUrl(
    item.link || item.guid,
    source.allowedHost
  );

  if (!title || !link) return null;

  if (!matchesKeywords(title, source.keywords)) {
    return null;
  }

  const idHash = hash(`${source.id}\0${link}`, 20);

  const publishedDate = parsePublishedDate(item);

  const sourceName = safeString(
    source.name,
    LIMITS.summary
  );

  return {
    id: `news-release-${idHash}`,
    title,
    slug: `release-${idHash}`,

    summary:
      `A potential announcement was detected from ${sourceName}. ` +
      'Review the original source and verify its accuracy before publication.',

    body: null,
    category: getCategory(title),
    tags: ['official-feed', source.id],
    newsType: 'announcement',
    priority: source.priority || 'normal',

    countryCode: 'IN',
    stateIds: [],
    examIds: [],
    courseIds: [],
    institutionIds: [],
    admissionIds: [],

    impact: 'general',
    actionRequired: null,
    effectiveFrom: null,
    deadlineDate: null,

    source: {
      name: sourceName,
      sourceType: source.sourceType || 'official-feed',
      url: link,
    },

    officialNoticeUrl: link,
    sourceUrl: link,
    noticeNumber: null,
    noticeDate: publishedDate
      ? publishedDate.slice(0, 10)
      : null,

    language: source.language || 'en',

    image: null,
    relatedNewsIds: [],
    supersedesId: null,

    isBreaking: false,
    isPinned: false,

    publicationStatus: 'draft',
    publishedAt: null,
    expiresAt: null,

    author: 'release-feed-worker',

    reviewedBy: null,
    verificationStatus: 'pending_review',
    verifiedAt: null,
    verifiedBy: null,
    reviewDueAt: null,

    active: false,
    createdAt,
    updatedAt: createdAt,
  };
}

function readJson(file, label) {
  const resolved = assertRepositoryPath(file, label);

  const stat = fs.lstatSync(resolved);

  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw new Error(`${label} must be a regular file.`);
  }

  try {
    return JSON.parse(fs.readFileSync(resolved, 'utf8'));
  } catch {
    throw new Error(`${label} contains invalid JSON.`);
  }
}

function atomicWriteJson(file, value) {
  const destination = assertRepositoryPath(file, 'Output');

  const directory = path.dirname(destination);

  fs.mkdirSync(directory, { recursive: true });

  const directoryStat = fs.lstatSync(directory);

  if (
    !directoryStat.isDirectory() ||
    directoryStat.isSymbolicLink()
  ) {
    throw new Error('Output directory must be a real directory.');
  }

  if (fs.existsSync(destination)) {
    const stat = fs.lstatSync(destination);

    if (stat.isSymbolicLink() || !stat.isFile()) {
      throw new Error('Output must be a regular file.');
    }
  }

  const temporary = path.join(
    directory,
    `.${path.basename(destination)}.${process.pid}.` +
    `${crypto.randomBytes(8).toString('hex')}.tmp`
  );

  let descriptor;

  try {
    descriptor = fs.openSync(temporary, 'wx', 0o600);

    fs.writeFileSync(
      descriptor,
      JSON.stringify(value, null, 2) + '\n',
      'utf8'
    );

    fs.fsyncSync(descriptor);
    fs.closeSync(descriptor);
    descriptor = undefined;

    fs.renameSync(temporary, destination);
  } catch (error) {
    if (descriptor !== undefined) {
      try {
        fs.closeSync(descriptor);
      } catch {
        // Preserve original error.
      }
    }

    try {
      fs.unlinkSync(temporary);
    } catch {
      // Temporary file may not exist.
    }

    throw error;
  }
}

function loadFeedState() {
  if (!fs.existsSync(STATE_FILE)) {
    return { version: 1, feeds: {} };
  }

  const state = readJson(STATE_FILE, 'feed-state.json');

  if (
    !isPlainObject(state) ||
    !isPlainObject(state.feeds)
  ) {
    throw new Error('Invalid feed-state.json structure.');
  }

  return state;
}

async function readResponseWithLimit(response, sourceId) {
  const declaredLength = response.headers.get('content-length');

  if (declaredLength !== null) {
    const length = Number(declaredLength);

    if (
      Number.isFinite(length) &&
      length > LIMITS.feedBytes
    ) {
      throw new Error(`${sourceId}: response exceeds size limit.`);
    }
  }

  if (!response.body) {
    throw new Error(`${sourceId}: empty response body.`);
  }

  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      total += value.byteLength;

      if (total > LIMITS.feedBytes) {
        await reader.cancel('Response size limit exceeded.');
        throw new Error(`${sourceId}: response exceeds size limit.`);
      }

      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }

  return Buffer.concat(chunks, total).toString('utf8');
}

async function fetchWithRedirects(source, state, fetchImpl) {
  let currentUrl = source.feedUrl;

  for (
    let redirectCount = 0;
    redirectCount <= LIMITS.redirects;
    redirectCount += 1
  ) {
    if (!isAllowedHttpsUrl(currentUrl, source.allowedHost)) {
      throw new Error(`${source.id}: URL is outside the allowlist.`);
    }

    const previous = state.feeds[source.id] || {};

    const headers = {
      Accept: ACCEPT_HEADER,
      'User-Agent': 'MedOrbits-ReleaseFeed/2.0',
    };

    if (previous.etag) {
      headers['If-None-Match'] = previous.etag;
    }

    if (previous.lastModified) {
      headers['If-Modified-Since'] = previous.lastModified;
    }

    const response = await fetchImpl(currentUrl, {
      method: 'GET',
      redirect: 'manual',
      headers,
      signal: AbortSignal.timeout(LIMITS.timeoutMs),
    });

    if (REDIRECT_STATUSES.has(response.status)) {
      const location = response.headers.get('location');

      try {
        await response.body?.cancel();
      } catch {
        // Ignore cleanup errors.
      }

      if (!location || redirectCount === LIMITS.redirects) {
        throw new Error(`${source.id}: invalid or excessive redirects.`);
      }

      const nextUrl = new URL(location, currentUrl).href;

      if (!isAllowedHttpsUrl(nextUrl, source.allowedHost)) {
        throw new Error(`${source.id}: redirect host rejected.`);
      }

      currentUrl = nextUrl;
      continue;
    }

    if (response.status === 304) {
      return { notModified: true, response };
    }

    if (!response.ok) {
      try {
        await response.body?.cancel();
      } catch {
        // Ignore cleanup errors.
      }

      throw new Error(`${source.id}: HTTP ${response.status}.`);
    }

    return { notModified: false, response };
  }

  throw new Error(`${source.id}: redirect limit exceeded.`);
}

async function fetchFeed(source, state, fetchImpl = globalThis.fetch) {
  validateSource(source);

  if (typeof fetchImpl !== 'function') {
    throw new TypeError('Global fetch is unavailable.');
  }

  const result = await fetchWithRedirects(
    source,
    state,
    fetchImpl
  );

  if (result.notModified) {
    return {
      notModified: true,
      items: [],
      etag: state.feeds[source.id]?.etag || null,
      lastModified: state.feeds[source.id]?.lastModified || null,
    };
  }

  const response = result.response;

  const xml = await readResponseWithLimit(
    response,
    source.id
  );

  const contentType = (
    response.headers.get('content-type') || ''
  ).toLowerCase();

  const recognizableXml =
    /^\uFEFF?\s*(?:<\?xml\b[^>]*>\s*)?(<rss\b|<feed\b|<rdf:RDF\b)/i;

  if (
    !/(xml|rss|atom)/i.test(contentType) &&
    !recognizableXml.test(xml)
  ) {
    throw new Error(`${source.id}: response is not recognizable RSS/Atom XML.`);
  }

  let feed;

  try {
    feed = await parser.parseString(xml);
  } catch {
    throw new Error(`${source.id}: invalid RSS/Atom feed.`);
  }

  if (!isPlainObject(feed) || !Array.isArray(feed.items)) {
    throw new Error(`${source.id}: invalid feed item collection.`);
  }

  if (feed.items.length > LIMITS.itemsPerFeed) {
    throw new Error(`${source.id}: too many feed items.`);
  }

  return {
    notModified: false,
    items: feed.items,
    etag: response.headers.get('etag'),
    lastModified: response.headers.get('last-modified'),
  };
}

async function fetchFeedWithRetry(source, state, fetchImpl, retries) {
  let lastError;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await fetchFeed(source, state, fetchImpl);
    } catch (error) {
      lastError = error;

      if (attempt < retries) {
        const delay = Math.min(
          LIMITS.retryDelayMs * (2 ** attempt),
          LIMITS.maxRetryDelayMs
        );

        await sleep(delay);
      }
    }
  }

  throw lastError;
}

async function runWithConcurrency(items, concurrency, worker) {
  const results = new Array(items.length);
  let nextIndex = 0;

  async function runWorker() {
    while (true) {
      const index = nextIndex++;

      if (index >= items.length) return;

      try {
        results[index] = await worker(items[index], index);
      } catch (error) {
        results[index] = {
          ok: false,
          error: messageOf(error),
        };
      }
    }
  }

  const workers = Array.from(
    { length: Math.min(concurrency, items.length) },
    () => runWorker()
  );

  await Promise.all(workers);

  return results;
}

async function syncOfficialReleases(options = {}) {
  const {
    dryRun = false,
    fetchImpl = globalThis.fetch,
    asOf = new Date(),
    retries = LIMITS.retries,
    concurrency = LIMITS.concurrency,
  } = options;

  if (!(asOf instanceof Date) || !Number.isFinite(asOf.getTime())) {
    throw new TypeError('asOf must be a valid Date.');
  }

  if (typeof fetchImpl !== 'function') {
    throw new TypeError('A compatible fetch implementation is required.');
  }

  if (!Number.isInteger(retries) || retries < 0 || retries > 10) {
    throw new TypeError('retries must be between 0 and 10.');
  }

  if (
    !Number.isInteger(concurrency) ||
    concurrency < 1 ||
    concurrency > 10
  ) {
    throw new TypeError('concurrency must be between 1 and 10.');
  }

  const sourcesData = readJson(
    SOURCES_FILE,
    'release-sources.json'
  );

  const dataset = readJson(NEWS_FILE, 'news.json');

  const sources = validateSourceConfiguration(sourcesData);

  const existingIds = validateNewsDataset(dataset);

  if (sources.length === 0) {
    throw new Error('No enabled release feeds are configured.');
  }

  const state = loadFeedState();
  const createdAt = asOf.toISOString();

  const results = await runWithConcurrency(
    sources,
    concurrency,
    async (source) => {
      try {
        const feed = await fetchFeedWithRetry(
          source,
          state,
          fetchImpl,
          retries
        );

        return {
          ok: true,
          source,
          feed,
        };
      } catch (error) {
        return {
          ok: false,
          source,
          error: messageOf(error),
        };
      }
    }
  );

  const candidates = [];
  const errors = [];
  const feedDiagnostics = [];

  let feedsChecked = 0;
  let itemsSeen = 0;
  let unchangedFeeds = 0;

  for (const result of results) {
    if (!result || !result.ok) {
      const source = result?.source;

      errors.push({
        source: source?.id || 'unknown',
        message: result?.error || 'Feed processing failed.',
      });

      if (source) {
        state.feeds[source.id] = {
          ...(state.feeds[source.id] || {}),
          lastAttemptAt: createdAt,
          lastStatus: 'error',
          lastError: result?.error || 'Unknown error.',
        };
      }

      continue;
    }

    const { source, feed } = result;

    feedsChecked++;

    if (feed.notModified) {
      unchangedFeeds++;

      state.feeds[source.id] = {
        ...(state.feeds[source.id] || {}),
        lastAttemptAt: createdAt,
        lastSuccessAt: createdAt,
        lastStatus: 'not_modified',
      };

      feedDiagnostics.push({
        source: source.id,
        status: 'not_modified',
        itemsSeen: 0,
        candidates: 0,
      });

      continue;
    }

    itemsSeen += feed.items.length;

    let sourceCandidates = 0;

    for (const item of feed.items) {
      const candidate = createReleaseCandidate(
        item,
        source,
        createdAt
      );

      if (!candidate || existingIds.has(candidate.id)) {
        continue;
      }

      existingIds.add(candidate.id);
      candidates.push(candidate);
      sourceCandidates++;

      if (candidates.length >= LIMITS.maxCandidatesPerRun) {
        break;
      }
    }

    state.feeds[source.id] = {
      etag: feed.etag || null,
      lastModified: feed.lastModified || null,
      lastAttemptAt: createdAt,
      lastSuccessAt: createdAt,
      lastStatus: 'success',
      lastError: null,
      lastItemsSeen: feed.items.length,
      lastCandidates: sourceCandidates,
    };

    feedDiagnostics.push({
      source: source.id,
      status: 'success',
      itemsSeen: feed.items.length,
      candidates: sourceCandidates,
    });
  }

  if (feedsChecked === 0) {
    throw new Error(
      'Every feed failed. The news dataset was not changed.'
    );
  }

  const nextDataset = {
    ...dataset,
    news: [
      ...dataset.news,
      ...candidates,
    ],
  };

  if (candidates.length > 0) {
    nextDataset.updatedAt = createdAt;
  }

  const report = {
    application: 'MedOrbits',
    tool: 'Official Release Feed Synchronizer',
    version: VERSION,
    generatedAt: createdAt,

    ok: errors.length === 0,

    dryRun,
    written: !dryRun && candidates.length > 0,

    feedsConfigured: sources.length,
    feedsChecked,
    unchangedFeeds,
    itemsSeen,
    candidatesAdded: candidates.length,

    diagnostics: feedDiagnostics,
    errors,

    safety: {
      allCandidatesInactive: true,
      allCandidatesDrafts: true,
      automaticPublication: false,
      databaseModified: false,
      migrationsExecuted: false,
    },
  };

  if (!dryRun) {
    if (candidates.length > 0) {
      atomicWriteJson(NEWS_FILE, nextDataset);
    }

    // Persist conditional request state only after feed processing.
    atomicWriteJson(STATE_FILE, state);
    atomicWriteJson(LATEST_REPORT, report);
  }

  return report;
}

function parseArguments(argv) {
  const options = {
    dryRun: false,
    json: false,
    verbose: false,
    help: false,
    retries: LIMITS.retries,
    concurrency: LIMITS.concurrency,
  };

  for (const arg of argv) {
    if (arg === '--dry-run') options.dryRun = true;
    else if (arg === '--json') options.json = true;
    else if (arg === '--verbose') options.verbose = true;
    else if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg.startsWith('--retries=')) {
      options.retries = Number(arg.slice(10));
    } else if (arg.startsWith('--concurrency=')) {
      options.concurrency = Number(arg.slice(14));
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (
    !Number.isInteger(options.retries) ||
    options.retries < 0 ||
    options.retries > 10
  ) {
    throw new Error('--retries must be between 0 and 10.');
  }

  if (
    !Number.isInteger(options.concurrency) ||
    options.concurrency < 1 ||
    options.concurrency > 10
  ) {
    throw new Error('--concurrency must be between 1 and 10.');
  }

  return options;
}

function printHelp() {
  console.log(`
MedOrbits Official Release Feed Synchronizer v${VERSION}

Usage:
  node scripts/sync-official-releases.cjs [options]

Options:
  --dry-run          Fetch and validate without writing.
  --json             Print JSON output.
  --verbose          Show feed-level diagnostics.
  --retries=N        Retry count (0-10).
  --concurrency=N    Concurrent feeds (1-10).
  --help             Display help.

Configuration:
  assets/data/release-sources.json
  assets/data/news.json

Generated:
  reports/official-releases/feed-state.json
  reports/official-releases/latest-sync-report.json

All generated announcements remain inactive drafts.
`);
}

async function main() {
  let options;

  try {
    options = parseArguments(process.argv.slice(2));
  } catch (error) {
    console.error(messageOf(error));
    process.exitCode = 2;
    return;
  }

  if (options.help) {
    printHelp();
    return;
  }

  try {
    const report = await syncOfficialReleases(options);

    if (options.json) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log('MedOrbits Official Release Feed Synchronizer');
      console.log(`Version: ${VERSION}`);
      console.log(`Feeds configured: ${report.feedsConfigured}`);
      console.log(`Feeds checked: ${report.feedsChecked}`);
      console.log(`Unchanged feeds: ${report.unchangedFeeds}`);
      console.log(`Items inspected: ${report.itemsSeen}`);
      console.log(`Draft candidates: ${report.candidatesAdded}`);
      console.log(`Dry run: ${report.dryRun}`);
      console.log(`Dataset written: ${report.written}`);

      if (options.verbose) {
        for (const entry of report.diagnostics) {
          console.log(
            `${entry.source}: ${entry.status}; ` +
            `${entry.itemsSeen} items; ${entry.candidates} candidates`
          );
        }
      }

      for (const error of report.errors) {
        console.error(`${error.source}: ${error.message}`);
      }
    }

    if (!report.ok) {
      process.exitCode = 1;
    }
  } catch (error) {
    const failure = {
      ok: false,
      error: messageOf(error),
    };

    if (options.json) {
      console.log(JSON.stringify(failure, null, 2));
    } else {
      console.error(`[MedOrbits Releases] ${failure.error}`);
    }

    process.exitCode = 1;
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  VERSION,
  LIMITS,
  createReleaseCandidate,
  fetchFeed,
  getCategory,
  hostnameMatchesAllowlist,
  isAllowedHttpsUrl,
  matchesKeywords,
  parsePublishedDate,
  syncOfficialReleases,
  validateAllowedHost,
  validateNewsDataset,
  validateSource,
  validateSourceConfiguration,
};
