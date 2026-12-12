/**
 * =============================================================================
 * MEDORBITS -- ENTERPRISE ESLINT FLAT CONFIGURATION
 * File: /eslint.config.mjs
 * Version: 4.0.0
 *
 * Requirements:
 *   Node.js >= 22
 *   ESLint 10.x
 *
 * Required development dependencies:
 *   eslint
 *   @eslint/js
 *   globals
 *   eslint-config-prettier
 *
 * Separate configuration:
 *   eslint.config.ignores.mjs
 *
 * PROJECT ARCHITECTURE:
 *   - ESM by default
 *   - CommonJS only in .cjs files
 *   - Node.js backend
 *   - Browser frontend
 *   - PostgreSQL-backed application
 *   - JavaScript, MJS and CJS source
 *
 * VALIDATION:
 *   - Recommended ESLint rules
 *   - Undefined variable detection
 *   - Unused variable detection
 *   - JavaScript correctness
 *   - Node.js security-conscious coding rules
 *   - Browser global validation
 *   - Test environment globals
 *   - Prettier compatibility
 *
 * IMPORTANT:
 *   Global ignore rules are maintained separately.
 *   Do not create or depend on .eslintignore.
 * =============================================================================
 */

import js from "@eslint/js";
import globals from "globals";
import prettier from "eslint-config-prettier";

import medorbitsGlobalIgnores from "./eslint.config.ignores.mjs";

// =============================================================================
// 01. SHARED RULES
// =============================================================================

const commonRules = {
    // -------------------------------------------------------------------------
    // JavaScript correctness
    // -------------------------------------------------------------------------

    "no-undef": "error",
    "no-unreachable": "error",
    "no-constant-condition": ["error", { checkLoops: false }],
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

    // -------------------------------------------------------------------------
    // Code quality
    // -------------------------------------------------------------------------

    eqeqeq: ["error", "always", { null: "ignore" }],
    curly: ["error", "all"],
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

    // -------------------------------------------------------------------------
    // Unused variables
    // -------------------------------------------------------------------------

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

    // -------------------------------------------------------------------------
    // Intentional exceptions
    // -------------------------------------------------------------------------

    "no-control-regex": "off"
};

// =============================================================================
// 02. LANGUAGE OPTIONS
// =============================================================================

const commonLanguageOptions = {
    ecmaVersion: "latest",
    sourceType: "module"
};

// =============================================================================
// 03. ENVIRONMENT GLOBALS
// =============================================================================

const nodeGlobals = {
    ...globals.node
};

const browserGlobals = {
    ...globals.browser
};

const testGlobals = {
    ...globals.node,
    ...globals.jest,
    ...globals.mocha,
    ...globals.vitest
};

// =============================================================================
// 04. NODE.JS SOURCE DISCOVERY
// =============================================================================

const nodeFiles = [
    "server.js",
    "server/**/*.js",
    "server/**/*.mjs",

    "src/**/*.js",
    "src/**/*.mjs",

    "api/**/*.js",
    "api/**/*.mjs",

    "controllers/**/*.js",
    "controllers/**/*.mjs",

    "models/**/*.js",
    "models/**/*.mjs",

    "routes/**/*.js",
    "routes/**/*.mjs",

    "middleware/**/*.js",
    "middleware/**/*.mjs",

    "middlewares/**/*.js",
    "middlewares/**/*.mjs",

    "services/**/*.js",
    "services/**/*.mjs",

    "config/**/*.js",
    "config/**/*.mjs",

    "scripts/**/*.js",
    "scripts/**/*.mjs",

    "tools/**/*.js",
    "tools/**/*.mjs",

    "workers/**/*.js",
    "workers/**/*.mjs",

    "jobs/**/*.js",
    "jobs/**/*.mjs"
];

// =============================================================================
// 05. BROWSER SOURCE DISCOVERY
// =============================================================================

