/**
 * =============================================================================
 * MEDORBITS | ENTERPRISE ESLINT FLAT CONFIGURATION
 * File: /eslint.config.mjs
 * Version: 5.1.0
 *
 * Runtime: Node.js >=22.13.0
 * ESLint: 10.x
 * Module: ES Modules
 *
 * Scope:
 *   - Node.js backend and tooling
 *   - Browser and service-worker JavaScript
 *   - ESM and CommonJS
 *   - Jest, Vitest and Node.js tests
 *
 * Dependencies:
 *   eslint, @eslint/js, globals, eslint-config-prettier
 *
 * Global ignores:
 *   ./eslint.config.ignores.mjs
 * =============================================================================
 */

import js from '@eslint/js';
import globals from 'globals';
import eslintConfigPrettier from 'eslint-config-prettier/flat';

import medorbitsGlobalIgnores from './eslint.config.ignores.mjs';

// =============================================================================
// 01. SHARED RULES
// =============================================================================

const sourceFiles = ['**/*.{js,mjs,cjs}'];

const commonRules = {
  // Correctness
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

  // Maintainability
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
  'prefer-promise-reject-errors': 'error',
  'prefer-template': 'warn',
  'object-shorthand': 'warn',
  yoda: 'error',

  // Unused declarations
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

  'no-control-regex': 'off',
};

// =============================================================================
// 02. NODE.JS SOURCE DISCOVERY
// =============================================================================

const nodeFiles = [
  'server.js',
  'middleware.js',
  'worker.js',

  'server/**/*.{js,mjs}',
  'api/**/*.{js,mjs}',
  'src/**/*.{js,mjs}',

  'controllers/**/*.{js,mjs}',
  'models/**/*.{js,mjs}',
  'routes/**/*.{js,mjs}',
  'middleware/**/*.{js,mjs}',
  'middlewares/**/*.{js,mjs}',
  'services/**/*.{js,mjs}',
  'config/**/*.{js,mjs}',

  'scripts/**/*.{js,mjs}',
  'tools/**/*.{js,mjs}',
  'workers/**/*.{js,mjs}',
  'jobs/**/*.{js,mjs}',
  'database/**/*.{js,mjs}',
  'migrations/**/*.{js,mjs}',
  'security/**/*.{js,mjs}',
  'infrastructure/**/*.{js,mjs}',
  'deployment/**/*.{js,mjs}',

  'packages/**/*.{js,mjs}',
  'local-agent/**/*.{js,mjs}',
  'openai/**/*.{js,mjs}',
  'shell/**/*.{js,mjs}',

  '.github/scripts/**/*.{js,mjs}',

  '*.config.{js,mjs}',
  '*.js',
  '*.mjs',
];

// =============================================================================
// 03. BROWSER SOURCE DISCOVERY
// =============================================================================

const browserFiles = [
  'assets/js/**/*.{js,mjs}',
  'public/**/*.{js,mjs}',
  'frontend/**/*.{js,mjs}',

  'pages/**/*.{js,mjs}',
  'career/**/*.{js,mjs}',
  'education/**/*.{js,mjs}',
  'account/**/*.{js,mjs}',
  'support/**/*.{js,mjs}',
  'modules/**/*.{js,mjs}',
  'js/**/*.{js,mjs}',

  'admin/**/*.{js,mjs}',
  'apps/**/*.{js,mjs}',
  'mobile/src/**/*.{js,mjs}',
  'mobile/public/**/*.{js,mjs}',

  'pwa-register.js',
  'local-agent/public/**/*.{js,mjs}',
];

// =============================================================================
// 04. TEST DISCOVERY
// =============================================================================

const testFiles = [
  '**/test/**/*.{js,mjs}',
  '**/tests/**/*.{js,mjs}',
  '**/__tests__/**/*.{js,mjs}',
  '**/*.test.{js,mjs}',
  '**/*.spec.{js,mjs}',
];

