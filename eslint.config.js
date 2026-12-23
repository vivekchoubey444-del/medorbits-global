/**
 * =============================================================================
 * MEDORBITS GLOBAL
 * File: /eslint.config.js
 * Version: 1.0.0
 * Project Version: 4.2.0
 * Policy: MO-ESLINT-001
 *
 * ESLint: Flat Config
 * Runtime: Node.js >= 22.19.0
 * Module System: ESM
 *
 * COVERAGE
 *   - JavaScript and ECMAScript modules
 *   - CommonJS
 *   - TypeScript and TSX
 *   - Node.js backend
 *   - Browser frontend
 *   - Express applications
 *   - Test suites
 *   - Automation and maintenance scripts
 *   - Security-sensitive application code
 *
 * PRINCIPLES
 *   - Explicit environments
 *   - Safe defaults
 *   - No blanket suppression of application code
 *   - Separate browser and server globals
 *   - TypeScript-aware parser without requiring type-aware linting
 *   - Prettier compatibility
 *   - Generated and private files excluded
 *
 * =============================================================================
 */

import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";
import security from "eslint-plugin-security";
import importPlugin from "eslint-plugin-import";
import prettier from "eslint-config-prettier";


/* =============================================================================
   01. CONSTANTS
============================================================================= */

const PROJECT_ROOT = import.meta.dirname;

const SOURCE_FILES = [
  "**/*.js",
  "**/*.jsx",
  "**/*.mjs",
  "**/*.cjs",
  "**/*.ts",
  "**/*.tsx",
  "**/*.mts",
  "**/*.cts",
];

const TYPESCRIPT_FILES = [
  "**/*.ts",
  "**/*.tsx",
  "**/*.mts",
  "**/*.cts",
];

const JAVASCRIPT_FILES = [
  "**/*.js",
  "**/*.jsx",
  "**/*.mjs",
  "**/*.cjs",
];

const TEST_FILES = [
  "**/*.test.js",
  "**/*.test.jsx",
  "**/*.test.mjs",
  "**/*.test.cjs",
  "**/*.spec.js",
  "**/*.spec.jsx",
  "**/*.spec.mjs",
  "**/*.spec.cjs",
  "**/*.test.ts",
  "**/*.test.tsx",
  "**/*.test.mts",
  "**/*.test.cts",
  "**/*.spec.ts",
  "**/*.spec.tsx",
  "**/*.spec.mts",
  "**/*.spec.cts",
  "**/__tests__/**/*.js",
  "**/__tests__/**/*.ts",
];

const BROWSER_FILES = [
  "public/**/*.{js,jsx,mjs}",
  "assets/**/*.{js,jsx,mjs}",
  "frontend/**/*.{js,jsx,mjs,ts,tsx}",
  "client/**/*.{js,jsx,mjs,ts,tsx}",
  "src/client/**/*.{js,jsx,mjs,ts,tsx}",
  "src/frontend/**/*.{js,jsx,mjs,ts,tsx}",
];

const NODE_FILES = [
  "server.js",
  "server/**/*.js",
  "routes/**/*.{js,mjs,cjs}",
  "controllers/**/*.{js,mjs,cjs}",
  "services/**/*.{js,mjs,cjs}",
  "middleware/**/*.{js,mjs,cjs}",
  "modules/**/*.{js,mjs,cjs}",
  "config/**/*.{js,mjs,cjs}",
  "database/**/*.{js,mjs,cjs}",
  "scripts/**/*.{js,mjs,cjs}",
  "tools/**/*.{js,mjs,cjs}",
];

