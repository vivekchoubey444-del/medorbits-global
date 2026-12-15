/**
 * =============================================================================
 * MEDORBITS -- CENTRAL ESLINT CONFIGURATION
 * File: eslint.config.mjs
 * Version: 1.0.0
 *
 * Runtime:
 *   Node.js >= 22
 *   ESLint >= 9
 *
 * Coverage:
 *   - JavaScript and ECMAScript modules
 *   - TypeScript
 *   - Node.js backend and API code
 *   - Browser-side application code
 *   - Security-sensitive application logic
 *   - Automated tests
 *
 * Configuration:
 *   ESLint Flat Config
 * =============================================================================
 */

import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import importPlugin from 'eslint-plugin-import';
import security from 'eslint-plugin-security';
import promise from 'eslint-plugin-promise';

/**
 * Repository-wide ignore policy.
 *
 * Generated files and dependencies must not be linted as application source.
 */
const ignores = {
  ignores: [
    '**/node_modules/**',
    '**/vendor/**',
    '**/dist/**',
    '**/build/**',
    '**/out/**',
    '**/coverage/**',
    '**/.next/**',
    '**/.nuxt/**',
    '**/.output/**',
    '**/.turbo/**',
    '**/.cache/**',
    '**/.vercel/**',
    '**/.netlify/**',
    '**/generated/**',
    '**/*.min.js',
    '**/*.bundle.js',
    '**/*.generated.js',
    '**/*.generated.ts',
    '**/*.d.ts',
    '**/public/assets/**',
    '**/storybook-static/**',
    '**/playwright-report/**',
    '**/test-results/**',
    '**/__pycache__/**',
    '**/.venv/**',
    '**/venv/**',
    '**/.pytest_cache/**',
    '**/.mypy_cache/**',
    '**/.ruff_cache/**'
  ]
};

/**
 * Common JavaScript rules.
 */
const javascriptRules = {
  ...js.configs.recommended.rules,

  // Correctness.
  'no-undef': 'error',
  'no-unused-vars': [
    'error',
    {
      args: 'after-used',
      argsIgnorePattern: '^_',
      varsIgnorePattern: '^_',
      caughtErrors: 'none',
      ignoreRestSiblings: true
    }
  ],
  'no-unreachable': 'error',
  'no-dupe-keys': 'error',
  'no-duplicate-imports': 'error',
  'no-unexpected-multiline': 'error',
  'no-constant-condition': [
    'error',
    {
      checkLoops: false
    }
  ],

  // Code quality.
  eqeqeq: [
    'error',
    'always',
    {
      null: 'ignore'
    }
  ],
  curly: ['error', 'all'],
  'default-case': 'error',
  'dot-notation': 'error',
  'no-alert': 'warn',
  'no-console': [
    'warn',
    {
      allow: ['warn', 'error']
    }
  ],
  'no-debugger': 'error',
  'no-eval': 'error',
  'no-implied-eval': 'error',
  'no-new-wrappers': 'error',
  'no-return-await': 'error',
  'no-sequences': 'error',
  'prefer-const': 'error',
  'prefer-template': 'error',
  'object-shorthand': 'error',
  'prefer-object-spread': 'error',

  // Defensive programming.
  'no-throw-literal': 'error',
  'no-prototype-builtins': 'error',
  'no-unsafe-finally': 'error',
  'no-param-reassign': [
    'error',
    {
      props: false
    }
  ],
  'require-await': 'off',

  // Consistent declarations.
  'no-var': 'error',
  'prefer-arrow-callback': 'error',
  'prefer-rest-params': 'error'
};

/**
 * Import validation rules.
 */
const importRules = {
  'import/no-unresolved': 'error',
  'import/no-absolute-path': 'error',
  'import/no-duplicates': 'error',
  'import/no-self-import': 'error',
  'import/no-useless-path-segments': [
    'error',
    {
      noUselessIndex: true
    }
  ],
  'import/no-mutable-exports': 'error',
  'import/no-named-as-default': 'error',
  'import/no-named-as-default-member': 'error',
  'import/no-cycle': [
    'warn',
    {
      maxDepth: 3,
      ignoreExternal: true
    }
  ],
  'import/first': 'error',
  'import/newline-after-import': 'error',
  'import/order': [
    'error',
    {
      groups: [
        'builtin',
        'external',
        'internal',
        ['parent', 'sibling', 'index'],
        'object',
        'type'
      ],
      'newlines-between': 'always',
      alphabetize: {
        order: 'asc',
        caseInsensitive: true
      }
    }
  ]
};

/**
 * Security rules.
 */
const securityRules = {
  'security/detect-eval-with-expression': 'error',
  'security/detect-non-literal-regexp': 'warn',
  'security/detect-unsafe-regex': 'warn',
  'security/detect-buffer-noassert': 'error',
  'security/detect-child-process': 'warn',
  'security/detect-disable-mustache-escape': 'error',
  'security/detect-no-csrf-before-method-override': 'error',
  'security/detect-object-injection': 'warn',
  'security/detect-possible-timing-attacks': 'warn',
  'security/detect-pseudoRandomBytes': 'error',
  'security/detect-unsafe-serialize': 'error'
};

/**
 * Promise handling rules.
 */
