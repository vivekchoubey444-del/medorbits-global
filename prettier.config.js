
/**
 * MedOrbits -- Prettier Configuration
 * Configuration revision: 2.0.0
 * Project version: 3.0.0
 *
 * Purpose:
 * - Enforce consistent formatting across the repository.
 * - Keep diffs readable and predictable.
 * - Support frontend, backend, documentation, and configuration files.
 * - Avoid formatting generated files, dependencies, and build output.
 *
 * Usage:
 *   npx prettier --check .
 *   npx prettier --write .
 *   npx prettier --check "src/**/*.{js,mjs,cjs,json,css,html}"
 */

module.exports = {
  // General formatting
  printWidth: 100,
  tabWidth: 2,
  useTabs: false,
  semi: true,
  singleQuote: true,
  quoteProps: 'as-needed',
  trailingComma: 'all',
  bracketSpacing: true,
  bracketSameLine: false,
  arrowParens: 'always',
  endOfLine: 'lf',

  // JavaScript and TypeScript
  singleAttributePerLine: false,

  // HTML, JSX and templates
  htmlWhitespaceSensitivity: 'css',
  vueIndentScriptAndStyle: false,
  embeddedLanguageFormatting: 'auto',

  // Markdown
  proseWrap: 'preserve',

  // JSON and configuration files
  objectWrap: 'preserve',

  // CSS, SCSS and Less
  // Keep Prettier defaults for selector and declaration formatting.

  // YAML
  // Keep Prettier defaults for YAML indentation and quoting.

  // File exclusions are managed through .prettierignore.
};