const GLOBAL_IGNORES = [
  "**/node_modules/**",
  "**/vendor/**",
  "**/bower_components/**",
  "**/jspm_packages/**",

  "**/dist/**",
  "**/build/**",
  "**/out/**",
  "**/release/**",
  "**/coverage/**",
  "**/.nyc_output/**",

  "**/.next/**",
  "**/.nuxt/**",
  "**/.output/**",
  "**/.turbo/**",
  "**/.vercel/**",
  "**/.netlify/**",
  "**/.parcel-cache/**",
  "**/.vite/**",
  "**/.angular/**",
  "**/.svelte-kit/**",
  "**/.cache/**",

  "**/storybook-static/**",
  "**/test-results/**",
  "**/playwright-report/**",
  "**/cypress/videos/**",
  "**/cypress/screenshots/**",

  "**/__pycache__/**",
  "**/.pytest_cache/**",
  "**/.mypy_cache/**",
  "**/.ruff_cache/**",
  "**/.venv/**",
  "**/venv/**",
  "**/.tox/**",
  "**/.nox/**",

  "**/generated/**",
  "**/__generated__/**",
  "**/api-client/generated/**",
  "**/clients/generated/**",
  "**/sdk/generated/**",

  "**/third_party/**",
  "**/externals/**",
  "**/submodules/**",
  "**/public/vendor/**",
  "**/assets/vendor/**",

  "**/.terraform/**",
  "**/cdk.out/**",
  "**/.serverless/**",
  "**/.aws-sam/**",

  "**/storage/uploads/**",
  "**/storage/private/**",
  "**/storage/documents/**",
  "**/uploads/**",
  "**/user_uploads/**",
  "**/user-data/**",

  "**/.medorbits-local-agent/**",
  "**/.automation-cache/**",
  "**/.apply-cache/**",

  "**/logs/**",
  "**/reports/**",
  "**/artifacts/**",
  "**/runtime/**",
  "**/sessions/**",

  "**/*.min.js",
  "**/*.min.cjs",
  "**/*.min.mjs",
  "**/*.bundle.js",
  "**/*.bundle.cjs",
  "**/*.bundle.mjs",
  "**/*.generated.js",
  "**/*.generated.cjs",
  "**/*.generated.mjs",
  "**/*.generated.ts",
  "**/*.generated.tsx",
  "**/*.map",

  "**/*.d.ts",
  "**/*.d.mts",
  "**/*.d.cts",

  "**/*.py",
  "**/*.pyi",
  "**/*.pyc",
  "**/*.pyo",

  "**/*.sql",
  "**/*.prisma",
  "**/*.md",
  "**/*.mdx",
  "**/*.html",
  "**/*.css",
  "**/*.scss",
  "**/*.sass",
  "**/*.less",
  "**/*.json",
  "**/*.jsonc",
  "**/*.json5",
  "**/*.yaml",
  "**/*.yml",
  "**/*.xml",
  "**/*.svg",
  "**/*.toml",
  "**/*.ini",
  "**/*.cfg",
  "**/*.txt",
  "**/*.log",
  "**/*.pdf",
  "**/*.zip",
  "**/*.gz",
  "**/*.png",
  "**/*.jpg",
  "**/*.jpeg",
  "**/*.gif",
  "**/*.webp",
  "**/*.ico",
  "**/*.woff",
  "**/*.woff2",
  "**/*.ttf",
  "**/*.otf",
  "**/*.mp3",
  "**/*.mp4",
  "**/*.webm",
  "**/*.wasm",
  "**/*.ipynb",

  "**/package-lock.json",
  "**/npm-shrinkwrap.json",
  "**/pnpm-lock.yaml",
  "**/yarn.lock",
  "**/bun.lock",
  "**/Cargo.lock",
  "**/composer.lock",
  "**/Pipfile.lock",
  "**/poetry.lock",
  "**/uv.lock",

  "**/*.tsbuildinfo",
  "**/*.lcov",
  "**/*.pid",
  "**/*.sock",

  "**/.DS_Store",
  "**/Thumbs.db",
  "**/desktop.ini",
];


/* =============================================================================
   02. REUSABLE RULES
============================================================================= */

