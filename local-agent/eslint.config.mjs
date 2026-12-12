/**
 * MedOrbits Local Agent -- ESLint Flat Configuration
 * File: /local-agent/eslint.config.mjs
 * Version: 1.2.0
 *
 * Runtime: Node.js >= 20
 * Linter: ESLint >= 9
 * Preset: @eslint/js >= 9
 *
 * Module support:
 * - ES Modules (.js, .mjs)
 * - CommonJS (.cjs and explicitly designated server.js)
 * - Browser-side JavaScript
 * - Node.js tooling and configuration files
 * - Vitest and Jest test files
 *
 * Commands:
 *   npx eslint .
 *   npx eslint . --fix
 *   npx eslint . --max-warnings 0
 */

import js from '@eslint/js';

const NODE_GLOBALS = Object.freeze({
  process: 'readonly',
  Buffer: 'readonly',
  console: 'readonly',
  global: 'readonly',
  globalThis: 'readonly',

  require: 'readonly',
  module: 'readonly',
  exports: 'readonly',
  __dirname: 'readonly',
  __filename: 'readonly',

  URL: 'readonly',
  URLSearchParams: 'readonly',

  AbortController: 'readonly',
  AbortSignal: 'readonly',

  TextEncoder: 'readonly',
  TextDecoder: 'readonly',

  setTimeout: 'readonly',
  clearTimeout: 'readonly',
  setInterval: 'readonly',
  clearInterval: 'readonly',
  setImmediate: 'readonly',
  clearImmediate: 'readonly',
  queueMicrotask: 'readonly',

  fetch: 'readonly',
  structuredClone: 'readonly',

  Blob: 'readonly',
  FormData: 'readonly',
  Headers: 'readonly',
  Request: 'readonly',
  Response: 'readonly',

  ReadableStream: 'readonly',
  WritableStream: 'readonly',
  TransformStream: 'readonly',

  performance: 'readonly',
  crypto: 'readonly',

  Intl: 'readonly',
  JSON: 'readonly',
  Math: 'readonly',
  Reflect: 'readonly',
  Proxy: 'readonly',
  Symbol: 'readonly',
  BigInt: 'readonly'
});

const BROWSER_GLOBALS = Object.freeze({
  window: 'readonly',
  document: 'readonly',
  navigator: 'readonly',
  location: 'readonly',
  history: 'readonly',

  HTMLElement: 'readonly',
  Element: 'readonly',
  Node: 'readonly',
  Document: 'readonly',
  DocumentFragment: 'readonly',

  MutationObserver: 'readonly',
  IntersectionObserver: 'readonly',
  ResizeObserver: 'readonly',

  requestAnimationFrame: 'readonly',
  cancelAnimationFrame: 'readonly',

  localStorage: 'readonly',
  sessionStorage: 'readonly',

  CustomEvent: 'readonly',
  Event: 'readonly',
  EventTarget: 'readonly',

  File: 'readonly',
  FileReader: 'readonly',
  FormData: 'readonly',
  Blob: 'readonly',

  Image: 'readonly',
  ImageData: 'readonly',
  CanvasRenderingContext2D: 'readonly',

  matchMedia: 'readonly,
  getComputedStyle: 'readonly',
  alert: 'readonly',
  confirm: 'readonly',
  prompt: 'readonly'
});

const COMMONJS_GLOBALS = Object.freeze({
  require: 'readonly',
  module: 'readonly',
  exports: 'readonly',
  __dirname: 'readonly',
  __filename: 'readonly'
});

const TEST_GLOBALS = Object.freeze({
  describe: 'readonly',
  it: 'readonly',
  test: 'readonly',
  expect: 'readonly',

  before: 'readonly',
  after: 'readonly',
  beforeAll: 'readonly',
  afterAll: 'readonly',
  beforeEach: 'readonly',
  afterEach: 'readonly',

  jest: 'readonly',
  vi: 'readonly',

  assert: 'readonly',
  sinon: 'readonly'
});

