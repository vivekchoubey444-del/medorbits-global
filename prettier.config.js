/**
 * MedOrbits -- Prettier Configuration
 * File: /prettier.config.js
 * Configuration revision: 3.0.2
 * Project version: 3.0.8
 *
 * Requirements:
 *   npm install --save-dev prettier
 *
 * Compatibility:
 *   Node.js >= 22
 *   npm >= 10.8.0
 *   package.json: type=module
 */

const prettierConfig = {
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
  jsxSingleQuote: false,

  // HTML, JSX and templates
  htmlWhitespaceSensitivity: 'css',
  vueIndentScriptAndStyle: false,
  embeddedLanguageFormatting: 'auto',

  // Markdown and documentation
  proseWrap: 'preserve',

  // JSON and configuration files
  objectWrap: 'preserve',

  // CSS, SCSS, Less and YAML
  // Prettier uses its standard formatting rules.

  // File exclusions are maintained in .prettierignore.
};

export default prettierConfig;