const BASE_RULES = {
  "constructor-super": "error",
  "for-direction": "error",
  "getter-return": "error",
  "no-async-promise-executor": "error",
  "no-case-declarations": "error",
  "no-class-assign": "error",
  "no-compare-neg-zero": "error",
  "no-cond-assign": ["error", "always"],
  "no-const-assign": "error",
  "no-constant-binary-expression": "error",
  "no-constant-condition": ["error", { checkLoops: false }],
  "no-control-regex": "error",
  "no-debugger": "error",
  "no-dupe-args": "error",
  "no-dupe-class-members": "error",
  "no-dupe-else-if": "error",
  "no-dupe-keys": "error",
  "no-duplicate-case": "error",
  "no-duplicate-imports": ["error", {
    includeExports: true,
  }],
  "no-empty-character-class": "error",
  "no-empty-pattern": "error",
  "no-ex-assign": "error",
  "no-fallthrough": "error",
  "no-func-assign": "error",
  "no-import-assign": "error",
  "no-invalid-regexp": "error",
  "no-irregular-whitespace": "error",
  "no-loss-of-precision": "error",
  "no-misleading-character-class": "error",
  "no-new-native-nonconstructor": "error",
  "no-obj-calls": "error",
  "no-promise-executor-return": "error",
  "no-prototype-builtins": "error",
  "no-self-assign": "error",
  "no-self-compare": "error",
  "no-setter-return": "error",
  "no-shadow-restricted-names": "error",
  "no-sparse-arrays": "error",
  "no-template-curly-in-string": "warn",
  "no-this-before-super": "error",
  "no-unexpected-multiline": "error",
  "no-unmodified-loop-condition": "error",
  "no-unreachable": "error",
  "no-unreachable-loop": "warn",
  "no-unsafe-finally": "error",
  "no-unsafe-negation": "error",
  "no-unsafe-optional-chaining": ["error", {
    disallowArithmeticOperators: true,
  }],
  "no-unused-private-class-members": "error",
  "no-useless-backreference": "error",
  "require-yield": "error",
  "use-isnan": "error",
  "valid-typeof": "error",

  "array-callback-return": ["error", {
    allowImplicit: false,
    checkForEach: false,
  }],

  "consistent-return": "off",

  "curly": ["error", "all"],

  "default-case": "warn",
  "default-case-last": "error",

  "eqeqeq": ["error", "always", {
    null: "ignore",
  }],

  "guard-for-in": "error",

  "logical-assignment-operators": ["error", "always"],

  "no-alert": "warn",
  "no-caller": "error",
  "no-console": ["warn", {
    allow: ["warn", "error"],
  }],
  "no-delete-var": "error",
  "no-div-regex": "error",
  "no-else-return": ["error", {
    allowElseIf: false,
  }],
  "no-empty": ["error", {
    allowEmptyCatch: false,
  }],
  "no-eval": "error",
  "no-extend-native": "error",
  "no-extra-bind": "error",
  "no-extra-boolean-cast": "error",
  "no-extra-label": "error",
  "no-implicit-coercion": ["error", {
    allow: ["!!"],
  }],
  "no-implied-eval": "error",
  "no-invalid-this": "off",
  "no-iterator": "error",
  "no-labels": "error",
  "no-lone-blocks": "error",
  "no-lonely-if": "error",
  "no-multi-assign": "error",
  "no-multi-str": "error",
  "no-negated-condition": "warn",
  "no-nested-ternary": "warn",
  "no-new": "warn",
  "no-new-func": "error",
  "no-new-wrappers": "error",
  "no-octal": "error",
  "no-octal-escape": "error",
  "no-param-reassign": ["error", {
    props: false,
  }],
  "no-proto": "error",
  "no-return-assign": ["error", "always"],
  "no-return-await": "error",
  "no-script-url": "error",
  "no-sequences": "error",
  "no-throw-literal": "error",
  "no-undef-init": "error",
  "no-undefined": "off",
  "no-unneeded-ternary": "error",
  "no-unused-expressions": ["error", {
    allowShortCircuit: true,
    allowTernary: true,
  }],
  "no-useless-call": "error",
  "no-useless-catch": "error",
  "no-useless-computed-key": "error",
  "no-useless-concat": "error",
  "no-useless-constructor": "error",
  "no-useless-escape": "error",
  "no-useless-rename": "error",
  "no-useless-return": "error",
  "no-var": "error",
  "object-shorthand": ["error", "always"],
  "one-var": ["error", "never"],
  "operator-assignment": ["error", "always"],
  "prefer-arrow-callback": "error",
  "prefer-const": ["error", {
    destructuring: "all",
  }],
  "prefer-exponentiation-operator": "error",
  "prefer-numeric-literals": "error",
  "prefer-object-has-own": "error",
  "prefer-object-spread": "error",
  "prefer-promise-reject-errors": "error",
  "prefer-regex-literals": "error",
  "prefer-rest-params": "error",
  "prefer-spread": "error",
  "prefer-template": "error",
  "require-atomic-updates": "error",
  "require-unicode-regexp": "off",
  "symbol-description": "error",
  "yoda": ["error", "never"],

  "no-unused-vars": ["error", {
    args: "after-used",
    argsIgnorePattern: "^_",
    caughtErrors: "all",
    caughtErrorsIgnorePattern: "^_",
    varsIgnorePattern: "^_",
    ignoreRestSiblings: true,
  }],

  "no-use-before-define": ["error", {
    functions: false,
    classes: true,
    variables: true,
  }],

  "no-restricted-globals": ["error",
    "event",
    "name",
    "status",
  ],

  "no-restricted-syntax": [
    "error",
    {
      selector: "WithStatement",
      message: "with statements are prohibited.",
    },
    {
      selector: "DebuggerStatement",
      message: "Remove debugger statements before committing.",
    },
  ],
};


/* =============================================================================
   03. SECURITY RULES
============================================================================= */