const config = [
  // -------------------------------------------------------------------------
  // Global ignores
  // -------------------------------------------------------------------------

  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/build/**',
      '**/coverage/**',

      '**/.next/**',
      '**/.nuxt/**',
      '**/.output/**',
      '**/.vercel/**',

      '**/.git/**',
      '**/.venv/**',
      '**/venv/**',
      '**/__pycache__/**',

      '**/.local-agent/**',
      '**/logs/**',
      '**/tmp/**',
      '**/temp/**',

      '**/*.min.js',
      '**/*.bundle.js',
      '**/*.generated.js',

      '**/vendor/**',
      '**/artifacts/**',
      '**/reports/**'
    ]
  },

  // -------------------------------------------------------------------------
  // ESLint recommended rules
  // -------------------------------------------------------------------------

  js.configs.recommended,

  // -------------------------------------------------------------------------
  // Default JavaScript configuration
  // -------------------------------------------------------------------------

  {
    files: [
      '**/*.js',
      '**/*.cjs',
      '**/*.mjs'
    ],

    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',

      globals: NODE_GLOBALS
    },

    rules: {
      // ---------------------------------------------------------------------
      // Diagnostics
      // ---------------------------------------------------------------------

      'no-console': 'off',
      'no-debugger': 'error',
      'no-alert': 'warn',

      // ---------------------------------------------------------------------
      // Dynamic execution and prototype security
      // ---------------------------------------------------------------------

      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-extend-native': 'error',
      'no-prototype-builtins': 'error',
      'no-new-wrappers': 'error',

      // ---------------------------------------------------------------------
      // Code correctness
      // ---------------------------------------------------------------------

      'no-constant-condition': [
        'error',
        {
          checkLoops: false
        }
      ],

      'no-dupe-keys': 'error',
      'no-duplicate-case': 'error',
      'no-unreachable': 'error',
      'valid-typeof': 'error',
      'no-unexpected-multiline': 'error',
      'no-unsafe-finally': 'error',
      'no-unsafe-negation': 'error',
      'no-unsafe-optional-chaining': 'error',

      // ---------------------------------------------------------------------
      // Equality and control flow
      // ---------------------------------------------------------------------

      eqeqeq: [
        'error',
        'always',
        {
          null: 'ignore'
        }
      ],

      curly: [
        'error',
        'all'
      ],

      // ---------------------------------------------------------------------
      // Variable declarations
      // ---------------------------------------------------------------------

      'no-var': 'error',
      'prefer-const': 'error',

      'no-use-before-define': [
        'error',
        {
          functions: false,
          classes: true,
          variables: true,
          allowNamedExports: false
        }
      ],

      // ---------------------------------------------------------------------
      // Maintainability
      // ---------------------------------------------------------------------

      'object-shorthand': 'warn',
      'prefer-template': 'warn',
      'no-nested-ternary': 'warn',
      'no-else-return': 'warn',

      // ---------------------------------------------------------------------
      // Unused variables
      // ---------------------------------------------------------------------

      'no-unused-vars': [
        'error',
        {
          vars: 'all',
          args: 'none',
          caughtErrors: 'none',
          ignoreRestSiblings: true,
          varsIgnorePattern: '^_',
          argsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_'
        }
      ],

      // ---------------------------------------------------------------------
      // Async and Promise handling
      // ---------------------------------------------------------------------

      'require-await': 'warn',

      // ---------------------------------------------------------------------
      // Import and export consistency
      // ---------------------------------------------------------------------

      'no-duplicate-imports': 'error',

      // ---------------------------------------------------------------------
      // Safer object handling
      // ---------------------------------------------------------------------

      'guard-for-in': 'error',
      'no-case-declarations': 'error',
      'no-implicit-coercion': 'warn',
      'no-sequences': 'error'
    }
  },

  // -------------------------------------------------------------------------
  // Node.js CommonJS files
  // -------------------------------------------------------------------------

  {
    files: [
      '**/*.cjs',
      '**/server.js'
    ],

    languageOptions: {
      sourceType: 'commonjs',

      globals: COMMONJS_GLOBALS
    }
  },

  // -------------------------------------------------------------------------
  // ES module files
  // -------------------------------------------------------------------------

  {
    files: [
      '**/*.mjs',
      '**/*.config.mjs'
    ],

    languageOptions: {
      sourceType: 'module'
    }
  },

  // -------------------------------------------------------------------------
  // Browser-side JavaScript
  // -------------------------------------------------------------------------

  {
    files: [
      'public/**/*.js',
      'public/**/*.mjs',
      'src/**/*.browser.js',
      'assets/**/*.js'
    ],

    languageOptions: {
      sourceType: 'module',

      globals: {
        ...BROWSER_GLOBALS,

        // Browser files must not silently depend on Node-only globals.
        process: 'off',
        Buffer: 'off',
        global: 'off',
        require: 'off',
        module: 'off',
        exports: 'off',
        __dirname: 'off',
        __filename: 'off',
        setImmediate: 'off',
        clearImmediate: 'off'
      }
    },

    rules: {
      'no-alert': 'warn'
    }
  },

  // -------------------------------------------------------------------------
  // Test files
  // -------------------------------------------------------------------------

  {
    files: [
      '**/*.test.js',
      '**/*.test.cjs',
      '**/*.test.mjs',
      '**/*.spec.js',
      '**/*.spec.cjs',
      '**/*.spec.mjs',
      '**/tests/**/*.js',
      '**/tests/**/*.cjs',
      '**/tests/**/*.mjs',
      '**/__tests__/**/*.js'
    ],

    languageOptions: {
      globals: TEST_GLOBALS
    },

    rules: {
      // Assertions may use expression-style APIs.
      'no-unused-expressions': 'off'
    }
  },

  // -------------------------------------------------------------------------
  // Vitest-specific test files
  // -------------------------------------------------------------------------

  {
    files: [
      '**/*.test.js',
      '**/*.test.mjs',
      '**/*.spec.js',
      '**/*.spec.mjs',
      '**/tests/**/*.js',
      '**/__tests__/**/*.js'
    ],

    languageOptions: {
      globals: {
        vi: 'readonly',
        vitest: 'readonly'
      }
    }
  },

  // -------------------------------------------------------------------------
  // Node.js configuration and tooling scripts
  // -------------------------------------------------------------------------

  {
    files: [
      '*.config.js',
      '*.config.cjs',
      '*.config.mjs',

      'scripts/**/*.js',
      'scripts/**/*.cjs',
      'scripts/**/*.mjs',

      'tools/**/*.js',
      'tools/**/*.cjs',
      'tools/**/*.mjs',

      'src/**/*.node.js'
    ],

    languageOptions: {
      globals: NODE_GLOBALS
    },

    rules: {
      'no-console': 'off'
    }
  },

  // -------------------------------------------------------------------------
  // ESLint configuration file
  // -------------------------------------------------------------------------

  {
    files: [
      'eslint.config.js',
      'eslint.config.mjs',
      'eslint.config.cjs'
    ],

    languageOptions: {
      sourceType: 'module',
      globals: NODE_GLOBALS
    },

    rules: {
      'no-console': 'off'
    }
  }
];

export default config;
