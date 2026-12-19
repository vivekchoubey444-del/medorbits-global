/**
 * =============================================================================
 * MEDORBITS -- SOURCE ESLINT CONFIGURATION
 * =============================================================================
 *
 * File: src/eslint.config.js
 * Version: 1.0.0
 *
 * Purpose:
 *   - Enforce JavaScript code quality across the source directory.
 *   - Detect undefined variables and unsafe coding patterns.
 *   - Enforce consistent error handling.
 *   - Support Node.js backend source files.
 *   - Support both ESM and CommonJS syntax during migration.
 *
 * Requirements:
 *   - ESLint 9+
 *   - @eslint/js
 *   - globals
 *
 * Usage from repository root:
 *   npx eslint src --config src/eslint.config.js
 *
 * Fix automatically:
 *   npx eslint src --config src/eslint.config.js --fix
 * =============================================================================
 */

import js from '@eslint/js';
import globals from 'globals';

const SOURCE_FILES = [
  '**/*.js',
  '**/*.mjs',
  '**/*.cjs',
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

const config = [
  // ---------------------------------------------------------------------------
  // 1. Global ignore rules
  // ---------------------------------------------------------------------------

  {
    ignores: IGNORED_PATHS,
  },

  // ---------------------------------------------------------------------------
  // 2. Base JavaScript recommendations
  // ---------------------------------------------------------------------------

  js.configs.recommended,

  // ---------------------------------------------------------------------------
  // 3. MedOrbits source configuration
  // ---------------------------------------------------------------------------

  {
    files: SOURCE_FILES,

    languageOptions: {
      ecmaVersion: 'latest',

      sourceType: 'module',

      globals: {
        ...globals.node,
        ...globals.es2021,
      },

      parserOptions: {
        ecmaFeatures: {
          jsx: false,
        },
      },
    },

    rules: {
      // =======================================================================
      // A. Correctness and reliability
      // =======================================================================

      'no-undef': 'error',

      'no-unreachable': 'error',

      'no-unexpected-multiline': 'error',

      'no-unmodified-loop-condition': 'error',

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

      'no-promise-executor-return': 'error',

      'no-async-promise-executor': 'error',

      // =======================================================================
      // B. Variables and declarations
      // =======================================================================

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

      'no-implicit-globals': 'error',

      'no-delete-var': 'error',

      // =======================================================================
      // C. Equality and type safety
      // =======================================================================

      eqeqeq: [
        'error',
        'always',
        {
          null: 'ignore',
        },
      ],

      'no-eq-null': 'off',

      'valid-typeof': 'error',

      'typeof-compare': 'off',

      'no-unsafe-negation': 'error',

      'no-unsafe-optional-chaining': [
        'error',
        {
          disallowArithmeticOperators: true,
        },
      ],

      'no-unnecessary-type-assertion': 'off',

      // =======================================================================
      // D. Security-conscious JavaScript practices
      // =======================================================================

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

      'no-buffer-constructor': 'error',

      'no-unsafe-finally': 'error',

      'no-return-assign': 'error',

      'no-return-await': 'error',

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

      // =======================================================================
      // E. Error handling and promises
      // =======================================================================

      'no-throw-literal': 'error',

      'no-useless-catch': 'error',

      'prefer-promise-reject-errors': 'error',

      'no-await-in-loop': 'warn',

      'no-async-promise-executor': 'error',

      'require-atomic-updates': 'error',

      'no-promise-executor-return': 'error',

      // =======================================================================
      // F. Node.js and backend reliability
      // =======================================================================

      'no-path-concat': 'error',

      'no-process-exit': 'warn',

      'no-sync': [
        'warn',
        {
          allowAtRootLevel: false,
        },
      ],

      'handle-callback-err': [
        'error',
        '^(err|error)$',
      ],

      'no-new': 'off',

      'no-console': [
        'warn',
        {
          allow: [
            'warn',
            'error',
          ],
        },
      ],

      // =======================================================================
      // G. Code complexity and maintainability
      // =======================================================================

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

      'max-statements': [
        'warn',
        {
          max: 50,
          ignoreTopLevelFunctions: true,
        },
      ],

      'max-lines-per-function': [
        'off',
        {
          max: 100,
          skipBlankLines: true,
          skipComments: true,
        },
      ],

      'max-lines': [
        'off',
        {
          max: 600,
          skipBlankLines: true,
          skipComments: true,
        },
      ],

      // =======================================================================
      // H. Consistency and formatting
      // =======================================================================

      indent: [
        'error',
        2,
        {
          SwitchCase: 1,
          VariableDeclarator: 1,
          outerIIFEBody: 1,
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

      comma-dangle: [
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

      'space-before-function-paren': [
        'error',
        {
          anonymous: 'always',
          named: 'never',
          asyncArrow: 'always',
        },
      ],

      'keyword-spacing': 'error',

      'operator-linebreak': [
        'error',
        'before',
      ],

      'eol-last': [
        'error',
        'always',
      ],

      'no-trailing-spaces': 'error',

      'no-multiple-empty-lines': [
        'error',
        {
          max: 2,
          maxEOF: 0,
        },
      ],

      'padded-blocks': [
        'error',
        'never',
      ],

      // =======================================================================
      // I. Modern JavaScript preferences
      // =======================================================================

      'prefer-template': 'warn',

      'prefer-rest-params': 'error',

      'prefer-spread': 'error',

      'prefer-arrow-callback': 'warn',

      'object-shorthand': [
        'error',
        'always',
      ],

      'no-useless-concat': 'error',

      'no-useless-return': 'error',

      'no-useless-rename': 'error',

      'no-else-return': [
        'error',
        {
          allowElseIf: false,
        },
      ],

      'no-lonely-if': 'error',

      'no-unneeded-ternary': 'error',

      'no-useless-computed-key': 'error',

      // =======================================================================
      // J. Explicitly relaxed rules
      // =======================================================================

      // Backend applications may legitimately use console during development.
      // Prefer the project's centralized logger in production code.

      // Formatting rules are maintained here without requiring Prettier.
    },
  },

  // ---------------------------------------------------------------------------
  // 4. CommonJS compatibility
  // ---------------------------------------------------------------------------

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

  // ---------------------------------------------------------------------------
  // 5. Test source exceptions
  // ---------------------------------------------------------------------------

  {
    files: [
      '**/*.test.js',
      '**/*.spec.js',
      '**/__tests__/**/*.js',
      '**/tests/**/*.js',
    ],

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