const SECURITY_RULES = {
  "security/detect-eval-with-expression": "error",
  "security/detect-new-buffer": "error",
  "security/detect-no-csrf-before-method-override": "error",
  "security/detect-unsafe-regex": "warn",
  "security/detect-buffer-noassert": "error",
  "security/detect-disable-mustache-escape": "error",
  "security/detect-possible-timing-attacks": "warn",
  "security/detect-pseudoRandomBytes": "error",
  "security/detect-non-literal-regexp": "warn",
  "security/detect-non-literal-require": "warn",
  "security/detect-non-literal-fs-filename": "warn",
  "security/detect-child-process": "warn",
  "security/detect-object-injection": "warn",
};


/* =============================================================================
   04. IMPORT RULES
============================================================================= */

const IMPORT_RULES = {
  "import/no-absolute-path": "error",
  "import/no-duplicates": "error",
  "import/no-named-as-default": "error",
  "import/no-named-as-default-member": "error",
  "import/no-self-import": "error",
  "import/no-useless-path-segments": ["error", {
    commonjs: true,
  }],
  "import/first": "error",
  "import/newline-after-import": "error",
  "import/no-mutable-exports": "error",
};


/* =============================================================================
   05. EXPORT CONFIGURATION
============================================================================= */

export default [

  /* ---------------------------------------------------------------------------
     GLOBAL IGNORE CONFIGURATION
  --------------------------------------------------------------------------- */

  {
    name: "medorbits/global-ignores",
    ignores: GLOBAL_IGNORES,
  },


  /* ---------------------------------------------------------------------------
     JAVASCRIPT BASELINE
  --------------------------------------------------------------------------- */

  {
    name: "medorbits/javascript-base",
    files: JAVASCRIPT_FILES,

    languageOptions: {
      ecmaVersion: 2024,
      sourceType: "module",
      parserOptions: {
        ecmaFeatures: {
          jsx: true,
        },
      },
    },

    plugins: {
      security,
      import: importPlugin,
    },

    rules: {
      ...js.configs.recommended.rules,
      ...BASE_RULES,
      ...SECURITY_RULES,
      ...IMPORT_RULES,
    },
  },


  /* ---------------------------------------------------------------------------
     NODE.JS SERVER ENVIRONMENT
  --------------------------------------------------------------------------- */

  {
    name: "medorbits/node-environment",
    files: NODE_FILES,

    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.es2021,
      },
    },

    rules: {
      "no-console": ["warn", {
        allow: ["warn", "error", "info"],
      }],

      "no-process-exit": "warn",
    },
  },


  /* ---------------------------------------------------------------------------
     BROWSER ENVIRONMENT
  --------------------------------------------------------------------------- */

  {
    name: "medorbits/browser-environment",
    files: BROWSER_FILES,

    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.es2021,
      },
    },

    rules: {
      "no-alert": "warn",
      "no-console": "warn",
    },
  },


  /* ---------------------------------------------------------------------------
     TYPESCRIPT BASELINE
  --------------------------------------------------------------------------- */

  ...tseslint.configs.recommended.map((config) => ({
    ...config,
    name: `medorbits/${config.name ?? "typescript-recommended"}`,
    files: TYPESCRIPT_FILES,
  })),

  {
    name: "medorbits/typescript-rules",
    files: TYPESCRIPT_FILES,

    languageOptions: {
      ecmaVersion: 2024,
      sourceType: "module",

      parserOptions: {
        ecmaFeatures: {
          jsx: true,
        },
      },

      globals: {
        ...globals.es2021,
      },
    },

    plugins: {
      security,
      import: importPlugin,
    },

    rules: {
      ...SECURITY_RULES,
      ...IMPORT_RULES,

      "no-undef": "off",
      "no-unused-vars": "off",

      "@typescript-eslint/no-unused-vars": ["error", {
        args: "after-used",
        argsIgnorePattern: "^_",
        caughtErrors: "all",
        caughtErrorsIgnorePattern: "^_",
        varsIgnorePattern: "^_",
        ignoreRestSiblings: true,
      }],

      "@typescript-eslint/consistent-type-imports": ["error", {
        prefer: "type-imports",
        fixStyle: "separate-type-imports",
      }],

      "@typescript-eslint/consistent-type-exports": "error",

      "@typescript-eslint/no-explicit-any": "warn",

      "@typescript-eslint/no-non-null-assertion": "warn",

      "@typescript-eslint/no-floating-promises": "off",

      "@typescript-eslint/no-misused-promises": "off",

      "@typescript-eslint/explicit-function-return-type": "off",

      "@typescript-eslint/explicit-module-boundary-types": "off",

      "@typescript-eslint/ban-ts-comment": ["error", {
        "ts-expect-error": "allow-with-description",
        "ts-ignore": true,
        "ts-nocheck": true,
        "ts-check": false,
        minimumDescriptionLength: 10,
      }],

      "@typescript-eslint/no-inferrable-types": "error",

      "@typescript-eslint/prefer-as-const": "error",

      "@typescript-eslint/prefer-nullish-coalescing": "off",

      "@typescript-eslint/prefer-optional-chain": "error",

      "@typescript-eslint/no-unnecessary-type-assertion": "warn",

      "@typescript-eslint/no-empty-object-type": "error",

      "@typescript-eslint/no-namespace": "error",

      "@typescript-eslint/no-require-imports": "error",
    },
  },


  /* ---------------------------------------------------------------------------
     TYPESCRIPT NODE ENVIRONMENT
  --------------------------------------------------------------------------- */

  {
    name: "medorbits/typescript-node",
    files: [
      "server/**/*.{ts,mts,cts}",
      "routes/**/*.{ts,mts,cts}",
      "controllers/**/*.{ts,mts,cts}",
      "services/**/*.{ts,mts,cts}",
      "middleware/**/*.{ts,mts,cts}",
      "modules/**/*.{ts,mts,cts}",
      "config/**/*.{ts,mts,cts}",
      "database/**/*.{ts,mts,cts}",
      "scripts/**/*.{ts,mts,cts}",
      "tools/**/*.{ts,mts,cts}",
    ],

    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.es2021,
      },
    },
  },


  /* ---------------------------------------------------------------------------
     TYPESCRIPT BROWSER ENVIRONMENT
  --------------------------------------------------------------------------- */

  {
    name: "medorbits/typescript-browser",
    files: [
      "frontend/**/*.{ts,tsx}",
      "client/**/*.{ts,tsx}",
      "src/client/**/*.{ts,tsx}",
      "src/frontend/**/*.{ts,tsx}",
      "public/**/*.{ts,tsx}",
      "assets/**/*.{ts,tsx}",
    ],

    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.es2021,
      },
    },
  },


  /* ---------------------------------------------------------------------------
     TEST ENVIRONMENT
  --------------------------------------------------------------------------- */

  {
    name: "medorbits/test-files",
    files: TEST_FILES,

    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.es2021,
      },
    },

    rules: {
      "no-console": "off",
      "no-unused-expressions": "off",
      "no-warning-comments": "off",

      "no-restricted-syntax": [
        "error",
        {
          selector: "WithStatement",
          message: "with statements are prohibited.",
        },
      ],
    },
  },


  /* ---------------------------------------------------------------------------
     CONFIGURATION FILES
  --------------------------------------------------------------------------- */

  {
    name: "medorbits/config-files",
    files: [
      "*.config.js",
      "*.config.mjs",
      "*.config.cjs",
      "*.config.ts",
      "*.config.mts",
      "*.config.cts",
      ".*rc.js",
      ".*rc.cjs",
      ".*rc.mjs",
    ],

    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.es2021,
      },
    },

    rules: {
      "no-console": "off",
    },
  },


  /* ---------------------------------------------------------------------------
     SECURITY-SENSITIVE APPLICATION CODE
  --------------------------------------------------------------------------- */

  {
    name: "medorbits/security-critical-code",
    files: [
      "modules/security/**/*.{js,mjs,cjs,ts,mts,cts}",
      "middleware/**/*.{js,mjs,cjs,ts,mts,cts}",
      "modules/auth/**/*.{js,mjs,cjs,ts,mts,cts}",
      "modules/payment/**/*.{js,mjs,cjs,ts,mts,cts}",
      "modules/documents/**/*.{js,mjs,cjs,ts,mts,cts}",
      "modules/publishing/**/*.{js,mjs,cjs,ts,mts,cts}",
    ],

    rules: {
      "no-eval": "error",
      "no-implied-eval": "error",
      "no-new-func": "error",
      "no-script-url": "error",

      "security/detect-eval-with-expression": "error",
      "security/detect-child-process": "error",
      "security/detect-non-literal-fs-filename": "warn",
      "security/detect-non-literal-regexp": "warn",
      "security/detect-possible-timing-attacks": "warn",
    },
  },


  /* ---------------------------------------------------------------------------
     PRETTIER COMPATIBILITY
  --------------------------------------------------------------------------- */

  {
    ...prettier,
    name: "medorbits/prettier-compatibility",
  },

];
