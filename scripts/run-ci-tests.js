'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const suite = require('../tests/ci-suite.json');

const missing = suite.files.filter((file) => !fs.existsSync(path.join(ROOT, file)));
if (missing.length > 0) {
  console.error(`CI suite references missing test files:\n${missing.join('\n')}`);
  process.exit(1);
}

const result = spawnSync(process.execPath, ['--test', ...suite.files], {
  cwd: ROOT,
  stdio: 'inherit'
});

process.exit(result.status === null ? 1 : result.status);
