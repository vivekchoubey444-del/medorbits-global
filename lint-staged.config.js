/**
 * ============================================================================
 * MEDORBITS -- LINT-STAGED CONFIGURATION
 * ============================================================================
 *
 * File: /lint-staged.config.js
 * Version: 2.0.0
 * Runtime: Node.js >= 22.13.0
 * Module: ECMAScript Modules
 *
 * PURPOSE
 *
 * Run automated quality checks against staged files before Git commits.
 *
 * QUALITY PIPELINE
 *
 * JavaScript / TypeScript:
 *   - ESLint with zero warnings
 *   - Prettier formatting validation
 *
 * JSON / JSONC:
 *   - Prettier validation
 *
 * CSS / HTML / Frontend:
 *   - Prettier validation
 *
 * Python:
 *   - Ruff lint validation
 *   - Ruff formatting validation
 *
 * YAML / Markdown / TOML / SQL:
 *   - Prettier validation
 *
 * IMPORTANT
 *
 * lint-staged appends staged file paths to each command.
 * Never manually interpolate filenames into shell commands.
 *
 * ============================================================================
 */

const ESLINT = "eslint --max-warnings=0";
const PRETTIER = "prettier --check";
const RUFF_CHECK = "ruff check";
const RUFF_FORMAT = "ruff format --check";

/**
 * File groups are intentionally separated to make
 * maintenance and future rule expansion straightforward.
 */
const stagedRules = {
  // --------------------------------------------------------------------------
  // JavaScript and TypeScript
  // --------------------------------------------------------------------------

  "*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}": [
    ESLINT,
    PRETTIER
  ],

  // --------------------------------------------------------------------------
  // JSON and JSONC
  // --------------------------------------------------------------------------

  "*.{json,jsonc}": [
    PRETTIER
  ],

  // --------------------------------------------------------------------------
  // CSS and styling
  // --------------------------------------------------------------------------

  "*.{css,scss,sass,less}": [
    PRETTIER
  ],

  // --------------------------------------------------------------------------
  // HTML and frontend components
  // --------------------------------------------------------------------------

  "*.{html,htm,vue,svelte}": [
    PRETTIER
  ],

  // --------------------------------------------------------------------------
  // Markdown documentation
  // --------------------------------------------------------------------------

  "*.md": [
    PRETTIER
  ],

  // --------------------------------------------------------------------------
  // YAML and workflow configuration
  // --------------------------------------------------------------------------

  "*.{yml,yaml}": [
    PRETTIER
  ],

  // --------------------------------------------------------------------------
  // Python
  // --------------------------------------------------------------------------

  "*.py": [
    RUFF_CHECK,
    RUFF_FORMAT
  ],

  // --------------------------------------------------------------------------
  // TOML configuration
  // --------------------------------------------------------------------------

  "*.toml": [
    PRETTIER
  ],

  // --------------------------------------------------------------------------
  // SQL database scripts
  // --------------------------------------------------------------------------

  "*.sql": [
    PRETTIER
  ],

  // --------------------------------------------------------------------------
  // GraphQL schemas and operations
  // --------------------------------------------------------------------------

  "*.{graphql,gql}": [
    PRETTIER
  ],

  // --------------------------------------------------------------------------
  // XML and SVG
  // --------------------------------------------------------------------------

  "*.{xml,svg}": [
    PRETTIER
  ],

  // --------------------------------------------------------------------------
  // Shell scripts
  // --------------------------------------------------------------------------

  "*.{sh,bash}": [
    PRETTIER
  ],

  // --------------------------------------------------------------------------
  // Configuration and infrastructure
  // --------------------------------------------------------------------------

  "*.{conf,ini}": [
    PRETTIER
  ]
};

export default stagedRules;
