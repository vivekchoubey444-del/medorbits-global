
/**
 * MedOrbits -- Prettier Configuration
 * File: /prettier.config.js
 * Configuration revision: 3.0.0
 * Project version: 3.0.0
 *
 * Requirements:
 *   npm install --save-dev prettier
 *
 * Compatibility:
 *   - Node.js >= 22
 *   - npm >= 10.8.0
 *   - package.json: "type": "module"
 *
 * Usage:
 *   npx prettier --check .
 *   npx prettier --write .
 *   npx prettier --check src/
 *   npx prettier --check "**/*.{js,mjs,cjs,ts,tsx,jsx,json,yml,yaml,md,html,css,scss}"
 *
 * Safety:
 *   - Formatting is not a security audit.
 *   - --check is non-modifying.
 *   - --write modifies files and should be reviewed before committing.
 *   - Exclusions are managed through .prettierignore.
 */

const prettierConfig = {
  // --------------------------------------------------
  // General formatting
  // --------------------------------------------------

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

  // --------------------------------------------------
  // JavaScript and TypeScript
  // --------------------------------------------------

  singleAttributePerLine: false,
  jsxSingleQuote: false,

  // --------------------------------------------------
  // HTML, JSX and templates
  // --------------------------------------------------

  htmlWhitespaceSensitivity: 'css',
  vueIndentScriptAndStyle: false,
  embeddedLanguageFormatting: 'auto',

  // --------------------------------------------------
  // Markdown and documentation
  // --------------------------------------------------

  proseWrap: 'preserve',

  // --------------------------------------------------
  // JSON and configuration files
  // --------------------------------------------------

  objectWrap: 'preserve',

  // --------------------------------------------------
  // CSS, SCSS and Less
  // --------------------------------------------------

  // Use Prettier's standard CSS formatting rules.

  // --------------------------------------------------
  // YAML
  // --------------------------------------------------

  // Use Prettier's standard YAML formatting rules.

  // --------------------------------------------------
  // File exclusions
  // --------------------------------------------------

  // Keep generated files, dependencies, build output,
  // runtime data and backups excluded in .prettierignore.
};

export default prettierConfig;
