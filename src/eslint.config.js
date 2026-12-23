/**
 * =============================================================================
 * MEDORBITS GLOBAL -- SOURCE ESLINT CONFIGURATION
 * =============================================================================
 *
 * File: src/eslint.config.js
 * Version: 2.0.0
 * Policy: MO-ESLINT-SOURCE-002
 *
 * Requirements:
 *   - ESLint >=9
 *   - @eslint/js
 *   - globals
 *
 * Usage:
 *   npx eslint src --config src/eslint.config.js
 *   npx eslint src --config src/eslint.config.js --fix
 *
 * =============================================================================
 */

import js from '@eslint/js';
import globals from 'globals';

// =============================================================================
// 1. FILE PATTERNS
// =============================================================================

const SOURCE_FILES = [
  '**/*.js',
  '**/*.mjs',
  '**/*.cjs',
];

const TEST_FILES = [
  '**/*.test.js',
  '**/*.spec.js',
  '**/__tests__/**/*.js',
  '**/tests/**/*.js',
];

const IGNORED_PATHS = [
  '**/node_modules/**',
  '**/coverage/**',
  '**/dist/**',
  '**/build/**',
  '**/.cache/**',
  '**/tmp/**',
  '**/temp/**',
  '**/generated/**',
  '**/vendor/**',
  '**/*.min.js',
  '**/*.bundle.js',
  '**/*.map',
];

// =============================================================================
// 2. SHARED SOURCE RULES
// =============================================================================

const SOURCE_RULES = {
  // Correctness
  'no-undef': 'error',
  'no-unreachable': 'error',
  'no-unexpected-multiline': 'error',
  'no-constant-condition': [
    'error',
    {
      checkLoops: false,
    },
  ],
  'no-dupe-keys': 'error',
  'no-dupe-else-if': 'error',
  'no-duplicate-case': 'error',
  'no-fallthrough': 'error',
  'no-self-assign': 'error',
  'no-self-compare': 'error',
  'no-sparse-arrays': 'error',
  'no-template-curly-in-string': 'error',
  'valid-typeof': 'error',
  'use-isnan': 'error',
  'require-yield': 'error',
  'constructor-super': 'error',
  'no-class-assign': 'error',
  'no-const-assign': 'error',
  'no-dupe-class-members': 'error',
  'no-new-native-nonconstructor': 'error',

  // Variables
  'no-unused-vars': [
    'error',
    {
      vars: 'all',
      args: 'after-used',
      caughtErrors: 'all',
      ignoreRestSiblings: true,
      varsIgnorePattern: '^_',
      argsIgnorePattern: '^_',
      caughtErrorsIgnorePattern: '^_',
    },
  ],

  'no-use-before-define': [
    'error',
    {
      functions: false,
      classes: true,
      variables: true,
    },
  ],

  'no-var': 'error',
  'prefer-const': 'error',
  'no-shadow': 'error',
  'no-redeclare': 'error',
  'no-delete-var': 'error',

  // Equality and type safety
  eqeqeq: [
    'error',
    'always',
    {
      null: 'ignore',
    },
  ],

  'no-unsafe-negation': 'error',

  'no-unsafe-optional-chaining': [
    'error',
    {
      disallowArithmeticOperators: true,
    },
  ],

  // Security
  'no-eval': 'error',
  'no-implied-eval': 'error',
  'no-new-func': 'error',
  'no-script-url': 'error',
  'no-with': 'error',
  'no-proto': 'error',
  'no-extend-native': 'error',
  'no-global-assign': 'error',
  'no-iterator': 'error',
  'no-caller': 'error',
  'no-octal-escape': 'error',
  'no-unsafe-finally': 'error',

  'no-param-reassign': [
    'error',
    {
      props: true,
      ignorePropertyModificationsFor: [
        'req',
        'res',
        'response',
        'state',
      ],
    },
  ],

  'no-restricted-globals': [
    'error',
    {
      name: 'event',
      message: 'Use an explicitly named event parameter.',
    },
  ],

  'no-restricted-properties': [
    'error',
    {
      object: 'Math',
      property: 'random',
      message: 'Do not use Math.random() for security-sensitive identifiers.',
    },
  ],

  // Promises and error handling
  'no-async-promise-executor': 'error',
  'no-promise-executor-return': 'error',
  'no-throw-literal': 'error',
  'no-useless-catch': 'error',
  'prefer-promise-reject-errors': 'error',
  'require-atomic-updates': 'error',
  'no-await-in-loop': 'warn',

  // Maintainability
  complexity: [
    'warn',
    {
      max: 15,
    },
  ],

  'max-depth': [
    'warn',
    {
      max: 4,
    },
  ],

  'max-nested-callbacks': [
    'warn',
    {
      max: 4,
    },
  ],

  'max-params': [
    'warn',
    {
      max: 5,
    },
  ],

  // Formatting
  indent: [
    'error',
    2,
    {
      SwitchCase: 1,
      VariableDeclarator: 1,
    },
  ],

  quotes: [
    'error',
    'single',
    {
      avoidEscape: true,
      allowTemplateLiterals: true,
    },
  ],

  semi: [
    'error',
    'always',
  ],

  'comma-dangle': [
    'error',
    'always-multiline',
  ],

  'comma-spacing': [
    'error',
    {
      before: false,
      after: true,
    },
  ],

  'key-spacing': [
    'error',
    {
      beforeColon: false,
      afterColon: true,
    },
  ],

  'object-curly-spacing': [
    'error',
    'always',
  ],

  'array-bracket-spacing': [
    'error',
    'never',
  ],

  'space-before-blocks': 'error',
  'keyword-spacing': 'error',
  'eol-last': ['error', 'always'],
  'no-trailing-spaces': 'error',

  'no-multiple-empty-lines': [
    'error',
    {
      max: 2,
      maxEOF: 0,
    },
  ],

  // Modern JavaScript
  'prefer-template': 'warn',
  'prefer-rest-params': 'error',
  'prefer-spread': 'error',
  'prefer-arrow-callback': 'warn',
  'object-shorthand': ['error', 'always'],
  'no-useless-concat': 'error',
  'no-useless-return': 'error',
  'no-useless-rename': 'error',
  'no-else-return': 'error',
  'no-lonely-if': 'error',
  'no-unneeded-ternary': 'error',
  'no-useless-computed-key': 'error',
};

// =============================================================================
// 3. ESLINT FLAT CONFIGURATION
// =============================================================================

const config = [
  // Global ignores
  {
    ignores: IGNORED_PATHS,
  },

  // Recommended JavaScript rules
  js.configs.recommended,

  // Common source configuration
  {
    files: SOURCE_FILES,

    languageOptions: {
      ecmaVersion: 'latest',

      parserOptions: {
        ecmaFeatures: {
          jsx: false,
        },
      },

      globals: {
        ...globals.node,
        ...globals.es2021,
      },
    },

    rules: SOURCE_RULES,
  },

  // ESM source files
  {
    files: [
      '**/*.js',
      '**/*.mjs',
    ],

    languageOptions: {
      sourceType: 'module',
    },
  },

  // CommonJS source files
  {
    files: [
      '**/*.cjs',
    ],

    languageOptions: {
      sourceType: 'commonjs',
      globals: {
        ...globals.node,
      },
    },
  },

  // Test source exceptions
  {
    files: TEST_FILES,

    rules: {
      'no-console': 'off',

      'no-unused-expressions': 'off',

      'max-nested-callbacks': [
        'warn',
        {
          max: 6,
        },
      ],
    },
  },
];

export default config;

// =============================================================================
// END OF FILE
// =============================================================================
