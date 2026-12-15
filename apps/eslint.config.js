/**
 * =============================================================================
 * MEDORBITS GLOBAL | APPLICATION ESLINT CONFIGURATION
 * =============================================================================
 *
 * File: apps/eslint.config.js
 * Version: 3.0.0
 * Policy: MO-ESLINT-APP-001
 *
 * PURPOSE
 *   - Inherit centralized repository ESLint policies.
 *   - Enforce application-level JavaScript quality.
 *   - Maintain ECMAScript module compatibility.
 *   - Validate serverless API implementation standards.
 *   - Prevent accidental security-sensitive code patterns.
 *   - Keep application and root lint configurations consistent.
 *
 * RUNTIME
 *   Node.js >=22.13.0
 *   ESLint >=9.0.0
 *
 * =============================================================================
 */

import rootConfig from "../eslint.config.js";

/**
 * Application-specific ESLint configuration.
 *
 * Root configuration remains the authoritative source for
 * repository-wide linting rules.
 */

const applicationConfig = [
  ...rootConfig,

  {
    name: "medorbits/apps/javascript-policy",

    files: [
      "**/*.js",
      "**/*.mjs",
      "**/*.cjs"
    ],

    ignores: [
      "node_modules/**",
      "coverage/**",
      "dist/**",
      "build/**",
      ".next/**"
    ],

    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",

      parserOptions: {
        ecmaFeatures: {
          jsx: true
        }
      }
    },

    rules: {
      "no-debugger": "error",
      "no-eval": "error",
      "no-implied-eval": "error",
      "no-new-func": "error",

      "no-constant-condition": "error",
      "no-dupe-keys": "error",
      "no-unreachable": "error",
      "valid-typeof": "error",

      "no-duplicate-imports": "error",
      "no-self-assign": "error",
      "no-unmodified-loop-condition": "error",

      "eqeqeq": [
        "error",
        "always"
      ],

      "curly": [
        "error",
        "all"
      ],

      "prefer-const": "error",

      "no-var": "error",

      "object-shorthand": [
        "error",
        "always"
      ],

      "no-trailing-spaces": "error",

      "eol-last": [
        "error",
        "always"
      ],

      "no-multiple-empty-lines": [
        "error",
        {
          "max": 2,
          "maxEOF": 0
        }
      ]
    }
  },

  {
    name: "medorbits/apps/serverless-security-policy",

    files: [
      "api/**/*.js"
    ],

    rules: {
      "no-eval": "error",
      "no-new-func": "error",
      "no-implied-eval": "error",
      "no-constant-condition": "error"
    }
  }
];

export default applicationConfig;

/**
 * =============================================================================
 * CONFIGURATION END
 * =============================================================================
 */
