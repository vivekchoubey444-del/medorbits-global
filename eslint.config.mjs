/**
 * =============================================================================
 * MEDORBITS -- ENTERPRISE ESLINT FLAT CONFIGURATION
 * File: /eslint.config.mjs
 * Version: 5.0.0
 *
 * Requirements:
 *   Node.js >= 22.13.0
 *   ESLint 10.x
 *
 * Required development dependencies:
 *   eslint
 *   @eslint/js
 *   globals
 *   eslint-config-prettier
 *
 * Separate configuration:
 *   eslint.config.ignores.mjs
 *
 * PROJECT ARCHITECTURE:
 *   - ES Modules by default
 *   - CommonJS only in .cjs files
 *   - Node.js backend
 *   - Browser frontend
 *   - PostgreSQL-backed application
 *   - JavaScript, MJS and CJS source
 *
 * VALIDATION:
 *   - ESLint recommended rules
 *   - Undefined variable detection
 *   - Unused variable detection
 *   - JavaScript correctness
 *   - Node.js environment validation
 *   - Browser global validation
 *   - Test environment globals
 *   - CommonJS compatibility
 *   - Prettier compatibility
 *
 * IMPORTANT:
 *   Global ignore rules are maintained separately.
 *   Do not create or depend on .eslintignore.
 * =============================================================================
 */

import js from '@eslint/js';
import globals from 'globals';
import eslintConfigPrettier from 'eslint-config-prettier/flat';

import medorbitsGlobalIgnores from './eslint.config.ignores.mjs';

// =============================================================================
// 01. SHARED JAVASCRIPT RULES
// =============================================================================

const commonRules = {
  // ---------------------------------------------------------------------------
  // JavaScript correctness
  // ---------------------------------------------------------------------------

  'no-undef': 'error',
  'no-unreachable': 'error',
  'no-constant-condition': ['error', { checkLoops: false }],
  'valid-typeof': 'error',
  'use-isnan': 'error',
  'constructor-super': 'error',
  'no-dupe-keys': 'error',
  'no-duplicate-case': 'error',
  'no-func-assign': 'error',
  'no-import-assign': 'error',
  'no-irregular-whitespace': 'error',
  'no-sparse-arrays': 'error',
  'no-unsafe-finally': 'error',
  'no-unsafe-negation': 'error',

  // ---------------------------------------------------------------------------
  // Code quality
  // ---------------------------------------------------------------------------

  eqeqeq: ['error', 'always', { null: 'ignore' }],
  curly: ['error', 'all'],
  'default-case-last': 'error',
  'dot-notation': 'warn',
  'no-alert': 'warn',
  'no-caller': 'error',
  'no-eval': 'error',
  'no-extend-native': 'error',
  'no-new-func': 'error',
  'no-new-wrappers': 'error',
  'no-octal': 'error',
  'no-proto': 'error',
  'no-script-url': 'error',
  'no-sequences': 'error',
  'no-var': 'error',
  'prefer-const': 'error',
  'prefer-template': 'warn',
  'object-shorthand': 'warn',
  yoda: 'error',

  // ---------------------------------------------------------------------------
  // Promise handling
  // ---------------------------------------------------------------------------

  'prefer-promise-reject-errors': 'error',

  // ---------------------------------------------------------------------------
  // Unused variables
  // ---------------------------------------------------------------------------

  'no-unused-vars': [
    'warn',
    {
      vars: 'all',
      args: 'after-used',
      argsIgnorePattern: '^_',
      caughtErrors: 'none',
      ignoreRestSiblings: true,
      varsIgnorePattern: '^_',
    },
  ],

  // ---------------------------------------------------------------------------
  // Intentional exceptions
  // ---------------------------------------------------------------------------

  'no-control-regex': 'off',
};

// =============================================================================
// 02. SHARED LANGUAGE OPTIONS
// =============================================================================

const commonLanguageOptions = {
  ecmaVersion: 'latest',
  sourceType: 'module',
};

// =============================================================================
// 03. ENVIRONMENT GLOBALS
// =============================================================================

const nodeGlobals = {
  ...globals.node,
};

const browserGlobals = {
  ...globals.browser,
};

const testGlobals = {
  ...globals.node,
  ...globals.jest,
  ...globals.mocha,
  ...globals.vitest,
};

// =============================================================================
// 04. NODE.JS BACKEND SOURCE DISCOVERY
// =============================================================================

const nodeFiles = [
  'server.js',
  'server/**/*.js',
  'server/**/*.mjs',

  'src/**/*.js',
  'src/**/*.mjs',

  'api/**/*.js',
  'api/**/*.mjs',

  'controllers/**/*.js',
  'controllers/**/*.mjs',

  'models/**/*.js',
  'models/**/*.mjs',

  'routes/**/*.js',
  'routes/**/*.mjs',

  'middleware/**/*.js',
  'middleware/**/*.mjs',

  'middlewares/**/*.js',
  'middlewares/**/*.mjs',

  'services/**/*.js',
  'services/**/*.mjs',

  'config/**/*.js',
  'config/**/*.mjs',

  'scripts/**/*.js',
  'scripts/**/*.mjs',

  'tools/**/*.js',
  'tools/**/*.mjs',

  'workers/**/*.js',
  'workers/**/*.mjs',

  'jobs/**/*.js',
  'jobs/**/*.mjs',
];

// =============================================================================
// 05. BROWSER SOURCE DISCOVERY
// =============================================================================

const browserFiles = [
  'assets/js/**/*.js',
  'assets/js/**/*.mjs',

  'public/**/*.js',
  'public/**/*.mjs',

  'frontend/**/*.js',
  'frontend/**/*.mjs',
];

