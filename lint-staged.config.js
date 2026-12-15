/**
 * =============================================================================
 * MEDORBITS -- LINT-STAGED CONFIGURATION
 * File: /lint-staged.config.js
 * Version: 2.0.1
 * Project version: 3.0.8
 * Runtime: Node.js >= 22.19.0
 * Module: ECMAScript Modules
 *
 * PURPOSE
 *   Run automated quality checks against staged files before Git commits.
 *
 * QUALITY PIPELINE
 *   JavaScript / TypeScript : ESLint + Prettier
 *   JSON / JSONC            : Prettier
 *   CSS / HTML              : Prettier
 *   Markdown / MDX          : Prettier
 *   YAML / TOML             : Prettier
 *   GraphQL / XML / SVG     : Prettier
 *   Python / Python stubs   : Ruff lint + format validation
 *
 * POLICY
 *   - Only staged files are processed.
 *   - No automatic formatting or source modification.
 *   - No automatic dependency installation.
 *   - No shell interpolation of staged filenames.
 *   - Unsupported file formats are not assigned to Prettier.
 *
 * IMPORTANT
 *   lint-staged appends staged file paths to each command.
 * =============================================================================
 */

const ESLINT = 'eslint --max-warnings=0';
const PRETTIER = 'prettier --check';
const RUFF_CHECK = 'ruff check';
const RUFF_FORMAT = 'ruff format --check';

const stagedRules = {
  /* JavaScript and TypeScript */
  '*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}': [
    ESLINT,
    PRETTIER
  ],

  /* JSON and JSONC */
  '*.{json,jsonc}': [
    PRETTIER
  ],

  /* CSS and styling */
  '*.{css,scss,sass,less}': [
    PRETTIER
  ],

  /* HTML documents */
  '*.{html,htm}': [
    PRETTIER
  ],

  /* Markdown documentation */
  '*.{md,mdx}': [
    PRETTIER
  ],

  /* YAML and workflow configuration */
  '*.{yml,yaml}': [
    PRETTIER
  ],

  /* TOML configuration */
  '*.toml': [
    PRETTIER
  ],

  /* GraphQL schemas and operations */
  '*.{graphql,gql}': [
    PRETTIER
  ],

  /* XML and SVG */
  '*.{xml,svg}': [
    PRETTIER
  ],

  /* Python source and type stubs */
  '*.{py,pyi}': [
    RUFF_CHECK,
    RUFF_FORMAT
  ]
};

export default Object.freeze(stagedRules);