const promiseRules = {
  'promise/catch-or-return': 'error',
  'promise/no-return-wrap': 'error',
  'promise/param-names': 'error',
  'promise/always-return': 'warn',
  'promise/no-nesting': 'warn',
  'promise/no-promise-in-callback': 'warn',
  'promise/no-new-statics': 'error',
  'promise/no-return-in-finally': 'error',
  'promise/valid-params': 'error'
};

export default [
  // ---------------------------------------------------------------------------
  // 1. Repository exclusions.
  // ---------------------------------------------------------------------------

  ignores,

  // ---------------------------------------------------------------------------
  // 2. JavaScript baseline.
  // ---------------------------------------------------------------------------

  {
    files: ['**/*.{js,mjs,cjs,jsx}'],

    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      parserOptions: {
        ecmaFeatures: {
          jsx: true
        }
      },
      globals: {
        ...globals.es2022
      }
    },

    plugins: {
      import: importPlugin,
      security,
      promise
    },

    rules: {
      ...javascriptRules,
      ...importRules,
      ...securityRules,
      ...promiseRules
    }
  },

  // ---------------------------------------------------------------------------
  // 3. Node.js backend.
  // ---------------------------------------------------------------------------

  {
    files: [
      'server.js',
      'server.mjs',
      'app/**/*.{js,mjs,cjs}',
      'api/**/*.{js,mjs,cjs}',
      'backend/**/*.{js,mjs,cjs}',
      'controllers/**/*.{js,mjs,cjs}',
      'models/**/*.{js,mjs,cjs}',
      'services/**/*.{js,mjs,cjs}',
      'routes/**/*.{js,mjs,cjs}',
      'middleware/**/*.{js,mjs,cjs}',
      'database/**/*.{js,mjs,cjs}',
      'scripts/**/*.{js,mjs,cjs}'
    ],

    languageOptions: {
      globals: {
        ...globals.node
      }
    },

    rules: {
      'no-process-exit': 'warn',
      'no-path-concat': 'error'
    }
  },

  // ---------------------------------------------------------------------------
  // 4. Browser application.
  // ---------------------------------------------------------------------------

  {
    files: [
      'client/**/*.{js,jsx,mjs}',
      'frontend/**/*.{js,jsx,mjs}',
      'public/**/*.{js,jsx,mjs}',
      'assets/**/*.{js,jsx,mjs}',
      'src/**/*.{js,jsx,mjs}'
    ],

    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.es2022
      }
    }
  },

  // ---------------------------------------------------------------------------
  // 5. TypeScript baseline.
  // ---------------------------------------------------------------------------

  ...tseslint.configs.recommended,

  {
    files: ['**/*.{ts,tsx,mts,cts}'],

    languageOptions: {
      globals: {
        ...globals.es2022
      }
    },

    plugins: {
      import: importPlugin,
      security,
      promise
    },

    rules: {
      ...importRules,
      ...securityRules,
      ...promiseRules,

      // TypeScript compiler handles these checks.
      'no-undef': 'off',
      'no-unused-vars': 'off',

      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrors: 'none',
          ignoreRestSiblings: true
        }
      ],

      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-non-null-assertion': 'warn',
      '@typescript-eslint/consistent-type-imports': [
        'error',
        {
          prefer: 'type-imports',
          fixStyle: 'separate-type-imports'
        }
      ],
      '@typescript-eslint/no-floating-promises': 'off',
      '@typescript-eslint/no-misused-promises': 'off'
    }
  },

  // ---------------------------------------------------------------------------
  // 6. TypeScript Node.js backend.
  // ---------------------------------------------------------------------------

  {
    files: [
      'server.ts',
      'app/**/*.ts',
      'api/**/*.ts',
      'backend/**/*.ts',
      'controllers/**/*.ts',
      'models/**/*.ts',
      'services/**/*.ts',
      'routes/**/*.ts',
      'middleware/**/*.ts',
      'database/**/*.ts',
      'scripts/**/*.ts'
    ],

    languageOptions: {
      globals: {
        ...globals.node
      }
    }
  },

  // ---------------------------------------------------------------------------
  // 7. TypeScript browser application.
  // ---------------------------------------------------------------------------

  {
    files: [
      'client/**/*.{ts,tsx}',
      'frontend/**/*.{ts,tsx}',
      'src/**/*.{ts,tsx}'
    ],

    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.es2022
      }
    }
  },

  // ---------------------------------------------------------------------------
  // 8. Test files.
  // ---------------------------------------------------------------------------

  {
    files: [
      '**/*.test.{js,jsx,ts,tsx,mjs,cjs}',
      '**/*.spec.{js,jsx,ts,tsx,mjs,cjs}',
      '**/__tests__/**/*.{js,jsx,ts,tsx}',
      '**/tests/**/*.{js,jsx,ts,tsx}',
      '**/test/**/*.{js,jsx,ts,tsx}'
    ],

    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.jest,
        ...globals.mocha
      }
    },

    rules: {
      'no-console': 'off',
      'no-unused-expressions': 'off'
    }
  },

  // ---------------------------------------------------------------------------
  // 9. Configuration files.
  // ---------------------------------------------------------------------------

  {
    files: [
      '*.config.{js,mjs,cjs}',
      '*.config.{ts,mts,cts}',
      '.eslintrc.{js,cjs}',
      'eslint.config.{js,mjs,cjs}'
    ],

    languageOptions: {
      globals: {
        ...globals.node
      }
    }
  }
];

/**
 * =============================================================================
 * END OF MEDORBITS ESLINT CONFIGURATION
 * =============================================================================
 */
