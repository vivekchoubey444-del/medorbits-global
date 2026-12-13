/**
 * MedOrbits -- ESLint Flat Configuration
 * File: /eslint.config.js
 *
 * Runtime: Node.js >= 22
 * ESLint: >= 9
 * Module system: ES Modules
 *
 * Purpose:
 * - Enforce consistent JavaScript standards.
 * - Validate Node.js and browser-side JavaScript.
 * - Support ES modules and modern ECMAScript.
 * - Apply separate rules to tests and configuration files.
 * - Ignore generated, dependency and build directories.
 */

import js from "@eslint/js";
import globals from "globals";

/* -------------------------------------------------------------------------- */
/* Shared configuration                                                       */
/* -------------------------------------------------------------------------- */

const commonRules = {
  "array-callback-return": "error",
  "constructor-super": "error",
  "curly": ["error", "all"],
  "default-case-last": "error",
  "eqeqeq": ["error", "always"],
  "for-direction": "error",
  "getter-return": "error",
  "no-alert": "warn",
  "no-caller": "error",
  "no-duplicate-imports": "error",
  "no-else-return": "error",
  "no-empty": ["error", { allowEmptyCatch: false }],
  "no-eval": "error",
  "no-extend-native": "error",
  "no-extra-bind": "error",
  "no-fallthrough": "error",
  "no-implied-eval": "error",
  "no-invalid-this": "error",
  "no-lone-blocks": "error",
  "no-new-func": "error",
  "no-new-wrappers": "error",
  "no-octal": "error",
  "no-proto": "error",
  "no-return-await": "error",
  "no-self-compare": "error",
  "no-template-curly-in-string": "error",
  "no-throw-literal": "error",
  "no-unmodified-loop-condition": "error",
  "no-unneeded-ternary": "error",
  "no-unreachable": "error",
  "no-unused-expressions": "error",
  "no-useless-call": "error",
  "no-useless-catch": "error",
  "no-useless-concat": "error",
  "no-useless-escape": "error",
  "no-useless-return": "error",
  "prefer-const": "error",
  "prefer-promise-reject-errors": "error",
  "require-await": "off",
  "valid-typeof": "error"
};

/* -------------------------------------------------------------------------- */
/* Formatting and maintainability                                             */
/* -------------------------------------------------------------------------- */

const styleRules = {
  "array-bracket-spacing": ["error", "never"],
  "arrow-spacing": ["error", { before: true, after: true }],
  "block-spacing": ["error", "always"],
  "comma-dangle": ["error", "always-multiline"],
  "comma-spacing": ["error", { before: false, after: true }],
  "computed-property-spacing": ["error", "never"],
  "eol-last": ["error", "always"],
  "key-spacing": ["error", { beforeColon: false, afterColon: true }],
  "keyword-spacing": ["error", { before: true, after: true }],
  "no-multiple-empty-lines": [
    "error",
    { max: 2, maxEOF: 0 }
  ],
  "no-trailing-spaces": "error",
  "object-curly-spacing": ["error", "always"],
  "operator-linebreak": ["error", "after"],
  "quotes": [
    "error",
    "double",
    { avoidEscape: true }
  ],
  "semi": ["error", "always"],
  "space-before-blocks": "error",
  "space-before-function-paren": [
    "error",
    {
      anonymous: "always",
      named: "never",
      asyncArrow: "always"
    }
  ],
  "space-infix-ops": "error",
  "spaced-comment": [
    "error",
    "always",
    { markers: ["/"] }
  ]
};

/* -------------------------------------------------------------------------- */
/* Configuration export                                                       */
/* -------------------------------------------------------------------------- */

