
/**
 * MEDORBITS -- ESLint Flat Configuration
 * File: /eslint.config.mjs
 * Version: 3.1.1
 *
 * Requirements:
 *   Node.js >= 22
 *   ESLint >= 9
 *
 * Install:
 *   npm install --save-dev eslint @eslint/js globals eslint-config-prettier
 *
 * Project:
 *   ESM by default.
 *   CommonJS only in .cjs files.
 *   PostgreSQL-backed Node.js application.
 */

import js from "@eslint/js";
import globals from "globals";
import prettier from "eslint-config-prettier";

const commonRules = {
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

const ignoredPatterns = [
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
    "**/ROOT_SYSTEM/**",
    "**/*.min.js",
    "**/*.bundle.js",
    "**/*.map"
];

const nodeFiles = [
    "server.js",
    "server/**/*.js",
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
    "jobs/**/*.js"
];

const browserFiles = [
    "assets/js/**/*.js",
    "public/**/*.js",
    "frontend/**/*.js"
];

const testFiles = [
    "tests/**/*.{js,mjs,cjs}",
    "test/**/*.{js,mjs,cjs}",
    "**/*.test.{js,mjs,cjs}",
    "**/*.spec.{js,mjs,cjs}",
    "**/__tests__/**/*.{js,mjs,cjs}"
];

const commonLanguageOptions = {
    ecmaVersion: "latest",
    sourceType: "module"
};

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

export default [
    // Global ignores
    {
        ignores: ignoredPatterns
    },

    // Base JavaScript configuration
    {
        files: ["**/*.{js,mjs,cjs}"],
        languageOptions: {
            ...commonLanguageOptions
        },
        linterOptions: {
            reportUnusedDisableDirectives: "error"
        }
    },

    // ESLint recommended rules
    js.configs.recommended,

    // Node.js backend and tooling
    {
        files: nodeFiles,
        ignores: [
            "**/*.cjs",
            "**/*.test.js",
            "**/*.spec.js"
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

    // CommonJS files
    {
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

    // Browser JavaScript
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

    // Test files
    {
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

    // ESM files
    {
        files: ["**/*.mjs"],
        languageOptions: {
            ecmaVersion: "latest",
            sourceType: "module"
        }
    },

    // Prettier compatibility -- keep last
    prettier
];
