/**
 * MedOrbits Global
 * File: src/workers/cleanup.worker.js
 * Version: 1.0.0
 *
 * Purpose:
 *   Safely remove expired temporary files and application artifacts.
 *
 * Safety:
 *   - Only operates inside explicitly configured directories.
 *   - Rejects paths outside the configured root.
 *   - Does not follow symbolic links.
 *   - Supports dry-run execution.
 *   - Never deletes environment files or application source files.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_CONFIG = Object.freeze({
  enabled: true,
  dryRun: false,
  retentionDays: 7,
  maxFilesPerRun: 1000,
  directories: [
    'tmp',
    'temp',
    'logs',
    '.cache',
    'test-results',
    'coverage'
  ],
  extensions: null,
  excludeNames: [
    '.env',
    '.env.example',
    '.env.template',
    'keep',
    '.gitkeep'
  ]
});

function createLogger(logger = console) {
  return {
    info(message, metadata = {}) {
      logger.info?.('[cleanup-worker] ' + message, metadata);
    },
    warn(message, metadata = {}) {
      logger.warn?.('[cleanup-worker] ' + message, metadata);
    },
    error(message, metadata = {}) {
      logger.error?.('[cleanup-worker] ' + message, metadata);
    }
  };
}

function validateConfig(config) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    throw new TypeError('Cleanup configuration must be an object.');
  }

  const retentionDays = config.retentionDays ?? DEFAULT_CONFIG.retentionDays;
  const maxFilesPerRun = config.maxFilesPerRun ?? DEFAULT_CONFIG.maxFilesPerRun;
  const directories = config.directories ?? DEFAULT_CONFIG.directories;

  if (!Number.isFinite(retentionDays) || retentionDays < 1) {
    throw new RangeError('retentionDays must be at least 1.');
  }

  if (!Number.isInteger(maxFilesPerRun) || maxFilesPerRun < 1) {
    throw new RangeError('maxFilesPerRun must be a positive integer.');
  }

  if (
    !Array.isArray(directories) ||
    directories.length === 0 ||
    directories.some(
      (directory) =>
        typeof directory !== 'string' ||
        directory.trim() === '' ||
        path.isAbsolute(directory) ||
        directory.split(/[\\/]+/).includes('..')
    )
  ) {
    throw new TypeError('directories must contain safe relative paths.');
  }

  if (
    config.extensions !== undefined &&
    config.extensions !== null &&
    (!Array.isArray(config.extensions) ||
      config.extensions.some(
        (extension) =>
          typeof extension !== 'string' ||
          !/^\.[a-z0-9]+$/i.test(extension)
      ))
  ) {
    throw new TypeError('extensions must be null or an array of extensions.');
  }

  return {
    ...DEFAULT_CONFIG,
    ...config,
    retentionDays,
    maxFilesPerRun,
    directories,
    excludeNames: config.excludeNames ?? DEFAULT_CONFIG.excludeNames
  };
}

function isInside(parent, target) {
  const relative = path.relative(parent, target);

  return (
    relative !== '' &&
    relative !== '..' &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative)
  );
}

function isExcluded(name, excludedNames) {
  return excludedNames.includes(name);
}

function isExpired(stat, cutoffTime) {
  return stat.mtimeMs < cutoffTime;
}

async function inspectDirectory(directory, options, results) {
  if (results.scanned >= options.maxFilesPerRun) {
    results.limitReached = true;
    return;
  }

  let entries;

  try {
    entries = await fs.readdir(directory, { withFileTypes: true });
  } catch (error) {
    results.errors.push({
      path: directory,
      message: error.message
    });
    return;
  }

  for (const entry of entries) {
    if (results.scanned >= options.maxFilesPerRun) {
      results.limitReached = true;
      return;
    }

    const target = path.join(directory, entry.name);

    if (isExcluded(entry.name, options.excludeNames)) {
      continue;
    }

    if (entry.isSymbolicLink()) {
      results.skipped += 1;
      continue;
    }

    if (entry.isDirectory()) {
      await inspectDirectory(target, options, results);
      continue;
    }

    if (!entry.isFile()) {
      results.skipped += 1;
      continue;
    }

    results.scanned += 1;

    if (
      options.extensions &&
      !options.extensions.includes(path.extname(entry.name).toLowerCase())
    ) {
      results.skipped += 1;
      continue;
    }

    try {
      const stat = await fs.lstat(target);

      if (!stat.isFile() || !isExpired(stat, options.cutoffTime)) {
        results.skipped += 1;
        continue;
      }

      if (options.dryRun) {
        results.wouldDelete += 1;
        results.deletedPaths.push(target);
        continue;
      }

      await fs.unlink(target);

      results.deleted += 1;
      results.deletedPaths.push(target);
    } catch (error) {
      results.errors.push({
        path: target,
        message: error.message
      });
    }
  }
}

export async function runCleanup({
  rootDir = path.resolve(__dirname, '../..'),
  config = {},
  logger = console
} = {}) {
  const log = createLogger(logger);
  const settings = validateConfig(config);

  const results = {
    startedAt: new Date().toISOString(),
    completedAt: null,
    dryRun: settings.dryRun,
    scanned: 0,
    deleted: 0,
    wouldDelete: 0,
    skipped: 0,
    errors: [],
    deletedPaths: [],
    limitReached: false
  };

  if (!settings.enabled) {
    log.info('Cleanup is disabled.');
    results.completedAt = new Date().toISOString();
    return results;
  }

  const root = await fs.realpath(path.resolve(rootDir));
  const cutoffTime =
    Date.now() - settings.retentionDays * 24 * 60 * 60 * 1000;

  const options = {
    ...settings,
    cutoffTime
  };

  log.info('Cleanup started.', {
    root,
    dryRun: settings.dryRun,
    retentionDays: settings.retentionDays
  });

  for (const relativeDirectory of settings.directories) {
    const candidate = path.resolve(root, relativeDirectory);

    if (!isInside(root, candidate)) {
      results.errors.push({
        path: candidate,
        message: 'Directory is outside the configured root.'
      });
      continue;
    }

    let directoryStat;

    try {
      directoryStat = await fs.lstat(candidate);
    } catch (error) {
      if (error.code === 'ENOENT') {
        continue;
      }

      results.errors.push({
        path: candidate,
        message: error.message
      });
      continue;
    }

    if (directoryStat.isSymbolicLink() || !directoryStat.isDirectory()) {
      results.errors.push({
        path: candidate,
        message: 'Cleanup target must be a real directory.'
      });
      continue;
    }

    const realDirectory = await fs.realpath(candidate);

    if (!isInside(root, realDirectory)) {
      results.errors.push({
        path: candidate,
        message: 'Resolved directory is outside the configured root.'
      });
      continue;
    }

    await inspectDirectory(realDirectory, options, results);
  }

  results.completedAt = new Date().toISOString();

  log.info('Cleanup completed.', {
    scanned: results.scanned,
    deleted: results.deleted,
    wouldDelete: results.wouldDelete,
    skipped: results.skipped,
    errors: results.errors.length,
    limitReached: results.limitReached
  });

  if (results.errors.length > 0) {
    log.warn('Some cleanup operations failed.', {
      errors: results.errors
    });
  }

  return results;
}

export { DEFAULT_CONFIG };

export default runCleanup;
