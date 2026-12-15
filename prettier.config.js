/**
 * =============================================================================
 * MEDORBITS -- PRETTIER CONFIGURATION
 * File: /prettier.config.js
 * Configuration revision: 3.0.3
 * Project version: 3.0.8
 *
 * Runtime:
 *   Node.js >= 22.19.0
 *   npm >= 10.9.0
 *
 * Compatibility:
 *   Prettier 3.x
 *   package.json: type=module
 *
 * Purpose:
 *   Centralized formatting policy for JavaScript, TypeScript, JSON,
 *   HTML, CSS, YAML, Markdown and supported configuration files.
 * =============================================================================
 */

const prettierConfig = {
  /* General formatting */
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

  /* JavaScript and TypeScript */
  singleAttributePerLine: false,
  jsxSingleQuote: false,

  /* HTML, JSX and templates */
  htmlWhitespaceSensitivity: 'css',
  vueIndentScriptAndStyle: false,
  embeddedLanguageFormatting: 'auto',

  /* Markdown and documentation */
  proseWrap: 'preserve',

  /* File-specific overrides */
  overrides: [
    {
      files: ['*.json', '*.jsonc'],
      options: {
        tabWidth: 2,
        useTabs: false,
        singleQuote: false,
        trailingComma: 'none'
      }
    },
    {
      files: ['*.md', '*.mdx'],
      options: {
        proseWrap: 'preserve'
      }
    },
    {
      files: ['*.yml', '*.yaml'],
      options: {
        singleQuote: false,
        tabWidth: 2
      }
    },
    {
      files: ['*.html', '*.htm'],
      options: {
        htmlWhitespaceSensitivity: 'css',
        tabWidth: 2
      }
    },
    {
      files: ['*.css', '*.scss', '*.less'],
      options: {
        singleQuote: true,
        tabWidth: 2
      }
    }
  ]
};

export default prettierConfig;
