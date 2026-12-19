import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /mobile/eslint.config.js
 * Version: 3.2.2
 *
 * ESLint 9 Flat Configuration
 * TypeScript + JavaScript + Capacitor 7
 * =============================================================================
 */

const SOURCE_FILES = [
  'src/**/*.{js,mjs,cjs,ts,mts,cts,tsx}',
  'tests/**/*.{js,mjs,cjs,ts,mts,cts}',
  '*.config.{js,mjs,cjs,ts,mts,cts}'
];

export default tseslint.config(
  {
    ignores: [
      'node_modules/**',
      'dist/**',
      'build/**',
      'coverage/**',
      '.cache/**',
      '.turbo/**',
      '.vite/**',

      // Generated native platform files
      'android/**',
      'ios/**',

      // Generated web output
      'www/**',

      // Generated reports
      'test-results/**',
      'playwright-report/**',
      'artifacts/**',

      // Generated TypeScript declarations
      'expo-env.d.ts',

      // Generated Capacitor configuration
      'capacitor-cordova-android-plugins/**'
    ]
  },

  {
    files: SOURCE_FILES,

    extends: [
      js.configs.recommended,
      ...tseslint.configs.recommended
    ],

    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',

      globals: {
        ...globals.browser
      }
    },

    rules: {
      // General JavaScript quality
      'array-callback-return': 'error',
      'constructor-super': 'error',
      'curly': ['error', 'all'],
      'eqeqeq': ['error', 'always'],
      'no-alert': 'warn',
      'no-console': ['warn', {
        allow: ['warn', 'error']
      }],
      'no-debugger': 'error',
      'no-duplicate-imports': 'error',
      'no-else-return': 'error',
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-return-await': 'error',
      'no-throw-literal': 'error',
      'prefer-const': 'error',
      'prefer-template': 'warn',
      'radix': 'error',

      // Variable and import quality
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
          ignoreRestSiblings: true
        }
      ],

      // TypeScript quality
      '@typescript-eslint/consistent-type-imports': [
        'error',
        {
          prefer: 'type-imports',
          fixStyle: 'separate-type-imports'
        }
      ],

      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-non-null-assertion': 'warn',
      '@typescript-eslint/no-inferrable-types': 'error',
      '@typescript-eslint/consistent-type-definitions': [
        'warn',
        'interface'
      ],

      // Promise and asynchronous safety
      '@typescript-eslint/no-floating-promises': 'off',
      '@typescript-eslint/await-thenable': 'error',

      // Maintain readable source
      'max-depth': ['warn', 5],
      'max-nested-callbacks': ['warn', 4],
      'complexity': ['warn', 20]
    }
  },

  {
    files: [
      'tests/**/*.{js,mjs,cjs,ts,mts,cts}'
    ],

    languageOptions: {
      globals: {
        ...globals.node
      }
    },

    rules: {
      'no-console': 'off'
    }
  },

  {
    files: [
      '*.config.{js,mjs,cjs,ts,mts,cts}'
    ],

    languageOptions: {
      globals: {
        ...globals.node
      }
    }
  }
);
