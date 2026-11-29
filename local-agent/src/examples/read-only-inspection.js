
'use strict';

/**
 * MedOrbits Local Agent
 * File: /local-agent/src/examples/read-only-inspection.js
 * Version: 1.2.0
 *
 * Purpose:
 *   Safely inspect and inventory a repository without modifying files.
 *
 * Runtime: Node.js 20+
 *
 * Usage:
 *   node local-agent/src/examples/read-only-inspection.js
 *
 * Custom repository:
 *   MEDORBITS_REPO_ROOT=/path/to/repository \
 *   node local-agent/src/examples/read-only-inspection.js
 */

const fs = require('node:fs');
const path = require('node:path');

const {
  createReadOnlyRepository
} = require('../safety/read-only');

const DEFAULTS = Object.freeze({
  maxFileBytes: 2 * 1024 * 1024,
  maxTotalBytes: 10 * 1024 * 1024,
  maxDirectoryEntries: 100,
  maxDepth: 5,
  inventoryDepth: 3,
  inventoryEntries: 100
});

function validateNodeVersion() {
  const major = Number(process.versions.node.split('.')[0]);

  if (!Number.isInteger(major) || major < 20) {
    throw new Error('Node.js 20 or newer is required.');
  }
}

function resolveRepositoryRoot(environment = process.env) {
  const requestedRoot = path.resolve(
    environment.MEDORBITS_REPO_ROOT || process.cwd()
  );

  let stat;

  try {
    stat = fs.statSync(requestedRoot);
  } catch (error) {
    throw new Error(
      `Repository root does not exist or is inaccessible: ${requestedRoot}`,
      { cause: error }
    );
  }

  if (!stat.isDirectory()) {
    throw new Error('Configured repository root is not a directory.');
  }

  return fs.realpathSync(requestedRoot);
}

function validateInventory(inventory) {
  if (
    !inventory ||
    typeof inventory !== 'object' ||
    Array.isArray(inventory)
  ) {
    throw new Error(
      'Read-only repository returned an invalid inventory.'
    );
  }

  return inventory;
}

function main(options = {}) {
  let repository;

  try {
    validateNodeVersion();

    const root = options.root
      ? path.resolve(options.root)
      : resolveRepositoryRoot(
          options.environment || process.env
        );

    const repositoryFactory =
      options.createRepository || createReadOnlyRepository;

    repository = repositoryFactory({
      root,
      maxFileBytes: DEFAULTS.maxFileBytes,
      maxTotalBytes: DEFAULTS.maxTotalBytes,
      maxDirectoryEntries: DEFAULTS.maxDirectoryEntries,
      maxDepth: DEFAULTS.maxDepth
    });

    if (
      !repository ||
      typeof repository.inventory !== 'function' ||
      typeof repository.close !== 'function'
    ) {
      throw new Error(
        'Read-only repository must implement inventory() and close().'
      );
    }

    const inventory = repository.inventory('.', {
      maxDepth: DEFAULTS.inventoryDepth,
      maxEntries: DEFAULTS.inventoryEntries
    });

    const safeInventory = validateInventory(inventory);

    const output = {
      status: 'succeeded',
      mode: 'read-only',
      repositoryRoot: root,
      limits: {
        maxFileBytes: DEFAULTS.maxFileBytes,
        maxTotalBytes: DEFAULTS.maxTotalBytes,
        maxDirectoryEntries: DEFAULTS.maxDirectoryEntries,
        maxDepth: DEFAULTS.maxDepth
      },
      inventory: safeInventory
    };

    process.stdout.write(
      `${JSON.stringify(output, null, 2)}\n`
    );

    return output;
  } catch (error) {
    process.stderr.write(
      `${JSON.stringify({
        status: 'failed',
        mode: 'read-only',
        error: {
          code: error.code || 'INSPECTION_ERROR',
          message: error.message || 'Repository inspection failed.'
        }
      }, null, 2)}\n`
    );

    process.exitCode = 1;

    return {
      status: 'failed',
      error: error.message || 'Repository inspection failed.'
    };
  } finally {
    if (repository && typeof repository.close === 'function') {
      try {
        repository.close();
      } catch (error) {
        process.stderr.write(
          `Repository cleanup warning: ${
            error.message || 'Unable to close repository.'
          }\n`
        );

        process.exitCode = 1;
      }
    }
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  DEFAULTS,
  validateNodeVersion,
  resolveRepositoryRoot,
  validateInventory,
  main
};