const browserFiles = [
    "assets/js/**/*.js",
    "assets/js/**/*.mjs",

    "public/**/*.js",
    "public/**/*.mjs",

    "frontend/**/*.js",
    "frontend/**/*.mjs"
];

// =============================================================================
// 06. TEST SOURCE DISCOVERY
// =============================================================================

const testFiles = [
    "tests/**/*.{js,mjs,cjs}",
    "test/**/*.{js,mjs,cjs}",

    "**/*.test.{js,mjs,cjs}",
    "**/*.spec.{js,mjs,cjs}",

    "**/__tests__/**/*.{js,mjs,cjs}"
];

// =============================================================================
// 07. ESLINT CONFIGURATION
// =============================================================================

export default [

    // =========================================================================
    // GLOBAL IGNORE CONFIGURATION
    // =========================================================================

    ...medorbitsGlobalIgnores,

    // =========================================================================
    // BASE JAVASCRIPT CONFIGURATION
    // =========================================================================

    {
        name: "medorbits/base-javascript",

        files: ["**/*.{js,mjs,cjs}"],

        languageOptions: {
            ...commonLanguageOptions
        },

        linterOptions: {
            reportUnusedDisableDirectives: "error",
            reportUnusedInlineConfigs: "error"
        },

        rules: {
            ...commonRules
        }
    },

    // =========================================================================
    // ESLINT RECOMMENDED RULES
    // =========================================================================

    {
        ...js.configs.recommended,

        name: "medorbits/eslint-recommended"
    },

    // =========================================================================
    // NODE.JS BACKEND AND TOOLING
    // =========================================================================

    {
        name: "medorbits/node-backend",

        files: nodeFiles,

        ignores: [
            "**/*.cjs",
            "**/*.test.js",
            "**/*.test.mjs",
            "**/*.spec.js",
            "**/*.spec.mjs"
        ],

        languageOptions: {
            ecmaVersion: "latest",
            sourceType: "module",

            globals: nodeGlobals
        },

        rules: {
            ...commonRules,

            "no-console": "off"
        }
    },

    // =========================================================================
    // COMMONJS SOURCE
    // =========================================================================

    {
        name: "medorbits/commonjs",

        files: ["**/*.cjs"],

        languageOptions: {
            ecmaVersion: "latest",
            sourceType: "commonjs",

            globals: nodeGlobals
        },

        rules: {
            ...commonRules,

            "no-console": "off"
        }
    },

    // =========================================================================
    // BROWSER JAVASCRIPT
    // =========================================================================

    {
        name: "medorbits/browser",

        files: browserFiles,

        ignores: [
            "assets/js/modules/**/*.js",
            "assets/js/modules/**/*.mjs",

            "**/*.test.js",
            "**/*.test.mjs",

            "**/*.spec.js",
            "**/*.spec.mjs"
        ],

        languageOptions: {
            ecmaVersion: "latest",
            sourceType: "module",

            globals: browserGlobals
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

    // =========================================================================
    // AUTOMATED TEST FILES
    // =========================================================================

    {
        name: "medorbits/test-files",

        files: testFiles,

        languageOptions: {
            ecmaVersion: "latest",
            sourceType: "module",

            globals: testGlobals
        },

        rules: {
            ...commonRules,

            "no-console": "off",
            "no-unused-expressions": "off"
        }
    },

    // =========================================================================
    // ESM MODULES
    // =========================================================================

    {
        name: "medorbits/esm",

        files: ["**/*.mjs"],

        languageOptions: {
            ecmaVersion: "latest",
            sourceType: "module"
        }
    },

    // =========================================================================
    // PRETTIER COMPATIBILITY
    // Must remain last so formatting rules are disabled where necessary.
    // =========================================================================

    {
        ...prettier,

        name: "medorbits/prettier-compatibility"
    }

];

// =============================================================================
// END OF MEDORBITS ENTERPRISE ESLINT FLAT CONFIGURATION
// =============================================================================
