
/**
 * MedOrbits Local Agent -- ESLint flat configuration
 * File: /local-agent/eslint.config.mjs
 * Version: 1.1.0
 *
 * Requires:
 *   ESLint >= 9
 *   @eslint/js >= 9
 *
 * Run:
 *   npx eslint .
 *   npx eslint . --fix
 */

import js from "@eslint/js";

const config = [
  // -------------------------------------------------------------------------
  // Global ignores
  // -------------------------------------------------------------------------

  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/build/**",
      "**/coverage/**",
      "**/.next/**",
      "**/.git/**",
      "**/.venv/**",
      "**/venv/**",
      "**/__pycache__/**",
      "**/.local-agent/**",
      "**/logs/**",
      "**/data/**",
      "**/tmp/**",
      "**/temp/**",
      "**/*.min.js",
      "**/*.bundle.js",
      "**/*.generated.js",
    ],
  },

  // -------------------------------------------------------------------------
  // Recommended JavaScript rules
  // -------------------------------------------------------------------------

  js.configs.recommended,

  // -------------------------------------------------------------------------
  // Default JavaScript configuration
  // -------------------------------------------------------------------------

  {
    files: ["**/*.js", "**/*.cjs", "**/*.mjs"],

    languageOptions: {
      ecmaVersion: 2024,

      // Default to ES modules. CommonJS overrides are below.
      sourceType: "module",

      globals: {
        // Node.js and standard runtime globals.
        console: "readonly",
        process: "readonly",
        Buffer: "readonly",
        URL: "readonly",
        URLSearchParams: "readonly",
        AbortController: "readonly",
        AbortSignal: "readonly",
        TextEncoder: "readonly",
        TextDecoder: "readonly",

        setTimeout: "readonly",
        clearTimeout: "readonly",
        setInterval: "readonly",
        clearInterval: "readonly",
        setImmediate: "readonly",
        clearImmediate: "readonly",

        fetch: "readonly",
        structuredClone: "readonly",

        // Web APIs.
        Blob: "readonly",
        FormData: "readonly",
        Headers: "readonly",
        Request: "readonly",
        Response: "readonly",
        ReadableStream: "readonly",
        WritableStream: "readonly",
        TransformStream: "readonly",

        // Console and internationalization.
        Intl: "readonly",
        JSON: "readonly",
        Math: "readonly",
        Reflect: "readonly",
        Proxy: "readonly",
        Symbol: "readonly",
        BigInt: "readonly",
      },
    },

    rules: {
      // Logging.
      "no-console": "off",
      "no-debugger": "error",
      "no-alert": "warn",

      // Dynamic execution and prototype security.
      "no-eval": "error",
      "no-implied-eval": "error",
      "no-new-func": "error",
      "no-extend-native": "error",
      "no-prototype-builtins": "error",
      "no-new-wrappers": "error",

      // Code correctness.
      "no-constant-condition": ["error", {
        checkLoops: false,
      }],
      "no-dupe-keys": "error",
      "no-duplicate-case": "error",
      "no-unreachable": "error",
      "valid-typeof": "error",
      "no-unexpected-multiline": "error",
      "no-unsafe-finally": "error",
      "no-unsafe-negation": "error",
      "no-unsafe-optional-chaining": "error",

      // Equality and control flow.
      eqeqeq: ["error", "always", {
        null: "ignore",
      }],
      curly: ["error", "all"],

      // Variable declarations.
      "no-var": "error",
      "prefer-const": "error",
      "no-use-before-define": ["error", {
        functions: false,
        classes: true,
        variables: true,
      }],

      // Maintainability.
      "object-shorthand": "warn",
      "prefer-template": "warn",
      "no-nested-ternary": "warn",
      "no-else-return": "warn",

      // Unused variables.
      "no-unused-vars": ["error", {
        vars: "all",
        args: "none",
        caughtErrors: "none",
        ignoreRestSiblings: true,
        varsIgnorePattern: "^_",
        argsIgnorePattern: "^_",
      }],

      // Promise and async safety.
      "require-await": "warn",
      "no-return-await": "error",

      // Import/export consistency.
      "no-duplicate-imports": "error",
    },
  },

  // -------------------------------------------------------------------------
  // Node.js CommonJS files
  // -------------------------------------------------------------------------

  {
    files: ["**/*.cjs", "**/server.js"],

    languageOptions: {
      sourceType: "commonjs",

      globals: {
        require: "readonly",
        module: "readonly",
        exports: "readonly",
        __dirname: "readonly",
        __filename: "readonly",

        process: "readonly",
        Buffer: "readonly",
        console: "readonly",
        global: "readonly",

        setTimeout: "readonly",
        clearTimeout: "readonly",
        setInterval: "readonly",
        clearInterval: "readonly",
        setImmediate: "readonly",
        clearImmediate: "readonly",
      },
    },
  },

  // -------------------------------------------------------------------------
  // ES module files
  // -------------------------------------------------------------------------

  {
    files: ["**/*.mjs", "**/*.config.mjs"],

    languageOptions: {
      sourceType: "module",

      globals: {
        process: "readonly",
        Buffer: "readonly",
        console: "readonly",
        URL: "readonly",
        URLSearchParams: "readonly",
      },
    },
  },

  // -------------------------------------------------------------------------
  // Browser-side JavaScript
  // -------------------------------------------------------------------------

  {
    files: [
      "public/**/*.js",
      "src/**/*.browser.js",
      "assets/**/*.js",
    ],

    languageOptions: {
      sourceType: "module",

      globals: {
        window: "readonly",
        document: "readonly",
        navigator: "readonly",
        location: "readonly",
        history: "readonly",

        HTMLElement: "readonly",
        Element: "readonly",
        Node: "readonly",
        Document: "readonly",

        MutationObserver: "readonly",
        IntersectionObserver: "readonly",
        ResizeObserver: "readonly",

        requestAnimationFrame: "readonly",
        cancelAnimationFrame: "readonly",

        localStorage: "readonly",
        sessionStorage: "readonly",

        CustomEvent: "readonly",
        Event: "readonly",
        EventTarget: "readonly",

        File: "readonly",
        FileReader: "readonly",
        FormData: "readonly",
        Blob: "readonly",
      },
    },
  },

  // -------------------------------------------------------------------------
  // Test files
  // -------------------------------------------------------------------------

  {
    files: [
      "**/*.test.js",
      "**/*.spec.js",
      "**/tests/**/*.js",
      "**/__tests__/**/*.js",
    ],

    languageOptions: {
      globals: {
        describe: "readonly",
        it: "readonly",
        test: "readonly",
        expect: "readonly",

        before: "readonly",
        after: "readonly",
        beforeEach: "readonly",
        afterEach: "readonly",

        jest: "readonly",
        vi: "readonly",

        assert: "readonly",
        sinon: "readonly",
      },
    },

    rules: {
      "no-unused-expressions": "off",
    },
  },

  // -------------------------------------------------------------------------
  // Configuration and tooling scripts
  // -------------------------------------------------------------------------

  {
    files: [
      "*.config.js",
      "*.config.cjs",
      "*.config.mjs",
      "scripts/**/*.js",
      "scripts/**/*.cjs",
      "tools/**/*.js",
    ],

    rules: {
      "no-console": "off",
    },
  },
];

export default config;
