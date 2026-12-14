import { globalIgnores } from 'eslint/config';

/**
 * =============================================================================
 * MEDORBITS | GLOBAL ESLINT IGNORE POLICY
 * File: /eslint.config.ignores.mjs
 * Version: 5.2.0
 *
 * Runtime: Node.js >= 22.13.0 | ESLint: 10.x | ESM | Flat Config
 *
 * PURPOSE
 *   Centralize repository-wide ESLint discovery exclusions.
 *
 * SCOPE
 *   These patterns affect ESLint only. They do not replace .gitignore,
 *   secret scanning, access controls, or repository security controls.
 *
 * PRESERVATION
 *   Handwritten JavaScript, TypeScript, and declaration files remain
 *   eligible for linting unless explicitly excluded below.
 * =============================================================================
 */

// =============================================================================
// 01 | DEPENDENCIES AND VENDORED CODE
// =============================================================================

const dependencyIgnores = [
  '**/node_modules/',
  '**/bower_components/',
  '**/jspm_packages/',
  '**/vendor/',
  '**/third_party/',
  '**/third-party/',
  '**/external/',
];

// =============================================================================
// 02 | BUILD, FRAMEWORK, AND DEPLOYMENT OUTPUT
// =============================================================================

const buildIgnores = [
  '**/dist/',
  '**/build/',
  '**/out/',
  '**/target/',
  '**/release/',
  '**/.release/',
  '**/debug/',
  '**/.next/',
  '**/.nuxt/',
  '**/.output/',
  '**/.vercel/output/',
  '**/.netlify/cache/',
  '**/.turbo/',
  '**/storybook-static/',
];

// =============================================================================
// 03 | TEST AND COVERAGE ARTIFACTS
// =============================================================================

const testArtifactIgnores = [
  '**/coverage/',
  '**/.nyc_output/',
  '**/test-results/',
  '**/test-artifacts/',
  '**/playwright-report/',
  '**/playwright/.cache/',
  '**/allure-results/',
  '**/allure-report/',
  '**/blob-report/',
  '**/cypress/videos/',
  '**/cypress/screenshots/',
  '**/reports/generated/',
  '**/coverage-report/',
];

// =============================================================================
// 04 | GENERATED AND COMPILED ASSETS
// =============================================================================

const generatedAssetIgnores = [
  '**/generated/',
  'public/assets/generated/',
  'assets/generated/',

  '**/*.generated.js',
  '**/*.generated.cjs',
  '**/*.generated.mjs',
  '**/*.generated.jsx',
  '**/*.generated.ts',
  '**/*.generated.tsx',

  '**/*.compiled.js',
  '**/*.compiled.cjs',
  '**/*.compiled.mjs',

  '**/*.bundle.js',
  '**/*.bundle.cjs',
  '**/*.bundle.mjs',
  '**/*.bundle.css',

  '**/*.chunk.js',
  '**/*.chunk.cjs',
  '**/*.chunk.mjs',

  '**/*.min.js',
  '**/*.min.cjs',
  '**/*.min.mjs',
  '**/*.min.jsx',
  '**/*.min.css',

  '**/*.map',
];

// =============================================================================
// 05 | GENERATED TYPESCRIPT DECLARATIONS
// =============================================================================

// Handwritten declaration files remain eligible for linting.

const generatedDeclarationIgnores = [
  '**/*.generated.d.ts',
  '**/*.generated.d.cts',
  '**/*.generated.d.mts',
];

// =============================================================================
// 06 | CACHES AND TEMPORARY FILES
// =============================================================================

const cacheIgnores = [
  '**/.cache/',
  '**/.parcel-cache/',
  '**/.eslintcache',
  '**/.temp/',
  '**/.tmp/',
  '**/temp/',
  '**/tmp/',
  '**/.sass-cache/',
  '**/.stylelintcache',
  '**/.vite/',
  '**/.vitest/',
  '**/.angular/',
  '**/.svelte-kit/',
  '**/.astro/',
  '**/.docusaurus/',
  '**/.serverless/',
  '**/.terraform/',
];

// =============================================================================
// 07 | PYTHON RUNTIME AND TOOLING ARTIFACTS
// =============================================================================

const pythonArtifactIgnores = [
  '**/__pycache__/',
  '**/*.pyc',
  '**/*.pyo',
  '**/*.pyd',
  '**/.venv/',
  '**/venv/',
  '**/.pytest_cache/',
  '**/.mypy_cache/',
  '**/.ruff_cache/',
  '**/.tox/',
  '**/.nox/',
];

// =============================================================================
// 08 | LOGS AND PROCESS OUTPUT
// =============================================================================

