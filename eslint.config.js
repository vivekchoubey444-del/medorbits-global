
/**
 * MedOrbits -- ESLint Flat Configuration
 * File: /eslint.config.js
 * Project version: 3.0.0
 *
 * Requirements:
 *   npm install --save-dev eslint @eslint/js globals eslint-config-prettier
 *
 * Compatibility:
 *   - Node.js >= 22
 *   - package.json: "type": "module"
 *   - ESLint 9+ flat configuration
 *
 * Policy:
 *   - ESM is the default for .js and .mjs files.
 *   - CommonJS is restricted to .cjs files.
 *   - Browser globals are restricted to browser files.
 *   - Node globals are restricted to Node.js files.
 *   - Test globals are scoped to test files.
 *   - Generated files and dependencies are excluded.
 *   - Formatting is handled by Prettier.
 */

import js from "@eslint/js";
import globals from "globals";
import prettier from "eslint-config-prettier";

const commonRules = {
  "no-undef": "error",
  "no-unreachable": "error",
  "no-constant-condition": [
    "error",
    {
      checkLoops: false
    }
  ],
  "valid-typeof": "error",
  "use-isnan": "error",
  "constructor-super": "error",
  "no-dupe-keys": "error",
  "no-duplicate-case": "error",
  "no-func-assign": "error",
  "no-import-assign": "error",
  "no-irregular-whitespace": "error",
  "no-sparse-arrays": "error",
  "no-unsafe-finally": "error",
  "no-unsafe-negation": "error",

  eqeqeq: [
    "error",
    "always",
    {
      null: "ignore"
    }
  ],

  curly: [
    "error",
    "all"
  ],

  "default-case-last": "error",
  "dot-notation": "warn",
  "no-alert": "warn",
  "no-caller": "error",
  "no-eval": "error",
  "no-extend-native": "error",
  "no-new-func": "error",
  "no-new-wrappers": "error",
  "no-octal": "error",
  "no-proto": "error",
  "no-return-await": "error",
  "no-script-url": "error",
  "no-sequences": "error",
  "no-throw-literal": "error",
  "no-var": "error",
  "prefer-const": "error",
  "prefer-template": "warn",
  "object-shorthand": "warn",
  yoda: "error",

  "no-unused-vars": [
    "warn",
    {
      args: "after-used",
      argsIgnorePattern: "^_",
      caughtErrors: "none",
      ignoreRestSiblings: true,
      varsIgnorePattern: "^_"
    }
  ],

  "no-control-regex": "off"
};

const nodeFiles = [
  "server.js",
  "src/**/*.js",
  "api/**/*.js",
  "controllers/**/*.js",
  "models/**/*.js",
  "routes/**/*.js",
  "middleware/**/*.js",
  "middlewares/**/*.js",
  "services/**/*.js",
  "config/**/*.js",
  "scripts/**/*.js",
  "tools/**/*.js",
  "workers/**/*.js",
  "jobs/**/*.js",
  "tests/**/*.js",
  "**/*.mjs"
];

const browserFiles = [
  "assets/js/**/*.js",
  "public/**/*.js",
  "frontend/**/*.js"
];

const testFiles = [
  "tests/**/*.{js,mjs,cjs}",
  "src/**/*.test.{js,mjs,cjs}",
  "src/**/*.spec.{js,mjs,cjs}",
  "api/**/*.test.{js,mjs,cjs}",
  "api/**/*.spec.{js,mjs,cjs}",
  "assets/js/**/*.test.{js,mjs,cjs}",
  "assets/js/**/*.spec.{js,mjs,cjs}",
  "**/__tests__/**/*.{js,mjs,cjs}"
];

export default [
  {
    ignores: [
      "**/node_modules/**",
      "**/.git/**",
      "**/.venv/**",
      "**/venv/**",
      "**/__pycache__/**",
      "**/.pytest_cache/**",
      "**/.mypy_cache/**",
      "**/.ruff_cache/**",
      "**/coverage/**",
      "**/dist/**",
      "**/build/**",
      "**/out/**",
      "**/release/**",
      "**/vendor/**",
      "**/.next/**",
      "**/.nuxt/**",
      "**/.cache/**",
      "**/.turbo/**",
      "**/.vite/**",
      "**/.parcel-cache/**",
      "**/storage/logs/**",
      "**/storage/uploads/**",
      "**/storage/private/**",
      "**/tmp/**",
      "**/temp/**",
      "**/reports/**",
      "**/test-results/**",
      "**/playwright-report/**",
      "**/*.min.js",
      "**/*.bundle.js",
      "**/*.map"
    ]
  },

  {
    files: ["**/*.{js,mjs,cjs}"],
    languageOptions: {
      ecmaVersion: "latest"
    },
    linterOptions: {
      reportUnusedDisableDirectives: "error",
      reportUnusedInlineConfigs: "warn"
    }
  },

  js.configs.recommended,

  // ESM application and backend files.
  {
    files: nodeFiles,
    ignores: ["**/*.cjs"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: {
        ...globals.node
      }
    },
    rules: {
      ...commonRules,
      "no-console": "off"
    }
  },

  // Explicit CommonJS files only.
  {
    files: ["**/*.cjs"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "commonjs",
      globals: {
        ...globals.node
      }
    },
    rules: {
      ...commonRules,
      "no-console": "off"
    }
  },

  // Browser application files.
  {
    files: browserFiles,
    ignores: [
      "assets/js/modules/**/*.js",
      "**/*.test.js",
      "**/*.spec.js"
    ],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: {
        ...globals.browser
      }
    },
    rules: {
      ...commonRules,
      "no-console": "warn",
      "no-alert": "warn",
      "no-eval": "error",
      "no-implied-eval": "error",
      "no-new-func": "error"
    }
  },

  // Test environment.
  // Node globals are provided; Jest and Vitest globals are not assumed.
  {
    files: testFiles,
    languageOptions: {
      globals: {
        ...globals.node
      }
    },
    rules: {
      ...commonRules,
      "no-console": "off",
      "no-unused-expressions": "off"
    }
  },

  // Prettier takes responsibility for formatting.
  prettier
];
