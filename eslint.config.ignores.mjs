import { globalIgnores } from 'eslint/config';

/**
 * =============================================================================
 * MEDORBITS -- GLOBAL ESLINT IGNORE CONFIGURATION
 * File: /eslint.config.ignores.mjs
 * Version: 5.1.0
 *
 * ESLint: 10.x
 * Configuration: Flat Config
 * Runtime: Node.js >= 22.13.0
 * Module system: ES Modules
 *
 * PURPOSE:
 *   Centralized global exclusions for ESLint.
 *
 * SECURITY:
 *   These patterns control ESLint file discovery only.
 *   They do not replace .gitignore, secret scanning,
 *   access controls, or repository security policies.
 *
 * SOURCE PRESERVATION:
 *   Handwritten JavaScript, TypeScript, and declaration files
 *   remain eligible for linting unless explicitly generated.
 *
 * =============================================================================
 */

// =============================================================================
// 01. NODE.JS DEPENDENCIES
// =============================================================================

const dependencyIgnores = [
  '**/node_modules/',
  '**/bower_components/',
  '**/jspm_packages/',
];

// =============================================================================
// 02. THIRD-PARTY AND VENDORED DEPENDENCIES
// =============================================================================

const vendorIgnores = [
  '**/vendor/',
  '**/third_party/',
  '**/third-party/',
  '**/external/',
];

// =============================================================================
// 03. BUILD AND DEPLOYMENT OUTPUT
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
// 04. COVERAGE AND TEST REPORTS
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
// 05. GENERATED APPLICATION ASSETS
// =============================================================================

const generatedAssetIgnores = [
  'public/assets/generated/',
  'assets/generated/',
  '**/generated/',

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
// 06. GENERATED TYPESCRIPT DECLARATIONS
// =============================================================================

// Handwritten declaration files remain eligible for linting.

const generatedDeclarationIgnores = [
  '**/*.generated.d.ts',
  '**/*.generated.d.cts',
  '**/*.generated.d.mts',
];

// =============================================================================
// 07. CACHE AND TEMPORARY FILES
// =============================================================================

const cacheIgnores = [
  '**/.cache/',
  '**/.parcel-cache/',
  '**/.turbo/',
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
// 08. PYTHON ARTIFACTS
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
// 09. LOGS AND DEBUG OUTPUT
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
// 10. ENVIRONMENT FILES
// =============================================================================

// Actual environment files are excluded.
//
// Approved templates are explicitly re-included.
//
// IMPORTANT:
//   Templates must contain placeholders and synthetic values only.
//   Never place working credentials in example environment files.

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
// 11. PRIVATE CREDENTIAL FILES
// =============================================================================

// Avoid excluding entire credentials/ and certificates/ directories:
// they may contain maintained validation or integration source code.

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
// 12. USER-GENERATED AND PRIVATE RUNTIME DATA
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
// 13. DATABASE RUNTIME ARTIFACTS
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
// 14. OPERATING SYSTEM FILES
// =============================================================================

const operatingSystemIgnores = [
  '**/.DS_Store',
  '**/Thumbs.db',
  '**/desktop.ini',
  '**/Desktop.ini',
];

// =============================================================================
// 15. IDE AND EDITOR TEMPORARY FILES
// =============================================================================

const editorIgnores = [
  '**/.idea/',
  '**/*.swp',
  '**/*.swo',
  '**/*.swn',
  '**/*~',
  '**/*.orig',
  '**/*.rej',
];

// =============================================================================
// 16. GENERATED DOCUMENTATION
// =============================================================================

const documentationIgnores = [
  '**/docs/generated/',
  '**/documentation/generated/',
  '**/typedoc/',
  '**/_api/',
];

// =============================================================================
// 17. VERSION CONTROL AND CONTAINER ARTIFACTS
// =============================================================================

const repositoryArtifactIgnores = [
  '**/.git/',
  '**/.hg/',
  '**/.svn/',
  '**/.docker-cache/',
  '**/.render-cache/',
];

// =============================================================================
// 18. COMBINED GLOBAL IGNORE RULES
// =============================================================================

export const medorbitsGlobalIgnorePatterns = [
  ...dependencyIgnores,
  ...vendorIgnores,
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
  ...operatingSystemIgnores,
  ...editorIgnores,
  ...documentationIgnores,
  ...repositoryArtifactIgnores,
];

// =============================================================================
// 19. ESLINT GLOBAL IGNORE CONFIGURATION
// =============================================================================

export const medorbitsGlobalIgnores = globalIgnores(
  medorbitsGlobalIgnorePatterns,
  'MedOrbits Global Ignore Policy',
);

// =============================================================================
// 20. DEFAULT EXPORT
// =============================================================================

export default [medorbitsGlobalIgnores];

// =============================================================================
// END OF MEDORBITS GLOBAL ESLINT IGNORE CONFIGURATION
// =============================================================================