const testCommonJsFiles = [
  '**/test/**/*.cjs',
  '**/tests/**/*.cjs',
  '**/__tests__/**/*.cjs',
  '**/*.test.cjs',
  '**/*.spec.cjs',
];

// =============================================================================
// 05. FLAT CONFIGURATION
// =============================================================================

export default [

  // ---------------------------------------------------------------------------
  // Global exclusions
  // ---------------------------------------------------------------------------

  ...medorbitsGlobalIgnores,

  // ---------------------------------------------------------------------------
  // ESLint recommended rules
  // ---------------------------------------------------------------------------

  {
    ...js.configs.recommended,
    name: 'medorbits/recommended',
    files: sourceFiles,
  },

  // ---------------------------------------------------------------------------
  // Shared JavaScript policy
  // ---------------------------------------------------------------------------

  {
    name: 'medorbits/base-javascript',
    files: sourceFiles,

    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
    },

    linterOptions: {
      reportUnusedDisableDirectives: 'error',
      reportUnusedInlineConfigs: 'error',
    },

    rules: commonRules,
  },

  // ---------------------------------------------------------------------------
  // Node.js backend and tooling
  // ---------------------------------------------------------------------------

  {
    name: 'medorbits/node',
    files: nodeFiles,

    ignores: [
      'pwa-register.js',
      'service-worker.js',
      'local-agent/public/**',
    ],

    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: globals.node,
    },

    rules: {
      ...commonRules,
      'no-console': 'off',
    },
  },

  // ---------------------------------------------------------------------------
  // Browser JavaScript
  // ---------------------------------------------------------------------------

  {
    name: 'medorbits/browser',
    files: browserFiles,

    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: globals.browser,
    },

    rules: {
      ...commonRules,
      'no-console': 'warn',
      'no-alert': 'warn',
    },
  },

  // ---------------------------------------------------------------------------
  // Service worker
  // ---------------------------------------------------------------------------

  {
    name: 'medorbits/service-worker',

    files: [
      'service-worker.js',
      '**/service-worker.js',
      '**/*service-worker*.mjs',
    ],

    languageOptions: {
      globals: {
        ...globals.serviceworker,
        self: 'readonly',
        caches: 'readonly',
        clients: 'readonly',
        registration: 'readonly',
        skipWaiting: 'readonly',
      },
    },
  },

  // ---------------------------------------------------------------------------
  // ESM tests: Node.js, Jest and Vitest
  // ---------------------------------------------------------------------------

  {
    name: 'medorbits/tests-esm',
    files: testFiles,

    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',

      globals: {
        ...globals.node,
        ...globals.jest,
        ...globals.vitest,
      },
    },

    rules: {
      ...commonRules,
      'no-console': 'off',
      'no-unused-expressions': 'off',
    },
  },

  // ---------------------------------------------------------------------------
  // CommonJS source
  // ---------------------------------------------------------------------------

  {
    name: 'medorbits/commonjs',
    files: ['**/*.cjs'],

    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'commonjs',
      globals: globals.node,
    },

    rules: {
      ...commonRules,
      'no-console': 'off',
    },
  },

  // ---------------------------------------------------------------------------
  // CommonJS tests
  // ---------------------------------------------------------------------------

  {
    name: 'medorbits/tests-commonjs',
    files: testCommonJsFiles,

    languageOptions: {
      sourceType: 'commonjs',

      globals: {
        ...globals.node,
        ...globals.jest,
        ...globals.vitest,
      },
    },

    rules: {
      ...commonRules,
      'no-console': 'off',
      'no-unused-expressions': 'off',
    },
  },

  // ---------------------------------------------------------------------------
  // Prettier compatibility -- always last
  // ---------------------------------------------------------------------------

  {
    ...eslintConfigPrettier,
    name: 'medorbits/prettier-compatibility',
    files: sourceFiles,
  },

];

// =============================================================================
// END OF MEDORBITS ESLINT CONFIGURATION
// =============================================================================