// =============================================================================
// 06. TEST SOURCE DISCOVERY
// =============================================================================

const testFiles = [
  'tests/**/*.{js,mjs,cjs}',
  'test/**/*.{js,mjs,cjs}',

  '**/*.test.{js,mjs,cjs}',
  '**/*.spec.{js,mjs,cjs}',

  '**/__tests__/**/*.{js,mjs,cjs}',
];

// =============================================================================
// 07. ROOT CONFIGURATION AND TOOLING FILES
// =============================================================================

const toolingFiles = [
  '*.config.js',
  '*.config.mjs',
  '*.config.cjs',

  'eslint.config.js',
  'eslint.config.mjs',
  'eslint.config.cjs',

  'commitlint.config.js',
  'commitlint.config.mjs',
  'commitlint.config.cjs',

  'prettier.config.js',
  'prettier.config.mjs',
  'prettier.config.cjs',

  'scripts/**/*.js',
  'scripts/**/*.mjs',

  'tools/**/*.js',
  'tools/**/*.mjs',
];

// =============================================================================
// 08. COMMONJS FILE DISCOVERY
// =============================================================================

const commonjsFiles = ['**/*.cjs'];

// =============================================================================
// 09. ESLINT FLAT CONFIGURATION
// =============================================================================

export default [
  // ===========================================================================
  // GLOBAL IGNORE CONFIGURATION
  // ===========================================================================

  ...medorbitsGlobalIgnores,

  // ===========================================================================
  // ESLINT RECOMMENDED RULES
  // ===========================================================================

  {
    ...js.configs.recommended,

    name: 'medorbits/eslint-recommended',
  },

  // ===========================================================================
  // BASE JAVASCRIPT CONFIGURATION
  // ===========================================================================

  {
    name: 'medorbits/base-javascript',

    files: ['**/*.{js,mjs,cjs}'],

    languageOptions: {
      ...commonLanguageOptions,
    },

    linterOptions: {
      reportUnusedDisableDirectives: 'error',
      reportUnusedInlineConfigs: 'error',
    },

    rules: {
      ...commonRules,
    },
  },

  // ===========================================================================
  // NODE.JS BACKEND AND TOOLING
  // ===========================================================================

  {
    name: 'medorbits/node-backend',

    files: nodeFiles,

    ignores: [
      '**/*.cjs',
      '**/*.test.js',
      '**/*.test.mjs',
      '**/*.test.cjs',
      '**/*.spec.js',
      '**/*.spec.mjs',
      '**/*.spec.cjs',
    ],

    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',

      globals: nodeGlobals,
    },

    rules: {
      ...commonRules,

      'no-console': 'off',
    },
  },

  // ===========================================================================
  // ROOT CONFIGURATION AND TOOLING
  // ===========================================================================

  {
    name: 'medorbits/tooling',

    files: toolingFiles,

    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',

      globals: nodeGlobals,
    },

    rules: {
      ...commonRules,

      'no-console': 'off',
    },
  },

  // ===========================================================================
  // COMMONJS SOURCE
  // ===========================================================================

  {
    name: 'medorbits/commonjs',

    files: commonjsFiles,

    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'commonjs',

      globals: nodeGlobals,
    },

    rules: {
      ...commonRules,

      'no-console': 'off',
    },
  },

  // ===========================================================================
  // BROWSER JAVASCRIPT
  // ===========================================================================

  {
    name: 'medorbits/browser',

    files: browserFiles,

    ignores: [
      'assets/js/modules/**/*.js',
      'assets/js/modules/**/*.mjs',

      '**/*.test.js',
      '**/*.test.mjs',
      '**/*.test.cjs',

      '**/*.spec.js',
      '**/*.spec.mjs',
      '**/*.spec.cjs',
    ],

    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',

      globals: browserGlobals,
    },

    rules: {
      ...commonRules,

      'no-console': 'warn',
      'no-alert': 'warn',

      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
    },
  },

  // ===========================================================================
  // AUTOMATED TEST FILES -- ES MODULES
  // ===========================================================================

  {
    name: 'medorbits/test-files-esm',

    files: [
      'tests/**/*.{js,mjs}',
      'test/**/*.{js,mjs}',

      '**/*.test.{js,mjs}',
      '**/*.spec.{js,mjs}',

      '**/__tests__/**/*.{js,mjs}',
    ],

    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',

      globals: testGlobals,
    },

    rules: {
      ...commonRules,

      'no-console': 'off',
      'no-unused-expressions': 'off',
    },
  },

  // ===========================================================================
  // AUTOMATED TEST FILES -- COMMONJS
  // ===========================================================================

  {
    name: 'medorbits/test-files-commonjs',

    files: [
      'tests/**/*.cjs',
      'test/**/*.cjs',

      '**/*.test.cjs',
      '**/*.spec.cjs',

      '**/__tests__/**/*.cjs',
    ],

    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'commonjs',

      globals: testGlobals,
    },

    rules: {
      ...commonRules,

      'no-console': 'off',
      'no-unused-expressions': 'off',
    },
  },

  // ===========================================================================
  // ESM MODULE ENFORCEMENT
  // ===========================================================================

  {
    name: 'medorbits/esm',

    files: ['**/*.mjs'],

    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
    },
  },

  // ===========================================================================
  // PRETTIER COMPATIBILITY
  //
  // Must remain last so formatting rules are disabled where necessary.
  // ===========================================================================

  {
    ...eslintConfigPrettier,

    name: 'medorbits/prettier-compatibility',
  },
];

// =============================================================================
// END OF MEDORBITS ENTERPRISE ESLINT FLAT CONFIGURATION
// =============================================================================
