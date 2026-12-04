
/**
 * MedOrbits -- lint-staged Configuration
 * File: lint-staged.config.js
 * Project version: 3.0.0
 * Configuration revision: 2.0.0
 *
 * Purpose:
 * Run formatting and validation on staged files before Git commits.
 *
 * Requirements:
 * npm install --save-dev lint-staged prettier eslint
 *
 * Optional:
 * npm install --save-dev stylelint
 *
 * Compatibility:
 * Node.js >= 22
 * package.json: "type": "module"
 */

const pythonCheck = (filename) =>
  `python3 -m py_compile "${filename.replaceAll('"', '\\"')}"`;

const shellCheck = (filename) =>
  `bash -n "${filename.replaceAll('"', '\\"')}"`;

export default {
  // HTML documents
  '**/*.{html,htm}': ['prettier --write'],

  // CSS stylesheets
  '**/*.{css,scss,less}': ['prettier --write'],

  // JavaScript and JSX
  '**/*.{js,mjs,cjs,jsx}': [
    'prettier --write',
    'eslint --fix',
  ],

  // TypeScript
  '**/*.{ts,mts,cts,tsx}': [
    'prettier --write',
    'eslint --fix',
  ],

  // Vue components
  '**/*.vue': [
    'prettier --write',
    'eslint --fix',
  ],

  // JSON and JSONC configuration
  '**/*.{json,jsonc}': ['prettier --write'],

  // Markdown documentation
  '**/*.{md,mdx}': ['prettier --write'],

  // YAML configuration and GitHub Actions
  '**/*.{yml,yaml}': ['prettier --write'],

  // GraphQL documents
  '**/*.{graphql,gql}': ['prettier --write'],

  // SQL files
  '**/*.sql': ['prettier --write'],

  // Python source files
  '**/*.py': [pythonCheck],

  // Shell scripts
  '**/*.sh': [shellCheck],
};
