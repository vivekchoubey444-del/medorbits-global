import { globalIgnores } from "eslint/config";

/**
 * =============================================================================
 * MEDORBITS GLOBAL -- ESLINT IGNORE CONFIGURATION
 * File: eslint.config.ignores.mjs
 * Version: 5.0.0
 *
 * ESLint: 10.x
 * Configuration: Flat Config
 *
 * PURPOSE:
 *   Centralized global exclusions for ESLint.
 *
 * COVERAGE:
 *   - Node.js dependencies
 *   - Third-party and vendored dependencies
 *   - Build and deployment artifacts
 *   - Generated application assets
 *   - Test and coverage reports
 *   - Runtime caches and temporary files
 *   - Python-generated artifacts
 *   - Logs and debugging output
 *   - Browser testing artifacts
 *   - Environment files and private credentials
 *   - User-generated private data
 *   - Database runtime files
 *   - Operating system and editor artifacts
 *   - Generated documentation
 *
 * SECURITY:
 *   These patterns only control ESLint file discovery.
 *   They do not replace .gitignore, secret scanning,
 *   access controls, or repository security policies.
 *
 * IMPORTANT:
 *   Handwritten application source and handwritten
 *   TypeScript declarations remain eligible for linting.
 * =============================================================================
 */

// =============================================================================
// 01. NODE.JS DEPENDENCIES
// =============================================================================

const dependencyIgnores = [
  "**/node_modules/",
  "**/bower_components/"
];

// =============================================================================
// 02. THIRD-PARTY AND VENDORED DEPENDENCIES
// =============================================================================

const vendorIgnores = [
  "**/vendor/",
  "**/third_party/",
  "**/third-party/",
  "**/external/"
];

// =============================================================================
// 03. BUILD AND DEPLOYMENT OUTPUT
// =============================================================================

const buildIgnores = [
  "**/dist/",
  "**/build/",
  "**/out/",
  "**/release/",
  "**/.release/",
  "**/.next/",
  "**/.nuxt/",
  "**/.output/",
  "**/.vercel/",
  "**/.netlify/",
  "**/.turbo/",
  "**/storybook-static/"
];

// =============================================================================
// 04. COVERAGE AND TEST REPORTS
// =============================================================================

const testArtifactIgnores = [
  "**/coverage/",
  "**/.nyc_output/",
  "**/test-results/",
  "**/playwright-report/",
  "**/allure-results/",
  "**/allure-report/",
  "**/blob-report/",
  "**/cypress/videos/",
  "**/cypress/screenshots/"
];

// =============================================================================
// 05. GENERATED APPLICATION ASSETS
// =============================================================================

const generatedAssetIgnores = [
  "public/assets/generated/",
  "assets/generated/",
  "**/generated/",

  "**/*.generated.js",
  "**/*.generated.cjs",
  "**/*.generated.mjs",
  "**/*.generated.jsx",
  "**/*.generated.ts",
  "**/*.generated.tsx",

  "**/*.compiled.js",
  "**/*.compiled.cjs",
  "**/*.compiled.mjs",

  "**/*.bundle.js",
  "**/*.bundle.cjs",
  "**/*.bundle.mjs",

  "**/*.chunk.js",
  "**/*.chunk.cjs",
  "**/*.chunk.mjs",

  "**/*.min.js",
  "**/*.min.cjs",
  "**/*.min.mjs",
  "**/*.min.jsx",
  "**/*.min.css",

  "**/*.map"
];

// =============================================================================
// 06. GENERATED TYPESCRIPT DECLARATIONS
// =============================================================================

// Handwritten .d.ts, .d.cts and .d.mts files are deliberately preserved.

const generatedDeclarationIgnores = [
  "**/*.generated.d.ts",
  "**/*.generated.d.cts",
  "**/*.generated.d.mts"
];

// =============================================================================
// 07. CACHE AND TEMPORARY FILES
// =============================================================================

const cacheIgnores = [
  "**/.cache/",
  "**/.parcel-cache/",
  "**/.turbo/",
  "**/.eslintcache",
  "**/.temp/",
  "**/.tmp/",
  "**/temp/",
  "**/tmp/"
];