const logIgnores = [
  '**/logs/',
  '**/log/',
  '**/*.log',
  '**/*.pid',
  '**/npm-debug.log*',
  '**/yarn-debug.log*',
  '**/yarn-error.log*',
  '**/pnpm-debug.log*',
  '**/debug.log',
  '**/error.log',
];

// =============================================================================
// 09 | ENVIRONMENT FILES
// =============================================================================

// Approved examples may be linted or otherwise discovered.
// They must contain placeholders and synthetic values only.

const environmentIgnores = [
  '**/.env',
  '**/.env.*',

  '!**/.env.example',
  '!**/.env.sample',
  '!**/.env.template',

  '!**/.env.test.example',
  '!**/.env.development.example',
  '!**/.env.production.example',

  '!**/.env.example.*',
  '!**/.env.sample.*',
  '!**/.env.template.*',
];

// =============================================================================
// 10 | CREDENTIALS AND PRIVATE KEYS
// =============================================================================

const credentialIgnores = [
  '**/secrets/',
  '**/.local-secrets/',
  '**/private-secrets/',
  '**/.deployment-secrets/',
  '**/.deploy-credentials/',

  '**/*.secret',
  '**/*.secrets',
  '**/*.credentials',

  '**/*.pem',
  '**/*.key',
  '**/*.p12',
  '**/*.pfx',
  '**/*.p8',
  '**/*.jks',
  '**/*.keystore',

  '**/id_rsa',
  '**/id_dsa',
  '**/id_ecdsa',
  '**/id_ed25519',
];

// =============================================================================
// 11 | USER UPLOADS AND PRIVATE RUNTIME DATA
// =============================================================================

const privateDataIgnores = [
  '**/uploads/',
  '**/user-uploads/',
  '**/private-uploads/',
  '**/user-documents/',
  '**/private-documents/',
  '**/confidential/',

  '**/storage/private/',
  '**/storage/uploads/',
  '**/storage/tmp/',
  '**/storage/test-uploads/',
  '**/storage/test-tmp/',
  '**/storage/test-backups/',

  '**/documents/private/',
  '**/documents/uploads/',

  '**/backups/',
  '**/database/backups/',
];

// =============================================================================
// 12 | DATABASE FILES AND RUNTIME DATA
// =============================================================================

const databaseArtifactIgnores = [
  '**/*.sqlite',
  '**/*.sqlite3',
  '**/*.db',
  '**/*.dump',
  '**/*.backup',
  '**/*.bak',

  '**/database/runtime/',
  '**/database/data/',
  '**/db/backups/',
];

// =============================================================================
// 13 | OPERATING SYSTEM AND EDITOR ARTIFACTS
// =============================================================================

const workstationIgnores = [
  '**/.DS_Store',
  '**/Thumbs.db',
  '**/desktop.ini',
  '**/Desktop.ini',

  '**/.idea/',
  '**/*.swp',
  '**/*.swo',
  '**/*.swn',
  '**/*~',
  '**/*.orig',
  '**/*.rej',
];

// =============================================================================
// 14 | GENERATED DOCUMENTATION AND REPOSITORY ARTIFACTS
// =============================================================================

const repositoryArtifactIgnores = [
  '**/docs/generated/',
  '**/documentation/generated/',
  '**/typedoc/',
  '**/_api/',

  '**/.git/',
  '**/.hg/',
  '**/.svn/',
  '**/.docker-cache/',
  '**/.render-cache/',
];

// =============================================================================
// 15 | COMBINED GLOBAL IGNORE RULES
// =============================================================================

export const medorbitsGlobalIgnorePatterns = [
  ...dependencyIgnores,
  ...buildIgnores,
  ...testArtifactIgnores,
  ...generatedAssetIgnores,
  ...generatedDeclarationIgnores,
  ...cacheIgnores,
  ...pythonArtifactIgnores,
  ...logIgnores,
  ...environmentIgnores,
  ...credentialIgnores,
  ...privateDataIgnores,
  ...databaseArtifactIgnores,
  ...workstationIgnores,
  ...repositoryArtifactIgnores,
];

// =============================================================================
// 16 | ESLINT GLOBAL IGNORE CONFIGURATION
// =============================================================================

export const medorbitsGlobalIgnores = globalIgnores(
  medorbitsGlobalIgnorePatterns,
  'MedOrbits Global Ignore Policy',
);

// =============================================================================
// 17 | DEFAULT EXPORT
// =============================================================================

export default [medorbitsGlobalIgnores];

// =============================================================================
// END OF MEDORBITS GLOBAL ESLINT IGNORE POLICY
// =============================================================================