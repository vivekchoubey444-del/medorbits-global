
/**
 * ============================================================
 * MEDORBITS -- LINT-STAGED CONFIGURATION
 * File: /lint-staged.config.js
 *
 * Purpose:
 *   Run quality checks against staged files before commits.
 *
 * Requirements:
 *   Node.js >= 22
 *   lint-staged
 *   eslint
 *   prettier
 *   ruff (for Python files)
 * ============================================================
 */

const path = require("node:path");

/**
 * Execute a command safely with paths supplied by lint-staged.
 *
 * lint-staged appends staged filenames to each command.
 * Do not manually interpolate filenames into shell commands.
 */

const eslintCommand = "eslint --max-warnings=0";
const prettierCommand = "prettier --check";
const ruffCommand = "ruff check";

module.exports = {
  // JavaScript and TypeScript
  "*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}": [
    `${eslintCommand}`,
    `${prettierCommand}`,
  ],

  // JSON and configuration files
  "*.{json,jsonc}": [
    `${prettierCommand}`,
  ],

  // Web styling
  "*.{css,scss,sass,less}": [
    `${prettierCommand}`,
  ],

  // HTML and frontend templates
  "*.{html,htm,vue,svelte}": [
    `${prettierCommand}`,
  ],

  // Markdown documentation
  "*.md": [
    `${prettierCommand}`,
  ],

  // YAML and workflow configuration
  "*.{yml,yaml}": [
    `${prettierCommand}`,
  ],

  // Python maintenance scripts
  "*.py": [
    `${ruffCommand}`,
  ],

  // TOML configuration
  "*.toml": [
    `${prettierCommand}`,
  ],

  // SQL database scripts
  "*.sql": [
    `${prettierCommand}`,
  ],
};