// =============================================================================
// 08. PYTHON ARTIFACTS
// =============================================================================

const pythonArtifactIgnores = [
  "**/__pycache__/",
  "**/*.pyc",
  "**/*.pyo",
  "**/.venv/",
  "**/venv/",
  "**/.pytest_cache/",
  "**/.mypy_cache/",
  "**/.ruff_cache/"
];

// =============================================================================
// 09. LOGS AND DEBUG OUTPUT
// =============================================================================

const logIgnores = [
  "**/logs/",
  "**/*.log",
  "**/npm-debug.log*",
  "**/yarn-debug.log*",
  "**/pnpm-debug.log*",
  "**/debug.log",
  "**/error.log"
];

// =============================================================================
// 10. ENVIRONMENT FILES
// =============================================================================

// Actual environment files are excluded.
//
// Common environment templates are explicitly re-included so that
// they remain available for static analysis and configuration review.
//
// Never put actual credentials in environment templates.

const environmentIgnores = [
  "**/.env",
  "**/.env.*",

  "!**/.env.example",
  "!**/.env.sample",
  "!**/.env.template",

  "!**/.env.example.*",
  "!**/.env.sample.*",
  "!**/.env.template.*"
];

// =============================================================================
// 11. PRIVATE CREDENTIALS AND CERTIFICATES
// =============================================================================

const credentialIgnores = [
  "**/secrets/",
  "**/credentials/",
  "**/certificates/",

  "**/*.pem",
  "**/*.key",
  "**/*.p12",
  "**/*.pfx",
  "**/*.p8",

  "**/id_rsa",
  "**/id_ed25519"
];

// =============================================================================
// 12. USER-GENERATED AND PRIVATE DATA
// =============================================================================

const privateDataIgnores = [
  "**/uploads/",
  "**/user-uploads/",
  "**/user-documents/",
  "**/private-documents/",
  "**/storage/private/",
  "**/backups/",
  "**/database/backups/",

  "storage/test-uploads/",
  "storage/test-tmp/",
  "storage/test-backups/"
];

// =============================================================================
// 13. DATABASE RUNTIME ARTIFACTS
// =============================================================================

const databaseArtifactIgnores = [
  "**/*.sqlite",
  "**/*.sqlite3",
  "**/*.db",
  "**/*.dump",
  "**/*.bak",

  "database/runtime/",
  "database/data/"
];

// =============================================================================
// 14. OPERATING SYSTEM FILES
// =============================================================================

const operatingSystemIgnores = [
  "**/.DS_Store",
  "**/Thumbs.db",
  "**/desktop.ini"
];

// =============================================================================
// 15. IDE AND EDITOR TEMPORARY FILES
// =============================================================================

const editorIgnores = [
  "**/.idea/",
  "**/*.swp",
  "**/*.swo",
  "**/*.swn",
  "**/*~",
  "**/*.orig",
  "**/*.rej"
];

// =============================================================================
// 16. GENERATED DOCUMENTATION
// =============================================================================

const documentationIgnores = [
  "**/docs/generated/",
  "**/documentation/generated/"
];

// =============================================================================
// 17. ADDITIONAL TOOL OUTPUT
// =============================================================================

const toolArtifactIgnores = [
  "**/.sass-cache/",
  "**/.stylelintcache",
  "**/.vite/",
  "**/.vitest/",
  "**/.angular/",
  "**/.svelte-kit/",
  "**/.astro/",
  "**/.docusaurus/",
  "**/.serverless/",
  "**/.terraform/"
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
  ...toolArtifactIgnores
];

// =============================================================================
// 19. ESLINT GLOBAL IGNORE CONFIGURATION
// =============================================================================

export const medorbitsGlobalIgnores = globalIgnores(
  medorbitsGlobalIgnorePatterns,
  "MedOrbits Global Ignore Policy"
);

// =============================================================================
// 20. DEFAULT EXPORT
// =============================================================================

export default [
  medorbitsGlobalIgnores
];

// =============================================================================
// END OF MEDORBITS GLOBAL ESLINT IGNORE CONFIGURATION
// =============================================================================
