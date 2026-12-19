/**
 * =============================================================================
 * MEDORBITS ADMINISTRATION PORTAL
 * File: admin/eslint.config.js
 * Version: 1.0.0
 * ESLint: 9+
 * Runtime: Node.js >=20
 *
 * Purpose:
 *   - Enforce JavaScript quality and consistency.
 *   - Validate browser-side administration scripts.
 *   - Validate Node.js configuration and tooling scripts.
 *   - Detect undefined variables and unsafe coding patterns.
 * =============================================================================
 */

import js from '@eslint/js';
import globals from 'globals';

export default [
  // ---------------------------------------------------------------------------
  // Ignore generated and external files
  // ---------------------------------------------------------------------------
  {
    ignores: [
      'node_modules/**',
      'dist/**',
      'build/**',
      'out/**',
      'coverage/**',
      'reports/generated/**',
      'artifacts/**',
      '.cache/**',
      '.vite/**',
      '*.min.js'
    ]
  },

  // ---------------------------------------------------------------------------
  // Base JavaScript recommendations
  // ---------------------------------------------------------------------------
  js.configs.recommended,

  // ---------------------------------------------------------------------------
  // Browser-side administration scripts
  // ---------------------------------------------------------------------------
  {
    files: [
      '**/*.js',
      '**/*.mjs'
    ],

    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',

      globals: {
        ...globals.browser
      }
    },

    rules: {
      // Error prevention
      'no-undef': 'error',
      'no-unused-vars': [
        'error',
        {
          args: 'none',
          varsIgnorePattern: '^_',
          argsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_'
        }
      ],

      'no-unreachable': 'error',
      'no-dupe-keys': 'error',
      'no-duplicate-imports': 'error',
      'no-fallthrough': 'error',
      'valid-typeof': 'error',
      'no-unsafe-finally': 'error',

      // Security-conscious JavaScript
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-prototype-builtins': 'error',
      'no-script-url': 'error',

      // Code quality
      eqeqeq: ['error', 'always'],
      curly: ['error', 'all'],
      'prefer-const': 'error',
      'no-var': 'error',
      'object-shorthand': ['error', 'always'],
      'prefer-template': 'error',

      // Formatting
      semi: ['error', 'always'],
      quotes: [
        'error',
        'single',
        {
          avoidEscape: true
        }
      ],
      indent: [
        'error',
        2,
        {
          SwitchCase: 1
        }
      ],
      'comma-dangle': ['error', 'always-multiline'],
      'object-curly-spacing': ['error', 'always'],
      'array-bracket-spacing': ['error', 'never'],
      'space-before-function-paren': ['error', 'always'],
      'keyword-spacing': 'error',
      'space-infix-ops': 'error',
      'eol-last': ['error', 'always'],

      // Debugging and diagnostics
      'no-debugger': 'error',
      'no-alert': 'warn',
      'no-console': [
        'warn',
        {
          allow: ['warn', 'error']
        }
      ],
      'no-warning-comments': 'warn'
    }
  },

  // ---------------------------------------------------------------------------
  // Node.js configuration and administrative tooling
  // ---------------------------------------------------------------------------
  {
    files: [
      '*.config.js',
      '*.config.mjs',
      'scripts/**/*.js',
      'scripts/**/*.mjs'
    ],

    languageOptions: {
      globals: {
        ...globals.node
      }
    }
  }
];