export default [
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/build/**",
      "**/coverage/**",
      "**/.next/**",
      "**/.nuxt/**",
      "**/.output/**",
      "**/vendor/**",
      "**/tmp/**",
      "**/temp/**",
      "**/uploads/**",
      "**/storage/**",
      "**/logs/**",
      "**/*.min.js",
      "**/*.bundle.js",
      "**/package-lock.json",
      "**/pnpm-lock.yaml",
      "**/yarn.lock"
    ]
  },

  /* ------------------------------------------------------------------------ */
  /* JavaScript recommended rules                                             */
  /* ------------------------------------------------------------------------ */

  {
    ...js.configs.recommended,
    files: ["**/*.js", "**/*.mjs", "**/*.cjs"]
  },

  /* ------------------------------------------------------------------------ */
  /* Main application source -- ESM                                             */
  /* ------------------------------------------------------------------------ */

  {
    files: [
      "src/**/*.js",
      "src/**/*.mjs",
      "app/**/*.js",
      "api/**/*.js",
      "routes/**/*.js",
      "controllers/**/*.js",
      "services/**/*.js",
      "models/**/*.js",
      "middleware/**/*.js",
      "config/**/*.js"
    ],

    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",

      globals: {
        ...globals.node,
        ...globals.es2022
      }
    },

    rules: {
      ...commonRules,
      ...styleRules,

      "no-console": "warn",
      "no-debugger": "error",

      "no-unused-vars": [
        "error",
        {
          vars: "all",
          args: "none",
          caughtErrors: "none",
          ignoreRestSiblings: true,
          varsIgnorePattern: "^_",
          argsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_"
        }
      ],

      "no-restricted-globals": [
        "error",
        "event",
        "fdescribe",
        "fit"
      ]
    }
  },

  /* ------------------------------------------------------------------------ */
  /* Browser-side JavaScript                                                   */
  /* ------------------------------------------------------------------------ */

  {
    files: [
      "public/**/*.js",
      "assets/**/*.js",
      "frontend/**/*.js",
      "client/**/*.js"
    ],

    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",

      globals: {
        ...globals.browser,
        ...globals.es2022
      }
    },

    rules: {
      ...commonRules,
      ...styleRules,

      "no-console": "warn",
      "no-debugger": "error",

      "no-unused-vars": [
        "error",
        {
          vars: "all",
          args: "none",
          caughtErrors: "none",
          ignoreRestSiblings: true,
          varsIgnorePattern: "^_",
          argsIgnorePattern: "^_"
        }
      ]
    }
  },

  /* ------------------------------------------------------------------------ */
  /* CommonJS files                                                            */
  /* ------------------------------------------------------------------------ */

  {
    files: [
      "**/*.cjs",
      "scripts/**/*.js",
      "scripts/**/*.cjs"
    ],

    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "commonjs",

      globals: {
        ...globals.node,
        ...globals.es2022
      }
    },

    rules: {
      ...commonRules,
      ...styleRules
    }
  },

  /* ------------------------------------------------------------------------ */
  /* Test files                                                                */
  /* ------------------------------------------------------------------------ */

  {
    files: [
      "**/*.test.js",
      "**/*.spec.js",
      "**/__tests__/**/*.js",
      "tests/**/*.js"
    ],

    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",

      globals: {
        ...globals.node,
        ...globals.es2022,
        ...globals.jest,
        ...globals.mocha
      }
    },

    rules: {
      ...commonRules,
      ...styleRules,

      "no-console": "off",
      "no-unused-expressions": "off"
    }
  },

  /* ------------------------------------------------------------------------ */
  /* Configuration and tooling files                                          */
  /* ------------------------------------------------------------------------ */

  {
    files: [
      "*.config.js",
      "*.config.mjs",
      "*.config.cjs",
      ".github/**/*.js",
      "scripts/**/*.mjs"
    ],

    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",

      globals: {
        ...globals.node,
        ...globals.es2022
      }
    },

    rules: {
      ...commonRules,
      ...styleRules,
      "no-console": "off"
    }
  },

  /* ------------------------------------------------------------------------ */
  /* JSON and generated data are intentionally not parsed as JavaScript.      */
  /* ------------------------------------------------------------------------ */
];
